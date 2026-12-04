-- Migration 33 (2026-12-04): Openverse (openly licensed images, no API key) as a third illustration provider.
-- Each Openverse photo keeps its Creative Commons licence; the site credits the creator and links the licence.
alter table public.news_illustrations drop constraint if exists news_illustrations_provider_check;
alter table public.news_illustrations add constraint news_illustrations_provider_check check (provider in ('pexels', 'unsplash', 'openverse'));
alter table public.news_illustrations add column if not exists license text;
alter table public.news_illustrations add column if not exists license_url text check (license_url is null or license_url ~ '^https://');

-- A topic filled only from Openverse is refreshed again as soon as a stock-photo key (Unsplash / Pexels) is added.
alter table public.news_illustration_topics add column if not exists has_stock boolean not null default false;
create or replace function public.news_illustrations_tick() returns bigint
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.news_illustration_topics t
                 where t.refreshed_at is null or t.refreshed_at < now() - interval '7 days' or not t.has_stock)
  then return null; end if;
  return public.news_call_edge_function('news-illustrations');
end $$;
revoke all on function public.news_illustrations_tick() from public, anon, authenticated;
