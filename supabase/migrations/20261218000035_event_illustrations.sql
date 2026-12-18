-- Illustration topics by what happened, not only where (assets/js/illus.js EVENT_TOPICS).
-- A quake in Russia was illustrated with Moscow's skyline; it now gets a calm, non-graphic picture of the
-- event type. Pages fall back to the country/section picture until news-illustrations has filled a topic
-- (new topics have refreshed_at = null, so the next scheduled refresh fetches them first).
insert into public.news_illustration_topics (topic, query) values
  ('ev:earthquake', 'earthquake cracked road'),
  ('ev:volcano',    'volcano eruption'),
  ('ev:flood',      'flooded street'),
  ('ev:wildfire',   'wildfire forest smoke'),
  ('ev:snow',       'snowstorm city street'),
  ('ev:storm',      'storm clouds sea'),
  ('ev:mine',       'coal mine'),
  ('ev:plane',      'airplane runway')
on conflict (topic) do nothing;
