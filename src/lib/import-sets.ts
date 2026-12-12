import { supabase } from "@/integrations/supabase/client";
import type { Json, Tables, TablesInsert } from "@/integrations/supabase/types";
import { normalizeTitle } from "@/lib/import-utils";
import { getSetContents } from "@/lib/multi-film-sets";

type MediaItemRow = Tables<"media_items">;

export type SetImportResult = { packages: number; films: number; skipped: number };

function asRecord(value: unknown): Record<string, any> {
  if (!value || Array.isArray(value) || typeof value !== "object") return {};
  return value as Record<string, any>;
}

export function isMultiFilmSetRow(row: Partial<TablesInsert<"media_items">>): boolean {
  return getSetContents(row.metadata).length >= 2;
}

/**
 * Save multi-film set rows the collector way: ONE package (barcode, discs,
 * edition) holding every film in it, and each film as its own title. A film
 * the user already owns gains this package as another copy instead of being
 * duplicated.
 */
export async function importMultiFilmSets(
  userId: string,
  setRows: Partial<TablesInsert<"media_items">>[],
  options: { skipExistingBarcodes: boolean },
): Promise<SetImportResult> {
  const result: SetImportResult = { packages: 0, films: 0, skipped: 0 };
  if (setRows.length === 0) return result;

  const mediaTypes = [...new Set(setRows.map((row) => String(row.media_type || "movies")))];

  // Existing titles the films can attach to (includes rows saved earlier in this import).
  const itemsByTitle = new Map<string, MediaItemRow[]>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("media_items")
      .select("*")
      .eq("user_id", userId)
      .in("media_type", mediaTypes)
      .range(from, from + 999);
    if (error) throw error;
    for (const item of (data || []) as MediaItemRow[]) {
      const key = `${item.media_type}::${normalizeTitle(item.title || "")}`;
      const list = itemsByTitle.get(key) || [];
      list.push(item);
      itemsByTitle.set(key, list);
    }
    if (!data || data.length < 1000) break;
  }

  const existingBarcodes = new Set<string>();
  if (options.skipExistingBarcodes) {
    const barcodes = [...new Set(setRows.map((row) => String(row.barcode || "").trim()).filter(Boolean))];
    for (let i = 0; i < barcodes.length; i += 200) {
      const { data, error } = await supabase
        .from("physical_products")
        .select("barcode")
        .eq("user_id", userId)
        .in("barcode", barcodes.slice(i, i + 200));
      if (error) throw error;
      for (const p of data || []) if (p.barcode) existingBarcodes.add(p.barcode);
    }
  }

  for (const row of setRows) {
    const barcode = String(row.barcode || "").trim() || null;
    if (barcode && existingBarcodes.has(barcode)) {
      result.skipped += 1;
      continue;
    }

    const mediaType = String(row.media_type || "movies");
    const meta = asRecord(row.metadata);
    const films = getSetContents(meta);
    const formats = (row.formats as string[] | undefined) || (row.format ? [row.format] : []);
    const format = formats[0] || null;
    const editionMeta = asRecord(meta.edition);
    const discCount = parseInt(String(editionMeta.disc_count || meta.disc_count || ""), 10)
      || (Array.isArray(meta.discs) ? meta.discs.length : 0)
      || films.length;

    const { data: product, error: productError } = await supabase
      .from("physical_products")
      .insert({
        user_id: userId,
        barcode,
        product_title: row.title || films.map((f) => f.title).join(" / "),
        formats,
        media_type: mediaType,
        edition: typeof editionMeta.label === "string" ? editionMeta.label : typeof meta.edition === "string" ? meta.edition : null,
        is_multi_title: true,
        disc_count: discCount,
        metadata: meta as Json,
      } as any)
      .select("id")
      .single();
    if (productError) throw productError;
    result.packages += 1;
    if (barcode) existingBarcodes.add(barcode);

    for (const film of films) {
      const key = `${mediaType}::${normalizeTitle(film.title)}`;
      const candidates = itemsByTitle.get(key) || [];
      let item = film.year
        ? candidates.find((c) => c.year === film.year) || candidates.find((c) => !c.year)
        : candidates.length === 1 ? candidates[0] : candidates.find((c) => !c.year) || candidates[0];

      if (!item) {
        const { data: inserted, error: insertError } = await supabase
          .from("media_items")
          .insert({
            user_id: userId,
            media_type: mediaType,
            title: film.title,
            year: film.year,
            format,
            formats,
            genre: row.genre ?? null,
            in_plex: false,
            digital_copy: Boolean(row.digital_copy),
            wishlist: false,
            want_to_watch: false,
            metadata: { source: "import", from_set: row.title || null } as Json,
          } as any)
          .select("*")
          .single();
        if (insertError) throw insertError;
        item = inserted as MediaItemRow;
        itemsByTitle.set(key, [...candidates, item]);
      } else {
        const mergedFormats = [...new Set([...(item.formats || []), ...formats])];
        if (mergedFormats.length !== (item.formats || []).length) {
          const { error: updateError } = await supabase
            .from("media_items")
            .update({ formats: mergedFormats, format: item.format || mergedFormats[0] || null })
            .eq("id", item.id);
          if (updateError) throw updateError;
          item = { ...item, formats: mergedFormats };
        }
      }

      const { error: copyError } = await supabase
        .from("media_copies")
        .insert({ media_item_id: item.id, physical_product_id: product.id, format } as any);
      if (copyError) throw copyError;

      const { count } = await supabase
        .from("media_copies")
        .select("id", { count: "exact", head: true })
        .eq("media_item_id", item.id);
      await supabase.from("media_items").update({ total_copies: Math.max(count || 1, 1) }).eq("id", item.id);
      result.films += 1;
    }
  }

  return result;
}
