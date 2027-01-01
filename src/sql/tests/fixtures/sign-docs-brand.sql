-- the functions a business writes (tests/53_sign_docs.sql)
create table app.fx_signer (id uuid primary key default gen_random_uuid(), kind text not null, name text not null, email text, phone text, business text, desk text not null, at timestamptz not null default now());
create table app.fx_sign_log (n bigint generated always as identity primary key, doc_id uuid, what text not null, staff_id uuid);
alter table app.fx_signer enable row level security;
alter table app.fx_sign_log enable row level security;
revoke all on app.fx_signer, app.fx_sign_log from service_role;
grant select on app.fx_signer, app.fx_sign_log to service_role;
create function app.sign_doc_may(p_desk text, p_role text) returns boolean language sql immutable set search_path = app, pg_temp as $$ select p_role = 'admin' or (p_role in ('sales', 'ops') and p_desk = p_role) $$;
create function app.sign_people(p_role text) returns table (kind text, id uuid, name text, email text, phone text, business text, desk text, at timestamptz) language sql stable security definer set search_path = app, pg_temp as $$
  select f.kind, f.id, f.name, f.email, f.phone, f.business, f.desk, f.at from app.fx_signer f where app.sign_doc_may(f.desk, p_role) $$;
create function app.sign_doc_setting(p_key text) returns integer language sql stable set search_path = app, pg_temp as $$ select case p_key when 'link_days' then 14 when 'daily_emails' then 6 end $$;
create function app.sign_doc_said(p_id uuid, p_number text, p_what text, p_staff uuid) returns void language sql security definer set search_path = app, pg_temp as $$ insert into app.fx_sign_log (doc_id, what, staff_id) values (p_id, p_what, p_staff) $$;
create function app.sign_doc_todo(p_id uuid, p_title text, p_desk text) returns void language sql security definer set search_path = app, pg_temp as $$ insert into app.fx_sign_log (doc_id, what) values (p_id, 'todo ' || p_desk || ': ' || p_title) $$;
