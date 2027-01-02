-- the function a business writes (tests/85_greeting_partners.sql)
create table app.fx_partner (email text, name text);
alter table app.fx_partner enable row level security;
revoke all on app.fx_partner from public, anon, authenticated, service_role;
grant select on app.fx_partner to service_role;
create function app.greeting_partners() returns table (email text, name text)
language sql stable security definer set search_path = app, pg_temp as $$ select f.email, f.name from app.fx_partner f $$;
