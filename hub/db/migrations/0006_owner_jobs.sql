-- 0006 jobs, settings and the owner's pages: Staff, Businesses, Audit (spec 6.2, 6.6, 5.2, 10.7).

create table hub.job_runs (id bigserial primary key, job text not null check (job ~ '^[a-z][a-z0-9-]{1,40}$'),
  business text references hub.business, started_at timestamptz not null,
  finished_at timestamptz, ok boolean, note text check (length(note) <= 500));
create index on hub.job_runs (business, job, started_at desc);
create table hub.setting (key text primary key check (key ~ '^[a-z][a-z0-9_.]{1,60}$'), value jsonb not null,
  updated_by uuid references hub.staff, updated_at timestamptz not null default now());
create index on hub.setting (updated_by);

-- Defaults, on from the start (changed on the Businesses page; a setting row, not a constant: 10.6).
insert into hub.setting (key, value) values
  ('alerts.text_hours', '{"from": "09:00", "to": "21:00", "tz": "America/Toronto"}'),
  ('audit.keep_years', '{"money": 7, "other": 2}'),
  ('sync.interval_seconds', '30'),
  ('sso.grace_minutes', '30');

-- ------------------------------------------------------------------------------------------------ jobs (5.2)
-- A signed call from the server's jobs (backups, restore tests). A failed run raises an alert in that business.
create function app.job_run_record(p_job text, p_business text, p_started timestamptz, p_finished timestamptz, p_ok boolean, p_note text)
returns bigint language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v bigint;
begin
  insert into hub.job_runs (job, business, started_at, finished_at, ok, note) values (p_job, p_business, p_started, p_finished, p_ok, left(p_note, 500)) returning id into v;
  if p_business is not null then
    if p_ok then
      update hub.alert set cleared_at = now() where business = p_business and ext_id = 'hub:job:' || p_job and cleared_at is null;
    else
      insert into hub.alert (business, ext_id, severity, title, detail, url, raised_at)
      select p_business, 'hub:job:' || p_job, 'urgent', 'Job failed: ' || p_job, left(coalesce(p_note, ''), 300), b.public_url || '/', now()
        from hub.business b where b.slug = p_business
      on conflict (business, ext_id) do update set cleared_at = null, raised_at = now(), detail = excluded.detail;
    end if;
  end if;
  return v;
end $$;

-- "Missing" counts (5.2): no successful dump for a business in 26 hours is an urgent alert. Run by the minute tick.
create function app.jobs_watch() returns int language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare n int;
begin
  insert into hub.alert (business, ext_id, severity, title, detail, url, raised_at)
  select b.slug, 'hub:job:backup-dump-missing', 'urgent', 'No backup in 26 hours', 'No successful nightly dump has been recorded for ' || b.name || ' in 26 hours.', b.public_url || '/', now()
    from hub.business b
   where b.status = 'live'
     and not exists (select 1 from hub.job_runs j where j.job = 'backup-dump' and j.business = b.slug and j.ok and j.finished_at > now() - interval '26 hours')
  on conflict (business, ext_id) do update set cleared_at = null where hub.alert.cleared_at is not null;
  get diagnostics n = row_count;
  update hub.alert a set cleared_at = now() where a.ext_id = 'hub:job:backup-dump-missing' and a.cleared_at is null
     and exists (select 1 from hub.job_runs j where j.job = 'backup-dump' and j.business = a.business and j.ok and j.finished_at > now() - interval '26 hours');
  return n;
end $$;

-- Housekeeping, every minute: spent codes, old rate windows, closed copies older than 14 days, expired sessions.
create function app.tick_clean() returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare a int; b int; c int; d int;
begin
  delete from hub.sso_code where expires_at < now() - interval '1 hour'; get diagnostics a = row_count;
  delete from app.rate_limit_hits where window_start < now() - interval '1 day'; get diagnostics b = row_count;
  delete from hub.todo where status = 'done' and closed_at < now() - interval '14 days'; get diagnostics c = row_count;
  delete from hub.alert where cleared_at < now() - interval '14 days'; get diagnostics d = row_count;
  delete from hub.alert_seen s where not exists (select 1 from hub.alert a where a.business = s.business and a.ext_id = s.ext_id);
  update hub.session set revoked_at = now(), revoke_reason = 'expired' where revoked_at is null and expires_at < now();
  return jsonb_build_object('codes', a, 'rate', b, 'todos', c, 'alerts', d);
end $$;

-- ------------------------------------------------------------------------------------------------ owner: staff
create function app.portal_staff(p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  perform app._require_owner(p_actor);
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'id', s.id, 'name', s.name, 'email', s.email, 'phone', s.phone_e164, 'status', s.status, 'is_owner', s.is_owner,
      'enrolled', s.totp_confirmed_at is not null, 'locked', coalesce(s.locked_until > now(), false), 'created_at', s.created_at,
      'last_seen_at', (select max(x.last_seen_at) from hub.session x where x.staff_id = s.id),
      'open_sessions', (select count(*) from hub.session x where x.staff_id = s.id and x.revoked_at is null and x.expires_at > now()),
      'recovery_left', (select count(*) from hub.staff_recovery_code r where r.staff_id = s.id and r.used_at is null),
      'memberships', (select coalesce(jsonb_agg(jsonb_build_object('business', m.business, 'role', m.role, 'role_label', rc.label, 'functions', m.functions,
                                                                   'status', m.status, 'version', m.version, 'granted_at', m.granted_at) order by m.business), '[]')
                        from hub.membership m join hub.role_catalog rc on rc.business = m.business and rc.role = m.role where m.staff_id = s.id))
      order by s.is_owner desc, s.status, s.name), '[]') from hub.staff s);
end $$;

create function app.portal_roles(p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  perform app._require_owner(p_actor);
  return (select coalesce(jsonb_agg(jsonb_build_object('business', r.business, 'role', r.role, 'label', r.label, 'description', r.description,
                                                       'is_admin', r.is_admin, 'functions', r.functions) order by r.business, r.is_admin desc, r.role), '[]')
            from hub.role_catalog r);
end $$;

create function app.portal_sessions(p_actor uuid, p_staff uuid) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  perform app._require_owner(p_actor);
  return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'aal', x.aal, 'created_at', x.created_at, 'last_seen_at', x.last_seen_at,
            'expires_at', x.expires_at, 'user_agent', x.user_agent, 'revoked_at', x.revoked_at, 'revoke_reason', x.revoke_reason) order by x.created_at desc), '[]')
            from (select * from hub.session where staff_id = p_staff order by created_at desc limit 50) x);
end $$;

create function app.session_revoke(p_actor uuid, p_session uuid) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_staff uuid;
begin
  perform app._require_owner(p_actor); perform app._act(p_actor);
  update hub.session set revoked_at = now(), revoke_reason = 'owner' where id = p_session and revoked_at is null returning staff_id into v_staff;
  if v_staff is null then raise exception 'That session is already ended.' using errcode = 'P0002'; end if;
  perform app._audit_write('session_revoke', null, 'session', p_session::text, '{}');
  return jsonb_build_object('businesses', coalesce((select jsonb_agg(m.business) from hub.membership m where m.staff_id = v_staff and m.status = 'active'), '[]'::jsonb));
end $$;

-- ------------------------------------------------------------------------------------------------ owner: businesses
create function app.portal_businesses(p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  perform app._require_owner(p_actor);
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'slug', b.slug, 'name', b.name, 'status', b.status, 'contract', b.contract, 'internal_url', b.internal_url, 'public_url', b.public_url,
      'sso_redirect', b.sso_redirect, 'sort', b.sort,
      'sync', (select coalesce(jsonb_object_agg(s.stream, jsonb_build_object('last_ok_at', s.last_ok_at, 'fail_count', s.fail_count, 'last_error', s.last_error)), '{}')
                 from hub.sync_state s where s.business = b.slug),
      'last_backup', (select max(j.finished_at) from hub.job_runs j where j.business = b.slug and j.job = 'backup-dump' and j.ok),
      'last_restore_test', (select max(j.finished_at) from hub.job_runs j where j.business = b.slug and j.job = 'backup-restore-test' and j.ok),
      'urgent_alerts', (select count(*) from hub.alert a where a.business = b.slug and a.cleared_at is null and a.severity = 'urgent'),
      'keys', (select coalesce(jsonb_agg(jsonb_build_object('key_id', k.key_id, 'direction', k.direction, 'created_at', k.created_at, 'retired_at', k.retired_at) order by k.created_at desc), '[]')
                 from hub.service_key k where k.business = b.slug and (k.retired_at is null or k.retired_at > now() - interval '7 days')),
      'roles', (select count(*) from hub.role_catalog r where r.business = b.slug),
      'members', (select count(*) from hub.membership m where m.business = b.slug and m.status = 'active'))
      order by b.sort, b.slug), '[]') from hub.business b);
end $$;

create function app.business_save(p_actor uuid, p_slug text, p_name text, p_internal_url text, p_public_url text, p_sso_redirect text,
                                  p_status text, p_sort int default 100) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  perform app._require_owner(p_actor); perform app._act(p_actor);
  if p_sso_redirect not like p_public_url || '/%' then raise exception 'The sign-in return address must be on the business''s own site.' using errcode = '22023'; end if;
  insert into hub.business (slug, name, internal_url, public_url, sso_redirect, status, sort)
  values (p_slug, p_name, p_internal_url, p_public_url, p_sso_redirect, coalesce(p_status, 'setup'), coalesce(p_sort, 100))
  on conflict (slug) do update set name = excluded.name, internal_url = excluded.internal_url, public_url = excluded.public_url,
     sso_redirect = excluded.sso_redirect, status = excluded.status, sort = excluded.sort;
end $$;

-- A new signing secret for one direction. With p_overlap the previous live key keeps working that long (rotation, 7.1).
create function app.service_key_add(p_actor uuid, p_business text, p_direction text, p_key_id text, p_secret_enc bytea, p_overlap interval default interval '24 hours')
returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if p_actor is not null then perform app._require_owner(p_actor); end if;
  perform app._act(p_actor);
  update hub.service_key set retired_at = now() + coalesce(p_overlap, interval '0') where business = p_business and direction = p_direction and retired_at is null;
  insert into hub.service_key (key_id, business, direction, secret_enc) values (p_key_id, p_business, p_direction, p_secret_enc);
  perform app._audit_write('key_rotate', p_business, 'service_key', p_key_id, jsonb_build_object('direction', p_direction));
end $$;

create function app.setting_save(p_actor uuid, p_key text, p_value jsonb) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  perform app._require_owner(p_actor); perform app._act(p_actor);
  update hub.setting set value = p_value, updated_by = p_actor, updated_at = now() where key = p_key;
  if not found then raise exception 'Unknown setting.' using errcode = 'P0002'; end if;
end $$;

create function app.settings() returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_object_agg(key, value), '{}') from hub.setting;
$$;

-- ------------------------------------------------------------------------------------------------ owner: audit
create function app.portal_audit(p_actor uuid, p_before bigint default null, p_action text default null) returns jsonb language plpgsql stable
security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  perform app._require_owner(p_actor);
  return (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'at', a.at, 'actor', s.name, 'actor_staff', a.actor_staff, 'business', a.business,
            'action', a.action, 'target_kind', a.target_kind, 'target_id', a.target_id, 'detail', a.detail) order by a.id desc), '[]')
            from (select * from hub.audit_log x where (p_before is null or x.id < p_before) and (p_action is null or x.action = p_action) order by x.id desc limit 100) a
            left join hub.staff s on s.id = a.actor_staff);
end $$;

create function app.portal_audit_check(p_actor uuid) returns boolean language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  perform app._require_owner(p_actor);
  return app.audit_chain_ok();
end $$;

-- JIT off for every server-callable function: the portal's reads are short, and JIT compiling them cost about a
-- second per call in testing (Today over 10,000 to-dos: 1.1 s with JIT, 36 ms without). The cluster setting
-- (section 1.3) should say jit = off too; this keeps the hub fast either way.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'app' and p.prokind = 'f' and p.prorettype <> 'trigger'::regtype and p.prosecdef loop
    execute format('alter function %s set jit = off', f.sig);
  end loop;
end $$;

select app._lock_tables();
select app.attach_audit();
select app._grant_server();
