-- Collector-safe scan saves.
--
-- Before: when a scanned barcode was not yet in the collection, the function
-- fell back to matching an existing package by title. A new edition of a film
-- (different barcode, different discs) was folded into the older package, its
-- barcode was dropped and its disc details overwrote the old package's.
--
-- After:
--   * A barcode that is new to the user always creates a new package.
--   * Title matching for packages is only used when no barcode was given, and
--     only against packages that also have no barcode and the same edition.
--   * When a new package is added to a film that already exists, the film's own
--     details are kept; the new package's details only fill gaps.
CREATE OR REPLACE FUNCTION discstacked.upsert_physical_media(
  p_user_id uuid,
  p_media_type text,
  p_title text,
  p_year integer DEFAULT NULL::integer,
  p_external_id text DEFAULT NULL::text,
  p_format text DEFAULT NULL::text,
  p_formats text[] DEFAULT '{}'::text[],
  p_barcode text DEFAULT NULL::text,
  p_product_title text DEFAULT NULL::text,
  p_poster_url text DEFAULT NULL::text,
  p_genre text DEFAULT NULL::text,
  p_metadata jsonb DEFAULT '{}'::jsonb,
  p_is_multi_title boolean DEFAULT false,
  p_edition text DEFAULT NULL::text,
  p_disc_label text DEFAULT 'Main Disc'::text
)
RETURNS TABLE(media_item_id uuid, physical_product_id uuid, media_copy_id uuid)
LANGUAGE plpgsql
SET search_path TO 'discstacked'
AS $function$
DECLARE
  v_item_id uuid;
  v_item_existed boolean := false;
  v_product_id uuid;
  v_product_existed boolean := false;
  v_copy_id uuid;
  v_resolved_format text;
  v_barcode text := NULLIF(trim(COALESCE(p_barcode, '')), '');
  v_product_title text := COALESCE(NULLIF(trim(COALESCE(p_product_title, '')), ''), p_title);
  v_formats text[] := (
    SELECT COALESCE(array_agg(DISTINCT x ORDER BY x), ARRAY[]::text[])
    FROM unnest(
      COALESCE(p_formats, ARRAY[]::text[]) ||
      CASE WHEN p_format IS NULL OR p_format = '' THEN ARRAY[]::text[] ELSE ARRAY[p_format] END
    ) x
    WHERE x IS NOT NULL AND x <> ''
  );
BEGIN
  IF p_user_id IS NULL OR p_media_type IS NULL OR p_title IS NULL OR p_title = '' THEN
    RAISE EXCEPTION 'user_id, media_type, and title are required';
  END IF;

  -- 1. Find the package first: the barcode is the strongest signal.
  IF v_barcode IS NOT NULL THEN
    SELECT pp.id INTO v_product_id FROM discstacked.physical_products pp
    WHERE pp.user_id = p_user_id AND pp.barcode = v_barcode
    ORDER BY pp.created_at
    LIMIT 1;
  ELSE
    -- No barcode: only reuse a package that also has no barcode, same title and same edition.
    SELECT pp.id INTO v_product_id FROM discstacked.physical_products pp
    WHERE pp.user_id = p_user_id
      AND pp.media_type = p_media_type
      AND NULLIF(trim(COALESCE(pp.barcode, '')), '') IS NULL
      AND lower(trim(pp.product_title)) = lower(trim(v_product_title))
      AND lower(trim(COALESCE(pp.edition, ''))) = lower(trim(COALESCE(p_edition, '')))
    ORDER BY pp.created_at
    LIMIT 1;
  END IF;
  v_product_existed := v_product_id IS NOT NULL;

  -- 2. Find the film / title.
  IF p_external_id IS NOT NULL AND p_external_id <> '' THEN
    SELECT mi.id INTO v_item_id FROM discstacked.media_items mi
    WHERE mi.user_id = p_user_id AND mi.external_id = p_external_id AND mi.media_type = p_media_type
    ORDER BY mi.created_at
    LIMIT 1;
  END IF;
  IF v_item_id IS NULL THEN
    SELECT mi.id INTO v_item_id FROM discstacked.media_items mi
    WHERE mi.user_id = p_user_id AND mi.media_type = p_media_type
      AND lower(trim(mi.title)) = lower(trim(p_title))
      AND COALESCE(mi.year, -1) = COALESCE(p_year, -1)
    ORDER BY mi.created_at
    LIMIT 1;
  END IF;
  v_item_existed := v_item_id IS NOT NULL;

  IF v_item_existed THEN
    UPDATE discstacked.media_items mi SET
      formats = (SELECT COALESCE(array_agg(DISTINCT x ORDER BY x), ARRAY[]::text[]) FROM unnest(
        COALESCE(mi.formats, ARRAY[]::text[]) || v_formats) x WHERE x IS NOT NULL AND x <> ''),
      poster_url = COALESCE(mi.poster_url, p_poster_url),
      genre = COALESCE(mi.genre, p_genre),
      external_id = COALESCE(mi.external_id, NULLIF(p_external_id, '')),
      barcode = COALESCE(NULLIF(mi.barcode, ''), v_barcode),
      -- Rescanning the same package may refresh details; a different package only fills gaps.
      metadata = CASE WHEN v_product_existed
        THEN COALESCE(mi.metadata, '{}'::jsonb) || COALESCE(p_metadata, '{}'::jsonb)
        ELSE COALESCE(p_metadata, '{}'::jsonb) || COALESCE(mi.metadata, '{}'::jsonb) END,
      updated_at = now()
    WHERE mi.id = v_item_id;
  ELSE
    INSERT INTO discstacked.media_items (user_id, media_type, title, year, external_id, format, formats, barcode, poster_url, genre, metadata, total_copies)
    VALUES (p_user_id, p_media_type, p_title, p_year, NULLIF(p_external_id, ''),
      COALESCE(NULLIF(p_format, ''), v_formats[1]),
      v_formats,
      v_barcode, p_poster_url, p_genre, COALESCE(p_metadata, '{}'::jsonb), 1)
    RETURNING id INTO v_item_id;
  END IF;

  -- 3. Create or refresh the package.
  IF v_product_existed THEN
    UPDATE discstacked.physical_products pp SET
      formats = (SELECT COALESCE(array_agg(DISTINCT x ORDER BY x), ARRAY[]::text[]) FROM unnest(
        COALESCE(pp.formats, ARRAY[]::text[]) || v_formats) x WHERE x IS NOT NULL AND x <> ''),
      edition = COALESCE(pp.edition, p_edition),
      barcode = COALESCE(NULLIF(pp.barcode, ''), v_barcode),
      metadata = COALESCE(pp.metadata, '{}'::jsonb) || COALESCE(p_metadata, '{}'::jsonb),
      is_multi_title = pp.is_multi_title OR p_is_multi_title,
      updated_at = now()
    WHERE pp.id = v_product_id;
  ELSE
    INSERT INTO discstacked.physical_products (user_id, media_type, product_title, barcode, formats, edition, is_multi_title, metadata)
    VALUES (p_user_id, p_media_type, v_product_title, v_barcode,
      v_formats, p_edition, p_is_multi_title, COALESCE(p_metadata, '{}'::jsonb))
    RETURNING id INTO v_product_id;
  END IF;

  -- 4. Link the film to the package.
  v_resolved_format := COALESCE(NULLIF(p_format, ''), v_formats[1], 'Unknown');
  SELECT mc.id INTO v_copy_id FROM discstacked.media_copies mc
  WHERE mc.media_item_id = v_item_id AND mc.physical_product_id = v_product_id LIMIT 1;
  IF v_copy_id IS NULL THEN
    INSERT INTO discstacked.media_copies (media_item_id, physical_product_id, format, disc_label)
    VALUES (v_item_id, v_product_id, v_resolved_format, p_disc_label)
    RETURNING id INTO v_copy_id;
  END IF;

  UPDATE discstacked.media_items mi SET total_copies = GREATEST(
    (SELECT COUNT(*) FROM discstacked.media_copies mc WHERE mc.media_item_id = v_item_id), 1)
  WHERE mi.id = v_item_id;

  RETURN QUERY SELECT v_item_id, v_product_id, v_copy_id;
END;
$function$;
