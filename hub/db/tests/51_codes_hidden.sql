-- 51: nobody reads a customer's sign-in or signing code in the hub (0064, REQ-161).
select test.suite('51 codes hidden');
select test.mk_business('cha');
insert into hub.comms_line (id, e164, label) values ('codes-test', '+15550510000', 'Shared line') on conflict do nothing;
do $$ begin if not exists (select 1 from hub.staff where is_owner) then perform test.mk_staff('ch_owner', true); end if; end $$;
select test.mk_staff('maya_ch');
update hub.staff set name = 'Maya Example' where id = test.id('staff:maya_ch');
select test.grant(test.id('staff:maya_ch'), 'cha', 'support');
select app.sync_customers('cha', '[{"id":"c-1","name":"Robin Sample","phone":"+15550510001"}]', 'c');
update hub.setting set value = '{"from": "00:00", "to": "23:59:59.999999", "tz": "America/Toronto"}' where key = 'alerts.text_hours';

-- the rule: every shape of a code text, and the ordinary texts beside it
select test.eq('hidden: ' || t, app._code_hidden(t), w) from (values
  ('Your sign-in code is 482913. It works for 10 minutes.', 'Your sign-in code is 000000. It works for 10 minutes.'),
  ('G-482913 is your Google verification code.', 'G-000000 is your Google verification code.'),
  ('482913 is your Example code', '000000 is your Example code'),
  ('Your Example code: 48291357. It works for 10 minutes.', 'Your Example code: 000000. It works for 10 minutes.'),
  ('Your code: 4821', 'Your code: 000000'), ('Use 4821 to log in', 'Use 000000 to log in'),
  ('Use code 482913 to sign your agreement.', 'Use code 000000 to sign your agreement.'),
  ('Your code to sign the agreement is 482913.', 'Your code to sign the agreement is 000000.'),
  ('Example signing code 482 913', 'Example signing code 000000'),
  (E'Your sign-in code is 482913.\n@example.test #482913', E'Your sign-in code is 000000.\n@example.test #000000'),
  ('Your Boook.ca code: 482913', 'Your Boook.ca code: 000000'), ('482913 is your BuyBack.ca code', '000000 is your BuyBack.ca code'),
  ('Code 482913. Enter it to verify', 'Code 000000. Enter it to verify'), ('Use the code 482913 to verify', 'Use the code 000000 to verify'),
  ('Your one-time password is 482913', 'Your one-time password is 000000'),
  ('Your lockbox passcode is 4821. Your sign-in code is 482913.', 'Your lockbox passcode is 000000. Your sign-in code is 000000.'),
  ('Your sign-in code is 482913. Do not share it. Questions: 416-555-0100 or (416) 555-0100. You have $4500 waiting.', 'Your sign-in code is 000000. Do not share it. Questions: 416-555-0100 or (416) 555-0100. You have $4500 waiting.'),
  ('Your sign-in code is 000000.', 'Your sign-in code is 000000.')) v(t, w);
select test.eq('not changed: ' || t, app._code_hidden(t), t) from (values
  ('We can offer $482913 for the lot.'), ('The place is 482913 Example Road, Toronto.'), ('Your booking number is 482913. See you today.'),
  ('Your booking code is 482913.'), ('Your door code is 482913.'), ('The door code 1234 does not work'), ('Your order 482913 is on its way.'),
  ('Call us at 416-555-0100.'), ('Your postal code is missing on order 482913'), ('Your discount code is 482913'), ('Can you come Tuesday at 1030?'),
  ('lockbox passcode is 4821'), ('alarm security code is 4821'), ('gate entry passcode: 7731'), ('do not share this quote: $4500, call 416-555-0100'),
  ('do not share this quote: 4500 dollars'), ('Your gift card code: 482913'), ('Your access code is 4821'),
  ('Your sign-in code did not arrive?'), ('')) v(t);
select test.eq('no words stay no words', app._code_hidden(null), null);
select test.eq('a long code text still fits its row', length(app._code_hidden('Your sign-in code is 4821' || repeat(' 4821', 315))), 1600);

-- a business's code text: sent, reported by the provider, refused and tried again
create function pg_temp.ask(p_key text, p_body text) returns jsonb language sql as $$
  select app.comms_text_request('cha', p_key, jsonb_build_object('from', '+15550510000', 'to', '+15550510001', 'kind', 'transactional', 'signed_by', 'Cha', 'text_length', length(p_body), 'body', p_body, 'auto', true, 'asked', true, 'about', jsonb_build_object('kind', 'notice', 'id', p_key))) $$;
create function pg_temp.stored() returns text language sql as $$
  select coalesce((select string_agg(to_jsonb(o)::text, ' ') from hub.comms_text_out o), '') || coalesce((select string_agg(to_jsonb(e)::text, ' ') from hub.comms_event e), '')
      || coalesce((select string_agg(to_jsonb(a)::text, ' ') from hub.audit_log a), '') || coalesce((select string_agg(to_jsonb(x)::text, ' ') from hub.email_outbox x), '')
      || coalesce((select string_agg(to_jsonb(x)::text, ' ') from hub.push_outbox x), '') || coalesce((select string_agg(to_jsonb(x)::text, ' ') from hub.todo x), '') || coalesce((select string_agg(to_jsonb(x)::text, ' ') from hub.alert x), '') $$;
do $$
declare r jsonb; s uuid := test.id('staff:maya_ch'); v_thread uuid; v_event uuid; v_body text := 'Your sign-in code is 739154. It works for 10 minutes.';
begin
  r := pg_temp.ask('codes-00000001', v_body);
  perform test.eq('the code text may go', (r ->> 'send') || '/' || (r ->> 'to'), 'true/+15550510001');
  perform test.eq('the queue holds its words without the code', (select body from hub.comms_text_out where id = (r ->> 'id')::uuid), 'Your sign-in code is 000000. It works for 10 minutes.');
  perform app.comms_text_done((r ->> 'id')::uuid, null, 'Not sent: Quo asked us to slow down. Send again in a minute.');
  r := pg_temp.ask('codes-00000001', v_body);
  perform test.eq('the same key goes again: the business gives the real words once more', (r ->> 'send') || '/' || (r ->> 'replayed'), 'true/true');
  perform app.comms_text_done((r ->> 'id')::uuid, 'quo-code-1', null);
  perform test.eq('the sent text on the thread has no code', (select body from hub.comms_event where ext_id = 'quo-code-1'), 'Your sign-in code is 000000. It works for 10 minutes.');
  -- the provider reports the text with its real words, twice: once on the row we have, once on a row of its own
  perform app.comms_record('+15550510000', jsonb_build_object('ext_id', 'quo-code-1', 'channel', 'text', 'direction', 'out', 'number', '+15550510001', 'status', 'delivered', 'body', v_body));
  perform app.comms_record('+15550510000', jsonb_build_object('ext_id', 'quo-code-2', 'channel', 'text', 'direction', 'out', 'number', '+15550510001', 'status', 'sent', 'body', v_body));
  perform test.eq('the report of the provider has no code', (select string_agg(distinct body, '|') from hub.comms_event where ext_id in ('quo-code-1', 'quo-code-2')), 'Your sign-in code is 000000. It works for 10 minutes.');
  select id, thread_id into v_event, v_thread from hub.comms_event where ext_id = 'quo-code-1';
  perform test.ok('the thread shows the words, never the code', app.comms_thread(s, v_thread)::text like '%sign-in code is 000000%' and app.comms_thread(s, v_thread)::text not like '%739154%');
  perform test.ok('nor the pop-up', app.call_popup(s, v_event)::text like '%sign-in code is 000000%' and app.call_popup(s, v_event)::text not like '%739154%');
  perform test.ok('nor the inbox list', app.comms_inbox(s)::text like '%sign-in code is 000000%' and app.comms_inbox(s)::text not like '%739154%');
  perform test.ok('nor the history the business reads', app.comms_history('cha', 'c-1', null)::text like '%sign-in code is 000000%' and app.comms_history('cha', 'c-1', null)::text not like '%739154%');
  -- a staff member's own text, and a code that comes in
  r := app.comms_reply_request(s, v_thread, 'codes-reply-1', '{"body": "Your signing code is 739154", "signed_by": "Maya", "business": "cha"}');
  perform app.comms_record('+15550510000', '{"ext_id": "quo-code-3", "channel": "text", "direction": "in", "number": "+15550510001", "status": "received", "body": "Your login code is 739154", "no_reply": "code"}');
  perform test.ok('the code is in no row, log, alert or audit entry', pg_temp.stored() not like '%739154%');
  -- an ordinary text with six digits
  r := pg_temp.ask('codes-00000002', 'Your booking number is 615243. The price is $615243.');
  perform app.comms_text_done((r ->> 'id')::uuid, 'quo-plain-1', null);
  perform app.comms_record('+15550510000', '{"ext_id": "quo-plain-1", "channel": "text", "direction": "out", "number": "+15550510001", "status": "delivered", "body": "Your booking number is 615243. The price is $615243."}');
  perform test.eq('an ordinary text keeps its digits', (select o.body || '|' || e.body from hub.comms_text_out o join hub.comms_event e on e.ext_id = o.ext_id where o.ext_id = 'quo-plain-1'),
    'Your booking number is 615243. The price is $615243.|Your booking number is 615243. The price is $615243.');
end $$;

-- the one text the database itself hands to the sender goes with its real words
do $$
declare e uuid; r jsonb; c jsonb; v_set jsonb := app._setting('comms.missed_texts');
begin
  update hub.setting set value = 'true' where key = 'comms.missed_texts';
  e := (app.comms_record('+15550510000', jsonb_build_object('ext_id', 'quo-code-call', 'channel', 'call', 'direction', 'in', 'number', '+15550510009', 'status', 'missed', 'at', clock_timestamp())) ->> 'id')::uuid;
  update hub.missed_call set due_at = now() - interval '1 second' where event_id = e;
  for c in select * from jsonb_array_elements(app.missed_call_due(50)) loop
    if c ->> 'id' = e::text then r := app.missed_call_done(jsonb_build_object('id', e, 'claim', c ->> 'claim', 'topic', 'other', 'what', 'Call', 'urgent', false, 'text', 'Your sign-in code is 864209')); end if;
  end loop;
  perform test.ok('sent with the real digits', r -> 'send' ->> 'body' like 'Your sign-in code is 864209%');
  perform test.ok('kept without them', (select body like 'Your sign-in code is 000000%' from hub.comms_text_out where id = (r -> 'send' ->> 'id')::uuid));
  update hub.setting set value = v_set where key = 'comms.missed_texts';
end $$;

-- the emailed code: whole while it waits, gone with the answer of the mail service
do $$
declare v uuid := app._customer_mail('codes@example.test', '94713628'); r jsonb;
begin
  r := app.customer_mail_take(v);
  perform test.ok('the email carries the real code', r -> 'rows' -> 0 ->> 'subject' like '94713628%' and r -> 'rows' -> 0 ->> 'text' like '%94713628%');
  perform app.outbox_result(v, '{"status": "retry", "error": "slow"}');
  perform test.ok('and still does when it is tried again', (select text like '%94713628%' from hub.email_outbox where id = v));
  perform app.outbox_result(v, '{"status": "sent", "message_id": "codes-1"}');
  perform test.eq('once it was sent the outbox has no code', (select subject || '|' || html || text || status from hub.email_outbox where id = v), 'Your Almash sign-in code|sent');
end $$;
update hub.setting set value = '{"from": "09:00", "to": "21:00", "tz": "America/Toronto"}' where key = 'alerts.text_hours';
