-- 33: one customer login across the brands (0033, REQ-114): the emailed code (expiry, tries, reuse, other browser, rate
-- limits), sessions, the first share per brand, the one-time brand code (audience, reuse, expiry, PKCE), the switches,
-- closing, the outbox kept apart from staff mail, housekeeping, and the wall between customers and staff.
select test.suite('33 customer login');
create temp table audit_start as select coalesce(max(id), 0) id from hub.audit_log;

create function pg_temp.h(t text) returns text language sql immutable as $$ select encode(digest(t, 'sha256'), 'hex') $$;
-- one full sign-in from browser b: ask, type the right code, session token s
create function pg_temp.sign_in(e text, b text, s text) returns text language plpgsql as $$
declare r jsonb;
begin
  delete from hub.customer_code where browser_hash = pg_temp.h(b);
  r := app.customer_code_request(e, pg_temp.h(b), pg_temp.h('c:' || b), '123456', 'ip-' || b);
  if not (r ->> 'ok')::boolean then return r ->> 'error'; end if;
  r := app.customer_code_use(pg_temp.h(b), pg_temp.h('c:' || b), pg_temp.h(s), null, 'Test browser');
  return coalesce(r ->> 'error', 'ok');
end $$;
create function pg_temp.auth(s text, biz text, code text, challenge text default null, agreed boolean default false) returns jsonb language sql as $$
  select app.customer_authorize(pg_temp.h(s), biz, 'nonce-0123456789abcdef', pg_temp.h(code), challenge, agreed) $$;

select test.mk_business('cusone');
select test.mk_business('custwo');
select test.mk_staff('cus_owner', true);
select test.mk_staff('cus_staff');

-- the switches
select test.eq('with no business switched on, no code is made', app.customer_code_request('ann@example.test', pg_temp.h('b1'), pg_temp.h('x'), '111111', 'ip1') ->> 'error', 'switched_off');
select test.throws('only the owner switches it on', format('select app.customer_switch(%L, ''cusone'', true)', test.id('staff:cus_staff')), 'owner');
select test.throws('an unknown business cannot be switched on', format('select app.customer_switch(%L, ''nobody'', true)', test.id('staff:cus_owner')), 'not known');
select app.customer_switch(test.id('staff:cus_owner'), 'cusone', true);
select app.customer_switch(test.id('staff:cus_owner'), 'custwo', true);
select test.eq('a customer goes back to the business''s own site', app.customer_brand('cusone') ->> 'redirect', 'https://cusone.example.test/account/almash/callback');
select test.throws('the return address cannot be set by hand', 'update hub.business set customer_redirect = ''https://evil.example.test/x'' where slug = ''cusone''');
select test.eq('an unknown brand is null', app.customer_brand('nobody'), null::jsonb);

-- the code: asked for as the server role
set role hub_app;
select test.eq('a code is made for a new address', app.customer_code_request('Ann@Example.test ', pg_temp.h('b1'), pg_temp.h('right'), '111111', 'ip1') ->> 'ok', 'true');
select test.eq('an address that is not one is refused', app.customer_code_request('ann at example', pg_temp.h('b2'), pg_temp.h('x'), '111111', 'ip1') ->> 'error', 'bad_email');
select test.eq('a look-alike letter in an address is refused: ' || e, app.customer_code_request(e, pg_temp.h('b3'), pg_temp.h('x'), '111111', 'ip1') ->> 'error', 'bad_email')
  from unnest(array[U&'\0430nn@example.test', U&'ann@ex\0430mple.test', 'ann@example.test,bob', '"ann"@example.test', '<ann@example.test>']) e;
select test.eq('asking again at once waits', app.customer_code_request('ann@example.test', pg_temp.h('b1'), pg_temp.h('x'), '111111', 'ip1') ->> 'error', 'wait');
select test.eq('the page opened again knows the address', app.customer_code_state(pg_temp.h('b1')) ->> 'email', 'ann@example.test');
select test.eq('another browser knows nothing', app.customer_code_state(pg_temp.h('b9')), null::jsonb);
select test.eq('the right code in another browser is refused', app.customer_code_use(pg_temp.h('b9'), pg_temp.h('right'), pg_temp.h('s0'), null, 'x') ->> 'error', 'expired');
select test.eq('a wrong code says how many tries are left', app.customer_code_use(pg_temp.h('b1'), pg_temp.h('wrong'), pg_temp.h('s0'), null, 'x') ->> 'left', '4');
select test.eq('the right code signs in', app.customer_code_use(pg_temp.h('b1'), pg_temp.h('right'), pg_temp.h('s1'), null, 'Test browser') ->> 'ok', 'true');
select test.eq('the code works once', app.customer_code_use(pg_temp.h('b1'), pg_temp.h('right'), pg_temp.h('s2'), null, 'x') ->> 'error', 'expired');
select test.eq('the session knows the person', app.customer_session_get(pg_temp.h('s1')) ->> 'email', 'ann@example.test');
select test.eq('an unknown session is null', app.customer_session_get(pg_temp.h('nope')), null::jsonb);
select test.eq('hub_app cannot read customers directly', test.visible('select * from hub.customer_identity'), -1::bigint);
reset role;
select test.ok('a session lasts 24 hours', (select expires_at - created_at = interval '24 hours' from hub.customer_session where token_hash = pg_temp.h('s1')));

do $$
declare r jsonb; known jsonb; fresh jsonb;
begin
  perform app.customer_code_request('five@example.test', pg_temp.h('b5'), pg_temp.h('right5'), '222222', 'ip5');
  for i in 1..5 loop r := app.customer_code_use(pg_temp.h('b5'), pg_temp.h('bad' || i), pg_temp.h('s5'), null, 'x'); end loop;
  perform test.eq('the fifth wrong try ends the code', r ->> 'error', 'too_many');
  perform test.eq('after that the right code is refused too', app.customer_code_use(pg_temp.h('b5'), pg_temp.h('right5'), pg_temp.h('s5'), null, 'x') ->> 'error', 'expired');
  perform test.eq('and no login was made', (select count(*) from hub.customer_identity where email = 'five@example.test'), 0::bigint);

  perform app.customer_code_request('late@example.test', pg_temp.h('b6'), pg_temp.h('right6'), '333333', 'ip6');
  perform test.ok('a code lives 10 minutes', (select expires_at - created_at = interval '10 minutes' from hub.customer_code where browser_hash = pg_temp.h('b6')));
  update hub.customer_code set expires_at = now() - interval '1 second' where browser_hash = pg_temp.h('b6');
  perform test.eq('an old code is refused', app.customer_code_use(pg_temp.h('b6'), pg_temp.h('right6'), pg_temp.h('s6'), null, 'x') ->> 'error', 'expired');

  -- a known, an unknown and a bouncing address: the same answer, apart from the id of the queued mail
  perform app.email_suppress('bounces@example.test', 'bounce');
  known := app.customer_code_request('ann@example.test', pg_temp.h('b7'), pg_temp.h('x'), '444444', 'ip7') - 'mail';
  fresh := app.customer_code_request('never-seen@example.test', pg_temp.h('b8'), pg_temp.h('x'), '444444', 'ip7') - 'mail';
  perform test.eq('a known and an unknown address get the same answer', known, fresh);
  perform test.eq('so does an address that bounces', app.customer_code_request('bounces@example.test', pg_temp.h('b10'), pg_temp.h('x'), '444444', 'ip7') - 'mail', fresh);
  perform test.eq('and nothing is sent to it', (select status from hub.email_outbox where to_email = 'bounces@example.test'), 'suppressed');
end $$;

-- rate limits: per address, per connection, and for the whole hub
do $$
declare r jsonb;
begin
  for i in 1..5 loop r := app.customer_code_request('busy@example.test', pg_temp.h('busy' || i), pg_temp.h('x'), '555555', 'ip-busy'); end loop;
  perform test.eq('five codes in 15 minutes for one address pass', r ->> 'ok', 'true');
  perform test.eq('the sixth is refused, from any browser', app.customer_code_request('BUSY@example.test', pg_temp.h('busy6'), pg_temp.h('x'), '555555', 'ip-busy') ->> 'error', 'rate_limited');
  perform test.eq('the person themselves, on another connection, still gets a code', app.customer_code_request('busy@example.test', pg_temp.h('busy7'), pg_temp.h('x'), '555555', 'ip-home') ->> 'ok', 'true');
  for i in 1..20 loop r := app.customer_code_request('many' || i || '@example.test', pg_temp.h('many' || i), pg_temp.h('x'), '555555', 'ip-many'); end loop;
  perform test.eq('twenty codes an hour from one connection pass', r ->> 'ok', 'true');
  perform test.eq('the next is refused', app.customer_code_request('many21@example.test', pg_temp.h('many21'), pg_temp.h('x'), '555555', 'ip-many') ->> 'error', 'rate_limited');
  update hub.setting set value = value || '{"codes_per_hour": 1}' where key = 'customer.login';
  perform test.eq('the hub-wide limit holds', app.customer_code_request('all@example.test', pg_temp.h('all'), pg_temp.h('x'), '555555', 'ip-all') ->> 'error', 'rate_limited');
  perform test.eq('and the owner is told', (select count(*)::int from hub.alert where ext_id = 'hub:customer-codes' and cleared_at is null), 1);
  update hub.setting set value = value || '{"codes_per_hour": 100000}' where key = 'customer.login';
end $$;

-- many wrong codes in an hour tell the owner
do $$
begin
  update hub.setting set value = value || '{"wrong_per_hour": 1}' where key = 'customer.login';
  perform app.customer_code_request('guess@example.test', pg_temp.h('guess'), pg_temp.h('right'), '12345678', 'ip-guess');
  perform app.customer_code_use(pg_temp.h('guess'), pg_temp.h('w1'), pg_temp.h('sg'), null, 'x');
  perform app.customer_code_use(pg_temp.h('guess'), pg_temp.h('w2'), pg_temp.h('sg'), null, 'x');
  perform test.eq('many wrong codes raise an alert', (select count(*)::int from hub.alert where ext_id like 'hub:customer-wrong-codes:%' and cleared_at is null), 1);
  update hub.setting set value = value - 'wrong_per_hour' where key = 'customer.login';
end $$;
select test.throws('a code of 7 digits is refused', 'select app.customer_code_request(''seven@example.test'', ''b'', ''c'', ''1234567'', ''ip-seven'')', '8 digits');

-- the email
select test.ok('the code is in the subject and in both bodies', (select subject like '111111 %' and html like '%>111111</p>%' and text like '%111111%' from hub.email_outbox where to_email = 'ann@example.test' order by created_at limit 1));
select test.ok('in large type, in the Almash layout', (select html like '%font:700 34px/44px%>111111</p>%' and html like '%#C0392B;">Almash</td>%' from hub.email_outbox where to_email = 'ann@example.test' order by created_at limit 1));
do $$
declare v_id uuid; r jsonb; n int;
begin
  perform test.eq('the staff sender never sees a sign-in code', (select count(*) from jsonb_array_elements(app.outbox_due(100) -> 'rows') x where x ->> 'category' = 'customer'), 0::bigint);
  v_id := (app.customer_code_request('mail@example.test', pg_temp.h('mail'), pg_temp.h('x'), '666666', 'ip-mail') ->> 'mail')::uuid;
  r := app.customer_mail_take(v_id);
  perform test.eq('the code just asked for is taken alone', jsonb_array_length(r -> 'rows') || '/' || (r -> 'rows' -> 0 ->> 'to'), '1/mail@example.test');
  perform test.eq('taking it again finds nothing: it is never sent twice', jsonb_array_length(app.customer_mail_take(v_id) -> 'rows'), 0);
  n := (app.outbox_due() ->> 'ses_today')::int;
  perform app.outbox_result(v_id, '{"status": "sent", "message_id": "m"}');
  perform test.eq('a sent code does not use up the staff mail cap', (app.outbox_due() ->> 'ses_today')::int, n);
  v_id := (app.customer_code_request('slow@example.test', pg_temp.h('slow'), pg_temp.h('x'), '666666', 'ip-mail') ->> 'mail')::uuid;
  update hub.email_outbox set created_at = now() - interval '11 minutes' where id = v_id;
  perform app.customer_mail_take();
  perform test.eq('a code that ran out is not sent', (select status from hub.email_outbox where id = v_id), 'failed');
  perform app.customer_mail_take();
  perform test.eq('no code stays in the outbox once it was sent or ran out', (select count(*) from hub.email_outbox where category = 'customer' and status <> 'queued' and (subject || html || text) ~ '[0-9]{6}'), 0::bigint);
end $$;

-- opening a brand
select test.eq('without a session: sign in first', pg_temp.auth('nope', 'cusone', 'a0') ->> 'error', 'sign_in');
select test.eq('the first time the person agrees first', pg_temp.auth('s1', 'cusone', 'a1') ->> 'error', 'agree');
select test.eq('and no code was made', (select count(*) from hub.customer_sso_code), 0::bigint);
select test.eq('after agreeing there is a code and the registered address', pg_temp.auth('s1', 'cusone', 'a2', null, true) ->> 'redirect', 'https://cusone.example.test/account/almash/callback');
select test.eq('the next time nothing is asked', pg_temp.auth('s1', 'cusone', 'a3') ->> 'ok', 'true');
select test.eq('another brand asks for itself', pg_temp.auth('s1', 'custwo', 'a4') ->> 'error', 'agree');
select test.eq('the share is audited once, by id', (select count(*) from hub.audit_log where action = 'customer_share' and business = 'cusone'), 1::bigint);

-- the exchange
select test.eq('another brand cannot trade the code', app.customer_exchange('custwo', pg_temp.h('a2')) ->> 'error', 'invalid_code');
select test.eq('and the try spent it', app.customer_exchange('cusone', pg_temp.h('a2')) ->> 'error', 'invalid_code');
select test.eq('the claims are the audience, the address, the id and the nonce, nothing else',
  (select (select string_agg(k, ',' order by k) from jsonb_object_keys(c) k) || '/' || (c ->> 'aud') || '/' || (c ->> 'email') || '/' || (c ->> 'nonce') from (select app.customer_exchange('cusone', pg_temp.h('a3')) -> 'claims' c) x),
  'aud,email,nonce,sub/cusone/ann@example.test/nonce-0123456789abcdef');
select test.eq('a code works once', app.customer_exchange('cusone', pg_temp.h('a3')) ->> 'error', 'invalid_code');
select pg_temp.auth('s1', 'cusone', 'a5');
select test.ok('it lives 60 seconds', (select expires_at <= now() + interval '60 seconds' from hub.customer_sso_code where code_hash = pg_temp.h('a5')));
update hub.customer_sso_code set expires_at = now() - interval '1 second' where code_hash = pg_temp.h('a5');
select test.eq('an old one is refused', app.customer_exchange('cusone', pg_temp.h('a5')) ->> 'error', 'invalid_code');
-- the native app's PKCE challenge
select pg_temp.auth('s1', 'cusone', 'p' || i, repeat('A', 43)) from generate_series(1, 3) i;
select test.eq('an app code without the verifier is refused', app.customer_exchange('cusone', pg_temp.h('p1')) ->> 'error', 'invalid_code');
select test.eq('with the wrong one too', app.customer_exchange('cusone', pg_temp.h('p2'), repeat('B', 43)) ->> 'error', 'invalid_code');
select test.eq('with the right one it works', app.customer_exchange('cusone', pg_temp.h('p3'), repeat('A', 43)) ->> 'ok', 'true');
select pg_temp.auth('s1', 'cusone', 'p4');
select test.eq('a web code presented with a verifier is refused', app.customer_exchange('cusone', pg_temp.h('p4'), repeat('A', 43)) ->> 'error', 'invalid_code');

-- off means off, also for a code already made
select pg_temp.auth('s1', 'cusone', 'o1'); select pg_temp.auth('s1', 'cusone', 'o2'); select pg_temp.auth('s1', 'cusone', 'o3');
select app.customer_switch(test.id('staff:cus_owner'), 'cusone', false);
select test.eq('business off: no new code', pg_temp.auth('s1', 'cusone', 'o9') ->> 'error', 'switched_off');
select test.eq('business off: a waiting code is refused', app.customer_exchange('cusone', pg_temp.h('o1')) ->> 'error', 'switched_off');
select app.customer_switch(test.id('staff:cus_owner'), 'cusone', true);
update hub.business set status = 'paused' where slug = 'cusone';
select test.eq('a paused business is off', app.customer_exchange('cusone', pg_temp.h('o2')) ->> 'error', 'switched_off');
update hub.business set status = 'live' where slug = 'cusone';
select app.customer_switch(test.id('staff:cus_owner'), null, false);
select test.eq('hub off: a waiting code is refused', app.customer_exchange('cusone', pg_temp.h('o3')) ->> 'error', 'switched_off');
select test.eq('hub off: no email code', app.customer_code_request('off@example.test', pg_temp.h('off'), pg_temp.h('x'), '777777', 'ip-off') ->> 'error', 'switched_off');
select app.customer_switch(test.id('staff:cus_owner'), null, true);
select test.ok('the switch is audited with who', exists (select 1 from hub.audit_log where target_kind = 'business' and target_id = 'cusone' and actor_staff = test.id('staff:cus_owner') and detail -> 'after' ->> 'customer_login' = 'true'));

-- sessions
select test.eq('a second device', pg_temp.sign_in('ann@example.test', 'd2', 's-d2'), 'ok');
select test.eq('a third', pg_temp.sign_in('ann@example.test', 'd3', 's-d3'), 'ok');
select test.eq('somebody else', pg_temp.sign_in('ben@example.test', 'd4', 's-ben'), 'ok');
select test.eq('one address is one login', (select count(*) from hub.customer_identity where email = 'ann@example.test'), 1::bigint);
select test.eq('the page lists the brand and the three devices, this one first',
  (select (h -> 'brands' -> 0 ->> 'name') || '/' || jsonb_array_length(h -> 'sessions') || '/' || (h -> 'sessions' -> 0 ->> 'current') from (select app.customer_home(pg_temp.h('s1')) h) x), 'Cusone/3/true');
select app.customer_signout(pg_temp.h('s-ben'), 'one', (select id from hub.customer_session where token_hash = pg_temp.h('s-d2')));
select test.ok('nobody can end another person''s session', app.customer_session_get(pg_temp.h('s-d2')) is not null);
select app.customer_signout(pg_temp.h('s1'), 'one', (select id from hub.customer_session where token_hash = pg_temp.h('s-d2')));
select test.eq('one device signed out', app.customer_session_get(pg_temp.h('s-d2')), null::jsonb);
select pg_temp.auth('s-d3', 'cusone', 'gone');
select app.customer_signout(pg_temp.h('s1'), 'everywhere');
select test.eq('signed out everywhere', app.customer_session_get(pg_temp.h('s-d3')), null::jsonb);
select test.eq('and a waiting brand code of that session is dead', app.customer_exchange('cusone', pg_temp.h('gone')) ->> 'error', 'session_ended');
select test.ok('another person stays signed in', app.customer_session_get(pg_temp.h('s-ben')) is not null);
do $$
begin
  perform app.customer_code_request('cat@example.test', pg_temp.h('d4'), pg_temp.h('c2'), '888888', 'ip-d4');
  perform app.customer_code_use(pg_temp.h('d4'), pg_temp.h('c2'), pg_temp.h('s-cat'), pg_temp.h('s-ben'), 'x');
  perform test.eq('signing in as someone else ends the session this browser had', app.customer_session_get(pg_temp.h('s-ben')), null::jsonb);
  update hub.customer_session set expires_at = now() - interval '1 second' where token_hash = pg_temp.h('s-cat');
  perform test.eq('an expired session is refused', app.customer_session_get(pg_temp.h('s-cat')), null::jsonb);
end $$;

-- closing
select test.eq('sign in to close', pg_temp.sign_in('dan@example.test', 'd5', 's-dan'), 'ok');
select pg_temp.auth('s-dan', 'cusone', 'c1', null, true);
select app.customer_code_request('dan@example.test', pg_temp.h('d6'), pg_temp.h('late'), '999999', 'ip-d6');
create temp table closed_dan as select id from hub.customer_identity where email = 'dan@example.test';
select test.eq('the login closes', app.customer_close(pg_temp.h('s-dan')), true);
select test.eq('its session ends', app.customer_session_get(pg_temp.h('s-dan')), null::jsonb);
select test.eq('its waiting brand code is gone', app.customer_exchange('cusone', pg_temp.h('c1')) ->> 'error', 'invalid_code');
select test.eq('its waiting email code is gone', app.customer_code_use(pg_temp.h('d6'), pg_temp.h('late'), pg_temp.h('x'), null, 'x') ->> 'error', 'expired');
select test.eq('the address and the brands are removed', (select (i.email is null) || '/' || (select count(*) from hub.customer_brand b where b.identity_id = i.id) from hub.customer_identity i join closed_dan c on c.id = i.id), 'true/0');
select test.eq('the same address can start again', pg_temp.sign_in('dan@example.test', 'd7', 's-dan2'), 'ok');
select test.ok('as a new login that shares nothing yet', pg_temp.auth('s-dan2', 'cusone', 'c2') ->> 'error' = 'agree' and not exists (select 1 from hub.customer_identity i join closed_dan c on c.id = i.id where i.email is not null));

-- the wall between customers and staff
select test.eq('sign in with a staff address', pg_temp.sign_in('cus_owner@example.test', 'd8', 's-owner'), 'ok');
select test.eq('makes no staff session', (select count(*) from hub.session where staff_id = test.id('staff:cus_owner')), 0::bigint);
select test.eq('a customer session id is no staff session', app.session_get((select id from hub.customer_session where token_hash = pg_temp.h('s-owner'))), null::jsonb);
select test.eq('a customer session id gets no staff code', app.sso_authorize((select id from hub.customer_session where token_hash = pg_temp.h('s-owner')), 'cusone', 'nonce-0123456789abcdef', pg_temp.h('w1')) ->> 'error', 'sign_in');
select pg_temp.auth('s-owner', 'cusone', 'w2', null, true);
select test.eq('the staff exchange refuses a customer code', app.sso_exchange('cusone', pg_temp.h('w2')) ->> 'error', 'invalid_code');
do $$
declare v_sid uuid := test.mk_session(test.id('staff:cus_owner'));
begin
  perform app.sso_authorize(v_sid, 'cusone', 'nonce-0123456789abcdef', pg_temp.h('w3'));
  perform test.eq('the customer exchange refuses a staff code', app.customer_exchange('cusone', pg_temp.h('w3')) ->> 'error', 'invalid_code');
  perform test.eq('a staff session id is no customer session', app.customer_session_get(pg_temp.h(v_sid::text)), null::jsonb);
end $$;
select test.eq('no customer function reads a staff table',
  (select string_agg(p.proname, ',') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'app' and p.proname ~ '^_?customer_' and p.prosrc ~ 'hub\.(staff|session|membership|sso_code|person)\M'), null);

-- 30 openings a minute per session
do $$
declare r jsonb;
begin
  perform pg_temp.sign_in('fast@example.test', 'd9', 's-fast');
  for i in 1..30 loop r := pg_temp.auth('s-fast', 'cusone', 'f' || i, null, true); end loop;
  perform test.eq('thirty openings a minute pass', r ->> 'ok', 'true');
  perform test.eq('the next is refused', pg_temp.auth('s-fast', 'cusone', 'f31') ->> 'error', 'rate_limited');
end $$;

create temp table cus_mail as select to_email from hub.email_outbox where category = 'customer' and to_email <> 'cus_owner@example.test';
select test.ok('codes were mailed', (select count(*) > 20 from cus_mail));
-- housekeeping, and no address in the log that is never deleted
update hub.customer_code set expires_at = now() - interval '2 hours';
update hub.customer_sso_code set expires_at = now() - interval '2 hours';
update hub.customer_session set revoked_at = now() - interval '8 days' where token_hash = pg_temp.h('s-dan');
update hub.customer_identity set closed_at = now() - interval '31 days' where id in (select id from closed_dan);
update hub.email_outbox set created_at = now() - interval '2 days' where category = 'customer';
select app.tick_clean();
select test.eq('old codes, sessions, closed logins and code emails are deleted by the tick',
  (select count(*) from hub.customer_code) + (select count(*) from hub.customer_sso_code) + (select count(*) from hub.customer_session where token_hash = pg_temp.h('s-dan'))
  + (select count(*) from hub.customer_identity where id in (select id from closed_dan)) + (select count(*) from hub.email_outbox where category = 'customer'), 0::bigint);
select test.ok('a live login stays', app.customer_session_get(pg_temp.h('s-dan2')) is not null);
select test.eq('no customer address is in the audit log', (select count(*) from hub.audit_log a join (select distinct to_email::text e from cus_mail) m on position(m.e in a.detail::text) > 0 where a.id > (select id from audit_start) and a.target_kind <> 'email_suppression'), 0::bigint);
select app.customer_switch(test.id('staff:cus_owner'), b, false) from unnest(array['cusone', 'custwo']) b;
