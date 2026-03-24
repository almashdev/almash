-- ============================================================
-- 012_goals_leads.sql
-- Goals tracking + outbound leads (scrape leads)
-- ============================================================

-- Goals table
-- goal_type: leads | closed_won | revenue | emails_sent | custom
-- period:    daily | weekly | monthly | quarterly | yearly | custom
create table if not exists goals (
  id uuid primary key default gen_random_uuid(),
  source text,                        -- null = all brands
  goal_type text not null,
  title text not null,
  target_value numeric(12, 2) not null,
  manual_current numeric(12, 2),      -- used only for goal_type = 'custom'
  period text not null default 'monthly',
  start_date date,                    -- required for period = 'custom'
  end_date date,                      -- required for period = 'custom'
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_goals_source on goals(source);
create index if not exists idx_goals_goal_type on goals(goal_type);

drop trigger if exists goals_updated_at on goals;
create trigger goals_updated_at
  before update on goals
  for each row execute function update_updated_at();

alter table goals enable row level security;
create policy "goals_service_role_all" on goals
  for all using (auth.role() = 'service_role');

-- Outbound / scraped leads table (separate from inbound contacts)
create table if not exists scrape_leads (
  id uuid primary key default gen_random_uuid(),
  source text not null,               -- which brand this lead is for
  name text,
  email text,
  phone text,
  company text,
  website text,
  location text,
  notes text,
  status text not null default 'new', -- new | contacted | responded | qualified | converted | disqualified
  outreach_method text,               -- email | whatsapp | instagram | facebook | call | dm
  last_contacted_at timestamptz,
  converted_contact_id uuid references contacts(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_scrape_leads_source on scrape_leads(source);
create index if not exists idx_scrape_leads_status on scrape_leads(status);

drop trigger if exists scrape_leads_updated_at on scrape_leads;
create trigger scrape_leads_updated_at
  before update on scrape_leads
  for each row execute function update_updated_at();

alter table scrape_leads enable row level security;
create policy "scrape_leads_service_role_all" on scrape_leads
  for all using (auth.role() = 'service_role');
