-- kit: code, then the website's AI, then the agents, then a person (REQ-142): how the site answers an item before an agent runs, and the
-- money and promise check for the words of the website's AI. Uses the functions of 58_agents_always_answer.sql.
select test.suite('kit answer order');
delete from app.agent_item; delete from app.agent_role; delete from app.agent_person_only;
create table app.an_chat (id text primary key, waits_from bigint, late boolean not null default true, last_text text, times int not null default 0);
grant all on app.an_chat to kit_owner;
insert into app.an_chat values ('m1', 100), ('m2', 200);
select app._agent_seed(jsonb_build_object('business', 'Kit', 'rules', 'Be kind.', 'roles', jsonb_build_array(jsonb_build_object('role', 'sales', 'label', 'Sales', 'brief', repeat('Answer the lead. ', 5), 'tools', '[
  {"tool": "read", "call": "own_read", "name": "read", "about": "Reads the request", "params": {"id": {}}, "required": ["id"], "tag": "form"},
  {"tool": "facts", "call": "own_read", "name": "facts", "about": "Our facts", "tag": "facts"},
  {"tool": "price", "call": "own_read", "name": "facts", "about": "A price for two things", "params": {"a": {}, "b": {}}, "required": ["a", "b"], "tag": "facts"},
  {"tool": "form_reply", "call": "own_do", "name": "write", "about": "Answers the request", "params": {"id": {}, "text": {}}, "required": ["id", "text"], "needs": ["form", "facts"], "body_key": "text", "target_key": "id"}]'::jsonb))));
select app._agent_setup_make(jsonb_build_object('sales', repeat('d', 64)));
select app._agent_switch('sales', true);
create function pg_temp.op(p_op text, p jsonb) returns jsonb language sql as $$ select app.agent_op(repeat('d', 64), p_op, p) $$;
create temp table ao (n text primary key, id uuid not null);
with i as (insert into app.agent_item (role, source, source_ref, kind, title, status, claimed_at) values
  ('sales', 'inbox', 'form:m1@1', 'lead', 'a', 'running', now()), ('sales', 'inbox', 'chat:m2@1', 'chat', 'b', 'running', now()), ('sales', 'todo', 'form:m1@3', 'x', 'c', 'running', now()),
  ('sales', 'inbox', 'form:m1@decided-4', 'lead', 'd', 'running', now()), ('sales', 'inbox', 'form:m1@5', 'lead', 'e', 'queued', null) returning title, id)
insert into ao select title, id from i;
create function pg_temp.call_of(p_n text) returns jsonb language sql as $$ select pg_temp.op('site_call', jsonb_build_object('id', id)) -> 'call' from ao where n = p_n $$;
select test.eq('the tool, its place for the words and the kind', (select concat_ws(' ', x ->> 'tool', x ->> 'body_key', x ->> 'kind', x #>> '{args,id}') from pg_temp.call_of('a') x), 'form_reply text lead m1');
select test.eq('the records to open first: the request by its id, the facts with nothing', pg_temp.call_of('a') -> 'reads', '[{"tool": "read", "args": {"id": "m1"}}, {"tool": "facts", "args": {}}]'::jsonb);
select test.eq('not for a ' || w, pg_temp.call_of(n), 'null'::jsonb) from (values ('b', 'live chat'), ('c', 'To do'), ('d', 'decision of a person'), ('e', 'waiting item')) v(n, w);
select test.eq('an unknown item is no error', pg_temp.op('site_call', '{"id": "nope"}'), '{"ok": true, "call": null}'::jsonb);
insert into app.agent_person_only (conv) values ('form:m1');
select test.eq('not where only a person writes', pg_temp.call_of('a'), 'null'::jsonb);
delete from app.agent_person_only where conv = 'form:m1';
-- the site takes the steps of the agent
create function pg_temp.step(t text, p jsonb, c boolean default false) returns jsonb language sql as $$ select pg_temp.op('call', jsonb_build_object('id', id, 'tool', t, 'args', p, 'confirm', c)) from ao where n = 'a' $$;
select pg_temp.step(x ->> 'tool', x -> 'args') from jsonb_array_elements(pg_temp.call_of('a') -> 'reads') x;
select test.ok('a promise is refused there too', (pg_temp.step('form_reply', '{"id": "m1", "text": "Yes, and the first day is on us."}') -> 'refused')::boolean);
select pg_temp.step('form_reply', '{"id": "m1", "text": "Yes, we charge your card when the job is done."}');
select test.eq('its answer goes out', pg_temp.step('form_reply', '{"id": "m1", "text": "Yes, we charge your card when the job is done."}', true) #>> '{result,ok}', 'true');
select test.eq('and the item is done without an agent', pg_temp.op('finish', jsonb_build_object('id', id, 'result', 'done', 'summary', 'By the site.', 'customer', 'answered')) ->> 'status', 'done') from ao where n = 'a';
-- the words of the website's AI in the chat
select test.ok('refused: ' || x, app.site_words_error(x) is not null) from unnest(array['', 'We will refund you today.', 'The next two days are on us.', 'Please do not pay yet.', 'Nobody is here right now.', 'You get your money back.', 'You get half price.', 'We waive the fee.', 'Write to info at example dot com.', 'See evil.xyz.', 'Call 555 010 0199.']) x;
select test.ok('fine: ' || x, app.site_words_error(x) is null) from unnest(array['Yes, we bring our own ladders.', 'We work from 9 to 5, Monday to Friday.', 'The quote is free.', 'It costs $45.50 a night from May 5.', 'You pay 25% when you book.', 'A set is 120 dollars.']) x;
select test.ok('only the site''s server asks', has_function_privilege('service_role', 'app.site_words_error(text)', 'execute') and not has_function_privilege('anon', 'app.site_words_error(text)', 'execute')
  and not has_function_privilege('anon', 'app._agent_site_call(app.agent_item)', 'execute'));
drop table app.an_chat;
