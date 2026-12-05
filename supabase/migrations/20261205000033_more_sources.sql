-- More sources (2026-12-05): Jordan, Hebrew (translated automatically, like every non-Arabic source),
-- sports and general Israeli news in English. Already present and left as they are: Walla breaking
-- (walla-flash), Maariv breaking (maariv-flash), BBC Technology (bbc-tech), aitnews (disabled: its
-- server answers 403 to our fetcher since 31 Oct).
-- Pictures stay off (allow_images = false) until each publisher's terms are checked, as for the other sources.
insert into public.news_sources
  (slug, name_ar, name_en, homepage, feed_url, language, country, kind, reliability, default_category, topical,
   tz_offset_minutes, poll_interval_minutes, min_interval_minutes, max_items, national, publisher)
values
  ('sarahanews',      'صراحة نيوز',                'Saraha News',          'https://www.sarahanews.net',  'https://www.sarahanews.net/feed/',                          'ar','JO','media',3,'jordan',  false,180, 5,3,30,true, 'sarahanews'),
  ('walla-military',  'والا — عسكري',             'Walla! Military',      'https://www.walla.co.il',     'https://www.walla.co.il/rss/feed/news/military',            'he','IL','media',3,'security',true, 120, 5,3,20,false,'walla'),
  ('maariv-news',     'معاريف — أخبار',           'Maariv News',          'https://www.maariv.co.il',    'https://www.maariv.co.il/rss/rsschadashot',                 'he','IL','media',3, null,     false,120, 5,3,20,false,'maariv'),
  ('timesofisrael',   'تايمز أوف إسرائيل',         'The Times of Israel',  'https://www.timesofisrael.com','https://www.timesofisrael.com/feed/',                      'en','IL','media',3,'world',   false,  0, 5,3,30,false,'timesofisrael'),
  ('kooora',          'كووورة',                    'Kooora',               'https://www.kooora.com',      'https://feeds.footballco.com/kooora/feed/6p5bsxot7te8yick', 'ar',null,'media',3,'sports',  true,   0,10,5,30,false,'kooora'),
  ('youm7-sports',    'اليوم السابع — رياضة',     'Youm7 Sports',         'https://www.youm7.com',       'https://www.youm7.com/rss/SectionRss?SectionID=298',        'ar','EG','media',3,'sports',  true, 120,10,5,30,false,'youm7'),
  ('lesiteinfo-sport','لوسيت أنفو — رياضة',        'LeSiteInfo Sport',     'https://sport.lesiteinfo.com','https://sport.lesiteinfo.com/feed',                         'ar','MA','media',3,'sports',  true,   0,10,5,30,false,'lesiteinfo'),
  ('skysports-football','سكاي سبورتس — كرة القدم','Sky Sports Football',  'https://www.skysports.com',   'https://www.skysports.com/rss/11095',                       'en','GB','media',4,'sports',  true,   0,10,5,30,false,'skysports'),
  ('bbc-sport-football','بي بي سي — كرة القدم',    'BBC Sport Football',   'https://www.bbc.co.uk/sport', 'https://feeds.bbci.co.uk/sport/football/rss.xml',           'en','GB','media',5,'sports',  true,   0,10,5,30,false,'bbc')
on conflict do nothing;

-- one newsroom = one independent source when counting how widely a story is covered
update public.news_sources set publisher = 'walla'  where slug = 'walla-flash'  and publisher is null;
update public.news_sources set publisher = 'maariv' where slug = 'maariv-flash' and publisher is null;

-- checked after the first run (2026-12-05): these two cannot be fetched politely
update public.news_sources set enabled = false, notes = 'Disabled 2026-12-05: robots.txt disallows fetching this feed' where slug = 'timesofisrael';
update public.news_sources set enabled = false, notes = 'Disabled 2026-12-05: the site redirects the server endlessly (bot check); RSS also malformed' where slug = 'youm7-sports';
