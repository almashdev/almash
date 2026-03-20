-- ============================================================
-- 001_zillions_schema.sql
-- Core Zillions app tables
-- Run in Supabase SQL editor
-- ============================================================

-- Tenants
create table if not exists tenants (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  slug text unique not null,
  name text not null,
  owner_user_id uuid references auth.users(id)
);

insert into tenants (slug, name) values ('zillions', 'Zillions')
on conflict do nothing;

-- Products (SanMar blanks catalog)
create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  tenant_id uuid references tenants(id),
  name text not null,
  sku text,
  category text,
  base_price numeric,
  sizes jsonb,
  colors jsonb,
  print_areas jsonb,
  active boolean default true
);

-- Design uploads
create table if not exists design_uploads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  tenant_id uuid references tenants(id),
  user_id uuid references auth.users(id),
  file_path text not null,
  file_name text,
  mime_type text,
  size_bytes integer
);

-- Canvas renders
create table if not exists canvas_renders (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  design_id uuid references design_uploads(id),
  product_id uuid references products(id),
  render_path text not null,
  print_area text
);

-- Orders
create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  tenant_id uuid references tenants(id),
  user_id uuid references auth.users(id),
  status text default 'pending',
  items jsonb,
  total numeric,
  notes text
);

-- Print areas seed (canvas coordinates per product type)
create table if not exists print_areas (
  id uuid primary key default gen_random_uuid(),
  product_type text not null,
  area_name text not null,
  x integer,
  y integer,
  width integer,
  height integer
);
