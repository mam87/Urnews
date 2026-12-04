-- Migration 32 (2026-12-04): illustrative pictures for stories without a licensed publisher picture.
-- Free stock photos from Pexels and Unsplash, fetched by the Edge Function `news-illustrations` for a fixed list of
-- topics (one per section + one per frequently covered country). They are shown ONLY as clearly labelled
-- "illustrative picture" with the photographer's credit, never as a photo of the event itself.
-- Keys live in Edge Function secrets (PEXELS_API_KEY, UNSPLASH_ACCESS_KEY); with no key the function does nothing.

create table if not exists public.news_illustrations (
  topic        text not null,                       -- 'cat:economy' | 'cc:JP'
  provider     text not null check (provider in ('pexels', 'unsplash')),
  photo_id     text not null,
  url          text not null check (url ~ '^https://'),        -- ~1200 px wide, landscape
  url_small    text not null check (url_small ~ '^https://'),  -- ~480 px wide for cards and phones
  width        int, height int,
  alt          text,
  avg_color    text,
  credit_name  text not null,
  credit_url   text not null check (credit_url ~ '^https://'),
  page_url     text not null check (page_url ~ '^https://'),
  fetched_at   timestamptz not null default now(),
  primary key (topic, provider, photo_id)
);
create index if not exists news_illustrations_topic on public.news_illustrations (topic);

alter table public.news_illustrations enable row level security;
drop policy if exists "illustrations are public" on public.news_illustrations;
create policy "illustrations are public" on public.news_illustrations for select to anon, authenticated using (true);
grant select on public.news_illustrations to anon, authenticated;
grant all on public.news_illustrations to service_role;

-- Refresh state per topic (the function works through the stalest topics first, within the providers' free rate limits).
create table if not exists public.news_illustration_topics (
  topic        text primary key,
  query        text not null,
  refreshed_at timestamptz,
  last_error   text
);
alter table public.news_illustration_topics enable row level security;
grant all on public.news_illustration_topics to service_role;

insert into public.news_illustration_topics (topic, query) values
  ('cat:world', 'world map globe'), ('cat:politics', 'parliament building'), ('cat:economy', 'stock market trading screen'),
  ('cat:tech', 'technology circuit board'), ('cat:health', 'hospital medical'), ('cat:environment', 'wind turbines renewable energy'),
  ('cat:arab', 'arabic architecture'), ('cat:palestine', 'olive trees landscape'), ('cat:jordan', 'Amman Jordan city'),
  ('cat:sports', 'football stadium'), ('cat:weather', 'storm clouds sky'), ('cat:security', 'police car lights'),
  ('cat:education', 'university classroom'), ('cat:entertainment', 'cinema theater'), ('cat:science', 'science laboratory'),
  ('cat:nature', 'wildlife animals nature'), ('cat:opinion', 'newspaper reading'),
  ('cc:US', 'Washington DC Capitol'), ('cc:GB', 'London skyline'), ('cc:FR', 'Paris city'), ('cc:DE', 'Berlin city'),
  ('cc:RU', 'Moscow city'), ('cc:UA', 'Kyiv city'), ('cc:CN', 'Beijing city'), ('cc:JP', 'Tokyo city'), ('cc:KR', 'Seoul city'),
  ('cc:IN', 'New Delhi city'), ('cc:PK', 'Islamabad city'), ('cc:IR', 'Tehran city'), ('cc:TR', 'Istanbul city'),
  ('cc:SA', 'Riyadh city skyline'), ('cc:AE', 'Dubai skyline'), ('cc:QA', 'Doha skyline'), ('cc:KW', 'Kuwait City skyline'),
  ('cc:EG', 'Cairo city'), ('cc:IQ', 'Baghdad city'), ('cc:SY', 'Damascus city'), ('cc:LB', 'Beirut city'),
  ('cc:JO', 'Amman Jordan city'), ('cc:PS', 'Jerusalem old city'), ('cc:IL', 'Tel Aviv city'), ('cc:YE', 'Sanaa Yemen'),
  ('cc:MA', 'Morocco city'), ('cc:DZ', 'Algiers city'), ('cc:TN', 'Tunis city'), ('cc:LY', 'Tripoli Libya'), ('cc:SD', 'Khartoum Nile'),
  ('cc:BR', 'Rio de Janeiro city'), ('cc:MX', 'Mexico City'), ('cc:CA', 'Toronto skyline'), ('cc:AU', 'Sydney city'),
  ('cc:ES', 'Madrid city'), ('cc:IT', 'Rome city'), ('cc:VE', 'Caracas Venezuela'), ('cc:ID', 'Jakarta city'), ('cc:NG', 'Lagos Nigeria city'),
  ('cc:ZA', 'Johannesburg city'), ('cc:KP', 'Pyongyang'), ('cc:AF', 'Kabul Afghanistan'), ('cc:PH', 'Manila city')
on conflict (topic) do nothing;

-- Called by pg_cron; invokes the Edge Function only when a topic is due (never refreshed or older than 7 days).
create or replace function public.news_illustrations_tick() returns bigint
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.news_illustration_topics t where t.refreshed_at is null or t.refreshed_at < now() - interval '7 days')
  then return null; end if;
  return public.news_call_edge_function('news-illustrations');
end $$;
revoke all on function public.news_illustrations_tick() from public, anon, authenticated;

select cron.unschedule('news-illustrations') where exists (select 1 from cron.job where jobname = 'news-illustrations');
-- every hour at :41 — each run refreshes at most 15 topics (Unsplash demo limit: 50 requests per hour)
select cron.schedule('news-illustrations', '41 * * * *', $$ select public.news_illustrations_tick(); $$);
