-- kit reach (staff-reach.sql.tmpl): the app first, then the hub (WhatsApp, text) or an email; nothing is sent twice, late or for nothing.
select test.suite('kit staff reach');
grant usage on schema test to service_role; grant execute on all functions in schema test to service_role;
insert into app.staff (id, email, name, role, owner, active) values
  ('00000000-0000-4000-8000-0000000070f1', 'reach.ada@example.test', 'Ada Reach', 'admin', false, true),
  ('00000000-0000-4000-8000-0000000070f2', 'reach.sam@example.test', 'Sam Reach', 'sales', false, true),
  ('00000000-0000-4000-8000-0000000070f4', 'agent-reach@agents.invalid', 'Reach agent', 'sales', false, true);
insert into app.alert_prefs (staff_id, quiet_on) select id, false from app.staff where email like 'reach.%';
\set ada '00000000-0000-4000-8000-0000000070f1'
\set sam '00000000-0000-4000-8000-0000000070f2'
create function pg_temp.al(p_staff uuid, p_code text, p_tier text, p_url text) returns uuid language sql as $$
  insert into app.alert (staff_id, code, tier, title, url) values (p_staff, p_code, p_tier, 'Reach ' || p_url, p_url) returning id $$;
create function pg_temp.st(p_url text) returns text language sql as $$
  select string_agg(concat_ws(':', status, channel), ',' order by created_at, id) from app.staff_reach where url = p_url $$;
create function pg_temp.wait(p_url text) returns text language sql as $$
  select string_agg(round(extract(epoch from send_after - created_at) / 60)::text, ',') from app.staff_reach where url = p_url $$;

select pg_temp.al(:'sam', 'lead_new', 'normal', '/r/off');
select test.eq('off: no alert leaves the app', (select count(*) from app.staff_reach), 0::bigint);
select test.throws('only an Admin changes it', $$select app.reach_set('00000000-0000-4000-8000-0000000070f2', '{"is_on": true}')$$, 'Only an Admin');
insert into app.staff_reach_kind (code, line, is_on) values ('lead_new', 'A new lead waits.', false);
select test.throws('a line of a message is short', $$insert into app.staff_reach_kind (code, line) values ('long_line', repeat('x', 121))$$, 'check constraint');
select app.reach_set(:'ada', '{"is_on": true, "kinds": [{"code": "lead_new"}, {"code": "late", "wait": "urgent"}, {"code": "papers", "wait": "slow"}, {"code": "agent_question"}]}');
update app.staff_reach_set set brand = 'Kit', site = 'https://kit.test';
select test.eq('switched on, old alerts stay where they are', jsonb_array_length(app.reach_due()), 0);
select pg_temp.al(:'sam', 'other', 'urgent', '/r/other');
select pg_temp.al('00000000-0000-4000-8000-0000000070f4', 'lead_new', 'normal', '/r/agent');
select pg_temp.al(:'sam', 'lead_new', 'digest', '/r/digest');
select test.eq('an alert that is not on the list, one of a role agent and a digest stay in the app', (select count(*) from app.staff_reach), 0::bigint);
select pg_temp.al(:'sam', 'lead_new', 'normal', '/r/nodevice');
select test.eq('no device that takes alerts: nothing to wait for', pg_temp.wait('/r/nodevice'), '0');
create or replace function app._reach_device(p_staff uuid, p_code text) returns boolean language sql stable set search_path = app, pg_temp as $$ select true $$;
select pg_temp.al(:'sam', 'late', 'normal', '/r/urgent'), pg_temp.al(:'sam', 'lead_new', 'normal', '/r/normal'), pg_temp.al(:'sam', 'papers', 'normal', '/r/slow'), pg_temp.al(:'sam', 'papers', 'urgent', '/r/tier');
select test.eq('urgent waits 5 minutes, the rest 10, what can wait 60; an urgent alert is urgent whatever its kind', concat_ws(' ', pg_temp.wait('/r/urgent'), pg_temp.wait('/r/normal'), pg_temp.wait('/r/slow'), pg_temp.wait('/r/tier')), '5 10 60 5');
select pg_temp.al(:'sam', 'lead_new', 'normal', '/r/normal');
select test.eq('the same alert again is one message', (select count(*) from app.staff_reach where url = '/r/normal'), 1::bigint);
select test.eq('and it is about the newest one', (select ref from app.staff_reach where url = '/r/normal'), (select id from app.alert where url = '/r/normal' order by created_at desc, ctid desc limit 1));
-- a newer alert is never lost behind an older one
select pg_temp.al(:'sam', 'lead_new', 'normal', '/r/list') as old \gset
update app.alert set read_at = now() where id = :'old';
select pg_temp.al(:'sam', 'lead_new', 'normal', '/r/list') as new \gset
select test.eq('the older was opened: the newer has its own message and its own wait', (select string_agg(r.ref::text || ' ' || round(extract(epoch from r.send_after - r.created_at) / 60), ',') from app.staff_reach r where r.url = '/r/list' and r.ref = :'new'), :'new' || ' 10');
select pg_temp.al(:'sam', 'lead_new', 'urgent', '/r/list');
select test.eq('an urgent one makes the waiting message urgent, and sooner', (select string_agg(urgent || ' ' || round(extract(epoch from send_after - created_at) / 60), ',') from app.staff_reach where url = '/r/list' and ref <> :'old'), 'true 5');
update app.staff_reach set status = 'sent', channel = 'text', sent_at = now(), settled = true where url = '/r/list' and ref <> :'old';
select pg_temp.al(:'sam', 'lead_new', 'normal', '/r/list') as next \gset
select test.eq('a message went just now: the next one comes later, it is not lost', (select round(extract(epoch from send_after - created_at) / 60) from app.staff_reach where ref = :'next'), 30::numeric);
delete from app.staff_reach where ref = :'next';
select pg_temp.al(:'sam', 'lead_new', 'urgent', '/r/list') as now \gset
select test.eq('an urgent one does not wait for that', (select round(extract(epoch from send_after - created_at) / 60) from app.staff_reach where ref = :'now'), 5::numeric);
delete from app.staff_reach where url = '/r/list';

-- quiet hours: 9 p.m. to 8 a.m. Toronto
update app.alert_prefs set quiet_on = true where staff_id = :'sam';
select app.reach_put(:'sam', null, 'lead_new', 'Night', '/r/night', false, '2027-01-12 23:30-05'), app.reach_put(:'sam', null, 'late', 'Night', '/r/nighturgent', false, '2027-01-12 23:30-05');
select test.eq('at night the wait starts when quiet hours end; an urgent one does not wait for the morning',
  (select string_agg(to_char(send_after at time zone 'America/Toronto', 'DD HH24:MI'), ', ' order by send_after) from app.staff_reach where url like '/r/night%'), '12 23:35, 13 08:10');
select test.eq('after midnight it is the same morning', to_char(app._reach_quiet_end(:'sam', '2027-01-13 02:00-05') at time zone 'America/Toronto', 'DD HH24:MI'), '13 08:00');
update app.alert_prefs set quiet_on = false where staff_id = :'sam';
delete from app.staff_reach where url like '/r/night%';

-- opened, over, late, the day's limit
set role service_role;
select test.eq('nothing is due before its time, except the one that waited for nothing', (select string_agg(x ->> 'body', ',') from jsonb_array_elements(app.reach_due()) x), 'Kit: A new lead waits. https://kit.test/r/nodevice');
reset role;
select test.ok('the hub gets the person, never a number', (select (select array_agg(k order by k) from jsonb_object_keys(x) k) = array['ask', 'body', 'id', 'staff_id', 'urgent'] from (select app.reach_due(20, now() + interval '6 minutes') -> 0 as x) q));
update app.alert set read_at = now() where url = '/r/normal' and staff_id = :'sam';
create or replace function app._reach_over(p_code text, p_ref uuid, p_url text) returns boolean language sql stable set search_path = app, pg_temp as $$ select p_url = '/r/slow' $$;
select app.reach_due(20, now() + interval '61 minutes');
select test.eq('opened or done: not sent', (select string_agg(url || ' ' || status || ' ' || why, '; ' order by url) from app.staff_reach where status = 'dropped'), '/r/normal dropped They opened it in the app or on the website.; /r/slow dropped It is done.');
select app.reach_put(:'sam', null, 'lead_new', 'Late', '/r/stale', false, now() - interval '4 hours');
select app.reach_due();
select test.eq('what waited too long is not sent late', pg_temp.st('/r/stale'), 'dropped');
select app.reach_set(:'ada', '{"per_day": 1}');
select app.reach_done(jsonb_build_object('id', id, 'ok', true, 'channel', 'whatsapp')) from app.staff_reach where url = '/r/nodevice';
select app.reach_put(:'sam', null, 'lead_new', 'Second', '/r/limit', false), app.reach_put(:'sam', null, 'late', 'Third', '/r/limiturgent', false);
select app.reach_due(20, now() + interval '11 minutes');
select test.eq('one a day: the second is dropped, an urgent one goes', pg_temp.st('/r/limit') || ' ' || pg_temp.st('/r/limiturgent'), 'dropped sending');
select app.reach_set(:'ada', '{"per_day": 50}');

-- what the hub said
select id as rid from app.staff_reach where url = '/r/limiturgent' \gset
select app.reach_done(jsonb_build_object('id', :'rid', 'ok', false, 'error', 'the hub did not answer'));
select test.eq('the hub did not answer: again in a minute', (select status || ' ' || attempts from app.staff_reach where id = :'rid'), 'queued 1');
update app.staff_reach set status = 'sending', claimed_at = now() where id = :'rid';
select test.eq('taken and not reported: not given twice at once', jsonb_array_length(app.reach_due(20, now() + interval '4 minutes')), 0);
select test.eq('but again after five minutes, with the same id', (select x ->> 'id' from jsonb_array_elements(app.reach_due(20, now() + interval '11 minutes')) x where x ->> 'body' like '%limiturgent'), :'rid');
create table public.reach_mail (t text); grant all on public.reach_mail to kit_owner;
create or replace function app._reach_email(p_staff uuid, p_code text, p_title text, p_url text) returns boolean language sql security definer set search_path = app, pg_temp as $$ insert into public.reach_mail values (p_url) returning true $$;
select app.reach_done(jsonb_build_object('id', :'rid', 'ok', false, 'final', true, 'error', 'No phone number on file.'));
select test.eq('the hub cannot reach them: it goes by email', pg_temp.st('/r/limiturgent') || ' ' || (select string_agg(t, ',') from public.reach_mail), 'sent:email /r/limiturgent');

-- opened after the WhatsApp went: the text that would follow is called off, once
select id as wid, ref as wref from app.staff_reach where url = '/r/nodevice' \gset
select test.eq('sent by WhatsApp and not opened: nothing to call off', cardinality(app.reach_called_off()), 0);
update app.alert set read_at = now() where id = :'wref';
select test.eq('opened since: called off, once', app.reach_called_off()::text || cardinality(app.reach_called_off()), '{' || :'wid' || '}0');

-- its end comes back from the hub
update app.staff_reach set settled = true where status = 'sent';
create function pg_temp.went(p_url text, p_channel text, p_min integer default 0) returns uuid language sql as $$
  insert into app.staff_reach (staff_id, ref, code, urgent, title, url, status, channel, send_after, sent_at) values ('00000000-0000-4000-8000-0000000070f2', gen_random_uuid(), 'late', true, 'T', p_url, 'sent', p_channel, now(), now() - make_interval(mins => p_min)) returning id $$;
create function pg_temp.said(p_id uuid, p_state text, p_channel text) returns jsonb language sql as $$ select jsonb_build_array(jsonb_build_object('id', p_id, 'state', p_state, 'channel', p_channel, 'error', 'No.')) $$;
select pg_temp.went('/e/ok', 'whatsapp') as e1, pg_temp.went('/e/bad', 'whatsapp') as e2, pg_temp.went('/e/old', 'whatsapp', 31) as e3, pg_temp.went('/e/oldtext', 'text', 31) as e4, pg_temp.went('/e/new', 'whatsapp') as e5 \gset
select test.eq('the hub is asked about each of them', cardinality(app.reach_waiting()), 5);
select app.reach_settle(pg_temp.said(:'e1', 'arrived', 'whatsapp'));
select app.reach_settle(pg_temp.said(:'e2', 'failed', 'text'));
select test.eq('arrived: no email. Failed on WhatsApp and as a text: the email goes. No word for 30 minutes: an email for a WhatsApp', (select string_agg(t, ',' order by t) from public.reach_mail where t like '/e/%'), '/e/bad,/e/old');
select test.eq('only the newest is still asked about', app.reach_waiting(), array[:'e5'::uuid]);
select app.reach_settle(pg_temp.said(:'e5', 'waiting', 'text'));
select test.eq('it became a text: the card counts it so', pg_temp.st('/e/new'), 'sent:text');
insert into app.alert (id, staff_id, code, tier, title, url, read_at) select ref, staff_id, 'x', 'digest', 'x', '/x', now() from app.staff_reach where id = :'e5';
select app.reach_settle(pg_temp.said(:'e5', 'failed', 'text'));
select test.eq('they opened it meanwhile: no email', (select count(*) from public.reach_mail where t = '/e/new') || ' ' || cardinality(app.reach_waiting()), '0 0');

-- a question of an agent
select gen_random_uuid() as q \gset
insert into app.alert (staff_id, code, tier, title, body, url, grp, read_at) values (:'sam', 'ask', 'normal', 'A question', '', '/r/ask?q=' || :'q', 'ask', null);
select test.ok('its alert is not opened yet', not app._reach_seen(:'sam', :'q'));
begin; update app.alert set read_at = now() where url = '/r/ask?q=' || :'q'; select app._reach_seen(:'sam', :'q') as seen \gset
rollback;
select test.ok('opened by its address: no WhatsApp follows', :'seen'::boolean);
select app.reach_ask(:'sam', :'q', 'Lower the price?', '/r/ask', '{"body": "They asked.", "options": [{"label": "Yes"}, {"label": "No"}], "allow_text": true}');
select test.ok('a question is asked once', app.reach_ask(:'sam', :'q', 'Lower the price?', '/r/ask', '{"options": []}') is not null and (select count(*) from app.staff_reach where ref = :'q') = 1);
select test.eq('it goes with its answers', (select concat_ws(' ', x -> 'ask' ->> 'id' = :'q', x -> 'ask' ->> 'url', jsonb_array_length(x -> 'ask' -> 'options'), x -> 'ask' ? 'body') from jsonb_array_elements(app.reach_due(20, now() + interval '11 minutes')) x where x -> 'ask' <> 'null'), 't https://kit.test/r/ask 2 f');
select app.reach_done(jsonb_build_object('id', id, 'ok', false, 'final', true, 'error', 'WhatsApp is not connected.')) from app.staff_reach where ref = :'q';
select test.eq('WhatsApp is not there: it stays in the app, no text and no email', pg_temp.st('/r/ask') || ' ' || (select count(*) from public.reach_mail where t = '/r/ask'), 'failed 0');
select test.throws('nine answers are refused', format($$select app.reach_ask(%L, gen_random_uuid(), 'x', '/r/x', jsonb_build_object('options', (select jsonb_agg('{}'::jsonb) from generate_series(1, 9))))$$, :'sam'), 'at most 8');

-- a business with no phone line
update app.staff_reach_set set after_app = 'email';
select app.reach_put(:'sam', null, 'lead_new', 'Mail', '/r/mail', false);
select jsonb_array_length(app.reach_due(20, now() + interval '11 minutes')) as n \gset
select test.eq('app, then email: the hub gets nothing', :'n' || ' ' || pg_temp.st('/r/mail') || ' ' || (select count(*) from public.reach_mail where t = '/r/mail'), '0 sent:email 1');
select app.reach_set(:'ada', '{"is_on": false}');
select pg_temp.al(:'sam', 'late', 'urgent', '/r/offagain');
select test.eq('off again: nothing', coalesce(pg_temp.st('/r/offagain'), 'none') || jsonb_array_length(app.reach_due()), 'none0');
select test.eq('the card counts what stayed in the app', (app.reach_settings(:'ada') -> 'week' ->> 'app')::integer, (select count(*)::integer from app.staff_reach where why like 'They opened it%' or why = 'It is done.'));
select test.ok('a change of the settings is in the audit log', exists (select 1 from app.audit_log where action = 'reach_set' and actor = :'ada'));
drop table public.reach_mail;
create or replace function app._reach_email(p_staff uuid, p_code text, p_title text, p_url text) returns boolean language sql set search_path = app, pg_temp as $$ select false $$;
create or replace function app._reach_over(p_code text, p_ref uuid, p_url text) returns boolean language sql stable set search_path = app, pg_temp as $$ select false $$;
create or replace function app._reach_device(p_staff uuid, p_code text) returns boolean language sql stable set search_path = app, pg_temp as $$ select false $$;
