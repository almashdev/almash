-- kit chat-waiting (chat-waiting.sql.tmpl): a waiting chat keeps the site's own answer and still waits; "thanks" waits for nobody.
select test.suite('kit chat waiting');
insert into app.staff (id, email, name, role, owner, active) values ('00000000-0000-4000-8000-0000000033f1', 'wait.sam@example.test', 'Sam Wait', 'sales', false, true);
insert into app.reply_channel (channel, label, sort) values ('chat', 'Live chat', 2) on conflict (channel) do nothing;
create trigger chat_message_reply_watch after insert on app.chat_message for each row
  execute function app.reply_watch_row('chat', 'conversation_id', 'sender', 'visitor', '', 'ai', 'staff', '', 'at');
set role service_role;
select app.chat_open('{"vid": "00000000-0000-4000-8000-0000000033e1", "page": "/"}') ->> 'token' as tok \gset
select test.eq('an assistant chat is not facts only', app.chat_visitor_message(:'tok', 'I want to talk to somebody') ->> 'facts_only', 'false');
select app.chat_handoff(:'tok', 'asked for a person');
select test.eq('a waiting chat takes known facts only', (select concat_ws(' ', r ->> 'ai', r ->> 'facts_only') from app.chat_visitor_message(:'tok', 'Can I pay by debit card?') r), 'false true');
select test.eq('any other automatic reply is still dropped', app.chat_ai_reply(:'tok', '{"body": "Not kept."}') ->> 'dropped', 'true');
select test.ok('the known answer is kept', app.chat_ai_reply(:'tok', '{"body": "By card or e-Transfer.", "facts_only": true, "meta": {"faq": "pay"}}') ->> 'id' is not null);
reset role;
select id as cid from app.chat_conversation where token = :'tok' \gset
select test.eq('the chat still waits', (select status from app.chat_conversation where id = :'cid'), 'waiting');
select test.eq('only the known answer is there, marked', (select string_agg(body || ' ' || (meta ->> 'waiting') || ' ' || (meta ->> 'faq'), '|') from app.chat_message where conversation_id = :'cid' and sender = 'ai' and not (meta ? 'handoff')), 'By card or e-Transfer. true pay');
select test.eq('the watch still waits for a person', (select replied_at is null from app.reply_event where channel = 'chat' and ref = :'cid'), true);
create function pg_temp.needs() returns text language sql as $$
  select c ->> 'needs_reply' from jsonb_array_elements(app.chat_inbox('00000000-0000-4000-8000-0000000033f1', '{}') -> 'chats') c where c ->> 'name' = 'Wait Visitor' $$;
select app.chat_contact(:'tok', '{"name": "Wait Visitor"}');
select app.chat_visitor_message(:'tok', 'ok thanks');
select test.eq('"ok thanks" does not hide the question before it', pg_temp.needs(), 'true');
select app.chat_staff_do('00000000-0000-4000-8000-0000000033f1', 'reply', jsonb_build_object('id', :'cid', 'body', 'Yes, debit works.'));
update app.chat_message set at = at - interval '1 minute' where conversation_id = :'cid';
update app.reply_event set received_at = received_at - interval '1 minute', replied_at = replied_at - interval '1 minute' where ref = :'cid';
select test.eq('a person took it: no automatic answer', (select concat_ws(' ', r ->> 'ai', r ->> 'facts_only') from app.chat_visitor_message(:'tok', 'Thank you so much!') r), 'false false');
select test.eq('and none is kept', app.chat_ai_reply(:'tok', '{"body": "No.", "facts_only": true}') ->> 'dropped', 'true');
select test.eq('a bare thanks needs no reply', pg_temp.needs(), 'false');
select test.eq('and opens nothing in the watch', (select replied_by from app.reply_event where channel = 'chat' and ref = :'cid'), 'person');
select app.chat_visitor_message(:'tok', 'Thanks, is Sunday open?');
select test.eq('thanks with a question needs one', pg_temp.needs(), 'true');
select test.eq('and the watch waits again', (select replied_at is null from app.reply_event where channel = 'chat' and ref = :'cid'), true);
select test.eq('what counts as closing', (select string_agg(app.message_is_closing(b)::text, ',' order by n) from (values (1, 'Ok'), (2, 'Okay thanks!'), (3, 'ok is it free?'), (4, ''), (5, null), (6, 'Thank you, have a great day.')) v(n, b)), 'true,true,false,false,false,true');
select test.eq('not for browser roles', has_function_privilege('anon', 'app.message_is_closing(text)', 'execute'), false);
drop trigger chat_message_reply_watch on app.chat_message;
