-- kit chat (chat.sql.tmpl): a visitor chats, the assistant hands over, staff take it and close it.
select test.suite('09 chat');
insert into app.staff (id, email, name, role, owner, active) values
  ('00000000-0000-4000-8000-0000000000f1', 'chat.ada@example.test', 'Ada Chat', 'admin', false, true),
  ('00000000-0000-4000-8000-0000000000f2', 'chat.sam@example.test', 'Sam Chat', 'sales', false, true),
  ('00000000-0000-4000-8000-0000000000f3', 'chat.gone@example.test', 'Gone Chat', 'sales', false, false);
select app.chat_open('{"vid": "00000000-0000-4000-8000-0000000000e1", "page": "/services?x=1", "greeting": "Hi, how can we help?"}') ->> 'token' as tok \gset
select test.eq('a chat opens as ai with the greeting', (select status || ' ' || (select count(*) from app.chat_message)::text from app.chat_conversation limit 1), 'ai 1');
select test.eq('the query string of the page is never kept', (select page from app.chat_conversation limit 1), '/services');
select test.eq('resuming by token returns the same chat', app.chat_open(format('{"token": "%s"}', :'tok')::jsonb) ->> 'token', :'tok');
select test.eq('the assistant answers an ai chat', (app.chat_visitor_message(:'tok', 'How much for a small house?') ->> 'ai')::boolean, true);
select test.eq('an empty message is refused', app.chat_visitor_message(:'tok', '   ') ->> 'error', 'length');
select test.eq('the assistant reply is stored', app.chat_ai_reply(:'tok', '{"body": "From a list price.", "meta": {"cents": [12000]}}') ->> 'ok', 'true');
select test.eq('handoff: the chat waits', app.chat_handoff(:'tok', 'asked for a person') ->> 'status', 'waiting');
reset role;
select test.eq('handoff alerts every active staff member once', (select count(*)::int from app.alert where code = 'chat_waiting'), (select count(*)::int from app.staff where active));
select app.chat_handoff(:'tok', 'again');
reset role;
select test.eq('and not twice for the same message', (select count(*)::int from app.alert where code = 'chat_waiting'), (select count(*)::int from app.staff where active));
select test.eq('a waiting chat is not answered by the assistant', (app.chat_visitor_message(:'tok', 'Hello?') ->> 'ai')::boolean, false);
select test.eq('a late assistant reply is dropped', (app.chat_ai_reply(:'tok', '{"body": "late"}') ->> 'dropped')::boolean, true);
select test.eq('a staff-only note is hidden from the visitor', app.chat_staff_note(:'tok', 'Ai paused') ->> 'ok', 'true');
select test.eq('the visitor does not read it', (select count(*)::int from jsonb_array_elements(app.chat_poll(:'tok', 0) -> 'messages') m where m ->> 'body' = 'Ai paused'), 0);
select app.chat_contact(:'tok', '{"name": "Pat Visitor", "email": "Pat@Example.test", "phone": "(416) 555-0100"}');
select test.eq('contact is stored clean', (select email || ' ' || phone from app.chat_conversation limit 1), 'pat@example.test 4165550100');
select test.eq('a bad email is refused', app.chat_contact(:'tok', '{"email": "nope"}') ->> 'error', 'email');
select id as cid from app.chat_conversation limit 1 \gset
select test.throws('a suspended person cannot read the inbox', $$select app.chat_inbox('00000000-0000-4000-8000-0000000000f3', '{}')$$, 'for staff');
select test.eq('the inbox lists it with needs_reply', (app.chat_inbox('00000000-0000-4000-8000-0000000000f2', '{}') -> 'chats' -> 0 ->> 'needs_reply'), 'true');
select test.eq('staff see the staff-only note', (select count(*)::int from jsonb_array_elements(app.chat_thread('00000000-0000-4000-8000-0000000000f2', jsonb_build_object('id', :'cid')) -> 'messages') m where m ->> 'body' = 'Ai paused'), 1);
select app.chat_staff_do('00000000-0000-4000-8000-0000000000f2', 'reply', jsonb_build_object('id', :'cid', 'body', 'Hi Pat, Sam here.'));
select test.eq('a reply takes the chat', (select status from app.chat_conversation limit 1), 'human');
select test.throws('another person cannot reply on it', format($$select app.chat_staff_do('00000000-0000-4000-8000-0000000000f1', 'reply', jsonb_build_object('id', %L, 'body', 'me too'))$$, :'cid'), 'Another team member');
select test.eq('the visitor reads the first name of the agent', app.chat_poll(:'tok', 0) ->> 'agent', 'Sam');
select app.chat_staff_do('00000000-0000-4000-8000-0000000000f2', 'close', jsonb_build_object('id', :'cid'));
select test.eq('closed by staff', (select status || ' ' || closed_reason from app.chat_conversation limit 1), 'closed staff');
select test.eq('the visitor may write again: it reopens as ai', (app.chat_visitor_message(:'tok', 'One more thing') ->> 'status'), 'ai');
reset role;
update app.chat_conversation set last_message_at = now() - interval '2 hours', visitor_seen_at = now() - interval '2 hours';
select test.eq('an untouched chat with contact closes as a follow-up', (select app.job_chat_auto_close()), '1 closed');
reset role;
select test.eq('follow_up reason', (select closed_reason from app.chat_conversation limit 1), 'follow_up');
select test.eq('a browser role cannot open a chat', has_function_privilege('anon', 'app.chat_open(jsonb)', 'execute') or has_function_privilege('authenticated', 'app.chat_open(jsonb)', 'execute'), false);
reset role;

-- 0024: a waiting chat is also an alert the hub reads
select test.eq('no chat waits: no hub alert', (select count(*) from app.site_alert where code = 'chat_waiting' and cleared_at is null), 0::bigint);
update app.chat_conversation set status = 'closed', closed_at = now() where status <> 'closed';
select app.chat_open('{"vid": "00000000-0000-4000-8000-0000000000e9"}') ->> 'token' as tok2 \gset
select app.chat_handoff(:'tok2', 'asked for a person');
select test.eq('a waiting chat raises one urgent hub alert', (select severity from app.site_alert where code = 'chat_waiting' and cleared_at is null), 'urgent');
select test.eq('the alert says how many wait', (select detail from app.site_alert where code = 'chat_waiting'), '1 chat is waiting for a person');
update app.chat_conversation set status = 'human' where token = :'tok2';
select test.eq('a person taking the chat clears it', (select count(*) from app.site_alert where code = 'chat_waiting' and cleared_at is null), 0::bigint);

-- 0036: a chat that waits for a person is never closed by the clock, stays a To do and still answers what the site knows
reset role;
update app.chat_conversation set status = 'closed', closed_at = now() where status <> 'closed';
update app.todo set done_at = now() where done_at is null;
select app.chat_open('{"vid": "00000000-0000-4000-8000-0000000000ea"}') ->> 'token' as tok3 \gset
select app.chat_visitor_message(:'tok3', 'I need a person');
select app.chat_handoff(:'tok3', 'asked for a person');
reset role;
select id as cid3, number as n3 from app.chat_conversation where token = :'tok3' \gset
select test.ok('the visitor is told the chat stays open', (select body like '%may take a while%stays open%' from app.chat_message where conversation_id = :'cid3' and sender = 'ai' order by id desc limit 1));
select test.eq('a waiting chat opens one To do', (select count(*) from app.todo where source = 'chat:' || :'cid3' and done_at is null), 1::bigint);
select test.eq('the Today page leads to the chat', (select x ->> 'chat_id' from jsonb_array_elements(app.door('00000000-0000-4000-8000-0000000000f2', 'aal2', 'staff_read', 'todos')) x where x ->> 'title' = 'Answer the live chat LC-' || :'n3'), :'cid3');
select test.eq('and so does the hub', (select url from internal_api.todos where status = 'open' and title = 'Answer the live chat LC-' || :'n3'), '/staff/chat?c=' || :'cid3');
select id as tid3 from app.todo where source = 'chat:' || :'cid3' \gset
select test.throws('its To do cannot be ticked off while the visitor waits', format($$select app.todo_close(%L, '00000000-0000-4000-8000-0000000000f2')$$, :'tid3'), 'answered or closed');
reset role;
update app.chat_conversation set last_message_at = now() - interval '3 days', visitor_seen_at = now() - interval '3 days' where id = :'cid3';
select test.eq('the clock closes nothing that waits', app.job_chat_auto_close(), '0 closed');
select test.eq('it still waits', (select status from app.chat_conversation where id = :'cid3'), 'waiting');
select test.eq('a waiting chat asks for a known answer', (app.chat_visitor_message(:'tok3', 'Are you hiring?') ->> 'facts_only')::boolean, true);
select test.eq('that answer is kept', app.chat_ai_reply(:'tok3', '{"body": "See Careers.", "facts_only": true}') ->> 'dropped', null::text);
select test.eq('and the chat keeps waiting, its To do open', (select status from app.chat_conversation where id = :'cid3') || (select count(*) from app.todo where source = 'chat:' || :'cid3' and done_at is null), 'waiting1');
select app.chat_staff_do('00000000-0000-4000-8000-0000000000f2', 'take', jsonb_build_object('id', :'cid3'));
reset role;
select test.eq('taking it gives the To do to that person', (select assignee::text from app.todo where id = :'tid3' and done_at is null), '00000000-0000-4000-8000-0000000000f2');
select app.chat_staff_do('00000000-0000-4000-8000-0000000000f2', 'reply', jsonb_build_object('id', :'cid3', 'body', 'Hi, Sam here.'));
reset role;
select test.ok('a reply does the To do', (select done_at is not null from app.todo where id = :'tid3'));
select app.chat_staff_do('00000000-0000-4000-8000-0000000000f2', 'release', jsonb_build_object('id', :'cid3'));
reset role;
select test.eq('handed back, it is a To do again', (select count(*) from app.todo where source = 'chat:' || :'cid3' and done_at is null), 1::bigint);
select app.chat_staff_do('00000000-0000-4000-8000-0000000000f2', 'close', jsonb_build_object('id', :'cid3'));
reset role;
select test.eq('closing the chat by hand does it', (select count(*) from app.todo where source = 'chat:' || :'cid3' and done_at is null), 0::bigint);
select test.eq('a bare thanks needs no reply', app.message_is_closing('ok thanks') and not app.message_is_closing('thanks, can you call me?'), true);
