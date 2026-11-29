-- Test helpers. Loaded once, after the migrations, by scripts/test-db.sh. Not a migration.
-- Assertions record a row in test.results and never abort the run, so one run reports everything (the shared pattern).

create schema if not exists test;

create table test.results (
  id      bigint generated always as identity primary key,
  suite   text not null,
  name    text not null,
  passed  boolean not null,
  detail  text
);

-- The one function that writes results; it runs as its owner so assertions made while acting
-- as a restricted role can still record their outcome.
create or replace function test.record(p_name text, p_passed boolean, p_detail text default null) returns void
language plpgsql security definer set search_path = test, pg_catalog as $$
begin
  insert into test.results (suite, name, passed, detail)
  values (coalesce(nullif(current_setting('test.suite', true), ''), 'unnamed'), p_name, coalesce(p_passed, false), p_detail);
  if not coalesce(p_passed, false) then
    raise warning 'FAIL  %  %', p_name, coalesce(p_detail, '');
  end if;
end $$;

create or replace function test.suite(p_name text) returns void
language sql as $$ select set_config('test.suite', p_name, false); $$;

create or replace function test.ok(p_name text, p_condition boolean, p_detail text default null) returns void
language sql as $$ select test.record(p_name, p_condition, p_detail) $$;

-- Compare as text, so money in cents, dates and enums all read the same way.
create or replace function test.eq(p_name text, p_got anycompatible, p_want anycompatible) returns void
language sql as $$
  select test.record(p_name, p_got is not distinct from p_want,
                     case when p_got is distinct from p_want then format('got %s, want %s', p_got::text, p_want::text) end)
$$;

-- Dollars as written in the specifications: test.money('1,922.25') = 192225 cents.
create or replace function test.money(p_dollars text) returns bigint
language sql immutable as $$ select round(replace(replace(p_dollars, ',', ''), '$', '')::numeric * 100)::bigint $$;

-- The statement must fail, with a message containing p_like. Runs with the caller's rights,
-- so it also proves what a restricted role cannot do.
create or replace function test.throws(p_name text, p_sql text, p_like text default null) returns void
language plpgsql as $$
declare
  v_msg text;
begin
  begin
    execute p_sql;
  exception when others then
    get stacked diagnostics v_msg = message_text;
    perform test.record(p_name, p_like is null or v_msg ilike '%' || p_like || '%',
                        case when p_like is not null and v_msg not ilike '%' || p_like || '%'
                             then format('failed with "%s", wanted "%s"', v_msg, p_like) end);
    return;
  end;
  perform test.record(p_name, false, 'statement succeeded but should have failed');
end $$;

-- The statement must succeed.
create or replace function test.lives(p_name text, p_sql text) returns void
language plpgsql as $$
declare
  v_msg text;
begin
  begin
    execute p_sql;
  exception when others then
    get stacked diagnostics v_msg = message_text;
    perform test.record(p_name, false, 'failed with "' || v_msg || '"');
    return;
  end;
  perform test.record(p_name, true);
end $$;

-- Rows a write statement touched (an UPDATE that row-level security hides affects 0 rows).
create or replace function test.affected(p_sql text) returns bigint
language plpgsql as $$
declare
  n bigint;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return n;
end $$;

-- Rows a query returns to the caller; -1 when the caller has no privilege at all.
create or replace function test.visible(p_sql text) returns bigint
language plpgsql as $$
declare
  n bigint;
begin
  execute 'select count(*) from (' || p_sql || ') q' into n;
  return n;
exception when insufficient_privilege then
  return -1;
end $$;

-- ------------------------------------------------------------------ fixtures (made-up names, example.test addresses)
create or replace function test.id(p_label text) returns uuid
language sql immutable as $$ select md5('almash-hub-test:' || p_label)::uuid $$;

-- A business with an admin role, a finance role and a support role, and a hub_to_biz key so the sync plans it.
create or replace function test.mk_business(p_slug text, p_status text default 'live') returns text
language plpgsql as $$
begin
  insert into hub.business (slug, name, internal_url, public_url, sso_redirect, status)
  values (p_slug, initcap(p_slug), 'http://' || p_slug || '-web:3000', 'https://' || p_slug || '.example.test',
          'https://' || p_slug || '.example.test/staff/sso/callback', p_status);
  perform app.sync_meta(p_slug, jsonb_build_object('roles', jsonb_build_array(
    jsonb_build_object('role', 'admin', 'label', 'Admin', 'is_admin', true),
    jsonb_build_object('role', 'finance', 'label', 'Finance', 'functions', jsonb_build_array('refunds')),
    jsonb_build_object('role', 'support', 'label', 'Support'))));
  insert into hub.service_key (key_id, business, direction, secret_enc) values ('hub-to-' || p_slug || '-t', p_slug, 'hub_to_biz', '\x00'::bytea);
  return p_slug;
end $$;

create or replace function test.mk_staff(p_label text, p_owner boolean default false, p_enrolled boolean default true) returns uuid
language plpgsql as $$
declare v uuid := test.id('staff:' || p_label);
begin
  -- one owner at a time (staff_one_owner): a suite's owner takes over from the last suite's
  if p_owner then update hub.staff set is_owner = false where is_owner; end if;
  insert into hub.staff (id, email, name, password_hash, status, is_owner, totp_secret_enc, totp_confirmed_at)
  values (v, p_label || '@example.test', initcap(replace(p_label, '_', ' ')), 'scrypt$test', case when p_enrolled then 'active' else 'invited' end, p_owner,
          case when p_enrolled then '\x01'::bytea end, case when p_enrolled then now() end);
  return v;
end $$;

create or replace function test.grant(p_staff uuid, p_business text, p_role text) returns void
language sql as $$
  insert into hub.membership (staff_id, business, role) values (p_staff, p_business, p_role)
  on conflict (staff_id, business) do update set role = excluded.role, status = 'active', version = hub.membership.version + 1;
$$;

-- A signed-in session with the second factor passed (aal2) unless asked otherwise.
create or replace function test.mk_session(p_staff uuid, p_aal text default 'aal2') returns uuid
language sql as $$
  insert into hub.session (staff_id, aal, second_factor_at, expires_at) values (p_staff, p_aal, case when p_aal = 'aal2' then now() end, now() + interval '12 hours')
  returning id;
$$;

grant usage on schema test to hub_app;
grant execute on all functions in schema test to hub_app;
grant select on test.results to hub_app;
