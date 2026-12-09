create or replace function discstacked.get_shared_profile(p_token text)
 returns table(user_id uuid, display_name text, avatar_url text, share_token text, shared_tabs text[])
 language sql stable security definer set search_path to 'discstacked', 'pg_temp'
as $function$
  select p.user_id, p.display_name, p.avatar_url, p.share_token, p.shared_tabs
  from discstacked.profiles p where p.share_token = p_token limit 1;
$function$;
create or replace function discstacked.get_shared_media_items(p_token text, p_media_type text default null)
 returns setof discstacked.media_items
 language sql stable security definer set search_path to 'discstacked', 'pg_temp'
as $function$
  select mi.* from discstacked.media_items mi
  join discstacked.profiles p on p.user_id = mi.user_id
  where p.share_token = p_token and mi.media_type = any(p.shared_tabs)
    and (p_media_type is null or mi.media_type = p_media_type)
  order by mi.title;
$function$;
