-- 19: the weekly staff meeting, its deck, calendar invites and the in-site calls (0017).
select test.suite('19 staff meeting and calls');
select test.mk_business('meetco');
select test.mk_staff('mt_own', true);
select test.mk_staff('mt_sam');
select test.mk_staff('mt_ann');
select test.mk_staff('mt_bob');
select test.grant(test.id('staff:mt_bob'), 'meetco', 'support');
select test.grant(test.id('staff:mt_sam'), 'meetco', 'support');
select test.grant(test.id('staff:mt_ann'), 'meetco', 'admin');
delete from hub.email_outbox;

set role hub_app;
select app.meeting_sweep();
reset role;
select test.eq('every team member gets the weekly invite', (select count(*)::int from hub.email_outbox where template = 'staff_meeting_invite' and to_email like 'mt\_%'), 4);
select test.eq('the invite is a weekly REQUEST', (select invite ->> 'method' || ' ' || (invite ->> 'weekly') from hub.email_outbox where to_email = 'mt_sam@example.test'), 'REQUEST MO');
set role hub_app;
select app.meeting_sweep();
reset role;
select test.eq('nothing changed: nothing sent again', (select count(*)::int from hub.email_outbox where to_email = 'mt_sam@example.test'), 1);

set role hub_app;
select test.throws('staff cannot change the meeting', format($$select app.meeting_save(%L, '{"dow": 2}')$$, test.id('staff:mt_sam')), 'Only an Admin');
select test.throws('a bad time is refused', format($$select app.meeting_save(%L, '{"at": "25:00"}')$$, test.id('staff:mt_ann')), 'HH:MM');
select test.throws('the outside link needs a link', format($$select app.meeting_save(%L, '{"calls": "link"}')$$, test.id('staff:mt_ann')), 'outside call link');
select test.throws('an outside link that is none is refused', format($$select app.meeting_save(%L, '{"fallback_url": "call me"}')$$, test.id('staff:mt_ann')), 'starts with https');
select app.meeting_save(test.id('staff:mt_ann'), '{"fallback_url": "https://example.test/call"}');
select app.meeting_save(test.id('staff:mt_ann'), '{"fallback_url": ""}');
select app.meeting_save(test.id('staff:mt_ann'), '{"dow": 3, "at": "11:30"}');
reset role;
select test.eq('a new day sends an update with a higher sequence', (select (invite ->> 'sequence') || ' ' || (invite ->> 'weekly') from hub.email_outbox where to_email = 'mt_sam@example.test' and template = 'staff_meeting_updated'), '1 WE');

set role hub_app;
select app.meeting_cancel(test.id('staff:mt_ann'), (app.meeting_state(test.id('staff:mt_sam')) ->> 'next_at')::timestamptz, 'Holiday');
reset role;
select test.eq('a skipped meeting is struck out of the series', (select jsonb_array_length(invite -> 'exdates') from hub.email_outbox where to_email = 'mt_sam@example.test' and invite ->> 'sequence' = '2'), 1);
select test.ok('the next meeting moves a week', (select (app.meeting_state(test.id('staff:mt_sam')) -> 'skipped' -> 0 ->> 'meeting_at')::timestamptz < (app.meeting_state(test.id('staff:mt_sam')) ->> 'next_at')::timestamptz));

select app.staff_set_status(test.id('staff:mt_own'), test.id('staff:mt_sam'), 'suspended');
set role hub_app;
select app.meeting_sweep();
reset role;
select test.eq('a person who leaves gets the CANCEL', (select invite ->> 'method' from hub.email_outbox where to_email = 'mt_sam@example.test' and template = 'staff_meeting_cancelled'), 'CANCEL');

-- the deck
delete from hub.alert_seen; delete from hub.alert where business <> 'meetco';
insert into hub.count_now (business, metric, value) values ('meetco', 'visitors_today', 42);
insert into hub.alert (business, ext_id, severity, title, url, raised_at) values ('meetco', 'a1', 'urgent', 'Payment page down for ten minutes', '/x', now() - interval '1 minute'),
  ('meetco', 'a2', 'warn', 'A chargeback was opened', '/y', now() - interval '2 days');
update hub.staff set birthday_month = extract(month from now() at time zone 'America/Toronto')::int, birthday_day = extract(day from now() at time zone 'America/Toronto')::int where id = test.id('staff:mt_ann');
insert into hub.bug_report (reporter_id, happened, severity, page_path, status, status_changed_at) values (test.id('staff:mt_ann'), 'The inbox list stopped loading after the second page', 'annoying', '/inbox', 'fixed', now() - interval '1 day');
set role hub_app;
select app.meeting_sweep();
select app.meeting_deck_edit(test.id('staff:mt_ann'), '{"op": "update", "title": "Faster inbox", "summary": "The inbox opens in half the time."}');
reset role;
create temp table deck as select app.meeting_state(test.id('staff:mt_ann')) -> 'deck' -> 'slides' s;
select test.eq('visitors from the day copies', (select x -> 'points' -> 0 ->> 'value' from deck, jsonb_array_elements(s) x where x ->> 'key' = 'visitors'), '42');
select test.eq('urgent alerts lead the incident candidates', (select exists (select 1 from deck, jsonb_array_elements(s) x, jsonb_array_elements(x -> 'candidates') c where x ->> 'key' = 'incident' and c ->> 'label' like 'Meetco: Payment page down%')), true);
select test.eq('disputes are counted, no names', (select x -> 'points' -> 0 ->> 'value' from deck, jsonb_array_elements(s) x where x ->> 'key' = 'disputes'), '1');
select test.eq('a birthday slide when there is one', (select count(*)::int from deck, jsonb_array_elements(s) x where x ->> 'key' = 'birthdays'), 1);
select test.eq('a line per team member', (select jsonb_array_length(x -> 'lines') from deck, jsonb_array_elements(s) x where x ->> 'key' = 'kpis'), (select count(*)::int from hub.staff t where app._is_team(t.id)));
select test.eq('bugs fixed with the reporter thanked', (select exists (select 1 from deck, jsonb_array_elements(s) x, jsonb_array_elements_text(x -> 'lines') l where x ->> 'key' = 'bugs' and l like '%second page (thanks, Mt)')), true);
select test.eq('the tech update is on the deck', (select x -> 'lines' ->> 0 from deck, jsonb_array_elements(s) x where x ->> 'key' = 'tech'), 'Faster inbox. The inbox opens in half the time.');
set role hub_app;
select app.meeting_deck_edit(test.id('staff:mt_ann'), '{"op": "incident", "note": "A calm week"}');
reset role;
select test.eq('an Admin describes the incident', (select x -> 'lines' ->> 0 from hub.meeting_deck d, jsonb_array_elements(d.slides) x where x ->> 'key' = 'incident' order by d.week_of desc limit 1), 'A calm week');
set role hub_app;
select test.throws('staff cannot edit the deck', format($$select app.meeting_deck_edit(%L, '{"op": "rebuild"}')$$, test.id('staff:mt_bob')), 'Only an Admin');
reset role;

-- birthdays
set role hub_app;
select test.throws('a date that does not exist', format($$select app.staff_birthday_set(%L, 2, 30)$$, test.id('staff:mt_ann')), 'does not exist');
select app.staff_birthday_set(test.id('staff:mt_ann'), 2, 29);
reset role;
select test.eq('the birthday is kept', (select birthday_day::int from hub.staff where id = test.id('staff:mt_ann')), 29);

-- joining calls
set role hub_app;
select test.throws('the room opens 15 minutes before', format($$select app.meet_join(%L, '{"room": "meeting"}')$$, test.id('staff:mt_ann')), 'opens 15 minutes');
reset role;
insert into hub.setting (key, value) values ('meeting.weekly', jsonb_build_object('on', true, 'dow', extract(isodow from now() at time zone 'America/Toronto')::int,
  'at', to_char(now() at time zone 'America/Toronto', 'HH24:MI'), 'minutes', 30, 'title', 'Almash weekly staff meeting', 'calls', 'in_site'))
  on conflict (key) do update set value = excluded.value;
delete from hub.meeting_cancel;
select count(*)::int - 1 as others from hub.staff t where app._is_team(t.id) \gset
set role hub_app;
select test.eq('an Admin presents', app.meet_join(test.id('staff:mt_ann'), '{"room": "meeting"}') ->> 'role', 'presenter');
select app.meet_event(jsonb_build_object('room', app.meet_join(test.id('staff:mt_ann'), '{"room": "meeting"}') ->> 'room', 'identity', 'u-' || test.id('staff:mt_ann'), 'event', 'joined'));
select test.eq('attendance by itself', jsonb_array_length(app.meet_live(test.id('staff:mt_ann'), app.meet_join(test.id('staff:mt_ann'), '{"room": "meeting"}') ->> 'room') -> 'in'), 1);
select test.eq('everyone else has not joined yet', jsonb_array_length(app.meet_live(test.id('staff:mt_ann'), app.meet_join(test.id('staff:mt_ann'), '{"room": "meeting"}') ->> 'room') -> 'not_joined'), :others);
select test.throws('a bad room is refused', $$select app.meet_event('{"room": "other-room-1", "identity": "u-00000000-0000-0000-0000-000000000000", "event": "joined"}')$$, 'Not a call event');
reset role;

-- interviews: the candidate's invite, their link, the cancel
insert into hub.hire_candidate (id, business, role, name, email, stage, next_at) values (test.id('cand:1'), 'meetco', 'support', 'Casey Example', 'casey@example.test', 'interview', now() + interval '2 days');
set role hub_app;
select app.meeting_sweep();
reset role;
select test.eq('the candidate gets the interview invite', (select invite ->> 'method' from hub.email_outbox where to_email = 'casey@example.test' and template = 'applicant_interview_invite'), 'REQUEST');
select test.eq('the owner gets the host invite', (select count(*)::int from hub.email_outbox where template = 'staff_interview_invite'), 1);
select substring((select text from hub.email_outbox where to_email = 'casey@example.test' and template = 'applicant_interview_invite') from '/meet/i/([0-9a-f]{48})') as tok \gset
set role hub_app;
select test.eq('the link names the candidate as a guest', app.meet_guest(:'tok') ->> 'role', 'guest');
select test.eq('the link is not open two days ahead', app.meet_guest(:'tok') ->> 'open', 'false');
select test.eq('a wrong link is refused', app.meet_guest(repeat('a', 48)) ->> 'ok', 'false');
select test.eq('the interviewer hosts', app.meet_join(test.id('staff:mt_ann'), jsonb_build_object('room', 'interview', 'candidate_id', test.id('cand:1'))) ->> 'role', 'host');
select test.throws('support cannot open the interview', format($$select app.meet_join(%L, jsonb_build_object('room', 'interview', 'candidate_id', %L))$$, test.id('staff:mt_own'), test.id('cand:x')), 'No such interview');
reset role;
update hub.hire_candidate set next_at = now() + interval '3 days' where id = test.id('cand:1');
set role hub_app;
select app.meeting_sweep();
select test.eq('the old link stops when the time moves', app.meet_guest(:'tok') ->> 'ok', 'false');
reset role;
select test.eq('a moved time is an update', (select invite ->> 'sequence' from hub.email_outbox where to_email = 'casey@example.test' and template = 'applicant_interview_moved'), '1');
update hub.hire_candidate set stage = 'declined' where id = test.id('cand:1');
set role hub_app;
select app.meeting_sweep();
reset role;
select test.eq('a declined candidate gets the CANCEL', (select invite ->> 'method' from hub.email_outbox where to_email = 'casey@example.test' and template = 'applicant_interview_cancelled'), 'CANCEL');
