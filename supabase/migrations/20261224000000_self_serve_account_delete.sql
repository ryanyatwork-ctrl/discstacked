-- 2026-12-24: In-app account deletion for DiscStacked
-- (Apple App Store guideline 5.1.1(v), Google Play account deletion policy).
--
-- NOT APPLIED. Needs Ryan's yes, then it is applied to bellevillesystems-prod
-- (ykyneinxsgcdjejmlxkg). Safe to run more than once.
--
-- auth.users is shared by several Belleville apps. To keep them apart:
--   * this deletes only DiscStacked's own rows for the caller,
--   * shared catalog entries they added stay (only their name is taken off),
--   * it removes the sign-in itself only when no other app holds anything that
--     points at it, so deleting DiscStacked never removes someone's TV Tracker,
--     BookStacked, RentLedger, StayInCDA or shop data.
-- The app removes the person's avatar file from storage before calling this.

create or replace function discstacked.delete_my_account()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  used_elsewhere boolean;
begin
  if caller is null then
    raise exception 'not_signed_in';
  end if;

  -- Import staging rows point at items with no cascade; unlink them first.
  update discstacked.import_staging s set matched_media_item_id = null
    where s.matched_media_item_id in (select id from discstacked.media_items where user_id = caller);
  update discstacked.import_staging s set matched_physical_product_id = null
    where s.matched_physical_product_id in (select id from discstacked.physical_products where user_id = caller);

  -- Collection (media_copies cascade from both tables)
  delete from discstacked.media_items where user_id = caller;
  delete from discstacked.physical_products where user_id = caller;
  delete from discstacked.profiles where user_id = caller;
  delete from discstacked.user_roles where user_id = caller;

  -- Shared catalog: keep the product details, drop who added them.
  update discstacked.edition_catalog set created_by = null where created_by = caller;

  -- Does any other Belleville app still use this sign-in?
  used_elsewhere :=
       exists (select 1 from bookstacked.reading_items t where t.user_id = caller)
    or exists (select 1 from bookstacked.collections t where t.user_id = caller)
    or exists (select 1 from bookstacked.reading_activity t where t.user_id = caller)
    or exists (select 1 from bookstacked.reading_goals t where t.user_id = caller)
    or exists (select 1 from bookstacked.subscriptions t where t.user_id = caller)
    or exists (select 1 from bookstacked.dashboard_prefs t where t.user_id = caller)
    or exists (select 1 from bookstacked.smart_scopes t where t.user_id = caller)
    or exists (select 1 from bookstacked.streak_state t where t.user_id = caller)
    or exists (select 1 from bookstacked.user_achievements t where t.user_id = caller)
    or exists (select 1 from bookstacked.app_last_open t where t.user_id = caller)
    or exists (select 1 from bookstacked.user_roles t where t.user_id = caller)
    or exists (select 1 from bookstacked.circles t where t.owner_id = caller)
    or exists (select 1 from bookstacked.circle_members t where t.user_id = caller)
    or exists (select 1 from tvtracker.tvtracker_profiles t where t.user_id = caller)
    or exists (select 1 from tvtracker.tvtracker_library t where t.user_id = caller)
    or exists (select 1 from tvtracker.streaming_user_alerts t where t.user_id = caller)
    or exists (select 1 from tvtracker.tvtracker_leaving_alerts t where t.user_id = caller)
    or exists (select 1 from tvtracker.tvtracker_push_subscriptions t where t.user_id = caller)
    or exists (select 1 from tvtracker.tvtracker_episode_alerts t where t.user_id = caller)
    or exists (select 1 from tvtracker.tvtracker_events t where t.user_id = caller)
    or exists (select 1 from tvtracker.tvtracker_recommendation_events t where t.user_id = caller)
    or exists (select 1 from tvtracker.account_nudges t where t.user_id = caller)
    or exists (select 1 from tvtracker.campaign_sends t where t.user_id = caller)
    or exists (select 1 from public.rl_accounts t where t.owner_user_id = caller)
    or exists (select 1 from public.rl_account_members t where t.user_id = caller)
    or exists (select 1 from public.rl_receipts t where t.uploaded_by = caller)
    or exists (select 1 from public.rl_transactions t where t.created_by = caller)
    or exists (select 1 from public.cda_user_roles t where t.user_id = caller)
    or exists (select 1 from public.bbg_admins t where t.user_id = caller)
    or exists (select 1 from public.bbg_orders t where t.user_id = caller);

  if used_elsewhere then
    return 'discstacked_data_deleted';
  end if;

  delete from auth.users where id = caller;
  return 'account_deleted';
end;
$$;

revoke all on function discstacked.delete_my_account() from public, anon;
grant execute on function discstacked.delete_my_account() to authenticated;

-- Check: one row, security_definer = true.
select p.proname as function_name, p.prosecdef as security_definer
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'discstacked' and p.proname = 'delete_my_account';
