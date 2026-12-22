-- 11: texts from the businesses through the one shared line (inventory 10b).
select test.suite('11 comms text');
select test.mk_business('txa');
select test.mk_business('txb');
insert into hub.comms_line (id, e164, label) values ('shared-test', '+15550100000', 'Shared line') on conflict do nothing;
update hub.setting set value = '{"from": "00:00", "to": "23:59:59", "tz": "America/Toronto"}' where key = 'alerts.text_hours';

set role hub_app;
select test.throws('a business naming a number that is not the shared line is refused', $$select app.comms_text_request('txa', 'key-00000001', '{"from":"+15550100000","to":"+15550100111","from":"+15550109999","kind":"transactional","signed_by":"Maya","text_length":40,"about":{"kind":"job","id":"j1"}}')$$, 'not on the shared line');
select test.eq('a valid text is approved to send from the shared line',
  (select (r->>'send') || '/' || (r->>'from') from app.comms_text_request('txa', 'key-00000002', '{"from":"+15550100000","to":"+15550100111","kind":"transactional","signed_by":"Maya","text_length":40,"about":{"kind":"job","id":"j1"}}') r), 'true/+15550100000');
select test.eq('the same idempotency key does not send again', (app.comms_text_request('txa', 'key-00000002', '{"from":"+15550100000","to":"+15550100111","kind":"transactional","signed_by":"Maya","text_length":40,"about":{"kind":"job","id":"j1"}}')->>'send')::boolean, false);
select test.eq('another business may use the same key for its own text', (app.comms_text_request('txb', 'key-00000002', '{"from":"+15550100000","to":"+15550100111","kind":"transactional","signed_by":"Noor","text_length":40,"about":{"kind":"booking","id":"b1"}}')->>'send')::boolean, true);
select test.throws('a text is signed with a person''s name', $$select app.comms_text_request('txa', 'key-00000003', '{"from":"+15550100000","to":"+15550100111","kind":"transactional","signed_by":" ","about":{"kind":"job","id":"j1"}}')$$, 'first name');
select test.throws('a transactional text names what it is about', $$select app.comms_text_request('txa', 'key-00000004', '{"from":"+15550100000","to":"+15550100111","kind":"transactional","signed_by":"Maya"}')$$, 'it is about');
select test.throws('a bad number is refused', $$select app.comms_text_request('txa', 'key-00000005', '{"from":"+15550100000","to":"5550100111","kind":"marketing","signed_by":"Maya"}')$$, 'not valid');
reset role;
select test.eq('one thread per number, whichever business texts it', (select count(*) from hub.phone_thread where e164 = '+15550100111'), 1::bigint);
select test.eq('the text a business sends is kept so it shows on the thread (0018)', (select count(*) from information_schema.columns where table_schema = 'hub' and table_name = 'comms_text_out' and column_name in ('body', 'content', 'text')), 1::bigint);

-- STOP from the number: no marketing from ANY business; a transactional text about an open job still goes
select app.comms_record('+15550100000', '{"ext_id":"in-stop-1","channel":"text","direction":"in","number":"+15550100111","status":"received","text_length":4,"keyword":"stop"}');
set role hub_app;
select test.throws('after STOP, marketing from the first business is blocked', $$select app.comms_text_request('txa', 'key-00000006', '{"from":"+15550100000","to":"+15550100111","kind":"marketing","signed_by":"Maya","text_length":60}')$$, 'opted out');
select test.throws('and from every other business', $$select app.comms_text_request('txb', 'key-00000007', '{"from":"+15550100000","to":"+15550100111","kind":"marketing","signed_by":"Noor","text_length":60}')$$, 'opted out');
select test.eq('a transactional text for an open job still goes', (app.comms_text_request('txb', 'key-00000008', '{"from":"+15550100000","to":"+15550100111","kind":"transactional","signed_by":"Noor","text_length":50,"about":{"kind":"job","id":"j2"}}')->>'send')::boolean, true);
reset role;
select app.comms_record('+15550100000', '{"ext_id":"in-start-1","channel":"text","direction":"in","number":"+15550100111","status":"received","text_length":5,"keyword":"start"}');
set role hub_app;
select test.eq('START lifts it', (app.comms_text_request('txa', 'key-00000009', '{"from":"+15550100000","to":"+15550100111","kind":"marketing","signed_by":"Maya","text_length":60}')->>'send')::boolean, true);
select test.throws('one marketing text a day per number, across the businesses', $$select app.comms_text_request('txb', 'key-00000010', '{"from":"+15550100000","to":"+15550100111","kind":"marketing","signed_by":"Noor","text_length":60}')$$, 'already had a marketing text');
reset role;

-- quiet hours hold marketing only
update hub.setting set value = jsonb_build_object('from', to_char((now() at time zone 'America/Toronto') + interval '2 hours', 'HH24:MI'), 'to', to_char((now() at time zone 'America/Toronto') + interval '3 hours', 'HH24:MI'), 'tz', 'America/Toronto') where key = 'alerts.text_hours';
set role hub_app;
select test.throws('marketing waits out quiet hours', $$select app.comms_text_request('txa', 'key-00000011', '{"from":"+15550100000","to":"+15550100222","kind":"marketing","signed_by":"Maya","text_length":60}')$$, 'quiet hours');
select test.eq('a transactional text does not wait', (app.comms_text_request('txa', 'key-00000012', '{"from":"+15550100000","to":"+15550100222","kind":"transactional","signed_by":"Maya","text_length":40,"about":{"kind":"job","id":"j3"}}')->>'send')::boolean, true);

-- the provider's answer
select app.comms_text_done((select id from (select (app.comms_text_request('txa', 'key-00000013', '{"from":"+15550100000","to":"+15550100333","kind":"transactional","signed_by":"Maya","text_length":40,"about":{"kind":"job","id":"j4"}}')->>'id')::uuid as id) q), 'quo-msg-1', null);
reset role;
select test.eq('a sent text is on the thread as an outgoing text, length only', (select e.direction || '/' || e.status || '/' || e.text_length from hub.comms_event e where e.ext_id = 'quo-msg-1'), 'out/sent/40');
select test.eq('and marked sent', (select status from hub.comms_text_out where ext_id = 'quo-msg-1'), 'sent');
-- 0029: a failed text is tried again with its key, never late; a notice stops after STOP; Quo out of credits is one alert
create temp table t29 as select (app.comms_text_request('txa', 'key-00000029', '{"to":"+15550100444","kind":"transactional","signed_by":"Txa","text_length":40,"about":{"kind":"notice","id":"n1"}}')->>'id')::uuid as id;
select app.comms_text_done((select id from t29), null, 'Not sent: the Quo account is out of credits. Top up Quo (Settings, Billing), then send again.');
select test.eq('out of credits is one open urgent alert', (select count(*) || '/' || min(severity) from hub.alert where ext_id = 'hub:quo-credits' and cleared_at is null), '1/urgent');
select test.eq('the same key sends the failed text again', (select (r ->> 'send') || '/' || (r ->> 'to') from app.comms_text_request('txa', 'key-00000029', '{"to":"+15550100444"}') r), 'true/+15550100444');
select test.eq('but not twice at once', (app.comms_text_request('txa', 'key-00000029', '{"to":"+15550100444"}') ->> 'send'), 'false');
select app.comms_text_done((select id from t29), 'quo-msg-29', null);
select test.eq('the next text that goes clears the alert', (select count(*) from hub.alert where ext_id = 'hub:quo-credits' and cleared_at is null), 0::bigint);
select app.comms_text_request('txa', 'key-00000030', '{"to":"+15550100444","kind":"transactional","signed_by":"Txa","about":{"kind":"notice","id":"n2"}}');
update hub.comms_text_out set status = 'failed', created_at = now() - interval '31 minutes' where idem_key = 'key-00000030';
select test.throws('a text that waited 30 minutes is not sent late', $$select app.comms_text_request('txa', 'key-00000030', '{"to":"+15550100444"}')$$, 'too long');
update hub.comms_text_out set created_at = now(), error = 'Quo did not answer, so this text may or may not have gone.' where idem_key = 'key-00000030';
select test.throws('a text Quo did not answer for is never sent twice', $$select app.comms_text_request('txa', 'key-00000030', '{"to":"+15550100444"}')$$, 'not sent twice');
update hub.phone_thread set marketing_opt_out_at = now() where e164 = '+15550100444';
select test.throws('after STOP an automatic notice does not go', $$select app.comms_text_request('txa', 'key-00000031', '{"to":"+15550100444","kind":"transactional","signed_by":"Txa","about":{"kind":"notice","id":"n3"}}')$$, 'STOP');
update hub.setting set value = '{"from": "09:00", "to": "21:00", "tz": "America/Toronto"}' where key = 'alerts.text_hours';
