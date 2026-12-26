-- the function a business writes (tests/54_text_stop.sql)
create table app.fx_stop (email text primary key, phone text);
alter table app.fx_stop enable row level security;
revoke all on app.fx_stop from public, anon, authenticated, service_role;
grant select on app.fx_stop to service_role;
create function app.text_stop_phones(p_email text) returns setof text
language sql stable security definer set search_path = app, pg_temp as $$ select f.phone from app.fx_stop f where f.email = lower(btrim(p_email)) $$;
