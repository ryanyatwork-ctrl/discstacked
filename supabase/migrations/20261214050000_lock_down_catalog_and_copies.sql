-- Close two database gaps found in the Dec 12 review.
--
-- 1. edition_catalog: any signed-in user could change any row of the shared
--    barcode catalog. Rows now record who added them, and only that person
--    (or an admin, or the service role) can change a row. Changes from anyone
--    else are skipped quietly instead of raising an error, so the app's batch
--    upsert during scans and imports keeps working for the rows it may change.
--
-- 2. media_copies: a copy could link your own film to another user's
--    package. Inserts and updates now require that both the film and the
--    package belong to the signed-in user.

-- 1. edition_catalog ownership ------------------------------------------------

alter table discstacked.edition_catalog
  add column if not exists created_by uuid references auth.users (id) on delete set null;

-- Best-effort owner for existing rows: whoever first saved a package or film
-- with that barcode. Rows with no match stay unowned and only admins can
-- change them.
update discstacked.edition_catalog ec
set created_by = owner.user_id
from (
  select distinct on (barcode) barcode, user_id
  from (
    select barcode, user_id, created_at from discstacked.physical_products where barcode is not null and barcode <> ''
    union all
    select barcode, user_id, created_at from discstacked.media_items where barcode is not null and barcode <> ''
  ) s
  order by barcode, created_at
) owner
where ec.created_by is null
  and owner.barcode = ec.barcode;

create index if not exists idx_edition_catalog_created_by on discstacked.edition_catalog (created_by);

create or replace function discstacked.edition_catalog_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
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

drop trigger if exists edition_catalog_guard on discstacked.edition_catalog;
create trigger edition_catalog_guard
before insert or update on discstacked.edition_catalog
for each row
execute function discstacked.edition_catalog_guard();

-- 2. media_copies ownership ---------------------------------------------------

drop policy if exists "Users can insert own copies" on discstacked.media_copies;
create policy "Users can insert own copies"
  on discstacked.media_copies
  for insert
  to authenticated
  with check (
    exists (
      select 1 from discstacked.media_items mi
      where mi.id = media_copies.media_item_id and mi.user_id = auth.uid()
    )
    and exists (
      select 1 from discstacked.physical_products pp
      where pp.id = media_copies.physical_product_id and pp.user_id = auth.uid()
    )
  );

drop policy if exists "Users can update own copies" on discstacked.media_copies;
create policy "Users can update own copies"
  on discstacked.media_copies
  for update
  to authenticated
  using (
    exists (
      select 1 from discstacked.media_items mi
      where mi.id = media_copies.media_item_id and mi.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from discstacked.media_items mi
      where mi.id = media_copies.media_item_id and mi.user_id = auth.uid()
    )
    and exists (
      select 1 from discstacked.physical_products pp
      where pp.id = media_copies.physical_product_id and pp.user_id = auth.uid()
    )
  );
