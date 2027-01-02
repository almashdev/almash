-- A brand's answer: what it sells by kind.
create table app.fx_kind (code text primary key, label text not null, n integer not null);
alter table app.fx_kind enable row level security;
create function app.kinds() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('code', code, 'label', label, 'open', n > 0, 'from_cents', 1000, 'href', '/' || code) order by code), '[]') from app.fx_kind $$;
grant select on app.fx_kind to service_role;
