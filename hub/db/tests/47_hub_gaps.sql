-- 47: the hub gaps of 0057 (REQ-150): a staff number corrected, texts that do not arrive, a call to one person, the follow-up of a
-- call, and the interview reminders and no-shows.
select test.suite('47 hub gaps');
select test.mk_business('hga');
select test.mk_business('hgb');
do $$ begin if not exists (select 1 from hub.staff where is_owner and status = 'active') then perform test.mk_staff('hg_owner', true); end if; end $$;
create temp table hg as select id as own, 'x'::text as x from hub.staff where is_owner and status = 'active' limit 1;
grant select on hg to hub_app;
select test.mk_staff('sam_hg');
select test.mk_staff('ida_hg');
select test.mk_staff('sue_hg');
update hub.staff set name = 'Sam Sample', phone_e164 = '+14165550141' where id = test.id('staff:sam_hg');
select test.grant(test.id('staff:sam_hg'), 'hga', 'support');
select test.grant(test.id('staff:ida_hg'), 'hga', 'admin');
select test.grant(test.id('staff:sue_hg'), 'hgb', 'support');
create temp table hg_line as select e164 from hub.comms_line order by created_at limit 1;
grant select on hg_line to hub_app;
update hub.comms_event set status = 'sent' where channel = 'text' and direction = 'out' and status in ('failed', 'delivered');
delete from hub.alert where ext_id like 'hub:text%' or ext_id like 'hub:staff-phone:%' or ext_id like 'hub:ring:%';
create function pg_temp.txt(p_id text, p_no text, p_status text, p_at timestamptz default clock_timestamp()) returns uuid language sql as $$
  select (app.comms_record((select e164 from hg_line), jsonb_build_object('ext_id', p_id, 'channel', 'text', 'direction', 'out', 'number', p_no, 'status', p_status, 'at', p_at)) ->> 'thread_id')::uuid $$;
create function pg_temp.open(p_ext text) returns bigint language sql as $$ select count(*) from hub.alert where ext_id = p_ext and cleared_at is null $$;

-- 1. the owner corrects a number
set role hub_app;
select test.throws('only the owner corrects a number', format($$select app.staff_phone_set(%L, %L, '4165550142', 'Typed wrong')$$, test.id('staff:ida_hg'), test.id('staff:sam_hg')), 'owner');
select test.throws('a reason is needed', format($$select app.staff_phone_set(%L, %L, '4165550142', ' x ')$$, (select own from hg), test.id('staff:sam_hg')), 'Say why the number changes, in a few words.');
select test.throws('a number that is no number', format($$select app.staff_phone_set(%L, %L, '555-01', 'Typed wrong')$$, (select own from hg), test.id('staff:sam_hg')), 'Write the mobile number with its area code');
select test.throws('the same number', format($$select app.staff_phone_set(%L, %L, '(416) 555-0141', 'Typed wrong')$$, (select own from hg), test.id('staff:sam_hg')), 'That is already their number.');
select test.throws('our own line', format($$select app.staff_phone_set(%L, %L, %L, 'Typed wrong')$$, (select own from hg), test.id('staff:sam_hg'), (select e164 from hg_line)), 'That is our own line, not a mobile number.');
select app.staff_phone_set((select own from hg), test.id('staff:sam_hg'), '(416) 555-0142', 'Two digits were swapped');
reset role;
select test.eq('the number is corrected', (select phone_e164 from hub.staff where id = test.id('staff:sam_hg')), '+14165550142');
select test.eq('the log keeps who, why and only the last digits', (select actor_staff::text || '/' || (detail ->> 'reason') || '/' || (detail ->> 'ends_in') from hub.audit_log where action = 'staff_phone_corrected' and target_id = test.id('staff:sam_hg')::text),
  (select own from hg) || '/Two digits were swapped/0142');
select test.ok('they get one email with the reason, the last digits and a button to their details', (select count(*) = 1 and bool_and(text like '%Two digits were swapped%' and text like '%ends in 0142%' and text not like '%5550142%' and text like '%/preferences#details%')
  from hub.email_outbox where template = 'staff_phone_corrected' and staff_id = test.id('staff:sam_hg')));

-- three in a row that did not arrive, while texts arrive elsewhere: one alert
set role hub_app;
select pg_temp.txt('HG-1', '+14165550142', 'failed', clock_timestamp() - interval '9 minutes');
select pg_temp.txt('HG-2', '+14165550142', 'failed', clock_timestamp() - interval '8 minutes');
select pg_temp.txt('HG-3', '+14165550142', 'failed', clock_timestamp() - interval '7 minutes');
reset role;
select test.eq('no text arrives anywhere: the number is not blamed', pg_temp.open('hub:staff-phone:' || test.id('staff:sam_hg')), 0::bigint);
select test.eq('a staff number makes no alert on the thread', (select count(*) from hub.alert where ext_id like 'hub:text-failed:%' and cleared_at is null), 0::bigint);
set role hub_app;
select pg_temp.txt('HG-4', '+14165550149', 'delivered', clock_timestamp() - interval '6 minutes');
select pg_temp.txt('HG-5', '+14165550142', 'failed', clock_timestamp() - interval '5 minutes');
select pg_temp.txt('HG-6', '+14165550142', 'failed', clock_timestamp() - interval '4 minutes');
reset role;
select test.eq('three in a row while a text arrived elsewhere: one alert', pg_temp.open('hub:staff-phone:' || test.id('staff:sam_hg')), 1::bigint);
select test.eq('it opens the person on the Staff page', (select url || '/' || role from hub.alert where ext_id = 'hub:staff-phone:' || test.id('staff:sam_hg')), '/staff?who=' || test.id('staff:sam_hg') || '#who/hub_owner');
select test.grant(test.id('staff:ida_hg'), (select business from hub.alert where ext_id = 'hub:staff-phone:' || test.id('staff:sam_hg')), 'admin') where exists (select 1 from hub.role_catalog r join hub.alert a on a.business = r.business where a.ext_id = 'hub:staff-phone:' || test.id('staff:sam_hg') and r.role = 'admin' and r.is_admin);
select test.ok('the owner gets it', app.portal_alerts((select own from hg))::text like '%hub:staff-phone:%');
select test.ok('an admin of that business, who cannot open the Staff page, does not', exists (select 1 from app._vis(test.id('staff:ida_hg')) v join hub.alert a on a.business = v.business and v.is_admin where a.ext_id like 'hub:staff-phone:%') and app.portal_alerts(test.id('staff:ida_hg'))::text not like '%hub:staff-phone:%');
create temp table hg_raised as select raised_at from hub.alert where ext_id = 'hub:staff-phone:' || test.id('staff:sam_hg');
set role hub_app;
select pg_temp.txt('HG-7', '+14165550142', 'failed', clock_timestamp() - interval '3 minutes');
reset role;
select test.ok('a fourth changes nothing', (select raised_at from hub.alert where ext_id = 'hub:staff-phone:' || test.id('staff:sam_hg')) = (select raised_at from hg_raised));
set role hub_app;
select app.staff_phone_set((select own from hg), test.id('staff:sam_hg'), '+14165550143', 'A new phone');
reset role;
select test.eq('a new number clears it', pg_temp.open('hub:staff-phone:' || test.id('staff:sam_hg')), 0::bigint);

-- 2. a text that did not arrive
set role hub_app;
select pg_temp.txt('HG-10', '+14165550151', 'sent') as th \gset
select pg_temp.txt('HG-10', '+14165550151', 'failed');
reset role;
select test.eq('one alert opens the thread', (select severity || ' ' || url from hub.alert where ext_id = 'hub:text-failed:' || :'th' and cleared_at is null), 'warn /phone?thread=' || :'th');
select test.ok('it names the number, and no words of the text', (select title = 'A text to +14165550151 did not arrive' from hub.alert where ext_id = 'hub:text-failed:' || :'th'));
set role hub_app;
select pg_temp.txt('HG-11', '+14165550151', 'failed');
select pg_temp.txt('HG-10', '+14165550151', 'failed');
reset role;
select test.eq('never one per text', (select count(*) from hub.alert where ext_id like 'hub:text-failed:%'), 1::bigint);
set role hub_app;
select pg_temp.txt('HG-09', '+14165550151', 'delivered', clock_timestamp() - interval '1 hour');
reset role;
select test.eq('an older text that arrived does not clear it', pg_temp.open('hub:text-failed:' || :'th'), 1::bigint);
set role hub_app;
select app.comms_record((select e164 from hg_line), jsonb_build_object('ext_id', 'HG-12', 'channel', 'call', 'direction', 'in', 'number', '+14165550151', 'status', 'missed', 'at', clock_timestamp()));
reset role;
select test.eq('nor does a call from them that nobody took', pg_temp.open('hub:text-failed:' || :'th'), 1::bigint);
set role hub_app;
select app.comms_record((select e164 from hg_line), jsonb_build_object('ext_id', 'HG-13', 'channel', 'call', 'direction', 'out', 'number', '+14165550151', 'status', 'ended', 'at', clock_timestamp()));
reset role;
select test.eq('somebody called them: it clears', pg_temp.open('hub:text-failed:' || :'th'), 0::bigint);
set role hub_app;
select pg_temp.txt('HG-14', '+14165550152', 'failed', now() - interval '2 days') as old \gset
reset role;
select test.eq('an old text read again tells nobody anything', pg_temp.open('hub:text-failed:' || :'old'), 0::bigint);
-- under the business that sent it
set role hub_app;
select pg_temp.txt('HG-15', '+14165550153', 'sent') as sth \gset
reset role;
insert into hub.comms_text_out (business, idem_key, kind, line_id, thread_id, text_length, signed_by, body, status, ext_id) select 'hgb', 'hg-key-1', 'transactional', line_id, id, 19, 'Sam', 'Your order is ready', 'sent', 'HG-15' from hub.phone_thread where id = :'sth';
set role hub_app;
select pg_temp.txt('HG-15', '+14165550153', 'failed');
reset role;
select test.ok('under the business that sent it, named, without the words of the text', (select business = 'hgb' and detail like '%Hgb sent it and still counts it as sent.%' and detail not like '%order is ready%' from hub.alert where ext_id = 'hub:text-failed:' || :'sth'));
-- five numbers in an hour and none that arrived: the line is at fault, one alert for all
update hub.comms_event set status = 'sent' where channel = 'text' and direction = 'out' and status = 'delivered';
set role hub_app;
select pg_temp.txt('HG-2' || i, '+1416555016' || i, 'failed') from generate_series(1, 5) i;
select pg_temp.txt('HG-26', '+14165550166', 'failed') as many \gset
reset role;
select test.eq('the line: one urgent alert on the texts', (select severity || ' ' || url from hub.alert where ext_id = 'hub:texts-failing' and cleared_at is null), 'urgent /phone?channel=text');
select test.eq('and no more alerts one by one', pg_temp.open('hub:text-failed:' || :'many'), 0::bigint);
set role hub_app;
select pg_temp.txt('HG-27', '+14165550167', 'delivered');
reset role;
select test.eq('the next text that arrives clears it', pg_temp.open('hub:texts-failing'), 0::bigint);

-- 3. a call to one person
update hub.setting set value = 'true' where key = 'voice.calls';
create function pg_temp.pc(p_sid text, p jsonb) returns jsonb language sql as $$ select app.person_call(p || jsonb_build_object('call_sid', 'CA' || md5(p_sid))) $$;
create function pg_temp.back(p_sid text, p_secs int) returns void language sql as $$ update hub.person_call set leg_at = clock_timestamp() - make_interval(secs => p_secs) where call_sid = 'CA' || md5(p_sid) $$;
create function pg_temp.pcrow(p_sid text) returns text language sql as $$ select outcome || '/' || coalesce(answered_on, '-') || '/' || (rang_seconds >= 5) from hub.person_call where call_sid = 'CA' || md5(p_sid) $$;
select test.eq('a person we do not know is refused', pg_temp.pc('p0', '{"kind": "start", "staff": "00000000-0000-4000-8000-00000000dead"}') ->> 'ok', 'false');
select test.eq('their phone may ring next', pg_temp.pc('p1', jsonb_build_object('kind', 'start', 'staff', test.id('staff:sam_hg'), 'from', '+14165550199')) ->> 'phone', '+14165550143');
select test.eq('never when the caller is that phone', app._ring_phone(test.id('staff:sam_hg'), '+14165550143'), null);
update hub.staff set phone_e164 = '+18765550143' where id = test.id('staff:sam_hg');
select test.eq('never outside Canada and the United States', app._ring_phone(test.id('staff:sam_hg'), null), null);
update hub.staff set phone_e164 = '+14165550143' where id = test.id('staff:sam_hg');
-- the pop-up of that call is theirs only
select app.comms_record((select e164 from hg_line), jsonb_build_object('ext_id', 'twilio:CA' || md5('p1'), 'channel', 'call', 'direction', 'in', 'number', '+14165550199', 'status', 'ringing', 'at', clock_timestamp())) ->> 'id' as pev \gset
select test.ok('the pop-up of that call opens for them', app.comms_ringing(test.id('staff:sam_hg'))::text like '%' || :'pev' || '%');
select test.ok('and for nobody else', app.comms_ringing(test.id('staff:ida_hg'))::text not like '%' || :'pev' || '%');
-- portal closed (ends at once), the phone rings 12 seconds, they press 1
select pg_temp.pc('p1', '{"kind": "ring_end", "leg": "portal"}');
select pg_temp.pc('p1', '{"kind": "ringing", "leg": "phone"}');
select pg_temp.back('p1', 12);
select test.eq('they pressed 1', pg_temp.pc('p1', '{"kind": "accepted", "leg": "phone"}') ->> 'accepted', 'true');
select pg_temp.pc('p1', '{"kind": "ring_end", "leg": "phone"}');
select pg_temp.pc('p1', '{"kind": "end", "leg": "phone", "outcome": "answered"}');
select test.eq('logged answered on the phone', pg_temp.pcrow('p1'), 'answered/phone/true');
select test.eq('the same request sent again reads no number', (pg_temp.pc('p1', '{"kind": "ring_end", "leg": "portal"}') ->> 'phone'), null);
-- nothing rang and the message answered: one alert
select pg_temp.pc(s, jsonb_build_object('kind', 'start', 'staff', test.id('staff:sam_hg'))), pg_temp.pc(s, '{"kind": "ring_end", "leg": "portal"}'), pg_temp.pc(s, '{"kind": "ring_end", "leg": "phone"}'),
  pg_temp.pc(s, '{"kind": "end", "leg": "phone", "outcome": "missed"}') from unnest(array['p2', 'p3']) s;
select test.eq('logged missed, nothing rang', pg_temp.pcrow('p2'), 'missed/-/false');
select test.eq('one alert opens the person', (select count(*) || ' ' || min(url) from hub.alert where ext_id like 'hub:ring:%' and cleared_at is null), '1 /staff?who=' || test.id('staff:sam_hg') || '#who');
-- it rang and nobody took it: missed, and the alert clears
select pg_temp.pc('p4', jsonb_build_object('kind', 'start', 'staff', test.id('staff:sam_hg')));
select pg_temp.back('p4', 20);
select pg_temp.pc('p4', '{"kind": "ring_end", "leg": "portal"}');
select pg_temp.pc('p4', '{"kind": "end", "leg": "portal", "outcome": "missed"}');
select test.eq('a call that rang is an ordinary missed call', pg_temp.pcrow('p4') || ' ' || pg_temp.open('hub:ring:' || test.id('staff:sam_hg')), 'missed/-/true 0');
select pg_temp.pc('p5', jsonb_build_object('kind', 'start', 'staff', test.id('staff:sam_hg')));
select pg_temp.pc('p5', '{"kind": "end", "leg": "portal", "outcome": "hung_up"}');
select test.eq('a caller who hangs up at once alerts nobody', pg_temp.pcrow('p5') || ' ' || pg_temp.open('hub:ring:' || test.id('staff:sam_hg')), 'hung_up/-/false 0');
select pg_temp.pc('p6', jsonb_build_object('kind', 'start', 'staff', test.id('staff:sam_hg')));
update hub.person_call set started_at = now() - interval '5 hours' where call_sid = 'CA' || md5('p6');
select app.person_calls_close();
select test.eq('a call whose end never came is missed', pg_temp.pcrow('p6'), 'missed/-/false');
set role hub_app;
select test.throws('only the owner reads the calls to one person', format('select app.staff_calls(%L, %L)', test.id('staff:ida_hg'), test.id('staff:sam_hg')), 'owner');
select test.eq('the owner sees the last ones', jsonb_array_length(app.staff_calls((select own from hg), test.id('staff:sam_hg')) -> 'calls'), 6);

-- the phone webhook
select app.quo_webhook_checked('off', 'Key refused.');
reset role;
select test.eq('off: one urgent alert opens the line', (select severity || ' ' || url from hub.alert where ext_id = 'hub:quo-webhook' and cleared_at is null), 'urgent /phone#line');
set role hub_app;
select app.quo_webhook_checked('on');
reset role;
select test.eq('on again clears it, and the check is dated', pg_temp.open('hub:quo-webhook') || ' ' || (select webhook_checked_at is not null from hub.comms_quo_state), '0 true');
set role hub_app;
select app.quo_webhook_checked('fixed');
select app.quo_webhook_checked('on');
reset role;
select test.eq('put on by the hub: it stays in view', (select severity from hub.alert where ext_id = 'hub:quo-webhook' and cleared_at is null), 'warn');
update hub.alert set raised_at = now() - interval '25 hours' where ext_id = 'hub:quo-webhook';
set role hub_app;
select app.quo_webhook_checked('on');
reset role;
select test.eq('for a day', pg_temp.open('hub:quo-webhook'), 0::bigint);

-- 4. what came of the call
select app.comms_record((select e164 from hg_line), jsonb_build_object('ext_id', 'HG-50', 'channel', 'call', 'direction', 'in', 'number', '+14165550171', 'status', 'missed', 'at', clock_timestamp())) as r \gset
select (:'r'::jsonb) ->> 'id' as ev, (:'r'::jsonb) ->> 'thread_id' as fth \gset
create function pg_temp.fu(p jsonb) returns jsonb language sql as $$ select app.call_follow_up(test.id('staff:sam_hg'), p) $$;
set role hub_app;
select test.throws('nothing filled in', format('select pg_temp.fu(%L)', jsonb_build_object('thread', :'fth')), 'Write a note, or pick a result.');
select test.throws('a result of our own', format('select pg_temp.fu(%L)', jsonb_build_object('thread', :'fth', 'result', 'maybe')), 'Pick a result from the list.');
select test.throws('a time that has passed', format('select pg_temp.fu(%L)', jsonb_build_object('thread', :'fth', 'callback_at', now() - interval '1 hour')), 'The call-back time has passed. Pick a later one.');
select test.throws('call back, but when', format('select pg_temp.fu(%L)', jsonb_build_object('thread', :'fth', 'result', 'call_back')), 'Pick when to call them back.');
select test.throws('another business is not theirs', format('select pg_temp.fu(%L)', jsonb_build_object('thread', :'fth', 'result', 'spoke', 'business', 'hgb')), 'You do not work that business.');
select pg_temp.fu(jsonb_build_object('thread', :'fth', 'event', :'ev', 'text', 'Asked about prices', 'result', 'left_message', 'next_step', 'Send the price list', 'callback_at', now() + interval '1 day'));
reset role;
select test.ok('one note says it all', (select text like E'Asked about prices\nLeft a message.\nNext: Send the price list\nCall back %Toronto time.' from hub.comms_note where thread_id = :'fth'));
select test.ok('one To do with the person, on the thread, due then', (select count(*) = 1 and bool_and(assignee = test.id('staff:sam_hg') and business = 'hga' and url = '/phone?thread=' || :'fth' and due_at > now() and detail = 'Send the price list' and status = 'open')
  from hub.todo where ext_id = 'hub:callback:' || :'fth'));
select test.ok('the call is handled', (select handled_by = test.id('staff:sam_hg') from hub.comms_event where id = :'ev'));
select test.eq('the next pop-up shows it', app.call_popup(test.id('staff:sam_hg'), :'ev') #>> '{follow_up,next_step}', 'Send the price list');
select test.eq('not to somebody of another business', app.call_popup(test.id('staff:sue_hg'), :'ev') ->> 'follow_up', null);
set role hub_app;
select pg_temp.fu(jsonb_build_object('thread', :'fth', 'result', 'no_answer', 'callback_at', now() + interval '2 days'));
select pg_temp.fu(jsonb_build_object('thread', :'fth', 'result', 'no_answer'));
reset role;
select test.eq('a later date moves the one To do, and no answer leaves it open', (select count(*) || '/' || min(status) || '/' || bool_and(due_at > now() + interval '30 hours') from hub.todo where ext_id = 'hub:callback:' || :'fth'), '1/open/true');
set role hub_app;
select pg_temp.fu(jsonb_build_object('thread', :'fth', 'result', 'spoke'));
reset role;
select test.eq('having spoken to them closes it', (select status from hub.todo where ext_id = 'hub:callback:' || :'fth'), 'done');
-- a person's own outgoing call opens the pop-up for them only
select app.voice_call_start(test.id('staff:sam_hg'), jsonb_build_object('number', '+14165550171')) ->> 'id' as vc \gset
select app.voice_call_event(:'vc', jsonb_build_object('kind', 'connected', 'call_sid', 'CA' || md5('v1')));
select id as oev from hub.comms_event where ext_id = 'voice:' || :'vc' \gset
select test.ok('their own call opens it for them', app.comms_ringing(test.id('staff:sam_hg'))::text like '%' || :'oev' || '%');
select test.ok('and for nobody else', app.comms_ringing(test.id('staff:ida_hg'))::text not like '%' || :'oev' || '%');
select test.eq('it says which way the call goes', app.call_popup(test.id('staff:sam_hg'), :'oev') #>> '{event,direction}', 'out');
select app.voice_call_event(:'vc', '{"kind": "dial", "status": "completed", "duration": "4", "outcome": "answered"}');
select test.ok('it closes with the call', app.comms_ringing(test.id('staff:sam_hg'))::text not like '%' || :'oev' || '%');

-- 5. interviews: 3 pm Toronto, two days from now
create function pg_temp.tor(p_day int, p_time time) returns timestamptz language sql as $$ select ((now() at time zone 'America/Toronto')::date + p_day + p_time) at time zone 'America/Toronto' $$;
insert into hub.hire_candidate (id, business, role, name, email, stage, next_at) select test.id('hg:' || n), 'hga', 'support', 'Pat ' || n, 'pat' || n || '@example.test', 'interview', pg_temp.tor(2, '15:00') from generate_series(1, 2) n;
set role hub_app;
select app.meeting_sweep();
reset role;
update hub.calendar_invite set created_at = now() - interval '1 minute' where candidate_id in (test.id('hg:1'), test.id('hg:2'));
create function pg_temp.rem(p_n int) returns bigint language sql as $$ select count(*) from hub.email_outbox where template = 'applicant_interview_reminder' and to_email = 'pat' || p_n || '@example.test' $$;
set role hub_app;
select app.interview_watch(true, pg_temp.tor(1, '17:59'));
reset role;
select test.eq('nothing before 6 pm the evening before', pg_temp.rem(1), 0::bigint);
set role hub_app;
select app.interview_watch(true, pg_temp.tor(1, '18:01'));
select app.interview_watch(true, pg_temp.tor(1, '18:02'));
reset role;
select test.eq('one reminder the evening before, however often the minute runs', pg_temp.rem(1) || '/' || pg_temp.rem(2), '1/1');
select substring((select text from hub.email_outbox where to_email = 'pat1@example.test' and template = 'applicant_interview_invite') from '/meet/i/([0-9a-f]{48})') as t1,
       substring((select text from hub.email_outbox where to_email = 'pat1@example.test' and template = 'applicant_interview_reminder') from '/meet/i/([0-9a-f]{48})') as t2 \gset
select test.eq('the link of the invite and the one of the reminder both open the call', (app.meet_guest(:'t1') ->> 'ok') || (app.meet_guest(:'t2') ->> 'ok') || (:'t1' <> :'t2'), 'truetruetrue');
set role hub_app;
select app.interview_watch(true, pg_temp.tor(2, '13:59'));
select app.interview_watch(true, pg_temp.tor(2, '14:01'));
select app.interview_watch(true, pg_temp.tor(2, '14:20'));
reset role;
select test.eq('and one an hour before', (select string_agg(subject, ' | ' order by subject desc) from hub.email_outbox where template = 'applicant_interview_reminder' and to_email = 'pat1@example.test'),
  'Reminder: your Almash interview is tomorrow | Reminder: your Almash interview is in about an hour');
-- a time booked after the evening before gets no "tomorrow"
update hub.hire_candidate set next_at = pg_temp.tor(2, '16:00') where id = test.id('hg:2');
set role hub_app;
select app.meeting_sweep();
reset role;
select test.eq('the link of a reminder stops when the time moves', app.meet_guest((select substring(text from '/meet/i/([0-9a-f]{48})') from hub.email_outbox where to_email = 'pat2@example.test' and template = 'applicant_interview_reminder' limit 1)) ->> 'ok', 'false');
update hub.calendar_invite set created_at = pg_temp.tor(1, '19:00') where candidate_id = test.id('hg:2') and starts_at = pg_temp.tor(2, '16:00');
create temp table hg_n as select pg_temp.rem(2) as n;
set role hub_app;
select app.interview_watch(true, pg_temp.tor(1, '19:30'));
reset role;
select test.eq('booked after that moment: no reminder of it', pg_temp.rem(2), (select n from hg_n));

-- a new time is always ahead
set role hub_app;
select test.throws('a new time that has passed', format('select app.hire_move(%L, %L, null, null, null, null, %L)', test.id('staff:ida_hg'), test.id('hg:1'), now() - interval '1 minute'), 'That time has passed. Pick a later one.');
select app.meeting_sweep();
reset role;
select test.eq('so the invite stands', (select count(*) from hub.email_outbox where to_email = 'pat1@example.test' and template = 'applicant_interview_cancelled') || '/' || (select (next_at = pg_temp.tor(2, '15:00'))::text from hub.hire_candidate where id = test.id('hg:1')), '0/true');
-- they did not come: both started 20 minutes ago; Pat 2 was in the call
update hub.hire_candidate set next_at = date_trunc('minute', now()) - interval '20 minutes' where id in (test.id('hg:1'), test.id('hg:2'));
update hub.calendar_invite i set starts_at = c.next_at from hub.hire_candidate c where c.id = i.candidate_id and c.id in (test.id('hg:1'), test.id('hg:2'));
insert into hub.meet_attendance (room, identity, candidate_id, first_at, last_seen) values ('hub-interview-' || test.id('hg:2'), 'g-' || test.id('hg:2'), test.id('hg:2'), now() - interval '18 minutes', now());
set role hub_app;
select app.interview_watch(false);
reset role;
update hub.setting set value = value || '{"calls": "link"}' where key = 'meeting.weekly';
set role hub_app;
select app.interview_watch(true);
reset role;
select test.eq('calls do not run in the hub: nobody is called absent', (select count(*) from hub.todo where ext_id like 'hub:interview:%'), 0::bigint);
set role hub_app;
select test.throws('nor closed as a no-show', format('select app.hire_no_show(%L, %L, true)', test.id('staff:ida_hg'), test.id('hg:1')), 'Calls do not run in the hub now');
reset role;
update hub.setting set value = value || '{"calls": "in_site"}' where key = 'meeting.weekly';
set role hub_app;
select app.interview_watch(true);
select app.interview_watch(true);
reset role;
select test.eq('one To do for the one who is not there', (select count(*) || ' ' || min(t.title) || ' ' || min(t.url) || ' ' || min(t.role) from hub.todo t where t.ext_id like 'hub:interview:%' and t.status = 'open'), '1 Pat 1 is not in the interview /hiring#cand-' || test.id('hg:1') || ' admin');
set role hub_app;
select test.throws('support does not close it', format('select app.hire_no_show(%L, %L, true)', test.id('staff:sam_hg'), test.id('hg:1')), 'No such candidate.');
select test.throws('somebody who came is no no-show', format('select app.hire_no_show(%L, %L, true)', test.id('staff:ida_hg'), test.id('hg:2')), 'They were in the call, so it is not a no-show.');
select app.hire_no_show(test.id('staff:ida_hg'), test.id('hg:1'), true);
select test.throws('and only once', format('select app.hire_no_show(%L, %L, true)', test.id('staff:ida_hg'), test.id('hg:1')), 'No interview is booked with them.');
reset role;
select test.eq('the application closes, and so does the To do', (select stage from hub.hire_candidate where id = test.id('hg:1')) || '/' || (select min(status) from hub.todo where ext_id like 'hub:interview:' || test.id('hg:1') || ':%'), 'declined/done');
select test.eq('one email, with the way back in, and no second one that declines them', (select string_agg(template, ',') || (bool_and(text like '%/careers%')) from hub.email_outbox where to_email = 'pat1@example.test' and template in ('applicant_interview_no_show', 'applicant_declined')), 'applicant_interview_no_showtrue');
-- the one still waited for who joins late closes the To do by itself
insert into hub.hire_candidate (id, business, role, name, email, stage, next_at) values (test.id('hg:3'), 'hga', 'support', 'Pat 3', 'pat3@example.test', 'interview', date_trunc('minute', now()) - interval '16 minutes');
insert into hub.calendar_invite (kind, candidate_id, uid, seq, method, starts_at, ends_at, sig, attendee_email) select 'interview', id, 'interview-' || id || '@almash.ca', 0, 'REQUEST', next_at, next_at + interval '20 minutes', 'x', email from hub.hire_candidate where id = test.id('hg:3');
set role hub_app;
select app.interview_watch(true);
reset role;
insert into hub.meet_attendance (room, identity, candidate_id, first_at, last_seen) values ('hub-interview-' || test.id('hg:3'), 'g-' || test.id('hg:3'), test.id('hg:3'), now(), now());
set role hub_app;
select app.interview_watch(true);
reset role;
select test.eq('joined late: it closes by itself', (select count(*) || min(status) from hub.todo where ext_id like 'hub:interview:' || test.id('hg:3') || ':%'), '1done');
