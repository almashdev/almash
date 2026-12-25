-- the three functions a business writes (tests/50_holiday_greetings.sql)
create table app.fx_greet (email text primary key, name text, points integer not null default 0, profile boolean not null default true);
create table app.fx_greet_code (code text primary key, bps integer, max_cents bigint, until_at timestamptz);
create table app.fx_greet_key (key text primary key);
alter table app.fx_greet enable row level security;
alter table app.fx_greet_code enable row level security;
alter table app.fx_greet_key enable row level security;
revoke all on app.fx_greet, app.fx_greet_code, app.fx_greet_key from service_role;
grant select on app.fx_greet, app.fx_greet_code, app.fx_greet_key to service_role;
create function app.greeting_people() returns table (email text, name text)
language sql stable security definer set search_path = app, pg_temp as $$ select g.email, g.name from app.fx_greet g $$;
create function app.greeting_code(p_code text, p_name text, p_bps integer, p_max_cents bigint, p_from timestamptz, p_until timestamptz) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  insert into app.fx_greet_code values (p_code, p_bps, p_max_cents, p_until) on conflict do nothing;
  return found;
end $$;
create function app.greeting_points(p_email text, p_points integer, p_key text, p_note text) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if not exists (select 1 from app.fx_greet where lower(email) = p_email and profile) then return 0; end if;
  insert into app.fx_greet_key values (p_key) on conflict do nothing;
  if not found then return 0; end if;
  update app.fx_greet set points = points + p_points where lower(email) = p_email;
  return p_points;
end $$;
