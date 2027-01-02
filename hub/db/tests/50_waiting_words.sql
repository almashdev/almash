-- 50: what a waiting person wrote reaches the list and the owner's email, one case for each way in (0063, REQ-141); and the hub
-- knows when that email was delivered.
select test.suite('50 waiting words');
update hub.business set status = 'setup';
select test.mk_business('wwone'); select test.mk_business('wwtwo');
select test.mk_staff('ww_admin'); select test.grant(test.id('staff:ww_admin'), 'wwone', 'admin');
select test.mk_staff('ww_sales'); select test.grant(test.id('staff:ww_sales'), 'wwone', 'support');
update hub.setting set value = '"words@example.test"' where key = 'waiting.email';
create function pg_temp.t(p_after interval default '0') returns timestamptz language sql as $$ select timestamptz '2027-04-06 06:00 America/Toronto' + p_after $$;
create function pg_temp.row(p_id text, p_kind text, p_url text, p_title text, p_detail text, p_role text default 'support') returns jsonb language sql as $$
  select jsonb_build_object('id', p_id, 'kind', p_kind, 'title', p_title, 'detail', p_detail, 'priority', 'high', 'status', 'open', 'role', p_role, 'url', p_url, 'opened_at', '2027-04-06T10:00:00Z') $$;
create function pg_temp.feed(variadic p_rows jsonb[]) returns jsonb language sql as $$ select app.sync_changes('wwone', jsonb_build_object('todos', to_jsonb(p_rows)), null) $$;
create function pg_temp.words(p_url text, p_who text default 'ww_admin') returns text language sql as $$
  select string_agg((x ->> 'kind') || ': ' || coalesce(x ->> 'detail', '-'), ' | ' order by x ->> 'id') from jsonb_array_elements(app.portal_waiting(test.id('staff:' || p_who))) x where x ->> 'url' like '%' || p_url $$;
create function pg_temp.mail() returns text language sql as $$ select o.text from hub.email_outbox o where to_email = 'words@example.test' and template = 'waiting_new' order by created_at desc, sent_at nulls first, ctid desc limit 1 $$;

-- a live chat nobody answered
select pg_temp.feed(pg_temp.row('C1', 'task', '/staff/chat?c=1', 'Live chat message waited over 10 minutes without a reply', 'They wrote: Is the blue one free on Friday?'));
select app.waiting_tick(pg_temp.t());
select test.eq('a live chat: the list has the words', pg_temp.words('chat?c=1'), 'chat: They wrote: Is the blue one free on Friday?');
select test.ok('and the email, as they were written', pg_temp.mail() like '%Live chat message waited over 10 minutes without a reply. They wrote: Is the blue one free on Friday? Since April 6, 6:00 am.%', pg_temp.mail());

-- an agent gave a chat to a person: the agent's To do is older or newer, the person's words come first
select pg_temp.feed(pg_temp.row('H2', 'agent_handback', '/staff/chat?c=2', 'AG-90 needs a person: Chat LC-4', 'Only a person decides about money back.') || '{"opened_at":"2027-04-06T09:50:00Z"}',
  pg_temp.row('C2', 'task', '/staff/chat?c=2', 'Live chat message waited over 10 minutes without a reply', 'They wrote: I want money back for Tuesday'));
select app.waiting_tick(pg_temp.t('1 minute'));
select test.eq('an agent''s hand-back does not hide them', pg_temp.words('chat?c=2'), 'chat: They wrote: I want money back for Tuesday. Only a person decides about money back.');
select test.eq('one person, waiting since the first of the two', (select count(*) || ' ' || to_char(min(since) at time zone 'UTC', 'HH24:MI') from hub.waiting where url like '%chat?c=2'), '1 09:50');
-- words for another role stay with that role
select pg_temp.feed(pg_temp.row('C3', 'task', '/staff/chat?c=3', 'A chat waits', 'They wrote: hello', null), pg_temp.row('H3', 'agent_handback', '/staff/chat?c=3', 'For the admin', 'They dispute a charge.', 'admin'));
select app.waiting_tick(pg_temp.t('2 minutes'));
select test.eq('what is for the admin only is not added to a row everybody sees', pg_temp.words('chat?c=3', 'ww_sales'), 'chat: They wrote: hello');

-- an open To do that says something new, when the business's changes do not repeat it
select app.waiting_save('wwone', null, null, jsonb_build_object('whole', false, 'ids', '{"C1":"open"}'::jsonb, 'rows', jsonb_build_array(
  pg_temp.row('C1', 'task', '/staff/chat?c=1', 'Live chat message waited over 10 minutes without a reply', 'They wrote: Or on Saturday? Mail me at avery@example.test'), pg_temp.row('hub:x', 'task', '/', 'x', 'x'), pg_temp.row('NEW', 'task', '/', 'x', 'x'))), now() + interval '1 second');
select app.waiting_tick(pg_temp.t('3 minutes'));
select test.eq('new words on an open chat arrive, without the address', pg_temp.words('chat?c=1'), 'chat: They wrote: Or on Saturday? Mail me at [email]');
select test.eq('it adds no To do of its own', (select count(*) from hub.todo where business = 'wwone' and ext_id in ('hub:x', 'NEW')), 0::bigint);
select app.waiting_save('wwone', null, null, jsonb_build_object('whole', false, 'ids', '{}'::jsonb, 'rows', jsonb_build_array(pg_temp.row('C1', 'task', '/staff/chat?c=1', 'old', 'old'))), now() - interval '1 minute');
select test.ok('a reading older than what we have changes nothing', pg_temp.words('chat?c=1') like '%Saturday%');

-- an email in the site's inbox is a message, not a live chat
select pg_temp.feed(pg_temp.row('E1', 'task', '/staff/inbox?c=mail:abc', 'Email message waited over 30 minutes without a reply', 'They wrote: Can I change the size?'), pg_temp.row('E2', 'task', '/staff/inbox/7', 'Live chat message waited', 'They wrote: hi'));
select app.waiting_tick(pg_temp.t('4 minutes'));
select test.eq('an email: a message with its words', pg_temp.words('c=mail:abc'), 'message: They wrote: Can I change the size?');
select test.eq('a chat page under /inbox/ is still a chat', pg_temp.words('inbox/7'), 'chat: They wrote: hi');
select test.ok('the email says so', pg_temp.mail() like '%Wwone: a message waits for an answer. Email message waited%' and pg_temp.mail() like '%Wwone: a live chat waits for an answer. Live chat%');

-- a new lead, and a new request, with the message the business may send
select app.waiting_save('wwone', '{"rows":[{"id":"1","name":"Avery Sample","source":"contact","url":"/staff/leads/1","at":"2027-04-06T10:05:00Z","message":"Do you come to Ajax\n on Sunday? Call +1 555 010 0199"},{"id":"2","name":"Blake","source":"contact","url":"/staff/leads/2","at":"2027-04-06T10:05:00Z"},{"id":"3","name":"Casey","source":"contact","url":"/staff/leads/3","at":"2027-04-06T10:05:00Z","next_step":"Call back"}]}',
  '{"rows":[{"id":"9","kind":"booking","number":"B-9","name":"Drew","url":"/staff/requests/9","at":"2027-04-06T10:05:00Z","starts_at":"2027-04-10T00:00:00Z","ends_at":"2027-04-12T00:00:00Z","message":"Two of us and a dog"},{"id":"10","kind":"job","number":"J-10","name":"Emery","url":"/staff/requests/10","at":"2027-04-06T10:05:00Z","starts_at":"2027-04-10T01:00:00Z"}]}', null, pg_temp.t('5 minutes'));
select app.waiting_tick(pg_temp.t('5 minutes'));
select test.eq('a lead: its message, without the number', pg_temp.words('leads/1'), 'lead: They wrote: Do you come to Ajax on Sunday? Call [phone].');
select test.eq('a lead of a business that sends no message says nothing it does not know', pg_temp.words('leads/2'), 'lead: -');
select test.eq('a request: its message and its days', pg_temp.words('requests/9'), 'request: They wrote: Two of us and a dog. For April 10 to April 12.');
select test.eq('a time is read as a Toronto day', pg_temp.words('requests/10'), 'request: For April 9.');
select test.ok('the email has them', pg_temp.mail() like '%New lead from contact. They wrote: Do you come to Ajax on Sunday? Call [phone].%' and pg_temp.mail() like '%New booking B-9. They wrote: Two of us and a dog. For April 10 to April 12.%', pg_temp.mail());
-- the words of a To do on the same page, for a role that answers customers
select pg_temp.feed(pg_temp.row('L2', 'agent_handback', '/staff/leads/2', 'AG-91 needs a person: Lead Blake', 'They ask for a price we do not list.'), pg_temp.row('L3', 'task', '/staff/leads/3', 'A message waited', 'They wrote: Is it still there?', 'support'),
  pg_temp.row('L3f', 'task', '/staff/leads/3', 'Money', 'For finance only', 'finance'));
select test.eq('what an agent wrote for one role is not shown to the others', pg_temp.words('leads/2', 'ww_sales'), 'lead: -');
select test.eq('and the person''s words before the next step, nothing for finance', pg_temp.words('leads/3'), 'lead: They wrote: Is it still there? Call back');

select pg_temp.feed(pg_temp.row('L2n', 'agent_handback', '/staff/leads/2', 'A lead for a person', 'They ask for a price we do not list.', null));
select test.eq('what is for everybody is', pg_temp.words('leads/2', 'ww_sales'), 'lead: They ask for a price we do not list.');

-- a text and a voicemail on the shared line
insert into hub.comms_line (id, e164, label) values ('ww-line', '+15550100090', 'Test line') on conflict do nothing;
select app.comms_record('+15550100090', jsonb_build_object('ext_id', 'ww-' || n, 'channel', 'text', 'direction', 'in', 'number', '+15550100191', 'status', 'received', 'body', b, 'text_length', length(b), 'at', now() - interval '20 minutes' + n * interval '1 minute')) from (values (1, 'hello?'), (2, 'Is order 12 ready?')) v(n, b);
select app.comms_record('+15550100090', jsonb_build_object('ext_id', 'ww-3', 'channel', 'call', 'direction', 'in', 'number', '+15550100192', 'status', 'missed', 'voicemail_text', 'Please call me about the key', 'at', now() - interval '15 minutes'));
create function pg_temp.thread(p text) returns uuid language sql as $$ select id from hub.phone_thread where e164 = p $$;
select app.reply_todo_open(jsonb_build_object('channel', 'text', 'ref', pg_temp.thread('+15550100191'), 'title', 'A text waited over 10 minutes'));
insert into hub.todo (business, ext_id, kind, title, detail, priority, status, url, opened_at) select business, 'hub:agent:support:' || pg_temp.thread('+15550100192'), 'agent_handback', 'Needs a person: a call', 'The Support agent stopped.', 1, 'open', '/phone?thread=' || pg_temp.thread('+15550100192'), now() from hub.todo where ext_id = 'hub:reply:text:' || pg_temp.thread('+15550100191');
update hub.business set status = 'live' where slug = (select business from hub.todo where ext_id = 'hub:reply:text:' || pg_temp.thread('+15550100191'));
select app.waiting_tick(pg_temp.t('6 minutes'));
select test.ok('a text: the last ones, oldest first', (select detail from hub.waiting where url = '/phone?thread=' || pg_temp.thread('+15550100191')) like 'They wrote: hello? / Is order 12 ready? From %', (select detail from hub.waiting where url = '/phone?thread=' || pg_temp.thread('+15550100191')));
select test.eq('a voicemail', (select detail from hub.waiting where url = '/phone?thread=' || pg_temp.thread('+15550100192')), 'They said: Please call me about the key. The Support agent stopped.');
select test.ok('the email has both, and no number', pg_temp.mail() like '%Is order 12 ready?%' and pg_temp.mail() like '%about the key%' and pg_temp.mail() !~ '5550100', pg_temp.mail());
-- three long ones: each is cut, and the newest is there
select app.comms_record('+15550100090', jsonb_build_object('ext_id', 'ww-long-' || n, 'channel', 'text', 'direction', 'in', 'number', '+15550100191', 'status', 'received', 'body', b, 'text_length', length(b), 'at', now() - interval '10 minutes' + n * interval '1 minute')) from (values (1, repeat('first ', 100)), (2, repeat('second ', 90)), (3, 'The newest question ' || repeat('and more ', 60))) v(n, b);
select app.waiting_tick(pg_temp.t('7 minutes'));
select test.ok('a long earlier text does not cut the newest away', (select detail from hub.waiting where url = '/phone?thread=' || pg_temp.thread('+15550100191')) ~ '^They wrote: first .* / second .* / The newest question and more', (select detail from hub.waiting where url = '/phone?thread=' || pg_temp.thread('+15550100191')));
update hub.setting set value = value || to_jsonb((select business from hub.todo where ext_id like 'hub:reply:text:' || pg_temp.thread('+15550100191'))) where key = 'comms.off_line';
select test.ok('a business that is not on the line gets no words of it', not exists (select 1 from app._waiting_todos() x where x.detail ~ 'Is order 12|about the key'));

-- delivered
update hub.email_outbox set status = 'sent', provider = 'ses', message_id = 'ses-' || row_number, sent_at = now() from (select id as i, row_number() over (order by created_at, ctid) from hub.email_outbox where to_email = 'words@example.test') n where id = n.i;
set role hub_app;
select test.eq('a delivery is written once, another site''s message is not ours', app.mail_event('{"events":[{"kind":"delivery","message_id":"ses-1","at":"2027-04-06T10:00:05Z"},{"kind":"delivery","message_id":"other-site"},{"kind":"open","message_id":"ses-1"},{"kind":"delivery"}]}'), 1);
select app.mail_event('{"events":[{"kind":"delivery","message_id":"ses-1","at":"2027-04-06T11:00:00Z"},{"kind":"bounce","message_id":"ses-2","detail":"Permanent/General: 550 no words@example.test"}]}');
select test.eq('nothing in it changes nothing', app.mail_event('{}'), 0);
reset role;
select test.eq('with the first time it arrived', (select to_char(delivered_at at time zone 'UTC', 'HH24:MI:SS') || ' ' || (returned_at is null) from hub.email_outbox where message_id = 'ses-1'), '10:00:05 true');
select test.eq('one that came back says why, without the address', (select (delivered_at is null) || ' ' || (returned_at is not null) || ' ' || error from hub.email_outbox where message_id = 'ses-2'), 'true true Permanent/General: 550 no [email]');
select test.eq('and the owner''s address keeps its email', (select count(*) from hub.email_suppression where address = 'words@example.test'), 0::bigint);
