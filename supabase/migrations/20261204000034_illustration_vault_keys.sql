-- Migration 34: provider keys may be stored in Supabase Vault (names unsplash_access_key / pexels_api_key).
-- Values are added outside migrations: select vault.create_secret('<key>', 'unsplash_access_key');
create or replace function public.news_illustration_keys() returns jsonb
language sql security definer set search_path = '' as $$
  select jsonb_build_object(
    'unsplash', (select decrypted_secret from vault.decrypted_secrets where name = 'unsplash_access_key' limit 1),
    'pexels',   (select decrypted_secret from vault.decrypted_secrets where name = 'pexels_api_key' limit 1));
$$;
revoke all on function public.news_illustration_keys() from public, anon, authenticated;
grant execute on function public.news_illustration_keys() to service_role;
