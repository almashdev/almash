-- ============================================================
-- 014_seed_goals.sql
-- Seed low starter goals for every brand × every metric
-- ============================================================

insert into goals (source, goal_type, title, target_value, period) values
  -- Clean Guys
  ('cleanguys', 'leads',        'Clean Guys — Monthly Leads',        5,   'monthly'),
  ('cleanguys', 'closed_won',   'Clean Guys — Closed Deals',         2,   'monthly'),
  ('cleanguys', 'revenue',      'Clean Guys — Monthly Revenue',      500, 'monthly'),
  ('cleanguys', 'scrape_leads', 'Clean Guys — Scraped Leads',        10,  'monthly'),
  ('cleanguys', 'emails_sent',  'Clean Guys — Emails Sent',          20,  'monthly'),

  -- Almash Auto
  ('almashauto', 'leads',        'Almash Auto — Monthly Leads',      5,   'monthly'),
  ('almashauto', 'closed_won',   'Almash Auto — Closed Deals',       2,   'monthly'),
  ('almashauto', 'revenue',      'Almash Auto — Monthly Revenue',    500, 'monthly'),
  ('almashauto', 'scrape_leads', 'Almash Auto — Scraped Leads',      10,  'monthly'),
  ('almashauto', 'emails_sent',  'Almash Auto — Emails Sent',        20,  'monthly'),

  -- Ad Runners
  ('adrunners', 'leads',        'Ad Runners — Monthly Leads',        5,   'monthly'),
  ('adrunners', 'closed_won',   'Ad Runners — Closed Deals',         2,   'monthly'),
  ('adrunners', 'revenue',      'Ad Runners — Monthly Revenue',      500, 'monthly'),
  ('adrunners', 'scrape_leads', 'Ad Runners — Scraped Leads',        10,  'monthly'),
  ('adrunners', 'emails_sent',  'Ad Runners — Emails Sent',          20,  'monthly'),

  -- BuyBack Program
  ('buybackprogram', 'leads',        'BuyBack — Monthly Leads',      5,   'monthly'),
  ('buybackprogram', 'closed_won',   'BuyBack — Closed Deals',       2,   'monthly'),
  ('buybackprogram', 'revenue',      'BuyBack — Monthly Revenue',    500, 'monthly'),
  ('buybackprogram', 'scrape_leads', 'BuyBack — Scraped Leads',      10,  'monthly'),
  ('buybackprogram', 'emails_sent',  'BuyBack — Emails Sent',        20,  'monthly'),

  -- Zillions
  ('zillions', 'leads',        'Zillions — Monthly Leads',           5,   'monthly'),
  ('zillions', 'closed_won',   'Zillions — Closed Deals',            2,   'monthly'),
  ('zillions', 'revenue',      'Zillions — Monthly Revenue',         500, 'monthly'),
  ('zillions', 'scrape_leads', 'Zillions — Scraped Leads',           10,  'monthly'),
  ('zillions', 'emails_sent',  'Zillions — Emails Sent',             20,  'monthly');
