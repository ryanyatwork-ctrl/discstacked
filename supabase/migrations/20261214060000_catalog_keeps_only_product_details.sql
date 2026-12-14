-- The shared barcode catalog (edition_catalog) is readable by every app
-- visitor. The app seeds it from a user's own saved item, so it was also
-- copying personal details: watched status, date added, memorabilia, the
-- state of their slipcover and digital code, and each disc's condition.
--
-- From now on the catalog keeps only details about the product itself.
-- A fixed list of product fields is kept; everything else is dropped, both
-- for rows already there and for every future insert or update. Discs keep
-- only their format and label.

create or replace function discstacked.edition_catalog_product_metadata(p_metadata jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    (
      select jsonb_object_agg(
        e.key,
        case
          when e.key = 'discs' and jsonb_typeof(e.value) = 'array' then (
            select coalesce(jsonb_agg(
              case
                when jsonb_typeof(d) = 'object' then
                  jsonb_strip_nulls(jsonb_build_object('format', d->'format', 'label', d->'label'))
                else d
              end
            ), '[]'::jsonb)
            from jsonb_array_elements(e.value) d
          )
          else e.value
        end
      )
      from jsonb_each(case when jsonb_typeof(p_metadata) = 'object' then p_metadata else '{}'::jsonb end) e
      where e.key = any (array[
        -- package and edition
        'edition', 'barcode', 'asin', 'case_type', 'slipcover', 'digital_copy',
        'disc_count', 'discs', 'dvd_discs', 'bluray_discs', '4k_discs', 'uhd_discs', '3d_discs',
        'package_year', 'is_multi_movie', 'is_multi_title', 'included_titles', 'set_contents',
        'content_type', 'source', 'clz_csv_verified', 'packaging', 'package_release_date',
        'digital_copy_type', 'box_sets',
        -- film, show and music details
        'tmdb_id', 'tmdb_series_id', 'show_name', 'series_title', 'season_number', 'episode_count',
        'overview', 'description', 'tagline', 'genre', 'studio', 'country', 'release_date',
        'runtime', 'running_time', 'audio_tracks', 'subtitles', 'cast', 'crew', 'rating',
        'subtitle', 'director', 'artist', 'label', 'catalog_number', 'tracklist', 'tracks',
        'track_count', 'total_length', 'length',
        -- games
        'platforms', 'platform', 'developer', 'publisher'
      ])
    ),
    '{}'::jsonb
  );
$$;

create or replace function discstacked.edition_catalog_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  new.metadata := discstacked.edition_catalog_product_metadata(new.metadata);

  if tg_op = 'INSERT' then
    -- Signed-in callers always own what they add.
    if v_uid is not null then
      new.created_by := v_uid;
    end if;
    return new;
  end if;

  -- UPDATE: ownership never changes.
  new.created_by := old.created_by;

  -- Service role and direct database access (no signed-in user) may change any row.
  if v_uid is null then
    return new;
  end if;

  if old.created_by = v_uid
     or discstacked.has_role(v_uid, 'admin'::discstacked.app_role) then
    return new;
  end if;

  -- Someone else's row: leave it as it is, without failing the caller's upsert.
  return null;
end;
$$;

-- Clean the rows already in the catalog. The guard trigger runs on this
-- update too and applies the same filter.
update discstacked.edition_catalog
set metadata = discstacked.edition_catalog_product_metadata(metadata)
where metadata is distinct from discstacked.edition_catalog_product_metadata(metadata);
