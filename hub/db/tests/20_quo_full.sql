-- 20: Quo in full on the shared line (0018): routing by which business's records hold the number (several: filed under
-- each; none: an unassigned lead staff file with one tap), TokenRocket off the line, texts and call media kept, staff
-- replies, Quo contacts named by the businesses that know the caller, and a business's own history read.
select test.suite('20 quo full');

select test.mk_business('qcln');
select test.mk_business('qzil');
select test.mk_business('tokenrocket');
select test.mk_staff('quo_owner_oma', true);
select test.mk_staff('quo_cs_cal');
select test.mk_staff('quo_tr_only');
select test.grant(test.id('staff:quo_cs_cal'), 'qcln', 'support');
select test.grant(test.id('staff:quo_cs_cal'), 'qzil', 'support');
select test.grant(test.id('staff:quo_cs_cal'), 'tokenrocket', 'support');
select test.grant(test.id('staff:quo_tr_only'), 'tokenrocket', 'support');
insert into hub.comms_line (id, e164, label) values ('quo-test', '+15550170000', 'Shared line') on conflict do nothing;

-- the businesses' customer records (the hub's directory copy, synced every 30 seconds)
select app.sync_customers('qcln', '[{"id":"c-1","name":"Robin Sample","phone":"+15550170001","phone_verified":true}]', 'c');
select app.sync_customers('qzil', '[{"id":"z-7","name":"Robin Sample","phone":"+15550170001"}]', 'c');
select app.sync_customers('tokenrocket', '[{"id":"t-3","name":"Tara Test","phone":"+15550170002"}]', 'c');

set role hub_app;
select app.comms_record('+15550170000', '{"ext_id":"AC-q1","channel":"text","direction":"in","number":"+15550170001","status":"received","text_length":21,"body":"Can you come Tuesday?"}');
select app.comms_record('+15550170000', '{"ext_id":"AC-q2","channel":"call","direction":"in","number":"+15550170002","status":"ringing"}');
select app.comms_record('+15550170000', '{"ext_id":"AC-q3","channel":"call","direction":"in","number":"+15550170003","status":"ringing"}');
reset role;

-- routing
select test.eq('a number in two businesses is filed under each, at once',
  (select string_agg(m.business || ':' || m.customer_id || ':' || m.source, ',' order by m.business) from hub.phone_thread_match m join hub.phone_thread t on t.id = m.thread_id where t.e164 = '+15550170001'),
  'qcln:c-1:directory,qzil:z-7:directory');
select test.eq('TokenRocket is not on the line: its customer is never filed under it',
  (select count(*) from hub.phone_thread_match m join hub.phone_thread t on t.id = m.thread_id where t.e164 = '+15550170002'), 0::bigint);
select test.eq('a number in no business is an unassigned lead',
  (select string_agg(x ->> 'number', ',') from jsonb_array_elements(app.comms_inbox(test.id('staff:quo_cs_cal'), 'none')) x where x ->> 'number' like '+1555017%'), '+15550170003,+15550170002');
select test.eq('a person who works only TokenRocket hears no calls', jsonb_array_length(app.comms_ringing(test.id('staff:quo_tr_only'))), 0);
select test.eq('the line''s businesses for a person exclude TokenRocket', app.comms_line_businesses(test.id('staff:quo_cs_cal')), '["qcln", "qzil"]'::jsonb);
select test.eq('and sees no threads', jsonb_array_length(app.comms_inbox(test.id('staff:quo_tr_only'))), 0);
select test.eq('a name only TokenRocket holds is not shown on the line', (select x ->> 'name' from jsonb_array_elements(app.comms_inbox(test.id('staff:quo_cs_cal'))) x where x ->> 'number' = '+15550170002'), null);

do $$
declare th uuid := (select id from hub.phone_thread where e164 = '+15550170003'); cal uuid := test.id('staff:quo_cs_cal');
begin
  perform app.comms_assign(cal, th, 'qcln', true);
  perform test.eq('staff file an unknown caller under a business with one tap',
    (select business || ':' || source || ':' || coalesce(customer_id, '-') from hub.phone_thread_match where thread_id = th), 'qcln:staff:-');
  perform test.ok('the filing is in the audit log', exists (select 1 from hub.audit_log where action = 'phone_file' and target_id = th::text));
  perform test.throws('filing under TokenRocket is refused', format('select app.comms_assign(%L, %L, ''tokenrocket'', true)', cal, th), 'do not work');
  perform test.throws('a note tagged TokenRocket is refused', format('select app.comms_note_add(%L, %L, null, ''tokenrocket'', ''x'')', cal, th), 'do not work');
  perform app.comms_match_save(cal, th, array['qcln','qzil'], '[]');
  perform test.eq('a live lookup that finds nothing keeps the staff filing', (select count(*) from hub.phone_thread_match where thread_id = th and source = 'staff'), 1::bigint);
  perform app.comms_match_save(cal, th, array['qcln'], '[{"business":"qcln","customer_id":"c-9"}]');
  perform test.eq('the business''s own record replaces it', (select source || ':' || customer_id from hub.phone_thread_match where thread_id = th), 'lookup:c-9');
  perform app.comms_match_save(cal, th, array['tokenrocket'], '[{"business":"tokenrocket","customer_id":"t-1"}]');
  perform test.eq('a live lookup never files under TokenRocket', (select count(*) from hub.phone_thread_match where thread_id = th and business = 'tokenrocket'), 0::bigint);
  perform app.comms_contact_name(cal, th, 'Avery Example');
  perform test.eq('staff name the hub contact', app.comms_thread(cal, th) ->> 'name', 'Avery Example');
end $$;

-- what is kept: a text's words, a call's recording, transcript, summary and voicemail on the call's row
set role hub_app;
select app.comms_record('+15550170000', '{"ext_id":"AC-q2","channel":"call","direction":"in","number":"+15550170002","status":"missed","ended_at":"2026-11-25T15:00:00Z"}');
select app.comms_record('+15550170000', '{"ext_id":"AC-q2","channel":"call","direction":"in","number":"+15550170002","status":"ringing"}');
select app.comms_record('+15550170000', '{"ext_id":"AC-q2","channel":"call","direction":"in","number":"+15550170002","voicemail_text":"Call me back please","voicemail_url":"https://recordings.example.test/vm.mp3"}');
select app.comms_record('+15550170000', '{"ext_id":"AC-q2","channel":"call","direction":"in","number":"+15550170002","recordings":[{"id":"RE1","url":"https://recordings.example.test/re1.mp3","duration":30,"type":"audio/mpeg"}],"summary":["Asked for a call back."]}');
reset role;
select test.eq('a late ringing never reopens a missed call; media land on the call''s row',
  (select status || '|' || voicemail_text || '|' || (recordings -> 0 ->> 'id') || '|' || (summary ->> 0) from hub.comms_event where ext_id = 'AC-q2'), 'missed|Call me back please|RE1|Asked for a call back.');
select test.throws('a voicemail link must be https', $$update hub.comms_event set voicemail_url = 'http://x.example.test' where ext_id = 'AC-q2'$$, 'check');
select test.eq('the thread shows what the text said',
  (select x ->> 'body' from jsonb_array_elements(app.comms_thread(test.id('staff:quo_cs_cal'), (select id from hub.phone_thread where e164 = '+15550170001')) -> 'events') x), 'Can you come Tuesday?');
select test.eq('the list shows the last words', (select x -> 'last' ->> 'body' from jsonb_array_elements(app.comms_inbox(test.id('staff:quo_cs_cal'))) x where x ->> 'number' = '+15550170001'), 'Can you come Tuesday?');

-- staff replies, signed with their name and the business they pick
do $$
declare th uuid := (select id from hub.phone_thread where e164 = '+15550170001'); cal uuid := test.id('staff:quo_cs_cal'); r jsonb;
begin
  r := app.comms_reply_request(cal, th, 'reply-key-0001', '{"body":"Yes, Tuesday at 10 works.\n- Quo, Qcln","signed_by":"Quo","business":"qcln"}');
  perform test.eq('a reply goes from the shared line to the caller', (r ->> 'send') || ' ' || (r ->> 'from') || ' ' || (r ->> 'to'), 'true +15550170000 +15550170001');
  perform test.eq('the same key sends once', (app.comms_reply_request(cal, th, 'reply-key-0001', '{"body":"again","signed_by":"Quo"}') ->> 'send')::boolean, false);
  perform app.comms_text_done((r ->> 'id')::uuid, 'AC-out-1', null);
  perform test.eq('the sent reply is on the thread with its words', (select body from hub.comms_event where ext_id = 'AC-out-1'), E'Yes, Tuesday at 10 works.\n- Quo, Qcln');
  perform test.throws('a reply as TokenRocket is refused', format('select app.comms_reply_request(%L, %L, ''reply-key-0002'', ''{"body":"x","signed_by":"Quo","business":"tokenrocket"}'')', cal, th), 'do not work');
  perform test.throws('an empty reply is refused', format('select app.comms_reply_request(%L, %L, ''reply-key-0003'', ''{"body":" ","signed_by":"Quo"}'')', cal, th), 'Write the text');
  perform test.throws('TokenRocket cannot text through the shared line', $q$select app.comms_text_request('tokenrocket', 'key-tr-000001', '{"to":"+15550170002","kind":"transactional","signed_by":"Tara","text_length":5,"about":{"kind":"job","id":"j"}}')$q$, 'cannot send');
end $$;
select app.comms_record('+15550170000', '{"ext_id":"AC-out-1","channel":"text","direction":"out","number":"+15550170001","status":"delivered","body":"Yes, Tuesday at 10 works.\n- Quo, Qcln"}');
select test.eq('Quo''s delivery report moves it to delivered and keeps one row', (select status || ':' || count(*) over () from hub.comms_event where ext_id = 'AC-out-1'), 'delivered:1');
select test.eq('the pop-up shows the recent calls and texts with their words',
  (select x ->> 'body' from jsonb_array_elements(app.call_popup(test.id('staff:quo_cs_cal'), (select id from hub.comms_event where ext_id = 'AC-q1')) -> 'recent') x), E'Yes, Tuesday at 10 works.\n- Quo, Qcln');

-- a replayed old STOP never undoes a newer START
select app.comms_record('+15550170000', '{"ext_id":"AC-stop-1","channel":"text","direction":"in","number":"+15550170003","status":"received","body":"STOP","keyword":"stop"}');
select app.comms_record('+15550170000', '{"ext_id":"AC-start-1","channel":"text","direction":"in","number":"+15550170003","status":"received","body":"START","keyword":"start"}');
select app.comms_record('+15550170000', '{"ext_id":"AC-stop-1","channel":"text","direction":"in","number":"+15550170003","status":"received","body":"STOP","keyword":"stop"}');
select test.eq('a replayed STOP is ignored', (select marketing_opt_out_at from hub.phone_thread where e164 = '+15550170003'), null);
select app.comms_record('+15550170000', '{"ext_id":"AC-q3","channel":"call","direction":"in","number":"+15550170003","status":"answered"}');
select app.comms_record('+15550170000', '{"ext_id":"AC-q3","channel":"call","direction":"in","number":"+15550170003","status":"ringing"}');
select test.eq('a late ringing never turns an answered call back', (select status from hub.comms_event where ext_id = 'AC-q3'), 'answered');

select test.eq('a business''s texts are signed with its own name', app.comms_brand('qcln'), 'Qcln');
select test.eq('TokenRocket has none on the line', app.comms_brand('tokenrocket'), null);

-- a business reads its own customer's calls and texts, nothing of another business
select app.comms_record('+15550170000', '{"ext_id":"AC-q-old","channel":"text","direction":"in","number":"+15550170001","status":"received","at":"2020-01-01T00:00:00Z","body":"From before"}');
select test.eq('a shared number: qcln sees the text in and the reply it sent, not what came before it was filed',
  (select string_agg(x ->> 'direction', ',' order by x ->> 'direction') from jsonb_array_elements(app.comms_history('qcln', 'c-1', null) -> 'events') x), 'in,out');
select test.eq('qzil (by phone) sees the text in but not qcln''s reply', (select string_agg(x ->> 'body', ',') from jsonb_array_elements(app.comms_history('qzil', null, '+15550170001') -> 'events') x), 'Can you come Tuesday?');
select test.eq('not a number filed under another business', jsonb_array_length(app.comms_history('qzil', null, '+15550170003') -> 'events'), 0);
select test.eq('TokenRocket reads nothing', jsonb_array_length(app.comms_history('tokenrocket', 't-3', '+15550170002') -> 'events'), 0);

-- Quo contacts: one read of Quo's list first, then every number named by the businesses that know it
select test.eq('the first run reads Quo''s list', app.comms_contacts_due(40) -> 'scan' ->> 'needed', 'true');
select app.comms_contacts_found('{"contacts":[{"id":"CT-existing","phones":["+15550170003"]}],"cursor":null,"done":true}');
do $$
declare d jsonb := app.comms_contacts_due(100); p jsonb;
begin
  perform test.eq('then the numbers are due', (d -> 'scan' ->> 'needed'), 'false');
  select r -> 'person' into p from jsonb_array_elements(d -> 'rows') r where r ->> 'number' = '+15550170001';
  perform test.eq('a customer of two businesses: both as the company, never one business for all',
    p ->> 'first_name' || ' ' || (p ->> 'last_name') || ' / ' || (p ->> 'company') || ' / ' || (p ->> 'role'), 'Robin Sample / Qcln, Qzil / Customer');
  select r -> 'person' into p from jsonb_array_elements(d -> 'rows') r where r ->> 'number' = '+15550170002';
  perform test.eq('an unknown caller is "Caller" and the last four digits, an unassigned lead',
    p ->> 'first_name' || ' ' || (p ->> 'last_name') || ' / ' || coalesce(p ->> 'company', '-') || ' / ' || (p ->> 'role'), 'Caller 0002 / - / Unassigned lead');
  perform test.eq('a contact Quo already had is taken over', (select r ->> 'quo_id' from jsonb_array_elements(d -> 'rows') r where r ->> 'number' = '+15550170003'), 'CT-existing');
  perform test.eq('a leased number is not handed out twice', (select count(*) from jsonb_array_elements(app.comms_contacts_due(100) -> 'rows') r where r ->> 'number' = '+15550170001'), 0::bigint);
  perform app.comms_contact_done(jsonb_build_object('number', '+15550170001', 'ok', true, 'quo_id', 'CT-new', 'hash', (select r ->> 'hash' from jsonb_array_elements(d -> 'rows') r where r ->> 'number' = '+15550170001')));
  update hub.comms_quo_contact set lease_until = null where thread_id in (select id from hub.phone_thread where e164 like '+1555017%');
  perform test.eq('a synced number is no longer dirty', (select dirty from hub.comms_quo_contact q join hub.phone_thread t on t.id = q.thread_id where t.e164 = '+15550170001'), false);
  perform test.eq('a synced number is not due again', (select count(*) from jsonb_array_elements(app.comms_contacts_due(100) -> 'rows') r where r ->> 'number' = '+15550170001'), 0::bigint);
  perform app.comms_contact_name(test.id('staff:quo_cs_cal'), (select id from hub.phone_thread where e164 = '+15550170001'), 'Robin S');
  update hub.comms_quo_contact set lease_until = null where thread_id in (select id from hub.phone_thread where e164 like '+1555017%');
  perform test.eq('a new name makes it due again', (select r -> 'person' ->> 'last_name' from jsonb_array_elements(app.comms_contacts_due(100) -> 'rows') r where r ->> 'number' = '+15550170001'), 'S');
end $$;
update hub.setting set value = 'false' where key = 'comms.quo_contacts';
select test.eq('the sync can be switched off', app.comms_contacts_due(10) ->> 'enabled', 'false');
update hub.setting set value = 'true' where key = 'comms.quo_contacts';

-- the Quo connection: the owner only
select test.throws('only the owner connects Quo', format('select app.quo_webhook_save(%L, ''WH1'', ''\x01''::bytea)', test.id('staff:quo_cs_cal')), 'owner');
select app.quo_webhook_save(test.id('staff:quo_owner_oma'), 'WH1', '\x01'::bytea);
select test.eq('the owner sees the connection', app.quo_status(test.id('staff:quo_owner_oma')) ->> 'webhook', 'true');
select test.eq('others do not', app.quo_status(test.id('staff:quo_cs_cal')), null);
select test.ok('the change is audited without its key', exists (select 1 from hub.audit_log where action = 'quo_webhook' and detail = '{"new_key": true}'::jsonb));
