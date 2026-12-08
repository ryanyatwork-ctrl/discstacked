-- Multi-format backfill — 2026-12-07
--
-- WRITTEN ONLY. NOT APPLIED. Run manually as the service role after review.
--
-- Problem: media_items.formats lists every format (e.g. [Blu-ray, DVD] or
-- [4K, Blu-ray, Digital]) but the linked physical_products.formats only cover
-- one, or there is no product/copy at all.
--
-- Mirrors src/lib/product-format-coverage.ts:
--   * A combo pack is ONE physical_product whose formats list every format.
--     "Digital" stays in the formats arrays (plus media_items.digital_copy) and
--     does not count as a disc.
--   * media_copies is UNIQUE(media_item_id, physical_product_id), so a title
--     keeps one copy row per product (format = first format).
--   * Wishlist items and items with no formats are skipped.
--
-- What it changes:
--   1. Linked items with uncovered formats: append the missing formats to one
--      single-title product (barcode match first, then oldest) and raise
--      disc_count to the number of physical (non-Digital) formats.
--   2. Linked items whose only products are multi-title box sets: create a
--      separate product for the missing formats + one media_copy.
--   3. Items with formats but no media_copy at all: create a product with all
--      formats (barcode, title, edition, metadata from the item) + one media_copy.
-- Nothing is deleted. Idempotent: a second run finds no gaps and changes nothing.

BEGIN;

SET LOCAL search_path = discstacked, public;

-- Effective, de-duplicated formats per owned item (falls back to legacy `format`).
CREATE TEMP TABLE _mf_items ON COMMIT DROP AS
SELECT
  mi.id AS media_item_id,
  mi.user_id,
  mi.title,
  mi.barcode,
  mi.media_type,
  COALESCE(mi.metadata, '{}'::jsonb) AS metadata,
  (
    SELECT array_agg(s.f ORDER BY s.first_ord)
    FROM (
      SELECT btrim(u.f) AS f, min(u.ord) AS first_ord
      FROM unnest(
        CASE WHEN cardinality(COALESCE(mi.formats, '{}')) > 0 THEN mi.formats ELSE ARRAY[mi.format] END
      ) WITH ORDINALITY AS u(f, ord)
      WHERE NULLIF(btrim(u.f), '') IS NOT NULL
      GROUP BY btrim(u.f)
    ) s
  ) AS item_formats
FROM media_items mi
WHERE NOT COALESCE(mi.wishlist, false);

DELETE FROM _mf_items WHERE item_formats IS NULL;

-- Formats on each item not covered by any linked product.
CREATE TEMP TABLE _mf_gaps ON COMMIT DROP AS
SELECT
  i.*,
  EXISTS (SELECT 1 FROM media_copies mc WHERE mc.media_item_id = i.media_item_id) AS has_copy,
  ARRAY(
    SELECT u.f
    FROM unnest(i.item_formats) WITH ORDINALITY AS u(f, ord)
    WHERE NOT EXISTS (
      SELECT 1
      FROM media_copies mc
      JOIN physical_products pp ON pp.id = mc.physical_product_id
      WHERE mc.media_item_id = i.media_item_id
        AND u.f = ANY (COALESCE(pp.formats, '{}'))
    )
    ORDER BY u.ord
  ) AS missing,
  NULL::uuid AS target_product_id
FROM _mf_items i;

DELETE FROM _mf_gaps WHERE cardinality(missing) = 0;

-- Pick the single-title product to extend (barcode match first, then oldest).
UPDATE _mf_gaps g
SET target_product_id = (
  SELECT pp.id
  FROM media_copies mc
  JOIN physical_products pp ON pp.id = mc.physical_product_id
  WHERE mc.media_item_id = g.media_item_id
    AND NOT COALESCE(pp.is_multi_title, false)
  -- COALESCE: a NULL comparison (no barcode) would otherwise sort first under DESC.
  ORDER BY COALESCE(g.barcode IS NOT NULL AND pp.barcode = g.barcode, false) DESC, pp.created_at, pp.id
  LIMIT 1
)
WHERE g.has_copy;

-- Preview (shown before changes are applied).
SELECT
  count(*) FILTER (WHERE target_product_id IS NOT NULL)            AS products_to_extend_by_item,
  count(*) FILTER (WHERE has_copy AND target_product_id IS NULL)   AS box_set_items_needing_extra_product,
  count(*) FILTER (WHERE NOT has_copy)                             AS orphan_items_needing_product
FROM _mf_gaps;

-- 1. Extend existing single-title products.
UPDATE physical_products pp
SET
  formats = COALESCE(pp.formats, '{}') || ext.fmts,
  disc_count = GREATEST(
    COALESCE(pp.disc_count, 1),
    (SELECT count(*) FROM unnest(COALESCE(pp.formats, '{}') || ext.fmts) x
     WHERE x IS NOT NULL AND x NOT IN ('Digital', 'UltraViolet'))::int
  )
FROM (
  SELECT m.target_product_id, array_agg(m.f ORDER BY m.first_ord, m.f) AS fmts
  FROM (
    SELECT g.target_product_id, u.f, min(u.ord) AS first_ord
    FROM _mf_gaps g, unnest(g.missing) WITH ORDINALITY AS u(f, ord)
    WHERE g.target_product_id IS NOT NULL
    GROUP BY g.target_product_id, u.f
  ) m
  JOIN physical_products p ON p.id = m.target_product_id
  -- COALESCE: a NULL element in p.formats makes ANY() NULL, which would drop the format.
  WHERE NOT COALESCE(m.f = ANY (COALESCE(p.formats, '{}')), false)
  GROUP BY m.target_product_id
) ext
WHERE pp.id = ext.target_product_id;

-- 2 + 3. New products for box-set-only items and orphans.
CREATE TEMP TABLE _mf_new ON COMMIT DROP AS
SELECT
  gen_random_uuid() AS new_product_id,
  g.media_item_id,
  g.user_id,
  g.media_type,
  g.missing AS formats,
  CASE WHEN g.has_copy THEN NULL ELSE g.barcode END AS barcode,
  CASE WHEN g.has_copy THEN '{}'::jsonb ELSE g.metadata END AS metadata,
  COALESCE(
    NULLIF(g.metadata #>> '{edition,package_title}', ''),
    NULLIF(g.metadata #>> '{edition,barcode_title}', ''),
    NULLIF(g.title, ''),
    'Untitled'
  ) AS product_title,
  CASE WHEN g.has_copy THEN NULL ELSE COALESCE(
    CASE jsonb_typeof(g.metadata -> 'edition')
      WHEN 'object' THEN g.metadata #>> '{edition,label}'
      WHEN 'string' THEN g.metadata ->> 'edition'
    END,
    g.metadata ->> 'edition_label'
  ) END AS edition,
  GREATEST(1, (SELECT count(*) FROM unnest(g.missing) x WHERE x NOT IN ('Digital', 'UltraViolet'))::int) AS disc_count
FROM _mf_gaps g
WHERE g.target_product_id IS NULL;

INSERT INTO physical_products (id, user_id, barcode, product_title, formats, edition, media_type, is_multi_title, disc_count, metadata)
SELECT new_product_id, user_id, barcode, product_title, formats, edition, media_type, false, disc_count, metadata
FROM _mf_new;

INSERT INTO media_copies (media_item_id, physical_product_id, format)
SELECT media_item_id, new_product_id, formats[1]
FROM _mf_new
ON CONFLICT (media_item_id, physical_product_id) DO NOTHING;

-- Verification: should return 0 after the backfill (excluding wishlist items).
SELECT count(*) AS remaining_uncovered_items
FROM media_items mi
WHERE NOT COALESCE(mi.wishlist, false)
  AND cardinality(COALESCE(mi.formats, '{}')) > 0
  AND EXISTS (
    SELECT 1 FROM unnest(mi.formats) f
    WHERE NULLIF(btrim(f), '') IS NOT NULL
      AND NOT EXISTS (
        SELECT 1
        FROM media_copies mc
        JOIN physical_products pp ON pp.id = mc.physical_product_id
        WHERE mc.media_item_id = mi.id
          AND btrim(f) = ANY (COALESCE(pp.formats, '{}'))
      )
  );

COMMIT;
