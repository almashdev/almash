-- ============================================================
-- 013_calendar_financial.sql
-- Calendar events + financial records
-- ============================================================

-- Calendar events
-- event_type: meeting | booking | inquiry | fulfillment_deadline | reminder | other
create table if not exists calendar_events (
  id uuid primary key default gen_random_uuid(),
  source text,                        -- null = all brands / cross-brand
  title text not null,
  description text,
  event_type text not null default 'meeting',
  start_at timestamptz not null,
  end_at timestamptz,
  all_day boolean not null default false,
  contact_id uuid references contacts(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_calendar_events_source on calendar_events(source);
create index if not exists idx_calendar_events_start on calendar_events(start_at);

drop trigger if exists calendar_events_updated_at on calendar_events;
create trigger calendar_events_updated_at
  before update on calendar_events
  for each row execute function update_updated_at();

alter table calendar_events enable row level security;
create policy "calendar_events_service_role_all" on calendar_events
  for all using (auth.role() = 'service_role');

-- Financial records
-- record_type: income | expense | subscription
create table if not exists financial_records (
  id uuid primary key default gen_random_uuid(),
  source text,                        -- null = general / cross-brand
  record_type text not null default 'expense',
  category text,
  description text not null,
  amount numeric(12, 2) not null,
  currency text not null default 'CAD',
  date date not null,
  reference text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_financial_records_source on financial_records(source);
create index if not exists idx_financial_records_date on financial_records(date desc);
create index if not exists idx_financial_records_type on financial_records(record_type);

drop trigger if exists financial_records_updated_at on financial_records;
create trigger financial_records_updated_at
  before update on financial_records
  for each row execute function update_updated_at();

alter table financial_records enable row level security;
create policy "financial_records_service_role_all" on financial_records
  for all using (auth.role() = 'service_role');
