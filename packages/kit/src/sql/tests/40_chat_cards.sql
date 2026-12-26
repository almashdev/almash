-- kit chat-cards (chat-cards.sql.tmpl): a card is liked, turned down and taken back; only a card this chat was shown; staff read it.
select test.suite('kit chat cards');
insert into app.staff (id, email, name, role, owner, active) values ('00000000-0000-4000-8000-0000000040f1', 'card.sam@example.test', 'Sam Card', 'sales', false, true);
set role service_role;
select app.chat_open('{"vid": "00000000-0000-4000-8000-0000000040e1", "page": "/"}') ->> 'token' as tok \gset
select app.chat_open('{"vid": "00000000-0000-4000-8000-0000000040e2", "page": "/"}') ->> 'token' as other \gset
select app.chat_ai_reply(:'tok', '{"body": "I found two.", "meta": {"ui": {"cards": [{"id": "drill", "name": "Cordless drill"}, {"id": "tent", "name": "Party tent"}]}}}');
select test.eq('the visitor reads the cards', (select app.chat_poll(:'tok', 0) #>> '{messages,0,ui,cards,1,name}'), 'Party tent');
select test.eq('a like is kept', app.chat_taste_set(:'tok', '{"item": "drill", "liked": true}')::text, '{"ok": true, "liked": ["drill"], "passed": []}');
select test.eq('and a no', (app.chat_taste_set(:'tok', '{"item": "tent", "liked": false}') -> 'passed')::text, '["tent"]');
select test.eq('an item this chat was not shown is refused', app.chat_taste_set(:'tok', '{"item": "saw", "liked": true}') ->> 'error', 'item');
select test.eq('another chat too', app.chat_taste_set(:'other', '{"item": "drill", "liked": true}') ->> 'error', 'item');
select test.eq('an unknown chat', app.chat_taste_set(repeat('0', 64), '{"item": "drill", "liked": true}') ->> 'error', 'not_found');
select test.eq('the assistant hears both', (app.chat_visitor_message(:'tok', 'anything else?') -> 'tastes')::text, '{"liked": ["drill"], "passed": ["tent"]}');
reset role;
select test.eq('staff read them by name', (select string_agg(x ->> 'name' || ' ' || (x ->> 'liked'), ', ' order by x ->> 'name') from app.chat_conversation c, jsonb_array_elements(app.chat_thread('00000000-0000-4000-8000-0000000040f1', jsonb_build_object('id', c.id)) -> 'tastes') x where c.token = :'tok'), 'Cordless drill true, Party tent false');
set role service_role;
select test.eq('taken back', app.chat_taste_set(:'tok', '{"item": "tent", "liked": null}') ->> 'passed', '[]');
reset role;
select test.eq('not for browser roles', has_function_privilege('anon', 'app.chat_taste_set(text, jsonb)', 'execute') or has_table_privilege('authenticated', 'app.chat_taste', 'select'), false);
update app.chat_conversation set email = 'gone@example.test' where id = (select conversation_id from app.chat_message where body = 'anything else?' limit 1);
select test.eq('staff see that an address works', app.chat_thread('00000000-0000-4000-8000-0000000040f1', jsonb_build_object('id', (select id from app.chat_conversation where email = 'gone@example.test'))) ->> 'email_stopped', 'false');
insert into app.email_suppression (address, reason) values ('gone@example.test', 'bounce');
select test.eq('and that mail to it comes back', app.chat_thread('00000000-0000-4000-8000-0000000040f1', jsonb_build_object('id', (select id from app.chat_conversation where email = 'gone@example.test'))) ->> 'email_stopped', 'true');
