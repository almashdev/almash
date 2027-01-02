-- 59: what a business has to hear about staff waits until it confirmed it (0069, REQ-150); phone alerts go to active staff.
select test.suite('51 staff told');
select test.mk_business('tella'); select test.mk_business('tellb'); select test.mk_staff('tell_own', true); select test.mk_staff('tell_ann'); select test.mk_staff('tell_bob');
create function pg_temp.ann() returns uuid language sql as $$ select test.id('staff:tell_ann') $$;
create function pg_temp.own() returns uuid language sql as $$ select test.id('staff:tell_own') $$;
create function pg_temp.waits() returns text language sql as $$ select coalesce(string_agg(business || case when sid <> '' then ':session' else '' end, ',' order by business, sid), '') from hub.staff_push where staff_id = pg_temp.ann() $$;
create function pg_temp.done(t jsonb, p_error text default null) returns void language sql as $$
  select app.staff_push_done(x ->> 'business', (x ->> 'staff_id')::uuid, x ->> 'sid', x ->> 'mark', p_error) from jsonb_array_elements(t) x $$;
create function pg_temp.take() returns jsonb language sql as $$ select app.staff_push_take(pg_temp.ann()) $$;
-- the minute job's turn: what is due by the clock
create function pg_temp.due() returns bigint language sql as $$ select count(*) from jsonb_array_elements(app.staff_push_take()) x where (x ->> 'staff_id')::uuid = pg_temp.ann() $$;
create temp table t (k text primary key, v jsonb);

select app.membership_grant(pg_temp.own(), pg_temp.ann(), 'tella', 'support'); select app.membership_grant(pg_temp.own(), pg_temp.ann(), 'tellb', 'finance');
select test.eq('a new role waits for each business', pg_temp.waits(), 'tella,tellb');
insert into t select 'grant', pg_temp.take();
select test.eq('the message is the flat person', (select (x -> 'person') - 'mv' from t, jsonb_array_elements(v) x where k = 'grant' and x ->> 'business' = 'tella'),
  jsonb_build_object('business', 'tella', 'staff_id', pg_temp.ann(), 'email', 'tell_ann@example.test', 'name', 'Tell Ann', 'role', 'support', 'functions', '[]'::jsonb, 'status', 'active'));
select pg_temp.done((select v from t where k = 'grant'));
select test.eq('confirmed: nothing waits', pg_temp.waits(), '');

select app.staff_set_status(pg_temp.own(), pg_temp.ann(), 'suspended');
insert into t select 'end', pg_temp.take();
select test.eq('a suspended person is ended in every business', (select string_agg(x -> 'person' ->> 'status', ',') from t, jsonb_array_elements(v) x where k = 'end'), 'ended,ended');
select pg_temp.done((select jsonb_path_query_array(v, '$[*] ? (@.business == "tella")') from t where k = 'end'));
select pg_temp.done((select jsonb_path_query_array(v, '$[*] ? (@.business == "tellb")') from t where k = 'end'), 'timeout');
select test.eq('the business that did not confirm still waits, the other does not', pg_temp.waits(), 'tellb');
select test.eq('it is not sent again before its time', pg_temp.due(), 0::bigint);
update hub.staff_push set next_at = now() where staff_id = pg_temp.ann();
select test.eq('then it is', pg_temp.due(), 1::bigint);
select test.eq('and taken once: a second run leaves it', pg_temp.due(), 0::bigint);
create function pg_temp.wait() returns int language sql as $$ select round(extract(epoch from next_at - now()) / 60)::int from hub.staff_push where staff_id = pg_temp.ann() $$;
select pg_temp.take();
select test.eq('the wait grows', pg_temp.wait(), 4);
select pg_temp.take() from generate_series(1, 6);
select test.eq('and is half an hour at most', pg_temp.wait(), 30);

create function pg_temp.alert() returns boolean language sql as $$ select exists (select 1 from hub.alert where business = 'tellb' and ext_id = 'hub:staff-told' and cleared_at is null) $$;
select test.eq('no alert in the first hour', pg_temp.alert(), false);
update hub.staff_push set made_at = now() - interval '61 minutes' where staff_id = pg_temp.ann();
insert into t select 'late', pg_temp.take(); select pg_temp.done((select v from t where k = 'late'), 'timeout');
select test.eq('an alert after an hour', pg_temp.alert(), true);
-- back in while the last answer is on its way: that answer is not the answer to the new message
select app.staff_set_status(pg_temp.own(), pg_temp.ann(), 'active');
select pg_temp.done((select v from t where k = 'late'));
select test.eq('a newer change waits for its own answer', pg_temp.waits(), 'tella,tellb');
insert into t select 'back', pg_temp.take(); select pg_temp.done((select v from t where k = 'back'));
select test.eq('confirmed: the alert is over', pg_temp.alert()::text || pg_temp.waits(), 'false');

-- sessions: the one that was ended, never one that ran out; a new authenticator ends all of them
create temp table s as select test.mk_session(pg_temp.ann()) sid, n from generate_series(1, 2) n;
select app.signout((select sid from s where n = 1));
select test.eq('a sign-out waits for each business', pg_temp.waits(), 'tella:session,tellb:session');
select test.eq('and names the session', (select string_agg(distinct x ->> 'sid', ',') from jsonb_array_elements(pg_temp.take()) x), (select sid::text from s where n = 1));
update hub.staff_push set made_at = now() - interval '25 hours' where staff_id = pg_temp.ann();
select test.eq('a session is over by itself after a day', pg_temp.take()::text || pg_temp.waits(), '[]');
update hub.session set revoked_at = now(), revoke_reason = 'expired' where id = (select sid from s where n = 2);
select test.eq('one that ran out is not sent', pg_temp.waits(), '');
select test.mk_session(pg_temp.ann()); select app.second_factor_reset(pg_temp.own(), pg_temp.ann());
create function pg_temp.reset_at() returns timestamptz language sql as $$ select max(revoked_at) from hub.session where staff_id = pg_temp.ann() and revoke_reason = 'second_factor_reset' $$;
create function pg_temp.before(t jsonb) returns text language sql as $$ select string_agg(distinct ((x ->> 'before')::timestamptz = pg_temp.reset_at()) || ':' || (x -> 'person' ->> 'status'), ',') from jsonb_array_elements(t) x where x ->> 'sid' is null $$;
select test.eq('a new authenticator: still staff, and the message has the time of the change', pg_temp.before(pg_temp.take()), 'true:active');
select test.mk_session(pg_temp.ann()); update hub.membership set version = version + 1 where staff_id = pg_temp.ann();
select test.eq('a later change does not move that time, so a newer session is left alone', pg_temp.before(pg_temp.take()), 'true:active');
select test.eq('and each of those sessions is named as well', (select count(distinct x ->> 'sid') from jsonb_array_elements(pg_temp.take()) x where x ->> 'sid' is not null), 1::bigint);

-- the owner: Admin in every business, on its list or not
create function pg_temp.own_take() returns jsonb language sql as $$ select app.staff_push_take(pg_temp.own()) $$;
insert into hub.service_key (key_id, business, direction, secret_enc) select 'hub-to-' || b || '-test', b, 'hub_to_biz', '\x01' from unnest(array['tella', 'tellb']) b where not exists (select 1 from hub.service_key where business = b and direction = 'hub_to_biz');
create temp table o as select test.mk_session(pg_temp.own()) sid, n from generate_series(1, 2) n;
select app.my_session_end(pg_temp.own(), (select sid from o where n = 1));
select test.eq('a device the owner ends is told to every business', (select string_agg(x ->> 'business', ',' order by x ->> 'business') from jsonb_array_elements(pg_temp.own_take()) x where x ->> 'business' like 'tell%' and x ->> 'sid' = (select sid::text from o where n = 1)), 'tella,tellb');
select app.second_factor_reset(pg_temp.own(), pg_temp.own());
select test.eq('so is a new authenticator of the owner', (select string_agg(x ->> 'business', ',' order by x ->> 'business') from jsonb_array_elements(pg_temp.own_take()) x where x ->> 'business' like 'tell%' and x ->> 'before' is not null and x -> 'person' = 'null'), 'tella,tellb');
select app.membership_grant(pg_temp.own(), pg_temp.own(), 'tella', 'support'); select app.membership_end(pg_temp.own(), pg_temp.own(), 'tella');
select test.eq('the owner stays Admin when their place on a list ends', (select (x -> 'person' ->> 'status') || ':' || (x -> 'person' ->> 'role') from jsonb_array_elements(pg_temp.own_take()) x where x ->> 'business' = 'tella' and x ->> 'sid' is null), 'active:admin');
delete from hub.staff_push where staff_id = pg_temp.own();
select test.mk_business('tellc', 'paused'); insert into hub.membership (staff_id, business, role) values (pg_temp.ann(), 'tellc', 'support');
select test.ok('a paused business is not called', not exists (select 1 from jsonb_array_elements(pg_temp.take()) x where x ->> 'business' = 'tellc'));

-- a queued phone alert
insert into hub.push_outbox (staff_id, title, body, url, dedupe_key) values (test.id('staff:tell_bob'), 'Tell Bob', 'One to do.', '/inbox', 'tell:bob');
create function pg_temp.queued() returns boolean language sql as $$ select exists (select 1 from jsonb_array_elements(app.push_due(500)) x where x ->> 'title' = 'Tell Bob') $$;
select test.eq('an alert for active staff goes', pg_temp.queued(), true);
select app.staff_set_status(pg_temp.own(), test.id('staff:tell_bob'), 'suspended');
select test.eq('an alert that waits goes to active staff only', pg_temp.queued(), false);
