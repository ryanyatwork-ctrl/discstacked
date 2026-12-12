import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { MediaTab } from "@/lib/types";
import { planProductFormatCoverage, type CoverageProduct } from "@/lib/product-format-coverage";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export interface PhysicalProduct {
  id: string;
  user_id: string;
  barcode: string | null;
  product_title: string;
  formats: string[];
  edition: string | null;
  media_type: string;
  is_multi_title: boolean;
  disc_count: number;
  purchase_date: string | null;
  purchase_price: number | null;
  purchase_location: string | null;
  notes: string | null;
  metadata: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface MediaCopy {
  id: string;
  media_item_id: string;
  physical_product_id: string;
  format: string | null;
  disc_label: string | null;
  created_at: string;
}

/**
 * ATOMIC: Insert (or upsert) a media_item + physical_product + media_copy in one
 * transactional call via the upsert_physical_media Postgres function. Replaces
 * the legacy two-step pattern (insert media_items, then createPhysicalProductForItem)
 * which left orphaned rows whenever the second step failed silently.
 *
 * Use this for any single-item save (scan flow, manual add, CSV import).
 */
export async function upsertPhysicalMediaAtomic(
  userId: string,
  args: {
    mediaType: string;
    title: string;
    year?: number | null;
    externalId?: string | null;
    format?: string | null;
    formats?: string[];
    barcode?: string | null;
    productTitle?: string | null;
    posterUrl?: string | null;
    genre?: string | null;
    metadata?: Record<string, any>;
    isMultiTitle?: boolean;
    edition?: string | null;
    discLabel?: string;
  }
): Promise<{ media_item_id: string; physical_product_id: string; media_copy_id: string }> {
  const { data, error } = await supabase.rpc("upsert_physical_media", {
    p_user_id: userId,
    p_media_type: args.mediaType,
    p_title: args.title,
    p_year: args.year ?? null,
    p_external_id: args.externalId ?? null,
    p_format: args.format ?? null,
    p_formats: args.formats ?? [],
    p_barcode: args.barcode ?? null,
    p_product_title: args.productTitle ?? null,
    p_poster_url: args.posterUrl ?? null,
    p_genre: args.genre ?? null,
    p_metadata: args.metadata ?? {},
    p_is_multi_title: args.isMultiTitle ?? false,
    p_edition: args.edition ?? null,
    p_disc_label: args.discLabel ?? "Main Disc",
  });

  if (error) throw error;
  if (!data || (Array.isArray(data) && data.length === 0)) {
    throw new Error("upsert_physical_media returned no rows");
  }
  return Array.isArray(data) ? data[0] : data;
}

/**
 * Make sure every format on a media_item is backed by the formats of its linked
 * physical_products (see planProductFormatCoverage). Call after any save that
 * writes media_items.formats — add, edit, import merge, barcode scan.
 * Wishlist items and items with no formats are left alone.
 */
export async function ensureItemFormatsBacked(userId: string, mediaItemId: string) {
  const { data: item, error: itemError } = await supabase
    .from("media_items")
    .select("id, title, formats, format, barcode, media_type, metadata, wishlist")
    .eq("id", mediaItemId)
    .single();
  if (itemError) throw itemError;

  const { data: copies, error: copiesError } = await supabase
    .from("media_copies")
    .select("physical_product_id")
    .eq("media_item_id", mediaItemId);
  if (copiesError) throw copiesError;

  let products: CoverageProduct[] = [];
  const productIds = (copies || []).map((c: any) => c.physical_product_id);
  if (productIds.length > 0) {
    const { data, error } = await supabase
      .from("physical_products")
      .select("id, formats, barcode, is_multi_title, disc_count, created_at")
      .in("id", productIds);
    if (error) throw error;
    products = (data || []) as CoverageProduct[];
  }

  const plan = planProductFormatCoverage(item, products);
  if (plan.action === "none") return plan;

  if (plan.action === "extend") {
    const { error } = await supabase
      .from("physical_products")
      .update({ formats: plan.formats, disc_count: plan.discCount } as any)
      .eq("id", plan.productId);
    if (error) throw error;
    return plan;
  }

  const meta = (item.metadata && typeof item.metadata === "object" && !Array.isArray(item.metadata))
    ? item.metadata as Record<string, any>
    : {};
  const editionMeta = meta.edition && typeof meta.edition === "object" ? meta.edition : {};
  await createPhysicalProductForItem(userId, mediaItemId, {
    barcode: plan.action === "create" ? item.barcode : null,
    productTitle: editionMeta.package_title || item.title || "Untitled",
    formats: plan.formats,
    mediaType: item.media_type,
    discCount: plan.discCount,
    metadata: plan.action === "create" ? meta : {},
  });
  return plan;
}

/**
 * @deprecated Use upsertPhysicalMediaAtomic instead. This function creates a
 * physical_product + media_copy AFTER a separate media_items insert, and silent
 * failures here caused ~78% of items to be orphaned in the April 2026 bulk import.
 *
 * Kept for backward compat with any callers that still need it.
 */
export async function createPhysicalProductForItem(
  userId: string,
  mediaItemId: string,
  opts: {
    barcode?: string | null;
    productTitle: string;
    formats: string[];
    mediaType: string;
    format?: string | null;
    edition?: string | null;
    isMultiTitle?: boolean;
    discCount?: number;
    purchaseDate?: string | null;
    purchasePrice?: number | null;
    purchaseLocation?: string | null;
    metadata?: Record<string, any>;
  }
) {
  const { data: pp, error: ppError } = await supabase
    .from("physical_products")
    .insert({
      user_id: userId,
      barcode: opts.barcode || null,
      product_title: opts.productTitle,
      formats: opts.formats,
      media_type: opts.mediaType,
      edition: opts.edition || null,
      is_multi_title: opts.isMultiTitle || false,
      disc_count: opts.discCount || 1,
      purchase_date: opts.purchaseDate || null,
      purchase_price: opts.purchasePrice || null,
      purchase_location: opts.purchaseLocation || null,
      metadata: opts.metadata || {},
    } as any)
    .select()
    .single();

  if (ppError) throw ppError;

  const { error: mcError } = await supabase
    .from("media_copies")
    .insert({
      media_item_id: mediaItemId,
      physical_product_id: pp.id,
      format: opts.format || (opts.formats.length > 0 ? opts.formats[0] : null),
    } as any);

  if (mcError) {
    // Don't leave a product with no copy behind; best-effort, keep the original error.
    const { error: cleanupError } = await supabase.from("physical_products").delete().eq("id", pp.id);
    if (cleanupError) console.error("Failed to remove orphan physical_product", pp.id, cleanupError);
    throw mcError;
  }

  return pp;
}

/**
 * Creates a multi-movie physical product and links multiple media items to it.
 * For each movie: finds existing by external_id or creates a new media_item.
 * Returns the created physical product and all media item IDs.
 *
 * media_type is always 'movies' here — multi-movie packs are by definition movies.
 */
/**
 * Exact (case-insensitive) title match for linking a film to a package. The
 * year must agree when both sides have one, so "Halloween" (1978) never links
 * to "Halloween" (2018).
 */
async function findItemsByTitleAndYear(
  userId: string,
  mediaType: string,
  title: string,
  year: number | null | undefined,
): Promise<{ id: string }[]> {
  const escaped = title.replace(/[\\%_]/g, (ch) => `\\${ch}`);
  let query = supabase
    .from("media_items")
    .select("id, year")
    .eq("user_id", userId)
    .eq("media_type", mediaType)
    .ilike("title", escaped)
    .order("created_at", { ascending: true })
    .limit(5);
  if (year) query = query.or(`year.eq.${year},year.is.null`);
  const { data } = await query;
  const rows = (data || []) as { id: string; year: number | null }[];
  const exactYear = year ? rows.find((row) => row.year === year) : undefined;
  return exactYear ? [exactYear] : rows.slice(0, 1);
}

export async function createMultiMovieProduct(
  userId: string,
  product: {
    barcode?: string | null;
    productTitle: string;
    formats: string[];
    mediaType: string;
    discCount?: number;
    purchaseDate?: string | null;
    purchasePrice?: number | null;
    purchaseLocation?: string | null;
    metadata?: Record<string, any>;
  },
  movies: {
    tmdb_id: number | null;
    title: string;
    year: number | null;
    poster_url: string | null;
    genre?: string | null;
    overview?: string | null;
    runtime?: number | null;
    cast?: any[];
    crew?: any;
  }[]
): Promise<{ physicalProduct: any; mediaItemIds: string[] }> {
  // Rescanning a set you already own reuses that package instead of making a twin.
  let pp: any = null;
  const setBarcode = (product.barcode || "").trim();
  if (setBarcode) {
    const { data: existingProduct } = await supabase
      .from("physical_products")
      .select("*")
      .eq("user_id", userId)
      .eq("barcode", setBarcode)
      .order("created_at", { ascending: true })
      .limit(1);
    if (existingProduct && existingProduct.length > 0) pp = existingProduct[0];
  }

  if (!pp) {
    const { data: inserted, error: ppError } = await supabase
      .from("physical_products")
      .insert({
        user_id: userId,
        barcode: setBarcode || null,
        product_title: product.productTitle,
        formats: product.formats,
        media_type: product.mediaType,
        is_multi_title: true,
        disc_count: product.discCount || movies.length,
        purchase_date: product.purchaseDate || null,
        purchase_price: product.purchasePrice || null,
        purchase_location: product.purchaseLocation || null,
        metadata: product.metadata || {},
      } as any)
      .select()
      .single();

    if (ppError) throw ppError;
    pp = inserted;
  }

  const mediaItemIds: string[] = [];

  for (const movie of movies) {
    let mediaItemId: string;

    // Check if we already have this movie by external_id (tmdb_id)
    if (movie.tmdb_id) {
      const { data: existing } = await supabase
        .from("media_items")
        .select("id")
        .eq("user_id", userId)
        .eq("external_id", String(movie.tmdb_id))
        .eq("media_type", product.mediaType)
        .limit(1);

      if (existing && existing.length > 0) {
        mediaItemId = existing[0].id;
      } else {
        // Also check by title as fallback (legacy items without external_id)
        const titleMatch = await findItemsByTitleAndYear(userId, product.mediaType, movie.title, movie.year);

        if (titleMatch && titleMatch.length > 0) {
          mediaItemId = titleMatch[0].id;
          // Update the external_id on the existing item
          await supabase
            .from("media_items")
            .update({ external_id: String(movie.tmdb_id) } as any)
            .eq("id", mediaItemId);
        } else {
          // Create new media item
          const metadata: Record<string, any> = {};
          if (movie.overview) metadata.overview = movie.overview;
          if (movie.runtime) metadata.runtime = movie.runtime;
          if (movie.cast) metadata.cast = movie.cast;
          if (movie.crew) metadata.crew = movie.crew;
          metadata.edition = {
            package_title: product.productTitle,
            formats: product.formats,
            ...(product.metadata?.edition || {}),
          };

          const { data: newItem, error: insertError } = await supabase
            .from("media_items")
            .insert({
              user_id: userId,
              title: movie.title,
              year: movie.year,
              poster_url: movie.poster_url,
              genre: movie.genre || null,
              media_type: product.mediaType,
              external_id: movie.tmdb_id ? String(movie.tmdb_id) : null,
              formats: product.formats,
              format: product.formats[0] || null,
              metadata,
            } as any)
            .select()
            .single();

          if (insertError) throw insertError;
          mediaItemId = newItem.id;
        }
      }
    } else {
      // No tmdb_id, search by title
      const titleMatch = await findItemsByTitleAndYear(userId, product.mediaType, movie.title, movie.year);

      if (titleMatch && titleMatch.length > 0) {
        mediaItemId = titleMatch[0].id;
      } else {
        const { data: newItem, error: insertError } = await supabase
          .from("media_items")
          .insert({
            user_id: userId,
            title: movie.title,
            year: movie.year,
            poster_url: movie.poster_url,
            genre: movie.genre || null,
            media_type: product.mediaType,
            formats: product.formats,
            format: product.formats[0] || null,
            metadata: {
              ...(movie.overview ? { overview: movie.overview } : {}),
              edition: {
                package_title: product.productTitle,
                formats: product.formats,
                ...(product.metadata?.edition || {}),
              },
            },
          } as any)
          .select()
          .single();

        if (insertError) throw insertError;
        mediaItemId = newItem.id;
      }
    }

    mediaItemIds.push(mediaItemId);

    // Create the media_copy link
    const { error: mcError } = await supabase
      .from("media_copies")
      .insert({
        media_item_id: mediaItemId,
        physical_product_id: pp.id,
        format: product.formats[0] || null,
      } as any);

    // Ignore duplicate constraint errors (item may already be linked)
    if (mcError && !mcError.message.includes("duplicate")) throw mcError;
  }

  return { physicalProduct: pp, mediaItemIds };
}

/**
 * Creates a multi-season TV physical product (e.g. "Friends: The Complete Series")
 * and links one media_item per season to it.
 *
 * Both the physical_product and each season's media_item are stored with
 * media_type='tv-season' so they appear in the TV tab regardless of which tab
 * the user was on when scanning.
 *
 * Pass product.mediaType to override (e.g. for legacy data); defaults to 'tv-season'.
 */
export async function createMultiSeasonProduct(
  userId: string,
  product: {
    barcode?: string | null;
    productTitle: string;
    formats: string[];
    mediaType?: string;  // defaults to 'tv-season' — only override for legacy data
    discCount?: number;
    purchaseDate?: string | null;
    purchasePrice?: number | null;
    purchaseLocation?: string | null;
    metadata?: Record<string, any>;
  },
  show: {
    tmdb_series_id: number;
    show_name: string;
  },
  seasons: {
    season_number: number;
    title: string;
    year: number | null;
    poster_url: string | null;
    overview?: string | null;
    episode_count?: number | null;
    genre?: string | null;
  }[]
): Promise<{ physicalProduct: any; mediaItemIds: string[] }> {
  const mediaType = product.mediaType || "tv-season";

  // Create the physical product
  const { data: pp, error: ppError } = await supabase
    .from("physical_products")
    .insert({
      user_id: userId,
      barcode: product.barcode || null,
      product_title: product.productTitle,
      formats: product.formats,
      media_type: mediaType,
      is_multi_title: true,
      disc_count: product.discCount || seasons.length,
      purchase_date: product.purchaseDate || null,
      purchase_price: product.purchasePrice || null,
      purchase_location: product.purchaseLocation || null,
      metadata: product.metadata || {},
    } as any)
    .select()
    .single();

  if (ppError) throw ppError;

  const mediaItemIds: string[] = [];

  for (const season of seasons) {
    // Composite external_id pins each row to its show + season so future
    // scans (whether single-season or another box set) reuse this row.
    const externalId = `${show.tmdb_series_id}:${season.season_number}`;
    let mediaItemId: string;

    // Look up existing season by external_id first
    const { data: existing } = await supabase
      .from("media_items")
      .select("id")
      .eq("user_id", userId)
      .eq("external_id", externalId)
      .eq("media_type", mediaType)
      .limit(1);

    if (existing && existing.length > 0) {
      mediaItemId = existing[0].id;
    } else {
      // Fall back to title match (legacy items). Search across both tv and tv-season
      // for backward compat with items that may have been stored under 'tv' first.
      const { data: titleMatch } = await supabase
        .from("media_items")
        .select("id")
        .eq("user_id", userId)
        .in("media_type", ["tv", "tv-season", "movies"])
        .ilike("title", season.title)
        .limit(1);

      if (titleMatch && titleMatch.length > 0) {
        mediaItemId = titleMatch[0].id;
        // Backfill external_id and migrate to tv-season if it was on a different tab
        await supabase
          .from("media_items")
          .update({ external_id: externalId, media_type: mediaType } as any)
          .eq("id", mediaItemId);
      } else {
        const metadata: Record<string, any> = {
          content_type: "tv_season",
          tmdb_series_id: show.tmdb_series_id,
          season_number: season.season_number,
          series_title: show.show_name,
          show_name: show.show_name,
          edition: {
            package_title: product.productTitle,
            formats: product.formats,
            ...(product.metadata?.edition || {}),
          },
        };
        if (season.overview) metadata.overview = season.overview;
        if (season.episode_count) metadata.episode_count = season.episode_count;

        const { data: newItem, error: insertError } = await supabase
          .from("media_items")
          .insert({
            user_id: userId,
            title: season.title,
            year: season.year,
            poster_url: season.poster_url,
            genre: season.genre || null,
            media_type: mediaType,
            external_id: externalId,
            formats: product.formats,
            format: product.formats[0] || null,
            metadata,
          } as any)
          .select()
          .single();

        if (insertError) throw insertError;
        mediaItemId = newItem.id;
      }
    }

    mediaItemIds.push(mediaItemId);

    // Link this season's media_item to the physical_product
    const { error: mcError } = await supabase
      .from("media_copies")
      .insert({
        media_item_id: mediaItemId,
        physical_product_id: pp.id,
        format: product.formats[0] || null,
        disc_label: `Season ${season.season_number}`,
      } as any);

    if (mcError && !mcError.message.includes("duplicate")) throw mcError;
  }

  return { physicalProduct: pp, mediaItemIds };
}

/**
 * Hook to get all physical products for a media item
 */
export function usePhysicalProductsForItem(mediaItemId: string | undefined) {
  return useQuery({
    queryKey: ["physical_products_for_item", mediaItemId],
    queryFn: async () => {
      if (!mediaItemId) return [];

      const { data: copies, error: copiesError } = await supabase
        .from("media_copies")
        .select("physical_product_id, format, disc_label")
        .eq("media_item_id", mediaItemId);

      if (copiesError) throw copiesError;
      if (!copies || copies.length === 0) return [];

      const ppIds = copies.map((c: any) => c.physical_product_id);
      const { data: products, error: ppError } = await supabase
        .from("physical_products")
        .select("*")
        .in("id", ppIds)
        .order("created_at", { ascending: true });

      if (ppError) throw ppError;

      // For each product, get all linked media items
      const results = [];
      for (const product of (products || [])) {
        const { data: allCopies } = await supabase
          .from("media_copies")
          .select("media_item_id, format, disc_label")
          .eq("physical_product_id", product.id);

        const linkedItemIds = (allCopies || [])
          .map((c: any) => c.media_item_id)
          .filter((id: string) => id !== mediaItemId);

        let linkedItems: any[] = [];
        if (linkedItemIds.length > 0) {
          const { data: items } = await supabase
            .from("media_items")
            .select("id, title, year, poster_url, genre, format, formats, media_type, barcode, metadata")
            .in("id", linkedItemIds);
          linkedItems = items || [];
        }

        const copy = copies.find((c: any) => c.physical_product_id === product.id);
        results.push({
          ...product,
          copyFormat: copy?.format,
          copyDiscLabel: copy?.disc_label,
          linkedItems,
        });
      }

      return results;
    },
    enabled: !!mediaItemId,
  });
}

export function useUpdatePhysicalProduct() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, ...updates }: { id: string } & Partial<PhysicalProduct>) => {
      const { error } = await supabase
        .from("physical_products")
        .update(updates as any)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["physical_products_for_item"] });
      queryClient.invalidateQueries({ queryKey: ["media_items"] });
    },
  });
}
