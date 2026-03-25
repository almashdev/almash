-- ============================================================
-- 002_zillions_rls.sql
-- Row Level Security for Zillions tables
-- Run AFTER 001_zillions_schema.sql
-- ============================================================

alter table tenants enable row level security;
alter table products enable row level security;
alter table design_uploads enable row level security;
alter table canvas_renders enable row level security;
alter table orders enable row level security;
alter table print_areas enable row level security;

-- Tenants: owner can read/write their own
create policy "tenant_owner_access" on tenants
  for all using (owner_user_id = auth.uid());

-- Products: public read, service role write (insert/update/delete via service role only)
create policy "products_public_read" on products
  for select using (true);

-- Design uploads: user owns their uploads
create policy "uploads_owner_access" on design_uploads
  for all using (user_id = auth.uid());

-- Canvas renders: user owns renders tied to their designs
create policy "renders_owner_access" on canvas_renders
  for all using (
    exists (
      select 1 from design_uploads d
      where d.id = canvas_renders.design_id
        and d.user_id = auth.uid()
    )
  );

-- Orders: user owns their orders
create policy "orders_owner_access" on orders
  for all using (user_id = auth.uid());

-- Print areas: public read
create policy "print_areas_public_read" on print_areas
  for select using (true);
