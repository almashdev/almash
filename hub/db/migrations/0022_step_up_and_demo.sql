-- 0022 step-up for brand sites, and the App Review demo login (REQ-097).
--
-- Step-up: a brand sends /sso/authorize?...&fresh=1&fa=<epoch seconds> before a money action. The hub must see a second
-- factor passed at or after `fa` (app.second_factor_since) before it issues a code, so a warm session is never reused.
--
-- Demo login: one fictional staff account for Apple's review of the Boook app. It exists only as data this migration
-- makes possible; nothing is created here. Rules the database holds:
--   * staff.is_demo, never the owner, always with an expiry (demo_expires_at, 30 days at most from provisioning);
--   * one membership only: business 'boook', role 'demo_reviewer' (trigger); the role is for demo accounts only;
--   * one switch, setting demo.enabled (off by default): off or expired ends every demo session at once (_session_live),
--     refuses sign-in, SSO exchange and the 5-minute check;
--   * its second step is a fixed code held in the hub env (HUB_DEMO_2FA_CODE), checked in the server and recorded by
--     app.demo_second_factor; it has no authenticator secret and cannot enrol one;
--   * status stays 'invited', so every query that lists active staff (phone rings, digests, hiring) skips it.
-- Brand sites treat the role as demo: its data is a seeded fictional set, and the kit refuses money calls for it.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ------------------------------------------------------------------------------------------------ step-up
-- True when this live aal2 session passed a second factor at or after p_since.
create function app.second_factor_since(p_sid uuid, p_since timestamptz) returns boolean language plpgsql stable
security definer set search_path = pg_catalog, public, pg_temp as $$
declare s hub.session;
begin
  s := app._session_live(p_sid);
  return s.id is not null and s.aal = 'aal2' and s.second_factor_at is not null and s.second_factor_at >= p_since;
end $$;

-- ------------------------------------------------------------------------------------------------ demo login
alter table hub.staff add column is_demo boolean not null default false;
alter table hub.staff add column demo_expires_at timestamptz;
alter table hub.staff add constraint staff_demo_rules check (
  (not is_demo and demo_expires_at is null) or (is_demo and not is_owner and demo_expires_at is not null));

insert into hub.setting (key, value) values ('demo.enabled', 'false');

-- A person who is not a demo account is always fine; a demo account needs the switch on and an unexpired date.
create function app._demo_ok(p_staff uuid) returns boolean language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce((select not s.is_demo
                          or (s.demo_expires_at > now() and coalesce((select (v.value #>> '{}') = 'true' from hub.setting v where v.key = 'demo.enabled'), false))
                     from hub.staff s where s.id = p_staff), false) $$;

-- Switch off or expired: the session is no longer live anywhere (SSO exchange, check and actor tokens all read it).
select pg_temp.patch_fn('app._session_live(uuid)'::regprocedure,
  $o$and st.status in ('invited','active');$o$,
  $n$and st.status in ('invited','active') and app._demo_ok(st.id);$n$);
-- And no new session while it is off.
select pg_temp.patch_fn('app.signin_finish(uuid, boolean, text, text)'::regprocedure,
  $o$if not p_ok or s.status not in ('invited','active') then$o$,
  $n$if not p_ok or s.status not in ('invited','active') or not app._demo_ok(p_staff) then$n$);
select pg_temp.patch_fn('app.signin_finish(uuid, boolean, text, text)'::regprocedure,
  $o$case when p_ok then 'status_' || s.status else 'password' end$o$,
  $n$case when not p_ok then 'password' when not app._demo_ok(p_staff) then 'demo_off' else 'status_' || s.status end$n$);
-- The sign-in page shows the demo code form for a demo account.
select pg_temp.patch_fn('app.session_get(uuid)'::regprocedure,
  $o$'enrolled', st.totp_confirmed_at is not null,$o$,
  $n$'enrolled', st.totp_confirmed_at is not null, 'is_demo', st.is_demo,$n$);
-- A demo account cannot enrol an authenticator.
select pg_temp.patch_fn('app.totp_enrol_secret(uuid, bytea)'::regprocedure,
  $o$where id = s.staff_id and totp_confirmed_at is null;$o$,
  $n$where id = s.staff_id and totp_confirmed_at is null and not is_demo;$n$);

create function app._demo_guard_membership() returns trigger language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare v_demo boolean;
begin
  select is_demo into v_demo from hub.staff where id = new.staff_id;
  if v_demo and (new.business <> 'boook' or new.role <> 'demo_reviewer') then
    raise exception 'A demo account holds the demo_reviewer role in boook only.' using errcode = '42501';
  end if;
  if new.role = 'demo_reviewer' and not coalesce(v_demo, false) then
    raise exception 'The demo_reviewer role is for demo accounts only.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger membership_demo_guard before insert or update on hub.membership for each row execute function app._demo_guard_membership();

create function app._demo_guard_staff() returns trigger language plpgsql set search_path = pg_catalog, public, pg_temp as $$
begin
  if new.is_demo is distinct from old.is_demo then raise exception 'An account cannot become or stop being a demo account.' using errcode = '42501'; end if;
  return new;
end $$;
create trigger staff_demo_guard before update on hub.staff for each row execute function app._demo_guard_staff();

-- The demo second step. The server has already compared the code with HUB_DEMO_2FA_CODE; this records the pass, the
-- same trust split as app.totp_pass. Refused unless the session is a live demo session (switch on, not expired).
create function app.demo_second_factor(p_sid uuid) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare s hub.session; st hub.staff;
begin
  s := app._session_live(p_sid);
  if s.id is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  select * into st from hub.staff where id = s.staff_id;
  if not st.is_demo then return jsonb_build_object('ok', false, 'error', 'not_demo'); end if;
  perform app._act(st.id, p_sid);
  update hub.session set aal = 'aal2', second_factor_at = now(), last_seen_at = now() where id = p_sid;
  perform app._audit_write('second_factor_pass', null, 'session', p_sid::text, jsonb_build_object('demo', true));
  return jsonb_build_object('ok', true);
end $$;

-- Owner steps, run with the owner database role by hub/scripts/demo-reviewer.mjs. Not callable by the web app (leading _).
-- Creates or renews the demo account. The Boook role must already be declared by Boook's /meta.
create function app._demo_provision(p_email citext, p_name text, p_password_hash text, p_days int default 14) returns uuid language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
declare v uuid; v_demo boolean;
begin
  if p_days is null or p_days < 1 or p_days > 30 then raise exception 'Days must be 1 to 30.' using errcode = '22023'; end if;
  if not exists (select 1 from hub.role_catalog where business = 'boook' and role = 'demo_reviewer' and not is_admin) then
    raise exception 'Boook has not declared a non-admin demo_reviewer role in its /meta yet.' using errcode = 'P0002';
  end if;
  select id, is_demo into v, v_demo from hub.staff where email = p_email;
  if v is not null and not v_demo then raise exception 'That email belongs to a real account.' using errcode = '42501'; end if;
  if v is null then
    insert into hub.staff (email, name, password_hash, status, is_demo, demo_expires_at, password_set_at)
    values (p_email, p_name, p_password_hash, 'invited', true, now() + make_interval(days => p_days), now()) returning id into v;
  else
    update hub.staff set name = p_name, password_hash = p_password_hash, password_set_at = now(), failed_count = 0, locked_until = null,
           demo_expires_at = now() + make_interval(days => p_days) where id = v;
  end if;
  insert into hub.membership (staff_id, business, role) values (v, 'boook', 'demo_reviewer')
  on conflict (staff_id, business) do update set role = 'demo_reviewer', status = 'active', ended_at = null, version = hub.membership.version + 1;
  perform app._audit_write('demo_provision', 'boook', 'staff', v::text, jsonb_build_object('days', p_days));
  return v;
end $$;

-- The one switch.
create function app._demo_switch(p_on boolean) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  update hub.setting set value = to_jsonb(p_on), updated_at = now() where key = 'demo.enabled';
  perform app._audit_write('demo_switch', null, 'setting', 'demo.enabled', jsonb_build_object('on', p_on));
end $$;

-- The demo code is fixed, so it is tried at most 10 times an hour per demo account (not per session); the cap is kept
-- by the database. Returns false when the account is over the cap, and then the sign-in refuses without comparing.
create function app.demo_code_try(p_sid uuid) returns boolean language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare s hub.session;
begin
  s := app._session_live(p_sid);
  if s.id is null then return false; end if;
  return app.rate_check('demo2fa:' || s.staff_id::text, 10, interval '1 hour');
end $$;

-- Max 30 days holds on every write, not only in _demo_provision.
create function app._demo_expiry_cap() returns trigger language plpgsql set search_path = pg_catalog, public, pg_temp as $$
begin
  if new.is_demo and new.demo_expires_at > now() + interval '30 days' then raise exception 'A demo account lasts 30 days at most.' using errcode = '22023'; end if;
  return new;
end $$;
create trigger staff_demo_expiry_cap before insert or update of demo_expires_at, is_demo on hub.staff for each row execute function app._demo_expiry_cap();

select app._lock_tables();
select app.attach_audit();
select app._grant_server();
