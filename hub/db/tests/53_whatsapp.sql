-- 53: WhatsApp on the shared line (0068): off by default; the door of each message; Meta's 24 hours; STOP; what was not delivered goes as a text
-- once; a message to one of our own people; a question answered by its number; a delivery that comes twice.
select test.suite('53 whatsapp');

select test.mk_business('wapcl'); select test.mk_business('wapzi');
select test.mk_staff('wap_owner', true); select test.mk_staff('wap_sam'); select test.mk_staff('wap_other'); select test.mk_staff('wap_nophone');
select test.grant(test.id('staff:wap_sam'), 'wapcl', 'support'); select test.grant(test.id('staff:wap_sam'), 'wapzi', 'support');
select test.grant(test.id('staff:wap_other'), 'wapzi', 'support'); select test.grant(test.id('staff:wap_nophone'), 'wapcl', 'support');
update hub.staff set phone_e164 = '+15550175001' where id = test.id('staff:wap_sam');
update hub.staff set phone_e164 = '+15550175002' where id = test.id('staff:wap_other');
update hub.staff set phone_e164 = null where id = test.id('staff:wap_nophone');
insert into hub.comms_line (id, e164, label) values ('wa-test', '+15550170000', 'Shared line') on conflict do nothing;
create function test.wa_in(p_ext text, p_number text, p_text text, p_kw text default null) returns jsonb language sql as $$
  select app.comms_wa_in(jsonb_build_object('ours', '+15550179999', 'ext_id', p_ext, 'direction', 'in', 'number', p_number, 'text', p_text, 'at', now(), 'keyword', p_kw)) $$;
create function test.wa_text(p_key text, p_number text, p jsonb default '{}') returns uuid language sql as $$
  select (app.comms_text_request('wapcl', p_key, jsonb_build_object('to', p_number, 'kind', 'transactional', 'signed_by', 'Sam', 'body', 'Tuesday at ten works. - Sam', 'text_length', 27, 'about', jsonb_build_object('kind', 'job', 'id', '1')) || p) ->> 'id')::uuid $$;
create function test.wa_staff(p_key text, p_staff text, p jsonb default '{}', p_biz text default 'wapcl') returns jsonb language sql as $$
  select app.comms_staff_request(p_biz, p_key, jsonb_build_object('staff_id', test.id('staff:' || p_staff), 'body', 'A job was called off. https://wacl.example.test/j/1') || p) $$;
create function test.wa_ask(p_n int, p_text boolean default false) returns jsonb language sql as $$
  select jsonb_build_object('ask', jsonb_build_object('id', gen_random_uuid(), 'title', 'Maya asks: move the job?', 'body', 'The crew is late.', 'url', 'https://wacl.example.test/q', 'brand', 'Wacl', 'allow_text', p_text,
    'options', (select jsonb_agg(jsonb_build_object('label', 'Answer ' || n)) from generate_series(1, p_n) n))) $$;

-- off
select test.eq('it starts off', app._setting('comms.whatsapp') ->> 'on', 'false');
select test.eq('off: a text goes as a text', app.comms_door(test.wa_text('wa-key-01', '+15550176001')), '{"via": "sms"}');
select test.throws('off: choosing WhatsApp is refused in words', $$select test.wa_text('wa-key-02', '+15550176001', '{"by": "whatsapp"}')$$, 'not connected yet');
select test.eq('off: a question to staff goes nowhere', app.comms_door((test.wa_staff('wa-staff-00', 'wap_sam', test.wa_ask(2)) ->> 'id')::uuid), '{"via": "none"}');
select test.eq('off: nothing is ours', test.wa_in('wa:0', '+15550176001', 'Hello') ->> 'ignored', 'not our number');
-- the card
select test.throws('only the owner sets it', format('select app.whatsapp_set(%L, ''{"on": false}'')', test.id('staff:wap_sam')), 'Only the owner');
select test.eq('only the owner reads it', app.whatsapp_get(test.id('staff:wap_sam')), null::jsonb);
select test.throws('on needs the number', format('select app.whatsapp_set(%L, ''{"on": true}'')', test.id('staff:wap_owner')), 'number first');
select test.throws('a template is a name of Meta', format('select app.whatsapp_set(%L, ''{"staff_template": "My Words"}'')', test.id('staff:wap_owner')), 'small letters');
select app.whatsapp_set(test.id('staff:wap_owner'), '{"on": true, "number": "+15550179999"}');
select test.eq('the owner reads what was set', app.whatsapp_get(test.id('staff:wap_owner')) ->> 'number', '+15550179999');

-- a customer
select test.eq('somebody who never wrote there gets a text', app.comms_door(test.wa_text('wa-key-03', '+15550176001')), '{"via": "sms"}');
select test.ok('a WhatsApp message joins the thread of texts', test.wa_in('wa:1', '+15550176001', 'Are you open?') ? 'recorded');
select test.eq('one thread per person, marked WhatsApp', (select string_agg(e.via, ',') from hub.comms_event e join hub.phone_thread t on t.id = e.thread_id where t.e164 = '+15550176001' and e.direction = 'in'), 'whatsapp');
select test.eq('the same delivery again does nothing', test.wa_in('wa:1', '+15550176001', 'Are you open?'), '{"seen": true}');
select test.eq('the answer goes where they wrote last', app.comms_door(test.wa_text('wa-key-04', '+15550176001')) ->> 'via', 'whatsapp');
select test.eq('a sign-in code is always a text: the words we keep hide it', app.comms_door(test.wa_text('wa-key-30', '+15550176001', '{"body": "Your sign-in code is 482913."}')), '{"via": "sms"}');
select test.throws('and WhatsApp chosen for it is refused in words', $$select test.wa_text('wa-key-31', '+15550176001', '{"by": "whatsapp", "body": "Your sign-in code is 482913."}')$$, 'code does not go by WhatsApp');
select app.comms_wa_done(test.wa_text('wa-key-04', '+15550176001'), 'tx-1', false);
select test.eq('it stands in the thread as WhatsApp', (select via || ':' || status from hub.comms_event where ext_id = 'tx-1'), 'whatsapp:sent');
update hub.comms_text_out set kind = 'marketing' where idem_key = 'wa-key-03';
select test.eq('a marketing text has one door', app.comms_door((select id from hub.comms_text_out where idem_key = 'wa-key-03')), '{"via": "sms"}');
select test.eq('not yet: nothing to send as a text', app.comms_wa_due(), '[]');
select test.eq('not delivered: a text has to go', app.comms_wa_status('{"id": "tx-1", "status": "failed"}'), '{"found": true, "failed": true}');
select test.eq('at once, or in the next minute when the server stopped there', app.comms_wa_due() #>> '{0,to}', '+15550176001');
select test.eq('once: said again it sends nothing', app.comms_wa_status('{"id": "tx-1", "status": "failed"}')::text || app.comms_wa_due(), '{"found": false}[]');
select test.eq('that one is a text now', app.comms_door((select id from hub.comms_text_out where idem_key = 'wa-key-04')), '{"via": "sms"}');
select app.comms_wa_done(test.wa_text('wa-key-05', '+15550176001'), 'tx-2', false);
select app.comms_wa_status('{"id": "tx-2", "status": "delivered"}');
select test.eq('delivered: a late failure sends nothing', app.comms_wa_status('{"id": "tx-2", "status": "failed"}')::text || app.comms_wa_due(), '{"found": true, "failed": false}[]');
-- the report is here before our own note of the send
select app.comms_wa_status('{"id": "tx-20", "status": "delivered"}'), app.comms_wa_status('{"id": "tx-21", "status": "failed"}');
select app.comms_wa_done(test.wa_text('wa-key-20', '+15550176001'), 'tx-20', false), app.comms_wa_done(test.wa_text('wa-key-21', '+15550176001'), 'tx-21', false);
select test.eq('a report before our own note is kept: delivered', (select status from hub.comms_event where ext_id = 'tx-20') || (select (delivered_at is not null)::text from hub.comms_text_out where ext_id = 'tx-20'), 'deliveredtrue');
select test.eq('and failed: that one goes as a text, the other does not', (select string_agg(x ->> 'id', ',') from jsonb_array_elements(app.comms_wa_due()) x), (select id::text from hub.comms_text_out where idem_key = 'wa-key-21'));
-- WhatsApp did not answer: nobody knows whether it went
select test.wa_text('wa-key-22', '+15550176001') as u1, test.wa_text('wa-key-23', '+15550176001') as u2 \gset
select app.comms_wa_done(:'u1', 'wa-out:' || :'u1', false), app.comms_wa_done(:'u2', 'wa-out:' || :'u2', false);
select test.eq('no answer: no text at once', app.comms_wa_due(), '[]');
select test.eq('the report finds it by our own id', app.comms_wa_status(jsonb_build_object('id', 'tx-22', 'status', 'delivered', 'out', :'u1')), '{"found": true, "failed": false}');
select test.eq('and its own id is known from then', (select ext_id from hub.comms_text_out where id = :'u1') || ' ' || (select status from hub.comms_event where ext_id = 'tx-22'), 'tx-22 delivered');
update hub.comms_text_out set sent_at = now() - interval '6 minutes' where id in (:'u1', :'u2');
select test.eq('no report in 5 minutes: a text, only for that one', (select string_agg(x ->> 'id', ',') from jsonb_array_elements(app.comms_wa_due()) x), :'u2');
-- delivered in the moment the minute job takes it
select app.comms_wa_done(test.wa_text('wa-key-24', '+15550176001'), 'tx-24', false);
update hub.comms_text_out set delivered_at = now() where ext_id = 'tx-24';
select test.eq('delivered meanwhile: no second message', app._wa_to_text((select id from hub.comms_text_out where ext_id = 'tx-24')), null::jsonb);
-- refused by WhatsApp on the spot
select app.comms_wa_done(test.wa_text('wa-key-06', '+15550176001'), null, false);
select test.eq('refused on the spot: a text', app.comms_door((select id from hub.comms_text_out where idem_key = 'wa-key-06')), '{"via": "sms"}');
-- after 24 hours
update hub.comms_wa_window set in_at = now() - interval '24 hours' where e164 = '+15550176001';
select test.eq('after 24 hours without a template: a text', app.comms_door(test.wa_text('wa-key-07', '+15550176001')), '{"via": "sms"}');
select test.throws('chosen then: refused in words', $$select test.wa_text('wa-key-08', '+15550176001', '{"by": "whatsapp"}')$$, 'template for a first message');
select app.whatsapp_set(test.id('staff:wap_owner'), '{"on": true, "number": "+15550179999", "open_template": "first_message", "staff_template": "staff_note"}');
select test.eq('with a template it goes there', app.comms_door(test.wa_text('wa-key-07', '+15550176001')) ->> 'template', 'first_message');
select test.eq('an automatic notice never uses the first-message template', app._wa_way((select id from hub.phone_thread where e164 = '+15550176001'), false, false, 'Your job is at ten.'), null);
select test.throws('a number nobody knows gets no first message', $$select test.wa_text('wa-key-09', '+15550176009', '{"by": "whatsapp"}')$$, 'do not know this number');
-- a first message nobody received
select app.comms_wa_done((select id from hub.comms_text_out where idem_key = 'wa-key-07'), 'tx-3', true);
select test.eq('15 minutes are waited', app.comms_wa_due(), '[]');
update hub.comms_text_out set sent_at = now() - interval '16 minutes' where ext_id = 'tx-3';
select test.eq('then it goes as a text', jsonb_array_length(app.comms_wa_due()), 1);
select test.eq('and never twice', app.comms_wa_due(), '[]');
-- STOP
select app.comms_wa_done(test.wa_text('wa-key-10', '+15550176001'), 'tx-4', true);
select test.wa_in('wa:2', '+15550176001', 'STOP', 'stop');
select test.ok('STOP on WhatsApp is STOP for texts', exists (select 1 from hub.phone_thread where e164 = '+15550176001' and marketing_opt_out_at is not null));
select test.eq('after STOP nothing goes there', app._wa_way((select id from hub.phone_thread where e164 = '+15550176001'), true, true, 'Hello'), null);
select app.comms_wa_status('{"id": "tx-4", "status": "failed"}');
select app.comms_wa_due() as due \gset
select test.eq('after STOP a failed one is not sent as a text', :'due' || (select status from hub.comms_text_out where idem_key = 'wa-key-10'), '[]failed');
-- a hidden number
select test.eq('a hidden number is told to the owner', app.comms_wa_in('{"ours": "+15550179999", "ext_id": "wa:3", "direction": "in", "number": null, "text": "Hi"}') ->> 'ignored', 'no number');
select test.ok('as one alert', exists (select 1 from hub.alert where ext_id = 'hub:whatsapp-hidden'));

-- our own people
select test.throws('a business off the line may not', $$select test.wa_staff('wa-staff-01', 'wap_sam', '{}', 'tokenrocket')$$, 'does not use the shared line');
select test.throws('only its own people', $$select test.wa_staff('wa-staff-02', 'wap_other')$$, 'does not work for this business');
select test.throws('no number: said so', $$select test.wa_staff('wa-staff-03', 'wap_nophone')$$, 'No phone number');
select test.eq('the hub adds the number', test.wa_staff('wa-staff-04', 'wap_sam') ->> 'to', '+15550175001');
select test.eq('it goes by the staff template', app.comms_door((select id from hub.comms_text_out where idem_key = 'wa-staff-04')) ->> 'template', 'staff_note');
select app.comms_wa_done((select id from hub.comms_text_out where idem_key = 'wa-staff-04'), 'tx-5', true);
select test.eq('asked again: not sent again', test.wa_staff('wa-staff-04', 'wap_sam') -> 'send', 'false'::jsonb);
select test.ok('it is no customer conversation', not exists (select 1 from hub.phone_thread where e164 = '+15550175001'));
update hub.comms_text_out set sent_at = now() - interval '6 minutes' where ext_id = 'tx-5';
select test.eq('nobody received it in 5 minutes: a text', app.comms_wa_due() #>> '{0,to}', '+15550175001');
select app.comms_text_done((select id from hub.comms_text_out where idem_key = 'wa-staff-04'), 'AC-wa-1', null);
select test.eq('the business asks: it went as a text and nobody knows more yet', app.comms_staff_state('wapcl', array['wa-staff-04']), '[{"key": "wa-staff-04", "state": "waiting", "channel": "text", "error": null}]');
select test.eq('another business hears nothing', app.comms_staff_state('wapzi', array['wa-staff-04']), '[]');
select app.comms_record('+15550170000', '{"ext_id": "AC-wa-1", "channel": "text", "direction": "out", "number": "+15550175001", "status": "failed", "body": "x", "text_length": 1}');
select test.eq('the text did not arrive either: the business hears it', app.comms_staff_state('wapcl', array['wa-staff-04']) #>> '{0,error}', 'The phone company did not deliver the text.');
select test.eq('what Quo says about it opens no conversation', app.comms_record('+15550170000', '{"ext_id": "AC-wa-1", "channel": "text", "direction": "out", "number": "+15550175001", "status": "delivered", "body": "x", "text_length": 1}') ->> 'ignored', 'staff message');
-- a send that stopped between the approval and the sending
select test.wa_staff('wa-staff-06', 'wap_sam');
select test.eq('asked again at once: still being sent, not sent', test.wa_staff('wa-staff-06', 'wap_sam') ->> 'status', 'approved');
update hub.comms_text_out set try_at = now() - interval '6 minutes' where idem_key = 'wa-staff-06';
select test.throws('after 5 minutes it is refused, so the email goes', $$select test.wa_staff('wa-staff-06', 'wap_sam')$$, 'stopped before it was sent');
select app.comms_wa_due();
select test.eq('and written down as failed, asked or not', app.comms_staff_state('wapcl', array['wa-staff-06']) #>> '{0,state}', 'failed');
select test.wa_staff('wa-staff-05', 'wap_sam');
select app.comms_wa_done((select id from hub.comms_text_out where idem_key = 'wa-staff-05'), 'tx-6', true);
select test.eq('opened in the app', app.comms_staff_off('wapcl', array['wa-staff-05']), 1);
select test.eq('another business calls off nothing', app.comms_staff_off('wapzi', array['wa-staff-05']), 0);
update hub.comms_text_out set sent_at = now() - interval '6 minutes' where ext_id = 'tx-6';
select test.eq('then no text follows', app.comms_wa_due(), '[]');
select test.eq('and the business hears that it is settled', app.comms_staff_state('wapcl', array['wa-staff-05']) #>> '{0,state}', 'arrived');

-- a question
create temp table wa_q as select test.wa_staff('wa-ask-01', 'wap_sam', test.wa_ask(2, true)) as q;
select test.eq('two answers and their own words: 1 to 3', (select first_no || '/' || slots from hub.comms_ask a join hub.comms_text_out o on o.id = a.text_out_id where o.idem_key = 'wa-ask-01'), '3/3');
select test.ok('the message lists them', (select q ->> 'body' from wa_q) like E'Wacl: Maya asks: move the job?\nThe crew is late.\n3. Answer 1\n4. Answer 2\n5. Something else: send 5: and your words\nAnswer with the number.\nhttps://wacl.example.test/q', (select q ->> 'body' from wa_q));
select test.wa_staff('wa-ask-02', 'wap_sam', test.wa_ask(2), 'wapzi');
select test.eq('another business asks with other numbers', (select first_no from hub.comms_ask a join hub.comms_text_out o on o.id = a.text_out_id where o.idem_key = 'wa-ask-02'), 6);
select app.comms_wa_done((select id from hub.comms_text_out where idem_key = 'wa-ask-01'), 'tx-7', true);
select app.comms_wa_status('{"id": "tx-7", "status": "failed"}');
select test.eq('a question is never a text', app.comms_wa_due(), '[]');
select test.eq('the business hears that it did not arrive', app.comms_staff_state('wapcl', array['wa-ask-01']) #>> '{0,state}', 'failed');
select test.eq('a number answers the question it belongs to', test.wa_in('wa:10', '+15550175001', '7') #>> '{ask,business}', 'wapzi');
select test.eq('with the answer it stands for', test.wa_in('wa:11', '+15550175001', ' 4. ') #>> '{ask,option}', '1');
select test.eq('their own words after the last number', test.wa_in('wa:12', '+15550175001', '5: call them first') #>> '{ask,words}', 'call them first');
select test.ok('words after another number decide nothing', test.wa_in('wa:13', '+15550175001', '3, maybe, let me call first') ->> 'reply' like 'Nothing is decided yet.%');
select test.ok('two numbers decide nothing', test.wa_in('wa:14', '+15550175001', '3, 4') ->> 'reply' like 'One number%');
select test.ok('a plain yes decides nothing', test.wa_in('wa:15', '+15550175001', 'yes') ->> 'reply' like 'Nothing is decided yet.%');
select test.ok('a time is a sentence: one of ours is told where to write', test.wa_in('wa:16', '+15550175001', '10:30 works') ->> 'reply' like 'Nobody reads this chat%');
select test.eq('once in 12 hours', test.wa_in('wa:16b', '+15550175001', 'Is somebody there?'), '{"ignored": "staff message"}');
select test.ok('the number of another phone answers nothing', test.wa_in('wa:17', '+15550175002', '7') ->> 'reply' like 'Nobody reads this chat%');
select test.eq('our own people are no customer conversation: no thread, no event, no reply watch', (select count(*) from hub.phone_thread where e164 in ('+15550175001', '+15550175002')), 0::bigint);
update hub.membership set status = 'ended' where staff_id = test.id('staff:wap_sam') and business = 'wapzi';
select test.eq('who left that business answers nothing there', test.wa_in('wa:18', '+15550175001', '7'), '{"ignored": "staff message"}');
select app.comms_ask_done((select a.id from hub.comms_ask a join hub.comms_text_out o on o.id = a.text_out_id where o.idem_key = 'wa-ask-01'));
select test.eq('answered: a number in a sentence decides nothing', test.wa_in('wa:19', '+15550175001', '4 vans are here'), '{"ignored": "staff message"}');
select test.eq('answered: the number alone still goes to the business, which says who answered', test.wa_in('wa:20', '+15550175001', '4') #>> '{ask,option}', '1');
-- a question of an agent exactly as the kit gives it to us (app.reach_due with ask-reach.sql.tmpl): the place we send back is the place in its list
select test.wa_staff('wa-kit-01', 'wap_sam', '{"urgent": false, "body": "Sales agent asks: Can Zoe come an hour later?", "ask": {"id": "00000000-0000-4000-8000-0000000052a1", "title": "Sales agent asks: Can Zoe come an hour later?", "url": "https://wacl.example.test/staff/ask?q=00000000-0000-4000-8000-0000000052a1", "brand": "Wacl", "allow_text": true,
  "options": [{"label": "Yes, 3 pm", "note": "the day is quiet"}, {"label": "No, keep 2 pm"}, {"label": "I''ll handle it"}]}}'::jsonb) ->> 'body' as kit \gset
select first_no as n from hub.comms_ask where question_id = '00000000-0000-4000-8000-0000000052a1' \gset
select test.ok('the kit''s question has our numbers, one after the other, and room for their own words', :'kit' like '%' || :n || '. Yes, 3 pm (the day is quiet)%' || (:n + 1) || '. No, keep 2 pm%' || (:n + 2) || '. I''ll handle it%' || (:n + 3) || '. Something else%');
select test.eq('the second number is place 1 in its list', app._wa_answer('+15550175001', (:n + 1)::text) -> 'ask' -> 'option', '1');
select test.eq('words have no place', (app._wa_answer('+15550175001', (:n + 3) || ': ask her for 4 pm') -> 'ask') - '{id,business,question_id,staff_id}'::text[], '{"option": null, "words": "ask her for 4 pm"}');
select test.ok('one that only links has no numbers', test.wa_staff('wa-kit-02', 'wap_sam', '{"body": "Sales agent has a question for you.", "ask": {"id": "00000000-0000-4000-8000-0000000052a2", "title": "Sales agent has a question for you.", "url": "https://wacl.example.test/staff/ask?q=2", "brand": "Wacl", "allow_text": false, "options": []}}') ->> 'body' like 'Wacl: Sales agent has a question for you.%Answer it here:%https://wacl.example.test/staff/ask?q=2');
-- the daily limit of one person
update hub.setting set value = '1' where key = 'comms.staff_messages_per_day';
select test.throws('a daily limit per person', $$select test.wa_staff('wa-staff-09', 'wap_sam')$$, 'number of messages');
-- the thread says where a message can go
select test.wa_in('wa:21', '+15550176003', 'Hello');
select test.ok('the phone page knows the way', app.comms_thread(test.id('staff:wap_owner'), (select id from hub.phone_thread where e164 = '+15550176003')) ->> 'whatsapp' = 'open');
-- STOP of one of ours still counts
select test.wa_in('wa:22', '+15550175002', 'STOP', 'stop');
select test.throws('STOP from one of ours: no more messages', $$select test.wa_staff('wa-staff-10', 'wap_other', '{}', 'wapzi')$$, 'opted out');
