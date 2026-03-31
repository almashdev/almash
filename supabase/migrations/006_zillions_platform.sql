-- ============================================================
-- 006_zillions_platform.sql
-- Zillions Platform — Full Schema Migration
-- Safe to run on existing DB: uses IF NOT EXISTS, DO $$ for enums,
-- ALTER TABLE ... ADD COLUMN IF NOT EXISTS.
-- Do NOT drop or modify existing tables — only adds.
-- ============================================================

-- ─── EXTENSIONS ─────────────────────────────────────────────

create extension if not exists "uuid-ossp";
create extension if not exists "pg_trgm";

-- ─── ENUMS ──────────────────────────────────────────────────
-- Use DO $$ blocks so re-running is safe on any Postgres version.

do $$ begin
  create type tenant_plan as enum ('free', 'paid');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type order_status as enum (
    'pending', 'confirmed', 'in_production', 'shipped',
    'delivered', 'cancelled', 'refunded'
  );
exception when duplicate_object then null;
end $$;

do $$ begin
  create type print_method as enum (
    'screen_print', 'embroidery', 'dtf', 'dtg'
  );
exception when duplicate_object then null;
end $$;

do $$ begin
  create type speed_tier as enum ('economy', 'standard', 'rush');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type print_location as enum (
    'front', 'back', 'left_chest', 'right_chest',
    'left_sleeve', 'right_sleeve', 'hood', 'under_brim'
  );
exception when duplicate_object then null;
end $$;

do $$ begin
  create type product_type as enum (
    't-shirt', 'hoodie', 'crewneck',
    'hat-snapback', 'hat-fitted', 'hat-dad',
    'tote-bag', 'long-sleeve', 'polo', 'jacket', 'promo'
  );
exception when duplicate_object then null;
end $$;

do $$ begin
  create type decorator_application_status as enum ('pending', 'approved', 'rejected');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type order_routing_status as enum ('pending', 'accepted', 'rejected');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type quote_status as enum ('new', 'viewed', 'responded', 'converted');
exception when duplicate_object then null;
end $$;

-- ─── PATCH TENANTS ──────────────────────────────────────────

alter table tenants
  add column if not exists custom_domain       text unique,
  add column if not exists logo_url            text,
  add column if not exists brand_colors        jsonb not null default '{"primary":"#cc0000","secondary":"#0a0a0a"}',
  add column if not exists plan                tenant_plan not null default 'free',
  add column if not exists stripe_account_id   text,
  add column if not exists stripe_customer_id  text,
  add column if not exists stripe_subscription_id text,
  add column if not exists platform_fee_pct    numeric(4,2) not null default 5.00,
  add column if not exists is_active           boolean not null default true,
  add column if not exists contact_email       text not null default '',
  add column if not exists contact_phone       text,
  add column if not exists updated_at          timestamptz not null default now();

-- ─── SEED ZILLIONS TENANT ───────────────────────────────────

insert into tenants (slug, name, logo_url, brand_colors, plan, platform_fee_pct, is_active, contact_email, contact_phone)
values (
  'zillions', 'Zillions', null,
  '{"primary":"#cc0000","secondary":"#0a0a0a"}',
  'paid', 0.00, true, 'info@zillions.ca', '+16475753377'
)
on conflict (slug) do update set
  plan             = 'paid',
  is_active        = true,
  platform_fee_pct = 0.00,
  contact_email    = 'info@zillions.ca',
  contact_phone    = '+16475753377',
  brand_colors     = '{"primary":"#cc0000","secondary":"#0a0a0a"}';

-- ─── TENANT PRICING ─────────────────────────────────────────

create table if not exists tenant_pricing (
  id            uuid primary key default uuid_generate_v4(),
  tenant_id     uuid not null references tenants(id) on delete cascade,
  method        print_method not null,
  qty_tier_min  integer not null,
  qty_tier_max  integer,
  color_count   integer,
  stitch_count  integer,
  price_per_piece numeric(8,2) not null,
  setup_fee     numeric(8,2) not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (tenant_id, method, qty_tier_min, color_count, stitch_count)
);

-- ─── PATCH PRODUCTS ─────────────────────────────────────────

alter table products
  add column if not exists sanmar_style      text unique,
  add column if not exists description       text not null default '',
  add column if not exists product_type      product_type,
  add column if not exists brand             text not null default 'SanMar',
  add column if not exists available_methods print_method[] not null default '{screen_print,embroidery,dtf,dtg}',
  add column if not exists variants          jsonb not null default '[]',
  add column if not exists base_price        numeric(8,2),
  add column if not exists is_active         boolean not null default true,
  add column if not exists synced_at         timestamptz,
  add column if not exists updated_at        timestamptz not null default now();

create index if not exists products_name_trgm on products using gin (name gin_trgm_ops);

-- ─── PRODUCT PRINT AREAS ────────────────────────────────────

create table if not exists product_print_areas (
  id                  uuid primary key default uuid_generate_v4(),
  product_type        product_type not null,
  location            print_location not null,
  label               text not null,
  max_width_inches    numeric(5,2) not null,
  max_height_inches   numeric(5,2) not null,
  canvas_x_pct        numeric(5,2) not null,
  canvas_y_pct        numeric(5,2) not null,
  canvas_width_pct    numeric(5,2) not null,
  canvas_height_pct   numeric(5,2) not null,
  available_methods   print_method[] not null,
  created_at          timestamptz not null default now(),
  unique (product_type, location)
);

-- ─── CUSTOMER PROFILES ──────────────────────────────────────

create table if not exists customer_profiles (
  id          uuid primary key default uuid_generate_v4(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  tenant_id   uuid not null references tenants(id) on delete cascade,
  name        text not null,
  email       text not null,
  phone       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, tenant_id)
);

-- ─── PATCH ORDERS ───────────────────────────────────────────

alter table orders
  add column if not exists tenant_id                  uuid references tenants(id),
  add column if not exists customer_id                uuid references customer_profiles(id),
  add column if not exists customer_email             text,
  add column if not exists customer_name              text,
  add column if not exists customer_phone             text,
  add column if not exists shipping_address           jsonb,
  add column if not exists stripe_payment_intent_id   text unique,
  add column if not exists status                     order_status not null default 'pending',
  add column if not exists subtotal_cad               numeric(10,2),
  add column if not exists setup_fees_cad             numeric(10,2) not null default 0,
  add column if not exists shipping_cad               numeric(10,2) not null default 0,
  add column if not exists total_cad                  numeric(10,2),
  add column if not exists speed_tier                 speed_tier not null default 'standard',
  add column if not exists expected_delivery_date      date,
  add column if not exists notes                      text,
  add column if not exists updated_at                 timestamptz not null default now();

-- ─── ORDER ITEMS ────────────────────────────────────────────

create table if not exists order_items (
  id                          uuid primary key default uuid_generate_v4(),
  order_id                    uuid not null references orders(id) on delete cascade,
  product_id                  uuid not null references products(id),
  sanmar_style                text,
  product_name                text not null,
  color                       text not null,
  size                        text not null,
  quantity                    integer not null check (quantity > 0),
  print_method                print_method not null,
  locations                   print_location[] not null,
  specs                       jsonb not null default '{}',
  garment_unit_price          numeric(8,2) not null,
  decoration_price_per_piece  numeric(8,2) not null,
  setup_fees                  numeric(8,2) not null default 0,
  unit_price                  numeric(8,2) not null,
  line_total                  numeric(10,2) not null,
  design_file_url             text,
  canvas_render_url           text,
  created_at                  timestamptz not null default now()
);

-- ─── PATCH DESIGN UPLOADS ───────────────────────────────────

alter table design_uploads
  add column if not exists customer_session_id  text,
  add column if not exists file_url             text,
  add column if not exists file_type            text,
  add column if not exists original_filename    text,
  add column if not exists file_size_bytes      bigint;

-- NOTE: design_uploads.tenant_id already exists from 001_zillions_schema.sql
-- so we skip that column here.

-- ─── QUOTES ─────────────────────────────────────────────────

create table if not exists quotes (
  id              uuid primary key default uuid_generate_v4(),
  tenant_id       uuid not null references tenants(id),
  name            text not null,
  email           text not null,
  phone           text,
  product_type    text not null,
  quantity        integer not null,
  method          print_method not null,
  locations       print_location[] not null,
  color_count     integer,
  stitch_count    integer,
  print_size      text not null,
  speed_tier      speed_tier not null default 'standard',
  notes           text,
  file_url        text,
  estimated_low   numeric(10,2),
  estimated_high  numeric(10,2),
  status          quote_status not null default 'new',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- ─── DECORATOR APPLICATIONS ─────────────────────────────────

create table if not exists decorator_applications (
  id                  uuid primary key default uuid_generate_v4(),
  business_name       text not null,
  email               text not null,
  phone               text,
  decoration_types    print_method[] not null,
  equipment           text not null,
  location            text not null,
  monthly_capacity    integer,
  status              decorator_application_status not null default 'pending',
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- ─── ORDER ROUTING ──────────────────────────────────────────

create table if not exists order_routing (
  id              uuid primary key default uuid_generate_v4(),
  order_id        uuid not null references orders(id),
  from_tenant_id  uuid not null references tenants(id),
  to_tenant_id    uuid not null references tenants(id),
  status          order_routing_status not null default 'pending',
  note            text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- ─── CHAT SESSIONS ──────────────────────────────────────────

create table if not exists chat_sessions (
  id              uuid primary key default uuid_generate_v4(),
  tenant_id       uuid not null references tenants(id),
  session_token   text not null unique,
  messages        jsonb not null default '[]',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- ─── UPDATED_AT TRIGGERS ────────────────────────────────────

create or replace function update_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

-- Drop and recreate triggers so this migration is re-runnable.
drop trigger if exists tenants_updated_at on tenants;
create trigger tenants_updated_at
  before update on tenants
  for each row execute function update_updated_at();

drop trigger if exists tenant_pricing_updated_at on tenant_pricing;
create trigger tenant_pricing_updated_at
  before update on tenant_pricing
  for each row execute function update_updated_at();

drop trigger if exists products_updated_at on products;
create trigger products_updated_at
  before update on products
  for each row execute function update_updated_at();

drop trigger if exists customer_profiles_updated_at on customer_profiles;
create trigger customer_profiles_updated_at
  before update on customer_profiles
  for each row execute function update_updated_at();

drop trigger if exists orders_updated_at on orders;
create trigger orders_updated_at
  before update on orders
  for each row execute function update_updated_at();

drop trigger if exists quotes_updated_at on quotes;
create trigger quotes_updated_at
  before update on quotes
  for each row execute function update_updated_at();

drop trigger if exists decorator_applications_updated_at on decorator_applications;
create trigger decorator_applications_updated_at
  before update on decorator_applications
  for each row execute function update_updated_at();

drop trigger if exists order_routing_updated_at on order_routing;
create trigger order_routing_updated_at
  before update on order_routing
  for each row execute function update_updated_at();

drop trigger if exists chat_sessions_updated_at on chat_sessions;
create trigger chat_sessions_updated_at
  before update on chat_sessions
  for each row execute function update_updated_at();
