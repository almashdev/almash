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
