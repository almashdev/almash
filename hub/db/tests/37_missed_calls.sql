-- 37: missed calls and voicemails on the shared line (0037, REQ-112): who is told at once, and every rule an automatic text keeps.
select test.suite('37 missed calls');
select test.mk_business('mca');
select test.mk_business('mcb');
insert into hub.business (slug, name, internal_url, public_url, sso_redirect, status) values ('piggybank', 'PiggyBank', 'http://p:3000', 'https://p.example.test', 'https://p.example.test/x', 'live') on conflict do nothing;
do $$ begin if not exists (select 1 from hub.business where slug = 'tokenrocket') then perform test.mk_business('tokenrocket'); end if; end $$;
-- the suite's owner, whichever test made it (one owner only)
do $$ begin if not exists (select 1 from hub.staff where is_owner) then perform test.mk_staff('mc_owner', true); end if; end $$;
insert into hub.comms_line (id, e164, label) values ('missed-test', '+15550180000', 'Shared line') on conflict do nothing;
-- nobody is on shift yet, whatever the tests before left
create temp table mc_sessions as select id, last_seen_at from hub.session;
update hub.session set last_seen_at = now() - interval '1 hour' where true;
delete from hub.voice_presence where true;
-- open around the clock, so the hour of the run changes nothing
update hub.setting set value = '{"from": "00:00", "to": "23:59:59.999999", "tz": "America/Toronto"}' where key = 'alerts.text_hours';

select test.mk_staff('maya_mc');
select test.mk_staff('noor_mc');
select test.mk_staff('trent_mc');
update hub.staff set name = 'Maya Example' where id = test.id('staff:maya_mc');
update hub.staff set name = 'Noor Sample' where id = test.id('staff:noor_mc');
select test.grant(test.id('staff:maya_mc'), 'mca', 'support');
select test.grant(test.id('staff:noor_mc'), 'mcb', 'support');
select test.grant(test.id('staff:trent_mc'), 'tokenrocket', 'support');
create temp table mc_owner as select id from hub.staff where is_owner and status = 'active';
grant select on mc_owner to hub_app;

create function pg_temp.missed(p_id text, p_number text, p_vm text default null) returns uuid language sql as $$
  select (app.comms_record('+15550180000', jsonb_strip_nulls(jsonb_build_object('ext_id', p_id, 'channel', 'call', 'direction', 'in', 'number', p_number, 'status', 'missed', 'at', clock_timestamp(), 'voicemail_text', p_vm))) ->> 'id')::uuid $$;
create function pg_temp.due(p_event uuid) returns void language sql as $$ update hub.missed_call set due_at = now() - interval '1 second' where event_id = p_event $$;
-- what Node does: take what is due and answer for this one call
create function pg_temp.handle(p_event uuid, p jsonb) returns jsonb language plpgsql as $$
declare c jsonb; r jsonb;
begin
  perform pg_temp.due(p_event);
  for c in select * from jsonb_array_elements(app.missed_call_due(50)) loop
    if c ->> 'id' = p_event::text then r := app.missed_call_done(jsonb_build_object('id', c ->> 'id', 'claim', c ->> 'claim') || p); end if;
  end loop;
  return r;
end $$;
create function pg_temp.why(p_event uuid) returns text language sql as $$ select no_text from hub.missed_call where event_id = p_event $$;
create function pg_temp.told(p_event uuid) returns bigint language sql as $$ select count(*) from hub.push_outbox where dedupe_key like 'missed:' || p_event || ':%' $$;

-- the two switches as they ship
select test.eq('alerts to staff ship on and texts to callers ship off', app._setting('comms.missed_alerts') || app._setting('comms.missed_texts'), '[true, false]'::jsonb);
select test.throws('only the owner turns texts on', format('select app.missed_call_set(%L, ''texts'', true)', test.id('staff:maya_mc')), 'owner');
select test.eq('everyone on the line reads the setting', app.missed_call_settings(test.id('staff:maya_mc')) ->> 'texts', 'false');
select test.eq('a person who works only TokenRocket sees nothing of it', app.missed_call_settings(test.id('staff:trent_mc')), null);

-- a call without words waits three minutes; its voicemail's words make it due at once
do $$
declare e uuid := pg_temp.missed('MC-1', '+15550180001'); r jsonb; own uuid := (select id from mc_owner);
begin
  perform test.ok('a missed call waits for its voicemail', (select due_at > now() + interval '2 minutes' from hub.missed_call where event_id = e));
  perform app.comms_record('+15550180000', '{"ext_id":"MC-1","channel":"call","direction":"in","number":"+15550180001","voicemail_text":"I am locked out"}');
  perform test.ok('the voicemail''s words make it due at once', (select due_at <= now() from hub.missed_call where event_id = e));
  r := app.missed_call_due(50);
  perform test.ok('what is due never carries the number', r::text not like '%5550180001%');
  r := app.missed_call_done(jsonb_build_object('id', e, 'claim', 'stale', 'topic', 'stuck', 'what', 'x', 'urgent', true, 'text', 'x'));
  perform test.ok('an older run that lost the call changes nothing', r ->> 'send' is null and (select status from hub.missed_call where event_id = e) = 'working');
  r := app.missed_call_done(jsonb_build_object('id', e, 'claim', (select extract(epoch from claimed_at)::text from hub.missed_call where event_id = e), 'topic', 'stuck', 'what', 'Locked out, stranded or left waiting', 'urgent', true, 'text', 'We got your voicemail.'));
  perform test.eq('texts are off: none goes, and the thread says why', coalesce(r ->> 'send', '-') || '/' || pg_temp.why(e), '-/automatic texts are off');
  perform test.eq('nobody on shift: the owner is told at once', (select string_agg(staff_id::text, ',') from hub.push_outbox where dedupe_key like 'missed:' || e || ':%'), own::text);
  perform test.eq('by email too', (select count(*) from hub.email_outbox where template = 'staff_missed_call_urgent' and staff_id = own and dedupe_key like 'missed:' || e || ':%'), 1::bigint);
  perform test.ok('without the number or the voicemail''s words', not exists (select 1 from hub.email_outbox where template = 'staff_missed_call_urgent' and (text like '%5550180001%' or text like '%I am locked out%')));
  perform test.eq('and the hub shows one urgent alert on the caller', (select severity || '/' || url from hub.alert where ext_id = 'hub:missed:' || (select thread_id from hub.missed_call where event_id = e) and cleared_at is null),
    'urgent//phone?thread=' || (select thread_id from hub.missed_call where event_id = e));
end $$;

-- on shift: the people with the hub open, first those of the caller's business; never one who works only TokenRocket
select app.sync_customers('mca', '[{"id":"m-1","name":"Robin Sample","phone":"+15550180002"}]', 'c');
select app.sync_customers('tokenrocket', '[{"id":"t-9","name":"Tara Test","phone":"+15550180003"}]', 'c');
select app.sync_customers('piggybank', '[{"id":"p-9","name":"Penny Test","phone":"+15550180003"}]', 'c');
select test.mk_session(test.id('staff:maya_mc'));
select test.mk_session(test.id('staff:trent_mc'));
insert into hub.voice_presence (staff_id, seen_at) values (test.id('staff:noor_mc'), now() + interval '1 second');
do $$
declare e uuid := pg_temp.missed('MC-2', '+15550180002', 'stranded'); e2 uuid;
begin
  perform test.eq('on shift: the caller''s business first', (select string_agg(first_name, ',') from app._on_shift('mca')), 'Maya,Noor');
  perform pg_temp.handle(e, '{"topic":"stuck","what":"Stranded","urgent":true,"text":"We got your voicemail."}');
  perform test.eq('an urgent caller alerts everyone on shift and not the owner', (select count(*) || '/' || count(*) filter (where staff_id = (select id from mc_owner)) from hub.push_outbox where dedupe_key like 'missed:' || e || ':%'), '2/0');
  perform test.eq('the alert is filed under the business that knows them', (select a.business from hub.alert a join hub.missed_call m on a.ext_id = 'hub:missed:' || m.thread_id where m.event_id = e), 'mca');
  e2 := pg_temp.missed('MC-2b', '+15550180002', 'still stranded');
  perform pg_temp.handle(e2, '{"topic":"stuck","what":"Stranded","urgent":true,"text":"We got your voicemail."}');
  perform test.eq('the same caller and subject is told once in two hours', pg_temp.told(e2), 0::bigint);
  e2 := pg_temp.missed('MC-2c', '+15550180002', 'now an accident');
  perform pg_temp.handle(e2, '{"topic":"danger","what":"An accident","urgent":true,"text":"We got your voicemail."}');
  perform test.eq('something new is told again', pg_temp.told(e2), 2::bigint);
  perform app.comms_record('+15550180000', '{"ext_id":"MC-2d","channel":"call","direction":"out","number":"+15550180002","status":"ringing"}');
  perform test.eq('calling back clears the alert', (select count(*) from hub.alert a join hub.missed_call m on a.ext_id = 'hub:missed:' || m.thread_id where m.event_id = e2 and a.cleared_at is null), 0::bigint);
end $$;
do $$
declare e uuid;
begin
  perform pg_temp.missed('MC-3a', '+15550180003'); perform pg_temp.missed('MC-3b', '+15550180003'); e := pg_temp.missed('MC-3c', '+15550180003');
  perform test.ok('a third call in two hours does not wait', (select due_at <= now() from hub.missed_call where event_id = e));
  perform test.eq('TokenRocket and PiggyBank are never matched', app._caller_biz((select thread_id from hub.missed_call where event_id = e)), null);
  perform pg_temp.handle(e, '{"topic":"calls","what":"They called 3 times in two hours","urgent":true,"text":"Sorry we keep missing you."}');
  perform test.ok('and never named in the alert', (select a.business not in ('tokenrocket', 'piggybank') and a.detail like '%+15550180003%' from hub.alert a join hub.missed_call m on a.ext_id = 'hub:missed:' || m.thread_id where m.event_id = e));
  perform pg_temp.due((select event_id from hub.missed_call m join hub.comms_event x on x.id = m.event_id where x.ext_id = 'MC-3a'));
  perform app.missed_call_due(50);
  perform test.eq('of several calls the last one is answered', (select pg_temp.why(id) from hub.comms_event where ext_id = 'MC-3a'), 'they called again');
end $$;

-- texts on, by the owner
select app.missed_call_set((select id from mc_owner), 'texts', true);
do $$
declare e uuid; r jsonb; s jsonb; th uuid; v_open timestamptz; j jsonb := '{"topic":"none","what":"","urgent":false,"text":"Sorry we missed your call."}';
begin
  -- signed with a person's own name, no business name
  e := pg_temp.missed('MC-10', '+15550180010'); r := pg_temp.handle(e, j); s := r -> 'send';
  perform test.eq('the text goes from the shared line, signed with the name of the person on shift', (s ->> 'from') || ' ' || (s ->> 'to') || ' ' || (s ->> 'body'), E'+15550180000 +15550180010 Sorry we missed your call.\n- Noor');
  perform app.comms_text_done((s ->> 'id')::uuid, 'MC-out-10', null);
  select thread_id into th from hub.missed_call where event_id = e;
  perform test.eq('it is on the thread with what was done', (select (x -> 'missed' ->> 'text') || '/' || (x -> 'missed' ->> 'status') from jsonb_array_elements(app.comms_thread(test.id('staff:maya_mc'), th) -> 'events') x where x ->> 'id' = e::text), 'sent/done');
  update hub.comms_event set at = now() - interval '20 minutes' where id = e; update hub.comms_event set at = now() - interval '15 minutes' where ext_id = 'MC-out-10';
  perform test.eq('an automatic text does not take the caller off Unanswered', (select count(*) from jsonb_array_elements(app.portal_unanswered(test.id('staff:maya_mc')) -> 'line') x where x ->> 'number' = '+15550180010'), 1::bigint);
  -- once a day
  e := pg_temp.missed('MC-11', '+15550180010', 'hello again');
  perform test.eq('one automatic text a number a day', coalesce(pg_temp.handle(e, j) ->> 'send', '-') || '/' || pg_temp.why(e), '-/they already had an automatic text today');
  update hub.comms_text_out set created_at = now() - interval '25 hours' where thread_id = th; update hub.comms_event set at = now() - interval '25 hours' where ext_id = 'MC-out-10';
  e := pg_temp.missed('MC-12', '+15550180010', 'a day later');
  perform test.ok('the next day one may go again', pg_temp.handle(e, j) ->> 'send' is not null);
  perform app.comms_text_request('mca', 'mc-key-0001', '{"to":"+15550180011","kind":"transactional","signed_by":"Mca","text_length":9,"about":{"kind":"notice","id":"n"}}');
  e := pg_temp.missed('MC-13', '+15550180011');
  perform test.eq('a business''s automatic text that day counts too', coalesce(pg_temp.handle(e, j) ->> 'send', '-') || '/' || pg_temp.why(e), '-/they already had an automatic text today');

  -- STOP
  perform app.comms_record('+15550180000', '{"ext_id":"MC-stop","channel":"text","direction":"in","number":"+15550180012","status":"received","body":"STOP","keyword":"stop"}');
  e := pg_temp.missed('MC-14', '+15550180012', 'accident');
  r := pg_temp.handle(e, '{"topic":"danger","what":"An accident","urgent":true,"text":"We got your voicemail."}');
  perform test.eq('a STOP number gets nothing automatic', coalesce(r ->> 'send', '-') || '/' || pg_temp.why(e), '-/they texted STOP');
  perform test.eq('and a person still hears it is urgent', pg_temp.told(e), 2::bigint);

  -- the never-text list, staff, suppliers, other kinds of number
  perform app.phone_no_auto_set(test.id('staff:maya_mc'), null, '+15550180015', 'other', true);
  e := pg_temp.missed('MC-15', '+15550180015');
  perform test.eq('a number on the never-text list gets none', coalesce(pg_temp.handle(e, j) ->> 'send', '-') || '/' || pg_temp.why(e), '-/the number is on the never-text list (other)');
  perform test.ok('the change is audited without the number', exists (select 1 from hub.audit_log where action = 'phone_no_auto') and not exists (select 1 from hub.audit_log where target_kind = 'phone_no_auto' and detail::text like '%5550180015%'));
  perform test.throws('someone off the line cannot change the list', format('select app.phone_no_auto_set(%L, null, ''+15550180015'', null, false)', test.id('staff:trent_mc')), 'shared line');
  perform app.phone_no_auto_set(test.id('staff:maya_mc'), null, '+15550180016', 'blocked', true);
  e := pg_temp.missed('MC-16', '+15550180016', 'accident');
  perform pg_temp.handle(e, '{"topic":"danger","what":"x","urgent":true,"text":"x"}');
  perform test.eq('a blocked number gets no text and alerts nobody', pg_temp.why(e) || '/' || pg_temp.told(e), 'a blocked number/0');
  update hub.staff set phone_e164 = '+15550180017' where id = test.id('staff:noor_mc');
  e := pg_temp.missed('MC-17', '+15550180017'); perform pg_temp.handle(e, j);
  perform test.eq('a staff member gets none', pg_temp.why(e), 'a staff number');
  perform app.sync_customers('mcb', '[{"id":"s-1","name":"Sana Supply","phone":"+15550180018","kind":"supplier"}]', 'c2');
  e := pg_temp.missed('MC-18', '+15550180018'); perform pg_temp.handle(e, j);
  perform test.eq('a supplier gets none', pg_temp.why(e), 'a supplier');
  e := pg_temp.missed('MC-19', '+18005550119'); perform pg_temp.handle(e, j);
  perform test.eq('a toll-free number gets none', pg_temp.why(e), 'automatic texts do not go to this kind of number');

  -- the words
  e := pg_temp.missed('MC-20', '+15550180020'); perform pg_temp.handle(e, j || '{"text":"Thanks for calling Mca."}');
  perform test.eq('a text that names a business is refused', pg_temp.why(e), 'the words name a business');
  e := pg_temp.missed('MC-21', '+15550180021', 'the law office of Example'); perform pg_temp.handle(e, j || '{"text":null}');
  perform test.eq('no words, no text', pg_temp.why(e), 'this call needs a person, not a text');

  -- a person was quicker
  e := pg_temp.missed('MC-22', '+15550180022');
  perform app.comms_record('+15550180000', jsonb_build_object('ext_id', 'MC-22b', 'channel', 'text', 'direction', 'out', 'number', '+15550180022', 'status', 'sent', 'body', 'Hi, how can I help?', 'at', clock_timestamp()));
  perform test.eq('a person who wrote first: nothing automatic', coalesce(pg_temp.handle(e, j) ->> 'send', '-') || '/' || pg_temp.why(e), '-/a person dealt with it');

end $$;
update hub.setting set value = '{"from": "09:00", "to": "21:00", "tz": "America/Toronto"}' where key = 'alerts.text_hours';
select test.eq('quiet hours are Toronto''s: before 9:00, at 9:00, just before 21:00, at 21:00',
  (select string_agg(coalesce(to_char(app._text_hours_next(x) at time zone 'UTC', 'DD HH24:MI'), 'open'), ',' order by x)
     from unnest(array['2026-01-10 13:59+00', '2026-01-10 14:00+00', '2026-01-11 01:59+00', '2026-01-11 02:00+00']::timestamptz[]) x), '10 14:00,open,open,11 14:00');
select test.eq('and an hour earlier in UTC in summer', to_char(app._text_hours_next('2026-07-10 12:59+00') at time zone 'UTC', 'HH24:MI'), '13:00');
-- closed now: the text waits, the alert does not, and a person who calls back in between cancels it
update hub.setting set value = jsonb_build_object('from', to_char((now() at time zone 'America/Toronto') + interval '2 hours', 'HH24:MI'), 'to', to_char((now() at time zone 'America/Toronto') + interval '3 hours', 'HH24:MI'), 'tz', 'America/Toronto') where key = 'alerts.text_hours';
do $$
declare e uuid := pg_temp.missed('MC-30', '+15550180030', 'locked out'); r jsonb; j jsonb := '{"topic":"stuck","what":"Locked out","urgent":true,"text":"We got your voicemail."}';
begin
  r := pg_temp.handle(e, j);
  perform test.eq('in quiet hours no text goes and it waits', coalesce(r ->> 'send', '-') || '/' || (select status || '/' || (due_at > now())::text from hub.missed_call where event_id = e), '-/held/true');
  perform test.eq('a person is told at once all the same', pg_temp.told(e), 2::bigint);
  perform app.comms_record('+15550180000', jsonb_build_object('ext_id', 'MC-30b', 'channel', 'call', 'direction', 'out', 'number', '+15550180030', 'status', 'ringing', 'at', clock_timestamp()));
  perform pg_temp.handle(e, j);
  perform test.eq('somebody called back: the waiting text is dropped', pg_temp.why(e), 'a person dealt with it');
end $$;
update hub.setting set value = '{"from": "00:00", "to": "23:59:59.999999", "tz": "America/Toronto"}' where key = 'alerts.text_hours';
-- nobody on shift: no name is made up; the alert switch off: nobody is told
update hub.session set last_seen_at = now() - interval '1 hour' where true;
delete from hub.voice_presence where true;
select app.missed_call_set((select id from mc_owner), 'alerts', false);
do $$
declare e uuid := pg_temp.missed('MC-40', '+15550180040', 'locked out'); r jsonb;
begin
  r := pg_temp.handle(e, '{"topic":"stuck","what":"Locked out","urgent":true,"text":"We got your voicemail."}');
  perform test.eq('nobody on shift: the text goes without a name', r -> 'send' ->> 'body', 'We got your voicemail.');
  perform test.eq('alerts off: nobody is told', pg_temp.told(e), 0::bigint);
end $$;
-- a call that keeps failing goes to a person
select app.missed_call_set((select id from mc_owner), 'alerts', true);
do $$
declare e uuid := pg_temp.missed('MC-41', '+15550180041', 'hello');
begin
  update hub.missed_call set status = 'working', attempts = 3, claimed_at = now() - interval '11 minutes' where event_id = e;
  perform app.missed_call_due(50);
  perform test.eq('three failed tries: a person is told', pg_temp.why(e) || '/' || pg_temp.told(e), 'it could not be handled automatically/1');
end $$;
select test.eq('an answered call is never queued', (select count(*) from hub.missed_call m where m.event_id = (app.comms_record('+15550180000', '{"ext_id":"MC-50","channel":"call","direction":"in","number":"+15550180050","status":"answered","answered_at":"2026-12-25T15:00:00Z"}') ->> 'id')::uuid), 0::bigint);

select app.missed_call_set((select id from mc_owner), 'texts', false);
update hub.setting set value = '{"from": "09:00", "to": "21:00", "tz": "America/Toronto"}' where key = 'alerts.text_hours';
update hub.staff set phone_e164 = null where id = test.id('staff:noor_mc');
update hub.session s set last_seen_at = m.last_seen_at from mc_sessions m where m.id = s.id;
-- our own call that nobody picked up (REQ-143)
create function pg_temp.own(p_id text, p_dir text, p_status text) returns uuid language sql as $$
  select (app.comms_record('+15550180000', jsonb_build_object('ext_id', p_id, 'channel', 'call', 'direction', p_dir, 'number', '+15550188801', 'status', p_status, 'at', clock_timestamp())) ->> 'id')::uuid $$;
create temp table own as select pg_temp.own('own-1', 'out', 'ringing') as a, pg_temp.own('own-2', 'out', 'missed') as b;
select pg_temp.own('own-1', 'in', 'missed');  -- the same call, named "missed" later with no direction of its own
select test.eq('our own call ends, it is not missed', (select string_agg(e.direction || ' ' || e.status, ', ' order by e.ext_id) from hub.comms_event e, own where e.id in (own.a, own.b)), 'out ended, out ended');
select test.eq('nobody is texted or told about it', (select count(*) from hub.missed_call m, own where m.event_id in (own.a, own.b)), 0::bigint);
select pg_temp.own('own-4', 'in', 'missed');
select test.eq('their missed call still waits for an answer', (select count(*) from hub.missed_call m join hub.comms_event e on e.id = m.event_id where e.ext_id = 'own-4'), 1::bigint);
