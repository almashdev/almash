-- ============================================================
-- 005_crm_schema.sql
-- Almash CRM — shared backend for all 5 brands
-- Run in Supabase SQL editor AFTER 001-004
-- ============================================================

-- Enums
do $$ begin
  create type lead_status as enum (
    'new',
    'quoted',
    'follow_up_1',
    'follow_up_2',
    'follow_up_3',
    'closed_won',
    'closed_lost'
  );
exception when duplicate_object then null;
end $$;

do $$ begin
  create type brand_source as enum (
    'cleanguys',
    'almashauto',
    'adrunners',
    'buybackprogram',
    'zillions'
  );
exception when duplicate_object then null;
end $$;

-- Contacts
create table if not exists contacts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  source brand_source not null,
  status lead_status default 'new',
  name text,
  email text not null,
  phone text,
  inquiry text,
  form_data jsonb,
  quote_sent_at timestamptz,
  last_followup_at timestamptz,
  last_marketing_at timestamptz,
  cross_brand_index integer default 0,
  last_cross_brand_at timestamptz,
  notes text
);

-- Email log
create table if not exists email_log (
  id uuid primary key default gen_random_uuid(),
  sent_at timestamptz default now(),
  contact_id uuid references contacts(id),
  email_type text not null,
  subject text,
  to_email text not null,
  from_email text not null,
  resend_id text,
  success boolean default true,
  error text
);

-- Indexes
create index if not exists idx_contacts_source on contacts(source);
create index if not exists idx_contacts_status on contacts(status);
create index if not exists idx_contacts_email on contacts(email);
create index if not exists idx_contacts_created on contacts(created_at);
create index if not exists idx_contacts_followup on contacts(last_followup_at);
create index if not exists idx_contacts_marketing on contacts(last_marketing_at);
create index if not exists idx_contacts_crossbrand on contacts(last_cross_brand_at);
create index if not exists idx_email_log_contact on email_log(contact_id);

-- Auto-update updated_at trigger
create or replace function update_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists contacts_updated_at on contacts;
create trigger contacts_updated_at
  before update on contacts
  for each row execute function update_updated_at();

-- RLS for CRM tables
alter table contacts enable row level security;
alter table email_log enable row level security;

-- contacts: service role only (all writes come from API routes / edge functions)
-- No direct public access; reads only via service role
create policy "contacts_service_role_all" on contacts
  for all using (auth.role() = 'service_role');

create policy "email_log_service_role_all" on email_log
  for all using (auth.role() = 'service_role');
