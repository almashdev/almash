-- ============================================================
-- 007_zillions_rls_policies.sql
-- Row Level Security — full Zillions platform policies.
-- Replaces the basic policies from 002_zillions_rls.sql.
-- Drop-then-recreate so re-running is safe.
-- ============================================================

-- ─── ENABLE RLS ON ALL TABLES ───────────────────────────────

alter table tenants                  enable row level security;
alter table tenant_pricing           enable row level security;
alter table products                 enable row level security;
alter table product_print_areas      enable row level security;
alter table customer_profiles        enable row level security;
alter table orders                   enable row level security;
alter table order_items              enable row level security;
alter table design_uploads           enable row level security;
alter table quotes                   enable row level security;
alter table decorator_applications   enable row level security;
alter table order_routing            enable row level security;
alter table chat_sessions            enable row level security;

-- ─── DROP STALE POLICIES FROM 002_zillions_rls.sql ──────────

drop policy if exists "tenant_owner_access"      on tenants;
drop policy if exists "products_public_read"     on products;
drop policy if exists "uploads_owner_access"     on design_uploads;
drop policy if exists "renders_owner_access"     on canvas_renders;
drop policy if exists "orders_owner_access"      on orders;
drop policy if exists "print_areas_public_read"  on print_areas;

-- ─── TENANTS ────────────────────────────────────────────────

drop policy if exists "Public can read active tenants"      on tenants;
drop policy if exists "Tenant owners can update own tenant" on tenants;

create policy "Public can read active tenants"
  on tenants for select using (is_active = true);

create policy "Tenant owners can update own tenant"
  on tenants for update using (auth.uid() = owner_user_id);

-- ─── TENANT PRICING ─────────────────────────────────────────

drop policy if exists "Public can read tenant pricing"            on tenant_pricing;
drop policy if exists "Tenant owners can manage their pricing"    on tenant_pricing;

create policy "Public can read tenant pricing"
  on tenant_pricing for select using (true);

create policy "Tenant owners can manage their pricing"
  on tenant_pricing for all using (
    exists (
      select 1 from tenants
      where tenants.id = tenant_pricing.tenant_id
        and tenants.owner_user_id = auth.uid()
    )
  );

-- ─── PRODUCTS ───────────────────────────────────────────────

drop policy if exists "Public can read active products" on products;

create policy "Public can read active products"
  on products for select using (is_active = true);

-- ─── PRODUCT PRINT AREAS ────────────────────────────────────

drop policy if exists "Public can read print areas" on product_print_areas;

create policy "Public can read print areas"
  on product_print_areas for select using (true);

-- ─── CUSTOMER PROFILES ──────────────────────────────────────

drop policy if exists "Customers can manage own profile"                   on customer_profiles;
drop policy if exists "Tenant owners can read their customer profiles"     on customer_profiles;

create policy "Customers can manage own profile"
  on customer_profiles for all using (auth.uid() = user_id);

create policy "Tenant owners can read their customer profiles"
  on customer_profiles for select using (
    exists (
      select 1 from tenants
      where tenants.id = customer_profiles.tenant_id
        and tenants.owner_user_id = auth.uid()
    )
  );

-- ─── ORDERS ─────────────────────────────────────────────────

drop policy if exists "Customers can read own orders"            on orders;
drop policy if exists "Tenant owners can read their orders"      on orders;
drop policy if exists "Tenant owners can update their order status" on orders;

create policy "Customers can read own orders"
  on orders for select using (
    customer_id in (select id from customer_profiles where user_id = auth.uid())
  );

create policy "Tenant owners can read their orders"
  on orders for select using (
    exists (
      select 1 from tenants
      where tenants.id = orders.tenant_id
        and tenants.owner_user_id = auth.uid()
    )
  );

create policy "Tenant owners can update their order status"
  on orders for update using (
    exists (
      select 1 from tenants
      where tenants.id = orders.tenant_id
        and tenants.owner_user_id = auth.uid()
    )
  );

-- ─── ORDER ITEMS ────────────────────────────────────────────

drop policy if exists "Order items readable by order owner" on order_items;

create policy "Order items readable by order owner"
  on order_items for select using (
    exists (
      select 1 from orders
      where orders.id = order_items.order_id and (
        orders.customer_id in (select id from customer_profiles where user_id = auth.uid())
        or exists (
          select 1 from tenants
          where tenants.id = orders.tenant_id
            and tenants.owner_user_id = auth.uid()
        )
      )
    )
  );

-- ─── QUOTES ─────────────────────────────────────────────────

drop policy if exists "Anyone can submit a quote"           on quotes;
drop policy if exists "Tenant owners can manage their quotes" on quotes;

create policy "Anyone can submit a quote"
  on quotes for insert with check (true);

create policy "Tenant owners can manage their quotes"
  on quotes for all using (
    exists (
      select 1 from tenants
      where tenants.id = quotes.tenant_id
        and tenants.owner_user_id = auth.uid()
    )
  );

-- ─── DECORATOR APPLICATIONS ─────────────────────────────────

drop policy if exists "Anyone can submit a decorator application" on decorator_applications;

create policy "Anyone can submit a decorator application"
  on decorator_applications for insert with check (true);

-- ─── ORDER ROUTING ──────────────────────────────────────────

drop policy if exists "Tenant owners can see routing for their tenants" on order_routing;

create policy "Tenant owners can see routing for their tenants"
  on order_routing for select using (
    exists (
      select 1 from tenants
      where (tenants.id = order_routing.from_tenant_id or tenants.id = order_routing.to_tenant_id)
        and tenants.owner_user_id = auth.uid()
    )
  );
