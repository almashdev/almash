-- 0001 foundation: schemas, applied-migrations table, the hash-chained audit log, rate limits, businesses and keys.
-- Spec section 6.2. The audit log and rate limits sit here (not in 0006) because every migration ends with
-- app.attach_audit(), so the audit machinery has to exist from the first file.
-- Runs as hub_owner (`set role hub_owner`); extensions (pgcrypto, citext) are created by postgres from db/extensions.txt.

create schema if not exists hub;
create schema if not exists app;
revoke all on schema hub from public;
revoke all on schema app from public;
-- the server role calls functions in app; it gets no table privileges anywhere (section 6.2)
grant usage on schema app to hub_app;
grant usage on schema hub, app to hub_backup;
alter default privileges revoke execute on functions from public;   -- global: a per-schema rule cannot remove PUBLIC's default
alter default privileges in schema hub revoke all on tables from public;
alter default privileges in schema hub grant select on tables to hub_backup;
alter default privileges in schema hub grant select on sequences to hub_backup;
alter default privileges in schema app grant select on tables to hub_backup;

create table app.schema_migrations (
  number     int primary key,
  name       text not null,
  sha256     text not null,
  applied_at timestamptz not null default now(),
  applied_by text not null default current_user
);

-- ------------------------------------------------------------------------------------------------ audit (10.7)
create table hub.audit_log (
  id bigserial primary key, at timestamptz not null default now(),
  actor_staff uuid, sid uuid, business text,
  action text not null,
  target_kind text, target_id text, ip_hash text,
  detail jsonb not null default '{}',
  prev_hash text not null, hash text not null
);
create index on hub.audit_log (actor_staff, at desc);
create index on hub.audit_log (business, at desc);
revoke update, delete, truncate on hub.audit_log from hub_app;   -- insert and select only, and only through app.*

-- append only for everyone who goes through the normal path (a superuser can still bypass; the chain then breaks)
create function app._audit_frozen() returns trigger language plpgsql set search_path = pg_catalog, public, pg_temp as $$
begin
  raise exception 'audit log is append only' using errcode = '42501';
end $$;
create trigger audit_log_frozen before update or delete on hub.audit_log for each row execute function app._audit_frozen();
create trigger audit_log_no_truncate before truncate on hub.audit_log for each statement execute function app._audit_frozen();

-- The row as canonical text: jsonb's text form has a fixed key order, times are written in UTC.
create function app._audit_canon(r hub.audit_log) returns text language sql immutable set search_path = pg_catalog, public, pg_temp as $$
  select jsonb_build_object(
    'id', r.id, 'at', to_char(r.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    'actor_staff', r.actor_staff, 'sid', r.sid, 'business', r.business, 'action', r.action,
    'target_kind', r.target_kind, 'target_id', r.target_id, 'ip_hash', r.ip_hash, 'detail', r.detail)::text
$$;

-- The one writer. hash = sha256(prev_hash || canonical row). Serialised by a transaction lock, so the chain is linear.
-- Actor and session come from the transaction settings app.actor / app.sid set by the calling function.
create function app._audit_write(p_action text, p_business text default null, p_target_kind text default null,
                                 p_target_id text default null, p_detail jsonb default '{}', p_ip_hash text default null)
returns bigint language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  r hub.audit_log;
begin
  perform pg_advisory_xact_lock(7710001);
  r.id := nextval(pg_get_serial_sequence('hub.audit_log', 'id'));
  r.at := clock_timestamp();
  r.actor_staff := nullif(current_setting('app.actor', true), '')::uuid;
  r.sid := nullif(current_setting('app.sid', true), '')::uuid;
  r.business := p_business; r.action := p_action; r.target_kind := p_target_kind; r.target_id := p_target_id;
  r.ip_hash := p_ip_hash; r.detail := coalesce(p_detail, '{}');
  r.prev_hash := coalesce((select a.hash from hub.audit_log a order by a.id desc limit 1), 'genesis');
  r.hash := encode(public.digest(r.prev_hash || app._audit_canon(r), 'sha256'), 'hex');
  insert into hub.audit_log select r.*;
  return r.id;
end $$;

-- True when every row links to the one before it and its hash recomputes (checked nightly; the Audit page has a button).
create function app.audit_chain_ok() returns boolean language plpgsql stable security definer
set search_path = pg_catalog, public, pg_temp as $$
declare
  r hub.audit_log; v_prev text := 'genesis';
begin
  for r in select * from hub.audit_log order by id loop
    if r.prev_hash <> v_prev then return false; end if;
    if r.hash <> encode(public.digest(r.prev_hash || app._audit_canon(r), 'sha256'), 'hex') then return false; end if;
    v_prev := r.hash;
  end loop;
  return true;
end $$;

-- Who is acting, for the audit rows written in this transaction.
create function app._act(p_staff uuid, p_sid uuid default null) returns void language sql set search_path = pg_catalog, public, pg_temp as $$
  select set_config('app.actor', coalesce(p_staff::text, ''), true), set_config('app.sid', coalesce(p_sid::text, ''), true);
$$;

-- Row trigger: before and after, secrets removed, no row for a change that only touched a heartbeat column.
create function app._audit_row() returns trigger language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  v_secret text[] := array['password_hash', 'totp_secret_enc', 'secret_enc', 'private_enc', 'code_hash', 'totp_last_step'];
  v_noise text[] := array['last_seen_at'];
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) - v_secret end;
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) - v_secret end;
  v_row jsonb := coalesce(v_new, v_old);
  v_id text;
begin
  if tg_op = 'UPDATE' and (to_jsonb(old) - v_noise) = (to_jsonb(new) - v_noise) then
    return null;
  end if;
  v_id := coalesce(v_row ->> 'id', v_row ->> 'slug', v_row ->> 'kid', v_row ->> 'key_id', v_row ->> 'key',
                   concat_ws(':', v_row ->> 'staff_id', v_row ->> 'business', v_row ->> 'kind', v_row ->> 'customer_id', v_row ->> 'role'));
  perform app._audit_write('row_' || lower(tg_op), coalesce(v_row ->> 'business', case when tg_table_name = 'business' then v_row ->> 'slug' end),
                           tg_table_name, v_id, jsonb_strip_nulls(jsonb_build_object('before', v_old, 'after', v_new)));
  return null;
end $$;

-- Tables that are logs or high-volume copies refreshed every 30 seconds (D6) carry no row trigger. The list is a
-- visible decision: db/tests/02_security.sql asserts it.
create table app.audit_exempt (table_name text primary key, why text not null);
insert into app.audit_exempt values
  ('audit_log', 'the log itself'), ('job_runs', 'a log'), ('activity', 'a log copied from each business'),
  ('todo', 'copy refreshed every 30 seconds'), ('alert', 'copy refreshed every 30 seconds'),
  ('alert_seen', 'read receipts'), ('money_day', 'copy refreshed every 10 minutes'),
  ('count_now', 'copy refreshed every 30 seconds'), ('sync_state', 'sync heartbeat'),
  ('rate_limit_hits', 'telemetry'), ('sso_code', '60 second single-use codes; the issue is audited as sso_issue');

-- Called at the end of each migration: every table in hub and app not exempt gets the trigger.
create function app.attach_audit() returns void language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare
  t record;
begin
  for t in
    select c.relname, n.nspname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'hub' and c.relkind = 'r'
       and c.relname not in (select table_name from app.audit_exempt)
       and not exists (select 1 from pg_trigger g where g.tgrelid = c.oid and g.tgname = 'audit_row')
  loop
    execute format('create trigger audit_row after insert or update or delete on %I.%I for each row execute function app._audit_row()', t.nspname, t.relname);
  end loop;
end $$;

-- RLS on with no policy for any role: only the owner (functions) reads and writes.
create function app._lock_tables() returns void language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare
  t record;
begin
  for t in select n.nspname, c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname in ('hub', 'app') and c.relkind = 'r' and not c.relrowsecurity loop
    execute format('alter table %I.%I enable row level security', t.nspname, t.relname);
  end loop;
end $$;

-- Server-callable functions: every app function whose name does not start with "_" (attach_audit and _lock_tables are
-- migration helpers and excluded by name). db/tests/02_security.sql holds the exact list.
create function app._grant_server() returns void language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare
  f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'app' and p.proname not like '\_%' and p.prokind = 'f'
              and p.proname not in ('attach_audit')
              and p.prorettype <> 'trigger'::regtype loop
    execute format('grant execute on function %s to hub_app', f.sig);
  end loop;
end $$;

-- ------------------------------------------------------------------------------------------------ rate limits (10.4)
create table app.rate_limit_hits (key text not null, window_start timestamptz not null, hits int not null default 1,
  primary key (key, window_start));

-- Counts this hit in a fixed window; true while within the limit. Keys carry hashes, never an address.
create function app.rate_check(p_key text, p_limit int, p_window interval) returns boolean language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  v_w double precision := extract(epoch from p_window);
  v_start timestamptz := to_timestamp(floor(extract(epoch from now()) / v_w) * v_w);
  v_hits int;
begin
  insert into app.rate_limit_hits as h (key, window_start) values (p_key, v_start)
  on conflict (key, window_start) do update set hits = h.hits + 1
  returning hits into v_hits;
  return v_hits <= p_limit;
end $$;

-- ------------------------------------------------------------------------------------------------ businesses and keys
create table hub.business (
  slug            text primary key check (slug ~ '^[a-z]{3,12}$'),
  name            text not null,
  internal_url    text not null check (internal_url ~ '^https?://[a-z0-9.-]+(:[0-9]+)?$'),
  public_url      text not null check (public_url ~ '^https://[a-z0-9.-]+$'),
  sso_redirect    text not null check (sso_redirect ~ '^https://[a-z0-9.-]+/'),
  contract        text not null default 'v1',
  status          text not null default 'setup' check (status in ('setup','live','paused')),
  sort            int  not null default 100
);
create table hub.service_key (
  key_id          text primary key check (key_id ~ '^[a-z0-9-]{6,64}$'),
  business        text not null references hub.business,
  direction       text not null check (direction in ('hub_to_biz','biz_to_hub')),
  secret_enc      bytea not null,
  created_at      timestamptz not null default now(),
  retired_at      timestamptz
);
create index on hub.service_key (business, direction) where retired_at is null;
create table hub.signing_key (
  kid             text primary key check (kid ~ '^[a-z0-9-]{3,64}$'),
  alg             text not null default 'EdDSA' check (alg = 'EdDSA'),
  public_jwk      jsonb not null check (jsonb_typeof(public_jwk) = 'object' and public_jwk ->> 'kty' = 'OKP' and public_jwk ->> 'crv' = 'Ed25519' and not public_jwk ? 'd'),
  private_enc     bytea not null,
  created_at      timestamptz not null default now(),
  retired_at      timestamptz
);

-- The published key set: live keys plus keys retired less than 24 hours ago (6.4).
create function app.jwks() returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select jsonb_build_object('keys', coalesce(jsonb_agg(k.public_jwk || jsonb_build_object('kid', k.kid, 'alg', 'EdDSA', 'use', 'sig') order by k.created_at desc), '[]'))
    from hub.signing_key k where k.retired_at is null or k.retired_at > now() - interval '24 hours';
$$;

-- The key that signs now: the newest live key published at least 24 hours ago; before any is that old (first start),
-- the newest live key.
create function app.signing_key_current() returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select jsonb_build_object('kid', k.kid, 'private_enc', encode(k.private_enc, 'base64'))
    from hub.signing_key k where k.retired_at is null
   order by (k.created_at <= now() - interval '24 hours') desc, case when k.created_at <= now() - interval '24 hours' then k.created_at end desc nulls last, k.created_at desc
   limit 1;
$$;

create function app.signing_key_add(p_kid text, p_public_jwk jsonb, p_private_enc bytea) returns void language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  insert into hub.signing_key (kid, public_jwk, private_enc) values (p_kid, p_public_jwk, p_private_enc);
  perform app._audit_write('key_rotate', null, 'signing_key', p_kid, jsonb_build_object('step', 'published'));
end $$;

-- Retires every live key older than the newest one once the newest has signed for a while (rotation job, 90 days).
create function app.signing_key_retire(p_kid text) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  update hub.signing_key set retired_at = now() where kid = p_kid and retired_at is null;
  if found then perform app._audit_write('key_rotate', null, 'signing_key', p_kid, jsonb_build_object('step', 'retired')); end if;
end $$;

-- What the rotation job needs (every 90 days, 6.4): the signing key, its age, and older live keys it replaced.
create function app.signing_key_status() returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  with cur as (select k.* from hub.signing_key k where k.kid = app.signing_key_current() ->> 'kid')
  select jsonb_build_object(
    'current', (select kid from cur),
    'newest_age_days', (select floor(extract(epoch from now() - max(created_at)) / 86400)::int from hub.signing_key where retired_at is null),
    'replaced', coalesce((select jsonb_agg(k.kid) from hub.signing_key k, cur where k.retired_at is null and k.created_at < cur.created_at), '[]'));
$$;

-- The highest applied migration, for GET /api/health and the x-almash-schema check (section 4).
create function app.db_schema() returns int language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select max(number) from app.schema_migrations;
$$;

-- A service key by id (7.1): live, or retired with its overlap still running (retired_at in the future).
create function app.service_key_lookup(p_key_id text) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select jsonb_build_object('key_id', k.key_id, 'business', k.business, 'direction', k.direction, 'secret_enc', encode(k.secret_enc, 'base64'))
    from hub.service_key k join hub.business b on b.slug = k.business
   where k.key_id = p_key_id and (k.retired_at is null or k.retired_at > now());
$$;

-- The key the hub signs with when calling a business: its newest live hub_to_biz key.
create function app.service_key_for(p_business text) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select jsonb_build_object('key_id', k.key_id, 'secret_enc', encode(k.secret_enc, 'base64'), 'internal_url', b.internal_url)
    from hub.service_key k join hub.business b on b.slug = k.business
   where k.business = p_business and k.direction = 'hub_to_biz' and k.retired_at is null
   order by k.created_at desc limit 1;
$$;

select app._lock_tables();
select app.attach_audit();
select app._grant_server();
