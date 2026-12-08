import { normalizePhysicalFormats } from "@/lib/collector-utils";

/**
 * Keeps physical_products.formats in step with media_items.formats.
 *
 * Design: a combo pack (e.g. 4K + Blu-ray + Digital) is ONE physical_product
 * whose formats array lists every format in the package. Digital stays a flag
 * (media_items.digital_copy + "Digital" in the formats arrays) — it never gets
 * its own disc. media_copies is UNIQUE(media_item_id, physical_product_id), so
 * a title has one copy row per product; per-disc detail lives in
 * physical_products.metadata.discs.
 */

export interface CoverageProduct {
  id: string;
  formats: string[] | null;
  barcode: string | null;
  is_multi_title: boolean | null;
  disc_count: number | null;
  created_at?: string | null;
}

export interface CoverageItem {
  formats: string[] | null;
  format: string | null;
  barcode: string | null;
  /** Wishlist titles aren't owned, so they never get a physical product. */
  wishlist?: boolean | null;
}

export type CoveragePlan =
  | { action: "none" }
  /** Item has formats but no linked product at all. */
  | { action: "create"; formats: string[]; discCount: number }
  /** Append missing formats to an existing single-title product. */
  | { action: "extend"; productId: string; formats: string[]; discCount: number }
  /** Only multi-title box sets are linked; the extra formats are a separate purchase. */
  | { action: "create-extra"; formats: string[]; discCount: number };

export function effectiveItemFormats(item: CoverageItem): string[] {
  const raw = item.formats && item.formats.length > 0 ? item.formats : item.format ? [item.format] : [];
  return [...new Set(raw.map((f) => String(f || "").trim()).filter(Boolean))];
}

function discCountFor(formats: string[], current = 0) {
  return Math.max(current || 0, normalizePhysicalFormats(formats).length, 1);
}

export function planProductFormatCoverage(item: CoverageItem, products: CoverageProduct[]): CoveragePlan {
  const itemFormats = effectiveItemFormats(item);
  if (item.wishlist || itemFormats.length === 0) return { action: "none" };

  if (products.length === 0) {
    return { action: "create", formats: itemFormats, discCount: discCountFor(itemFormats) };
  }

  const covered = new Set(products.flatMap((p) => p.formats || []));
  const missing = itemFormats.filter((f) => !covered.has(f));
  if (missing.length === 0) return { action: "none" };

  const singles = products
    .filter((p) => !p.is_multi_title)
    .sort((a, b) => {
      const aMatch = item.barcode && a.barcode === item.barcode ? 0 : 1;
      const bMatch = item.barcode && b.barcode === item.barcode ? 0 : 1;
      if (aMatch !== bMatch) return aMatch - bMatch;
      return String(a.created_at || "").localeCompare(String(b.created_at || ""));
    });

  const target = singles[0];
  if (!target) {
    return { action: "create-extra", formats: missing, discCount: discCountFor(missing) };
  }

  const nextFormats = [...(target.formats || []), ...missing];
  return {
    action: "extend",
    productId: target.id,
    formats: nextFormats,
    discCount: discCountFor(nextFormats, target.disc_count || 0),
  };
}
