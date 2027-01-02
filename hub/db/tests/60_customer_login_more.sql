-- 60: 0060 switches the customer login on for Zillions and CleanGuys and for nobody else, shortens the hub's customer sessions to 24
-- hours, and lets an admin stop one Almash login everywhere and allow it again (REQ-114).
select test.suite('60 customer login, more brands');
insert into hub.business (slug, name, internal_url, public_url, sso_redirect, status)
select s, s, 'http://' || s || '-web:3000', 'https://' || s || '.example.test', 'https://' || s || '.example.test/sso/callback', 'live' from unnest(array['zillions', 'cleanguys', 'boook', 'adrunners']) s on conflict (slug) do nothing;
update hub.business set customer_login = false where customer_login;
insert into hub.customer_identity (email) values ('long-sixty@example.test');
insert into hub.customer_session (token_hash, identity_id, expires_at) select encode(digest('sixty-' || d, 'sha256'), 'hex'), id, now() + make_interval(hours => d) from hub.customer_identity, unnest(array[700, 5]) d where email = 'long-sixty@example.test';
-- the two one-off updates of the migration, run again on rows that exist here
\set file `f=db/migrations/0060_customer_login_more.sql; [ -f $f ] || f=hub/$f; grep '^update hub' $f`
:file
select test.eq('on for the two, off for the rest', (select string_agg(slug, ',' order by slug) from hub.business where customer_login), 'cleanguys,zillions');
select test.ok('and they answer', (app.customer_brand('zillions') ->> 'on')::boolean and (app.customer_brand('cleanguys') ->> 'on')::boolean);
select test.eq('a brand without it still refuses', app.customer_brand('boook') ->> 'on', 'false');
select test.eq('a longer session is cut to 24 hours, a shorter one stays',
  (select string_agg(round(extract(epoch from expires_at - now()) / 3600)::text, ',' order by expires_at) from hub.customer_session s join hub.customer_identity i on i.id = s.identity_id where i.email = 'long-sixty@example.test'), '5,24');

-- ------------------------------------------------------------------------------------------------ stop and allow
create temp table audit_from as select coalesce(max(id), 0) id from hub.audit_log;
create function pg_temp.h(t text) returns text language sql immutable as $$ select encode(digest(t, 'sha256'), 'hex') $$;
create function pg_temp.ask(e text, b text) returns jsonb language sql as $$ select app.customer_code_request(e, pg_temp.h(b), pg_temp.h('c:' || b), '12345678', 'ip-' || b) $$;
create function pg_temp.type(b text, s text) returns text language sql as $$ select coalesce(r ->> 'error', 'ok') from app.customer_code_use(pg_temp.h(b), pg_temp.h('c:' || b), pg_temp.h(s), null, 'x') r $$;
create function pg_temp.auth(s text, biz text, code text) returns jsonb language sql as $$ select app.customer_authorize(pg_temp.h(s), biz, 'nonce-0123456789abcdef', pg_temp.h(code), null, true) $$;
select test.mk_staff('st_owner', true); select test.mk_staff('st_admin'); select test.mk_staff('st_sales'); select test.mk_staff('st_other');
insert into hub.role_catalog (business, role, label, is_admin) select b, r, r, r = 'admin' from unnest(array['zillions', 'cleanguys']) b, unnest(array['admin', 'sales']) r on conflict do nothing;
insert into hub.membership (staff_id, business, role, status) values (test.id('staff:st_admin'), 'zillions', 'admin', 'active'), (test.id('staff:st_sales'), 'zillions', 'sales', 'active'), (test.id('staff:st_other'), 'cleanguys', 'admin', 'active');
do $$
declare v_p uuid; v_id uuid; r jsonb; v_call text; v_admin uuid := test.id('staff:st_admin');
begin
  insert into hub.person (display_name) values ('Sam Made Up') returning id into v_p;
  insert into hub.person_key (person_id, kind, value_norm) values (v_p, 'email', 'sam-sixty@example.test'), (v_p, 'email', 'new-sixty@example.test'), (v_p, 'phone', '+15550100660');
  insert into hub.person_link (person_id, business, customer_id, linked_by) values (v_p, 'zillions', 'c-60', 'new');
  perform pg_temp.ask('sam-sixty@example.test', 'b60'); perform test.eq('Sam signs in', pg_temp.type('b60', 's60'), 'ok');
  perform test.eq('and opens a brand', pg_temp.auth('s60', 'zillions', 'k1') ->> 'ok', 'true');
  perform pg_temp.auth('s60', 'cleanguys', 'k2');
  perform pg_temp.ask('sam-sixty@example.test', 'b61');   -- a code waiting in another browser
  select id into v_id from hub.customer_identity where email = 'sam-sixty@example.test';

  v_call := format('select app.person_login_set(%%L, %L, ''sam-sixty@example.test'', true, ''made-up reason'')', v_p);
  perform test.throws('sales cannot stop a login', format(v_call, test.id('staff:st_sales')), 'Only an admin');
  perform test.throws('nor can an admin of a business that does not know the person', format(v_call, test.id('staff:st_other')), 'Only an admin');
  perform test.throws('a reason is needed', format('select app.person_login_set(%L, %L, ''sam-sixty@example.test'', true, '' x '')', v_admin, v_p), 'reason');
  perform test.throws('an address of somebody else is refused', format('select app.person_login_set(%L, %L, ''long-sixty@example.test'', true, ''made-up reason'')', v_admin, v_p), 'not on this customer');
  perform test.eq('nothing was stopped by those', (select count(*) from hub.customer_stop), 0::bigint);

  set local role hub_app;
  perform app.person_login_set(v_admin, v_p, 'Sam-Sixty@example.test', true, 'made-up reason');
  reset role;
  perform test.eq('stopped: the session is over', app.customer_session_get(pg_temp.h('s60')), null::jsonb);
  perform test.eq('no session of it is left open', (select count(*) from hub.customer_session where identity_id = v_id and revoked_at is null), 0::bigint);
  perform test.eq('no brand opens', pg_temp.auth('s60', 'cleanguys', 'k3') ->> 'error', 'sign_in');
  perform test.eq('a brand code already made is refused', app.customer_exchange('zillions', pg_temp.h('k1')) ->> 'error', 'session_ended');
  perform test.eq('the code waiting in another browser is dead', pg_temp.type('b61', 's61'), 'expired');
  perform test.eq('the login cannot be closed to get round it', app.customer_close(pg_temp.h('s60')), false);

  r := pg_temp.ask('SAM-sixty@example.test', 'b62');
  perform test.eq('asking for a code answers as for anybody', r - 'mail', pg_temp.ask('stranger-sixty@example.test', 'b63') - 'mail');
  perform test.eq('the page that waits for the code looks the same too', app.customer_code_state(pg_temp.h('b62')) - 'email', app.customer_code_state(pg_temp.h('b63')) - 'email');
  perform test.eq('but nothing is sent', (select status from hub.email_outbox where id = (r ->> 'mail')::uuid) || '/' || jsonb_array_length(app.customer_mail_take((r ->> 'mail')::uuid) -> 'rows'), 'suppressed/0');
  perform test.eq('a wrong code reads as for anybody', app.customer_code_use(pg_temp.h('b62'), pg_temp.h('bad'), pg_temp.h('s62'), null, 'x'), app.customer_code_use(pg_temp.h('b63'), pg_temp.h('bad'), pg_temp.h('s63'), null, 'x'));
  perform test.eq('the right one, guessed, opens nothing', pg_temp.type('b62', 's62'), 'expired');

  -- a session that slipped in at the same moment stays shut, also after the login is allowed again
  insert into hub.customer_session (token_hash, identity_id, expires_at) values (pg_temp.h('s64'), v_id, now() + interval '1 hour');
  perform pg_temp.auth('s64', 'zillions', 'k4');
  perform test.eq('a session made in the same moment is shut', app.customer_session_get(pg_temp.h('s64')), null::jsonb);
  insert into hub.customer_sso_code (code_hash, session_id, business, nonce, expires_at) select pg_temp.h('k5'), id, 'zillions', 'nonce-0123456789abcdef', now() + interval '1 minute' from hub.customer_session where token_hash = pg_temp.h('s64');
  perform test.eq('and its brand code too', app.customer_exchange('zillions', pg_temp.h('k5')) ->> 'error', 'session_ended');

  r := app.person_get(v_admin, v_p);
  perform test.eq('the page says which address is stopped, why and by whom', (select string_agg((x ->> 'email') || ':' || coalesce(x ->> 'reason', '-') || ':' || (x ->> 'stopped_at' is not null)::text, ',' order by x ->> 'email') from jsonb_array_elements(r -> 'logins') x), 'new-sixty@example.test:-:false,sam-sixty@example.test:made-up reason:true');
  perform test.eq('an admin gets the button, sales does not', (r ->> 'login_admin') || '/' || (app.person_get(test.id('staff:st_sales'), v_p) ->> 'login_admin'), 'true/false');
  perform test.throws('sales cannot allow it either', format('select app.person_login_set(%L, %L, ''sam-sixty@example.test'', false, ''made-up reason'')', test.id('staff:st_sales'), v_p), 'Only an admin');

  perform app.person_login_set(test.id('staff:st_owner'), v_p, 'sam-sixty@example.test', false, 'made-up, sorted out');
  perform test.eq('allowed again: no old session comes back', app.customer_session_get(pg_temp.h('s60')) is null and app.customer_session_get(pg_temp.h('s64')) is null, true);
  perform pg_temp.ask('sam-sixty@example.test', 'b65'); perform test.eq('a new code signs in', pg_temp.type('b65', 's65'), 'ok');
  perform test.eq('as the same login, and the brand opens', (app.customer_session_get(pg_temp.h('s65')) ->> 'id' = v_id::text)::text || '/' || (pg_temp.auth('s65', 'zillions', 'k6') ->> 'ok'), 'true/true');

  -- an address that never signed in; and one closed before it was stopped
  perform app.person_login_set(test.id('staff:st_owner'), v_p, 'new-sixty@example.test', true, 'made-up reason');
  r := pg_temp.ask('new-sixty@example.test', 'b66');
  perform test.eq('an address without a login can be stopped first', (select status from hub.email_outbox where id = (r ->> 'mail')::uuid), 'suppressed');
  perform app.customer_close(pg_temp.h('s65')); perform app.person_login_set(v_admin, v_p, 'sam-sixty@example.test', true, 'made-up reason');
  perform pg_temp.ask('sam-sixty@example.test', 'b67'); perform test.eq('closing the login first does not get round it', pg_temp.type('b67', 's67'), 'expired');
end $$;
select test.eq('each stop and allow is in the audit log, with who and why', (select string_agg(action || ':' || (detail ->> 'reason'), ',' order by id) from hub.audit_log where id > (select id from audit_from) and action in ('customer_stop', 'customer_allow') and actor_staff is not null),
  'customer_stop:made-up reason,customer_allow:made-up, sorted out,customer_stop:made-up reason,customer_stop:made-up reason');
select test.eq('and no address is', (select count(*) from hub.audit_log where id > (select id from audit_from) and (detail::text || coalesce(target_id, '')) ilike '%-sixty@%' and target_kind <> 'person_key'), 0::bigint);
update hub.business set customer_login = false where customer_login;

-- 0062: Boook too, and no other brand with it
update hub.business set customer_login = false where customer_login;
\set file `f=db/migrations/0062_customer_login_boook.sql; [ -f $f ] || f=hub/$f; grep '^update hub' $f`
:file
select test.eq('0062 switches on Boook alone', (select string_agg(slug, ',' order by slug) from hub.business where customer_login), 'boook');
update hub.business set customer_login = false where customer_login;
