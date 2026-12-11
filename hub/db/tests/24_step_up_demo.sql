-- 24: step-up (second factor at or after a time) and the App Review demo login (REQ-097).
select test.suite('24 step-up and demo');

select test.mk_business('boook');
select test.mk_staff('real_pat');
select test.grant(test.id('staff:real_pat'), 'boook', 'finance');

-- step-up
select test.mk_session(test.id('staff:real_pat')) as sid \gset
set role hub_app;
select test.ok('a second factor passed now is at or after an hour ago', app.second_factor_since(:'sid'::uuid, now() - interval '1 hour'));
select test.ok('a warm session does not satisfy a step-up that began after its second factor', not app.second_factor_since(:'sid'::uuid, now() + interval '1 second'));
select test.ok('an unknown session never satisfies it', not app.second_factor_since(gen_random_uuid(), now() - interval '1 hour'));
reset role;
update hub.session set aal = 'aal1' where id = :'sid'::uuid;
select test.ok('an aal1 session never satisfies it', not app.second_factor_since(:'sid'::uuid, now() - interval '1 hour'));

-- the demo account: the owner step (as hub_owner, not the web app)
select test.throws('provisioning needs the demo_reviewer role declared by the brand',
  $q$select app._demo_provision('demo@example.test', 'Demo Reviewer', 'scrypt$test', 14)$q$, 'demo_reviewer role');
select app.sync_meta('boook', jsonb_build_object('roles', jsonb_build_array(jsonb_build_object('role', 'demo_reviewer', 'label', 'Demo reviewer'), jsonb_build_object('role', 'admin', 'label', 'Admin', 'is_admin', true))));
select test.throws('days above 30 are refused', $q$select app._demo_provision('demo@example.test', 'Demo Reviewer', 'scrypt$test', 31)$q$, 'Days must be');
select app._demo_provision('demo@example.test', 'Demo Reviewer', 'scrypt$test', 14) as demo \gset
select test.eq('the demo account is invited, flagged and expires', (select status || ':' || is_demo || ':' || (demo_expires_at between now() + interval '13 days' and now() + interval '15 days') from hub.staff where id = :'demo'::uuid), 'invited:true:true');
select test.eq('it holds boook demo_reviewer only', (select string_agg(business || ':' || role, ',') from hub.membership where staff_id = :'demo'::uuid), 'boook:demo_reviewer');
select app.sync_meta('zilly', jsonb_build_object('roles', jsonb_build_array(jsonb_build_object('role', 'demo_reviewer', 'label', 'Demo reviewer'))));
select app._demo_provision('demo2@example.test', 'Demo Two', 'scrypt$test', 7, 'zilly') as demo2 \gset
select test.eq('another brand gets its own demo account', (select string_agg(business || ':' || role, ',') from hub.membership where staff_id = :'demo2'::uuid), 'zilly:demo_reviewer');
select test.throws('a brand without the role declared is refused', $q$select app._demo_provision('demo3@example.test', 'X', 'scrypt$test', 7, 'nobody')$q$, 'demo_reviewer role');
select test.eq('the switch is off by default', (select value #>> '{}' from hub.setting where key = 'demo.enabled'), 'false');
select test.throws('only the demo role', format($q$insert into hub.membership (staff_id, business, role) values (%L, 'boook', 'admin')$q$, :'demo'), 'demo_reviewer role only');
select test.throws('one business only', format($q$insert into hub.membership (staff_id, business, role) values (%L, 'zilly', 'demo_reviewer')$q$, :'demo'), 'one business only');
select test.throws('a real account cannot hold the demo role', format($q$insert into hub.membership (staff_id, business, role) values (%L, 'boook', 'demo_reviewer')$q$, test.id('staff:real_pat')), 'demo accounts only');
select test.throws('provisioning refuses a real account email', $q$select app._demo_provision('real_pat@example.test', 'X', 'scrypt$test', 5)$q$, 'real account');
select test.throws('a demo account cannot become the owner', format($q$update hub.staff set is_owner = true where id = %L$q$, :'demo'));
select test.throws('a real account cannot become a demo account', format($q$update hub.staff set is_demo = true, demo_expires_at = now() + interval '1 day' where id = %L$q$, test.id('staff:real_pat')));

-- switch off: no sign-in, no second step
select test.mk_session(test.id('staff:real_pat'), 'aal1') as rsid \gset
set role hub_app;
select test.eq('with the switch off a right password opens nothing', app.signin_finish(:'demo'::uuid, true, 'ip-demo', 'ua') ->> 'ok', 'false');
reset role;
select app._demo_switch(true);
set role hub_app;
select app.signin_finish(:'demo'::uuid, true, 'ip-demo', 'ua') ->> 'sid' as dsid \gset
select test.ok('with the switch on a right password opens a session', :'dsid' is not null);
select test.ok('the session shows it is a demo session', (app.session_get(:'dsid'::uuid) ->> 'is_demo')::boolean);
select test.eq('it cannot enrol an authenticator', app.totp_enrol_secret(:'dsid'::uuid, '\x01'::bytea), false);
select test.ok('the demo code is capped per account', app.demo_code_try(:'dsid'::uuid));
select test.eq('the second step passes', app.demo_second_factor(:'dsid'::uuid) ->> 'ok', 'true');
select test.eq('a real account cannot use the demo second step', app.demo_second_factor(:'rsid'::uuid) ->> 'error', 'not_demo');
reset role;
select test.eq('and the session is aal2 with a fresh second factor', (select aal || ':' || app.second_factor_since(:'dsid'::uuid, now() - interval '1 minute') from hub.session where id = :'dsid'::uuid), 'aal2:true');
select test.eq('the demo staff status stays invited, so staff lists skip it', (select status from hub.staff where id = :'demo'::uuid), 'invited');

-- one switch ends the live session at once
select app._demo_switch(false);
select test.ok('off: the live session is gone', (select app._session_live(:'dsid'::uuid)).id is null);
select app._demo_switch(true);
select test.ok('on again: it lives', (select app._session_live(:'dsid'::uuid)).id is not null);
-- expiry ends it too
update hub.staff set demo_expires_at = now() - interval '1 second' where id = :'demo'::uuid;
select test.ok('expired: the live session is gone', (select app._session_live(:'dsid'::uuid)).id is null);
select test.eq('expired: sign-in refused', (select app.signin_finish(:'demo'::uuid, true, 'ip-demo', 'ua') ->> 'ok'), 'false');
select test.ok('the switch and provision are in the audit log', (select count(*) from hub.audit_log where action in ('demo_switch', 'demo_provision')) >= 4);
select test.eq('the web app cannot call the owner steps', (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname in ('_demo_provision', '_demo_switch') and has_function_privilege('hub_app', p.oid, 'execute')), 0::bigint);
