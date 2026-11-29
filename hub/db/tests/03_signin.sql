-- 03: sign-in at the hub (6.3, 10.4): lockout, per-address limit, second factor enrolment, code reuse, recovery codes,
-- idle timeout, suspension. Called as hub_app, the way the server calls them.
select test.suite('03 sign-in');

select test.mk_staff('ana_admin');
select test.mk_staff('new_hire', false, false);
set role hub_app;

-- step 1 and 2
select test.eq('an unknown email returns no staff id', app.signin_start('nobody@example.test', 'ip-a') ->> 'staff_id', null);
select test.eq('a known email returns its hash for the scrypt check', app.signin_start('ana_admin@example.test', 'ip-a') ->> 'password_hash', 'scrypt$test');
select test.eq('email matching ignores case', app.signin_start('ANA_ADMIN@example.test', 'ip-a') ->> 'staff_id', test.id('staff:ana_admin')::text);

select test.eq('wrong password 1', app.signin_finish(test.id('staff:ana_admin'), false, 'ip-a', 'ua') ->> 'locked', 'false');
select app.signin_finish(test.id('staff:ana_admin'), false, 'ip-a', 'ua');
select app.signin_finish(test.id('staff:ana_admin'), false, 'ip-a', 'ua');
select test.eq('wrong password 4 does not lock', app.signin_finish(test.id('staff:ana_admin'), false, 'ip-a', 'ua') ->> 'locked', 'false');
select test.eq('wrong password 5 locks the account', app.signin_finish(test.id('staff:ana_admin'), false, 'ip-a', 'ua') ->> 'locked', 'true');
select test.eq('a right password while locked is refused', app.signin_finish(test.id('staff:ana_admin'), true, 'ip-a', 'ua') ->> 'ok', 'false');
select test.eq('signin_start says locked', app.signin_start('ana_admin@example.test', 'ip-b') ->> 'locked', 'true');
reset role;
select test.eq('each wrong password is an audit row', (select count(*) from hub.audit_log where action = 'sign_in_failed' and target_id = test.id('staff:ana_admin')::text), 6::bigint);
select test.ok('the lock lasts 15 minutes', (select locked_until between now() + interval '14 minutes' and now() + interval '16 minutes' from hub.staff where id = test.id('staff:ana_admin')));
update hub.staff set locked_until = now() - interval '1 second' where id = test.id('staff:ana_admin');
delete from app.rate_limit_hits where key like 'pwfail:%';
set role hub_app;

select test.eq('a right password opens an aal1 session', (app.signin_finish(test.id('staff:ana_admin'), true, 'ip-a', 'ua') ->> 'ok'), 'true');
reset role;
select test.eq('the session is aal1 for 12 hours',
  (select aal || ':' || (expires_at between now() + interval '11 hours 59 minutes' and now() + interval '12 hours 1 minute') from hub.session where staff_id = test.id('staff:ana_admin') order by created_at desc limit 1), 'aal1:true');
select test.eq('the failure count is reset', (select failed_count from hub.staff where id = test.id('staff:ana_admin')), 0);

-- per address: 20 attempts an hour
do $$ begin for i in 1..20 loop perform app.signin_start(('x' || i || '@example.test')::citext, 'ip-flood'); end loop; end $$;
select test.eq('the 21st attempt from one address in an hour is refused', app.signin_start('ana_admin@example.test', 'ip-flood') ->> 'error', 'rate_limited');

-- second factor: enrolment
do $$
declare v_sid uuid := ((app.signin_finish(test.id('staff:new_hire'), true, 'ip-c', 'ua')) ->> 'sid')::uuid;
        codes text[] := array(select md5('code' || g) from generate_series(1, 10) g);
begin
  perform test.eq('a new hire signs in with enrolled = false', (select totp_confirmed_at is null from hub.staff where id = test.id('staff:new_hire')), true);
  perform test.eq('session_get says aal1 and not enrolled', (app.session_get(v_sid) ->> 'aal') || ':' || (app.session_get(v_sid) ->> 'enrolled'), 'aal1:false');
  perform test.eq('the secret is stored for enrolment', app.totp_enrol_secret(v_sid, '\x0102'::bytea), true);
  perform test.eq('enrolment without the ten recovery codes is refused', app.totp_pass(v_sid, 1000) ->> 'error', 'recovery_codes_needed');
  perform test.eq('enrolment with a right code and ten codes passes', app.totp_pass(v_sid, 1000, codes) ->> 'ok', 'true');
  perform test.eq('the session is now aal2', app.session_get(v_sid) ->> 'aal', 'aal2');
  perform test.eq('the account is active', (select status from hub.staff where id = test.id('staff:new_hire')), 'active');
  perform test.eq('ten recovery codes are stored hashed', (select count(*) from hub.staff_recovery_code where staff_id = test.id('staff:new_hire')), 10::bigint);
  perform test.eq('the secret cannot be replaced once confirmed', app.totp_enrol_secret(v_sid, '\x0303'::bytea), false);
  perform test.eq('the same code (same time step) cannot be used again', app.totp_pass(v_sid, 1000) ->> 'error', 'reused');
  perform test.eq('an earlier step is a reuse too', app.totp_pass(v_sid, 999) ->> 'error', 'reused');
  perform test.eq('the next step passes', app.totp_pass(v_sid, 1001) ->> 'ok', 'true');
  perform test.eq('a recovery code works once', app.recovery_use(v_sid, md5('code3')) ->> 'ok', 'true');
  perform test.eq('the same recovery code fails the second time', app.recovery_use(v_sid, md5('code3')) ->> 'ok', 'false');
end $$;

-- five wrong codes end the session
do $$
declare v_sid uuid := test.mk_session(test.id('staff:ana_admin'), 'aal1'); r jsonb;
begin
  for i in 1..4 loop r := app.totp_fail(v_sid); end loop;
  perform test.eq('four wrong codes keep the session', r ->> 'ended', 'false');
  perform test.eq('the fifth wrong code ends it', app.totp_fail(v_sid) ->> 'ended', 'true');
  perform test.eq('the session is gone', app.session_get(v_sid), null);
end $$;

-- idle 30 minutes, and suspension
do $$
declare v_sid uuid := test.mk_session(test.id('staff:ana_admin'));
begin
  update hub.session set last_seen_at = now() - interval '31 minutes' where id = v_sid;
  perform test.eq('a session idle 31 minutes is ended', app.session_get(v_sid), null);
  perform test.eq('and marked idle', (select revoke_reason from hub.session where id = v_sid), 'idle');
end $$;
select test.mk_staff('olive_owner', true);
do $$
declare v_sid uuid := test.mk_session(test.id('staff:ana_admin'));
begin
  perform app.staff_set_status(test.id('staff:olive_owner'), test.id('staff:ana_admin'), 'suspended');
  perform test.eq('suspending revokes every session in the same transaction',
    (select count(*) from hub.session where staff_id = test.id('staff:ana_admin') and revoked_at is null), 0::bigint);
  perform test.eq('a suspended person cannot sign in even with the right password', app.signin_finish(test.id('staff:ana_admin'), true, 'ip-d', 'ua') ->> 'ok', 'false');
  perform app.staff_set_status(test.id('staff:olive_owner'), test.id('staff:ana_admin'), 'active');
end $$;
select test.throws('only the owner suspends', format('select app.staff_set_status(%L, %L, ''suspended'')', test.id('staff:new_hire'), test.id('staff:ana_admin')), 'Only the owner');

-- the owner resets a lost device
do $$
declare v_sid uuid := test.mk_session(test.id('staff:new_hire')); r jsonb;
begin
  r := app.second_factor_reset(test.id('staff:olive_owner'), test.id('staff:new_hire'));
  perform test.eq('the reset returns the address to notify', r ->> 'email', 'new_hire@example.test');
  perform test.eq('the reset clears the secret and codes and ends sessions',
    (select (totp_secret_enc is null and totp_confirmed_at is null)::text from hub.staff where id = test.id('staff:new_hire'))
    || ':' || (select count(*) from hub.staff_recovery_code where staff_id = test.id('staff:new_hire'))
    || ':' || (app.session_get(v_sid) is null), 'true:0:true');
end $$;
reset role;
select test.ok('the reset is audited as second_factor_reset', exists (select 1 from hub.audit_log where action = 'second_factor_reset' and actor_staff = test.id('staff:olive_owner')));
