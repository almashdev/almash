-- the hooks a business writes over its own tables, here over a small table of shops
create table app.fx_printer (id uuid primary key default gen_random_uuid(), name text not null, email text);
create function app.sourcing_may(p_role text) returns boolean language sql immutable set search_path = app, pg_temp as $$ select p_role in ('admin', 'ops') $$;
create function app.sourcing_known() returns table (kind text, ref uuid, name text, contact_name text, contact_email text, contact_phone text) language sql stable set search_path = app, pg_temp as $$
  select 'printer', p.id, p.name, null::text, p.email, null::text from app.fx_printer p $$;
create function app.sourcing_about(p_kind text, p_ref uuid) returns jsonb language sql stable set search_path = app, pg_temp as $$
  select jsonb_build_object('label', 'Shop ' || p.name, 'href', '/staff/shops/' || p.id) from app.fx_printer p where p_kind = 'shop' and p.id = p_ref $$;
create table app.fx_sourcing_said (what text, id uuid, staff uuid);
create function app.sourcing_said(p_what text, p_id uuid, p_staff uuid) returns void language sql set search_path = app, pg_temp as $$ insert into app.fx_sourcing_said values (p_what, p_id, p_staff) $$;
alter table app.fx_printer enable row level security; alter table app.fx_sourcing_said enable row level security;
grant select, insert, update, delete on app.fx_printer, app.fx_sourcing_said to service_role;
