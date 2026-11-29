-- 0003 sessions, second factor and SSO codes (spec 6.3 to 6.5). Passwords are checked with scrypt and TOTP codes
-- computed in the Node server (secrets are encrypted with HUB_KEY_ENC, which the database never sees); the database
-- holds the state and decides every rule that is not cryptography: lockout, rate limits, code reuse, membership.

create table hub.session (
  id          uuid primary key default gen_random_uuid(),
  staff_id    uuid not null references hub.staff,
  aal         text not null check (aal in ('aal1','aal2')),
  second_factor_at timestamptz,
  created_at  timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at  timestamptz not null,
  ip_hash     text, user_agent text check (length(user_agent) <= 300),
  revoked_at  timestamptz, revoke_reason text
);
create index on hub.session (staff_id) where revoked_at is null;
create table hub.sso_code (
  code_hash   text primary key check (code_hash ~ '^[0-9a-f]{64}$'),
  sid         uuid not null references hub.session,
  business    text not null references hub.business,
  nonce       text not null check (length(nonce) between 16 and 128),
  expires_at  timestamptz not null,
  used_at     timestamptz
);
create index on hub.sso_code (sid);
create index on hub.sso_code (business);
create index on hub.sso_code (expires_at);

-- A live session row: not revoked, not past 12 hours, not idle 30 minutes, staff not suspended or ended.
create function app._session_live(p_sid uuid) returns hub.session language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare s hub.session;
begin
  select x.* into s from hub.session x join hub.staff st on st.id = x.staff_id
   where x.id = p_sid and x.revoked_at is null and x.expires_at > now() and st.status in ('invited','active');
  if not found then return null; end if;
  if s.last_seen_at < now() - interval '30 minutes' then
    update hub.session set revoked_at = now(), revoke_reason = 'idle' where id = p_sid;
    return null;
  end if;
  return s;
end $$;

-- ------------------------------------------------------------------------------------------------ sign-in (6.3)
-- Step 1: the stored hash for the password check. Per address: 20 attempts an hour. An unknown email returns no hash
-- (the server still spends one scrypt, so timing does not tell).
create function app.signin_start(p_email citext, p_ip_hash text) returns jsonb language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
declare s hub.staff;
begin
  if not app.rate_check('signin-ip:' || coalesce(p_ip_hash, '-'), 20, interval '1 hour') then
    return jsonb_build_object('error', 'rate_limited');
  end if;
  select * into s from hub.staff where email = p_email;
  if not found then return jsonb_build_object('staff_id', null); end if;
  return jsonb_build_object('staff_id', s.id, 'password_hash', s.password_hash,
                            'locked', coalesce(s.locked_until > now(), false), 'status', s.status);
end $$;

-- Step 2: the result of the password check. A wrong password counts toward the lock (5 in 15 minutes locks 15
-- minutes) and is an audit row. A right one opens an aal1 session (12 hours) that can only do the second factor.
create function app.signin_finish(p_staff uuid, p_ok boolean, p_ip_hash text, p_user_agent text) returns jsonb language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
declare s hub.staff; v_sid uuid;
begin
  select * into s from hub.staff where id = p_staff for update;
  if not found then return jsonb_build_object('ok', false); end if;
  perform app._act(p_staff);
  if s.locked_until > now() then
    perform app._audit_write('sign_in_failed', null, 'staff', p_staff::text, jsonb_build_object('reason', 'locked'), p_ip_hash);
    return jsonb_build_object('ok', false, 'locked', true);
  end if;
  if not p_ok or s.status not in ('invited','active') then
    update hub.staff set failed_count = failed_count + 1 where id = p_staff;
    if not app.rate_check('pwfail:' || p_staff, 4, interval '15 minutes') then
      update hub.staff set locked_until = now() + interval '15 minutes' where id = p_staff;
    end if;
    perform app._audit_write('sign_in_failed', null, 'staff', p_staff::text,
                             jsonb_build_object('reason', case when p_ok then 'status_' || s.status else 'password' end), p_ip_hash);
    return jsonb_build_object('ok', false, 'locked', exists (select 1 from hub.staff where id = p_staff and locked_until > now()));
  end if;
  update hub.staff set failed_count = 0, locked_until = null where id = p_staff;
  insert into hub.session (staff_id, aal, expires_at, ip_hash, user_agent)
  values (p_staff, 'aal1', now() + interval '12 hours', p_ip_hash, left(p_user_agent, 300)) returning id into v_sid;
  perform app._act(p_staff, v_sid);
  perform app._audit_write('sign_in', null, 'session', v_sid::text, jsonb_build_object('aal', 'aal1'), p_ip_hash);
  return jsonb_build_object('ok', true, 'sid', v_sid, 'enrolled', s.totp_confirmed_at is not null);
end $$;

-- The session for a request (touching it at most once a minute). Null when it is not live.
create function app.session_get(p_sid uuid) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare s hub.session; st hub.staff;
begin
  s := app._session_live(p_sid);
  if s.id is null then return null; end if;
  select * into st from hub.staff where id = s.staff_id;
  if s.last_seen_at < now() - interval '1 minute' then update hub.session set last_seen_at = now() where id = p_sid; end if;
  return jsonb_build_object('sid', s.id, 'staff_id', st.id, 'email', st.email, 'name', st.name, 'is_owner', st.is_owner,
    'aal', s.aal, 'sfa', s.second_factor_at, 'enrolled', st.totp_confirmed_at is not null, 'expires_at', s.expires_at);
end $$;

-- ------------------------------------------------------------------------------------------------ second factor
-- Enrolment step 1: store the new (not yet confirmed) secret. Refused once a secret is confirmed.
create function app.totp_enrol_secret(p_sid uuid, p_secret_enc bytea) returns boolean language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
declare s hub.session;
begin
  s := app._session_live(p_sid);
  if s.id is null then return false; end if;
  update hub.staff set totp_secret_enc = p_secret_enc, totp_last_step = null where id = s.staff_id and totp_confirmed_at is null;
  return found;
end $$;

create function app.totp_material(p_sid uuid) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare s hub.session; st hub.staff;
begin
  s := app._session_live(p_sid);
  if s.id is null then return null; end if;
  select * into st from hub.staff where id = s.staff_id;
  return jsonb_build_object('secret_enc', encode(st.totp_secret_enc, 'base64'), 'last_step', st.totp_last_step,
                            'enrolled', st.totp_confirmed_at is not null, 'email', st.email);
end $$;

-- A right code at time step p_step. A step at or before the last accepted one is a reuse and refused. On enrolment the
-- ten recovery code hashes are stored and an invited account becomes active.
create function app.totp_pass(p_sid uuid, p_step bigint, p_recovery_hashes text[] default null) returns jsonb language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
declare s hub.session; st hub.staff;
begin
  s := app._session_live(p_sid);
  if s.id is null then return jsonb_build_object('ok', false, 'error', 'no_session'); end if;
  select * into st from hub.staff where id = s.staff_id for update;
  perform app._act(st.id, p_sid);
  if st.totp_secret_enc is null then return jsonb_build_object('ok', false, 'error', 'no_secret'); end if;
  if st.totp_last_step is not null and p_step <= st.totp_last_step then
    perform app._audit_write('second_factor_failed', null, 'session', p_sid::text, jsonb_build_object('reason', 'reused'));
    return jsonb_build_object('ok', false, 'error', 'reused');
  end if;
  if st.totp_confirmed_at is null then
    if coalesce(array_length(p_recovery_hashes, 1), 0) <> 10 then
      return jsonb_build_object('ok', false, 'error', 'recovery_codes_needed');
    end if;
    delete from hub.staff_recovery_code where staff_id = st.id;
    insert into hub.staff_recovery_code (staff_id, code_hash) select st.id, h from unnest(p_recovery_hashes) h;
    update hub.staff set totp_confirmed_at = now(), status = case when status = 'invited' then 'active' else status end where id = st.id;
    perform app._audit_write('second_factor_enrol', null, 'staff', st.id::text, '{}');
  end if;
  update hub.staff set totp_last_step = p_step where id = st.id;
  update hub.session set aal = 'aal2', second_factor_at = now(), last_seen_at = now() where id = p_sid;
  perform app._audit_write('second_factor_pass', null, 'session', p_sid::text, '{}');
  return jsonb_build_object('ok', true);
end $$;

-- A wrong code: 5 per session, then the session ends.
create function app.totp_fail(p_sid uuid) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare s hub.session; v_ended boolean := false;
begin
  s := app._session_live(p_sid);
  if s.id is null then return jsonb_build_object('ended', true); end if;
  perform app._act(s.staff_id, p_sid);
  if not app.rate_check('totp:' || p_sid, 4, interval '12 hours') then
    update hub.session set revoked_at = now(), revoke_reason = 'second_factor_failures' where id = p_sid;
    v_ended := true;
  end if;
  perform app._audit_write('second_factor_failed', null, 'session', p_sid::text, jsonb_build_object('ended', v_ended));
  return jsonb_build_object('ended', v_ended);
end $$;

-- A one-time recovery code instead of the app's code (enrolled accounts only).
create function app.recovery_use(p_sid uuid, p_code_hash text) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare s hub.session; v_left int;
begin
  s := app._session_live(p_sid);
  if s.id is null then return jsonb_build_object('ok', false); end if;
  perform app._act(s.staff_id, p_sid);
  update hub.staff_recovery_code set used_at = now()
   where staff_id = s.staff_id and code_hash = p_code_hash and used_at is null
     and exists (select 1 from hub.staff where id = s.staff_id and totp_confirmed_at is not null);
  if not found then
    perform app.totp_fail(p_sid);
    return jsonb_build_object('ok', false);
  end if;
  update hub.session set aal = 'aal2', second_factor_at = now(), last_seen_at = now() where id = p_sid;
  select count(*) into v_left from hub.staff_recovery_code where staff_id = s.staff_id and used_at is null;
  perform app._audit_write('second_factor_pass', null, 'session', p_sid::text, jsonb_build_object('recovery_code', true, 'left', v_left));
  return jsonb_build_object('ok', true, 'left', v_left);
end $$;

-- Sign-out at the hub ends every business session too: the payload lists where to push the revoke.
create function app.signout(p_sid uuid) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_staff uuid;
begin
  update hub.session set revoked_at = now(), revoke_reason = 'sign_out' where id = p_sid and revoked_at is null returning staff_id into v_staff;
  if v_staff is null then return jsonb_build_object('businesses', '[]'::jsonb); end if;
  perform app._act(v_staff, p_sid);
  perform app._audit_write('sign_out', null, 'session', p_sid::text, '{}');
  return jsonb_build_object('businesses', coalesce((select jsonb_agg(m.business) from hub.membership m where m.staff_id = v_staff and m.status = 'active'), '[]'::jsonb));
end $$;

-- ------------------------------------------------------------------------------------------------ SSO (6.5)
-- The role a person holds in a business: their membership, or for the owner the business's admin role.
create function app._role_in(p_staff uuid, p_business text) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(
    (select jsonb_build_object('role', m.role, 'functions', to_jsonb(m.functions), 'mv', m.version, 'is_admin', rc.is_admin)
       from hub.membership m join hub.role_catalog rc on rc.business = m.business and rc.role = m.role
      where m.staff_id = p_staff and m.business = p_business and m.status = 'active'),
    (select jsonb_build_object('role', rc.role, 'functions', to_jsonb(rc.functions), 'mv', 0, 'is_admin', true)
       from hub.staff s, hub.role_catalog rc
      where s.id = p_staff and s.is_owner and rc.business = p_business and rc.is_admin
      order by rc.role limit 1));
$$;

-- Step 3 and 4: an aal2 session with access gets a 60-second single-use code; the redirect comes from hub.business
-- only. 30 a minute per session.
create function app.sso_authorize(p_sid uuid, p_business text, p_nonce text, p_code_hash text) returns jsonb language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
declare s hub.session; b hub.business; v_role jsonb;
begin
  s := app._session_live(p_sid);
  if s.id is null or s.aal <> 'aal2' then return jsonb_build_object('ok', false, 'error', 'sign_in'); end if;
  perform app._act(s.staff_id, p_sid);
  if not app.rate_check('sso:' || p_sid, 30, interval '1 minute') then return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;
  select * into b from hub.business where slug = p_business;
  if not found then return jsonb_build_object('ok', false, 'error', 'unknown_business'); end if;
  v_role := app._role_in(s.staff_id, p_business);
  if v_role is null or b.status = 'paused' then
    perform app._audit_write('sso_denied', p_business, 'staff', s.staff_id::text, jsonb_build_object('reason', case when b.status = 'paused' then 'paused' else 'no_membership' end));
    return jsonb_build_object('ok', false, 'error', 'no_access', 'name', b.name);
  end if;
  insert into hub.sso_code (code_hash, sid, business, nonce, expires_at) values (p_code_hash, p_sid, p_business, p_nonce, now() + interval '60 seconds');
  return jsonb_build_object('ok', true, 'redirect', b.sso_redirect, 'name', b.name);
end $$;

-- Step 5: the business's server trades the code (once, within 60 seconds, for its own slug only) for the claims the
-- hub then signs. Everything is checked again: session live and aal2, staff active, membership active.
create function app.sso_exchange(p_business text, p_code_hash text) returns jsonb language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
declare c hub.sso_code; s hub.session; st hub.staff; v_role jsonb;
begin
  select * into c from hub.sso_code where code_hash = p_code_hash for update;
  if not found or c.used_at is not null then return jsonb_build_object('ok', false, 'error', 'invalid_code'); end if;
  -- spent by any try, also a wrong one (another business presenting it, or too late)
  update hub.sso_code set used_at = now() where code_hash = p_code_hash;
  if c.expires_at <= now() or c.business <> p_business then return jsonb_build_object('ok', false, 'error', 'invalid_code'); end if;
  s := app._session_live(c.sid);
  if s.id is null or s.aal <> 'aal2' then return jsonb_build_object('ok', false, 'error', 'session_ended'); end if;
  select * into st from hub.staff where id = s.staff_id;
  v_role := app._role_in(st.id, p_business);
  if v_role is null then return jsonb_build_object('ok', false, 'error', 'no_access'); end if;
  perform app._act(st.id, s.id);
  perform app._audit_write('sso_issue', p_business, 'session', s.id::text, jsonb_build_object('role', v_role ->> 'role', 'mv', v_role -> 'mv'));
  return jsonb_build_object('ok', true, 'claims', jsonb_build_object(
    'aud', p_business, 'sub', st.id, 'sid', s.id, 'email', st.email, 'name', st.name, 'role', v_role ->> 'role',
    'functions', v_role -> 'functions', 'owner', st.is_owner, 'aal', s.aal,
    'sfa', floor(extract(epoch from s.second_factor_at))::bigint, 'mv', (v_role ->> 'mv')::int, 'nonce', c.nonce));
end $$;

-- The 5-minute check from a business (6.5). Counts as activity, so working in a business keeps the hub session alive.
create function app.sso_check(p_sid uuid, p_business text) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare s hub.session; v_role jsonb;
begin
  s := app._session_live(p_sid);
  if s.id is null or s.aal <> 'aal2' then return jsonb_build_object('active', false); end if;
  v_role := app._role_in(s.staff_id, p_business);
  if v_role is null then return jsonb_build_object('active', false); end if;
  update hub.session set last_seen_at = now() where id = p_sid and last_seen_at < now() - interval '1 minute';
  return jsonb_build_object('active', true, 'role', v_role ->> 'role', 'functions', v_role -> 'functions', 'mv', (v_role ->> 'mv')::int,
                            'sfa', floor(extract(epoch from s.second_factor_at))::bigint);
end $$;

-- The claims of the 60-second actor token sent with a page read or an action (7.1), or null without access.
create function app.actor_claims(p_sid uuid, p_business text) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare s hub.session; v_role jsonb;
begin
  s := app._session_live(p_sid);
  if s.id is null or s.aal <> 'aal2' then return null; end if;
  v_role := app._role_in(s.staff_id, p_business);
  if v_role is null then return null; end if;
  return jsonb_build_object('sub', s.staff_id, 'sid', s.id, 'aud', p_business, 'role', v_role ->> 'role', 'aal', s.aal);
end $$;

select app._lock_tables();
select app.attach_audit();
select app._grant_server();
