-- kit: an agent asks the right person (REQ-162): who may see and answer it, one per matter, a question or a To do, the first answer counts, no late alert,
-- the answer back to the agent, put off, passed up, and answers by number.
select test.suite('kit ask');
select test.mk_staff('AskAdmin', 'admin'), test.mk_staff('AskAdmin2', 'admin'), test.mk_staff('AskOps', 'operations'), test.mk_staff('AskOps2', 'operations'), test.mk_staff('AskFin', 'finance');
delete from app.agent_item; delete from app.todo where source like 'agent_handback:%'; delete from app.agent_role; delete from app.agent_person_only;
create table app.ak_chat (id text primary key, waits_from bigint, last_text text);
create table app.ak_order (ref text primary key, name text, at timestamptz, over boolean not null default false, test boolean not null default false);
create table app.push_outbox (id bigint generated always as identity primary key, status text not null default 'queued', payload jsonb not null);
grant all on app.ak_chat, app.ak_order, app.push_outbox to kit_owner;
insert into app.ak_chat select 'a' || g, 100 + g from generate_series(1, 30) g;
insert into app.ak_order (ref, name) select 'a' || g, 'Zoe Maple' from generate_series(1, 30) g;
create or replace function app._agent_own(p_staff uuid, p_name text, p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if p_name = 'read' then return (select jsonb_build_object('id', c.id, 'text', 'Hi') from app.ak_chat c where c.id = p ->> 'id'); end if;
  update app.ak_chat set waits_from = null, last_text = p ->> 'text' where id = p ->> 'id'; return jsonb_build_object('ok', true);
end $$;
create or replace function app._agent_work(p_role text) returns table (source text, ref text, kind text, title text, detail text, priority integer) language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select 'inbox', 'chat:' || c.id || '@' || c.waits_from, 'chat', 'Chat ' || c.id || ' waits', 'Open it with read, id ' || c.id, 2 from app.ak_chat c where p_role = 'sales' and c.waits_from is not null $$;
create or replace function app._agent_people(p_ref text) returns text[] language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select null::text[] $$;
create or replace function app._agent_trained(p_role text) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select true $$;
create table app.ak_wrote (conv text);
grant all on app.ak_wrote to kit_owner;
create or replace function app._agent_person_wrote(p_conv text, p_since timestamptz) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select exists (select 1 from app.ak_wrote w where w.conv = p_conv) $$;
create or replace function app._ask_about(p_item app.agent_item, p_ask jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce((select jsonb_build_object('entity', 'order', 'ref', o.ref, 'name', o.name, 'what', 'order ' || o.ref, 'at', o.at, 'test', o.test) from app.ak_order o where o.ref = split_part(split_part(p_item.source_ref, '@', 1), ':', 2)), '{}'::jsonb) $$;
create or replace function app._ask_open(p_staff uuid, p_admin boolean, p_entity text, p_ref text) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('url', case when p_admin then '/admin/' else '/staff/' end || p_entity || 's/' || p_ref, 'label', 'Open the ' || p_entity) $$;
create or replace function app._ask_over(p_question app.ask_question) returns text language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select 'The order was cancelled' from app.ak_order o where o.ref = p_question.entity_ref and o.over $$;
create table app.ak_learned (q uuid);
grant all on app.ak_learned to kit_owner;
create or replace function app._ask_learned(p_question uuid) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$ begin insert into app.ak_learned values (p_question); if (select conv from app.ask_question where id = p_question) = 'chat:a7' then raise exception 'learning is down'; end if; end $$;
-- the trigger of a business: every alert makes a push
create function app.ak_push() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$ begin insert into app.push_outbox (payload) values (jsonb_build_object('url', new.url, 'code', new.code)); return new; end $$;
create trigger ak_push after insert on app.alert for each row when (new.code = 'ask') execute function app.ak_push();
select app._agent_seed(jsonb_build_object('business', 'Kit', 'rules', 'Be kind.', 'roles', jsonb_build_array(jsonb_build_object('role', 'sales', 'label', 'Sales', 'brief', repeat('Answer the lead. ', 5), 'tools', '[
  {"tool": "read", "call": "own_read", "name": "read", "about": "Reads the chat", "params": {"id": {}}, "required": ["id"], "tag": "chat"},
  {"tool": "chat_reply", "call": "own_do", "name": "write", "about": "Answers the chat", "params": {"id": {}, "text": {}}, "required": ["id", "text"], "needs": ["chat"], "body_key": "text", "target_key": "id"}]'::jsonb))));
select app._agent_setup_make(jsonb_build_object('sales', repeat('d', 64)));
update app.agent_role set max_per_day = 500, max_per_hour = 120;
select app._agent_switch('sales', true);
create function pg_temp.op(p_op text, p jsonb default '{}') returns jsonb language sql as $$ select app.agent_op(repeat('d', 64), p_op, p) $$;
create function pg_temp.at(p_chat text) returns text language sql as $$ update app.agent_item set status = 'running', claimed_at = now(), attempts = attempts + 1 where split_part(source_ref, '@', 1) = 'chat:' || p_chat and status = 'queued' returning id::text $$;
create function pg_temp.back(p_chat text, p_ask jsonb, p_summary text default 'Looked at it.') returns jsonb language sql volatile as $$
  select pg_temp.op('finish', jsonb_strip_nulls(jsonb_build_object('id', pg_temp.at(p_chat), 'result', 'hand_back', 'summary', p_summary, 'ask', p_ask))) $$;
create function pg_temp.q(p_chat text) returns app.ask_question language sql stable as $$ select q from app.ask_question q where conv = 'chat:' || p_chat order by asked_at desc, id limit 1 $$;
create function pg_temp.todos(p_chat text) returns bigint language sql stable as $$ select count(*) from app.todo where source = 'agent_handback:sales:chat:' || p_chat and done_at is null $$;
create function pg_temp.rang(p_chat text, p_name text) returns bigint language sql stable as $$ select count(*) from app.alert where staff_id = test.id('staff:' || p_name) and code = 'ask' and url like '%?q=' || (pg_temp.q(p_chat)).id $$;
create function pg_temp.list(p_name text) returns jsonb language sql stable as $$ select app.ask_read(test.id('staff:' || p_name), 'list') -> 'questions' $$;
create function pg_temp.sees(p_name text, p_chat text) returns jsonb language sql stable as $$ select x from jsonb_array_elements(pg_temp.list(p_name)) x where x ->> 'id' = (pg_temp.q(p_chat)).id::text $$;
create function pg_temp.ask(p_for text default null, p_question text default 'Can they come an hour later?', p_about text default 'They asked for 3 pm in place of 2 pm.') returns jsonb language sql as $$
  select jsonb_build_object('for', p_for, 'question', p_question, 'about', p_about, 'advice', 'Say yes, the day is quiet.', 'options', '[{"label": "No, keep 2 pm"}, {"label": "Yes, 3 pm", "note": "the day is quiet", "recommended": true}]'::jsonb) $$;
create function pg_temp.sweep() returns void language sql as $$ update app.agent_setting set swept_at = null; select pg_temp.op('sweep') $$;
select pg_temp.sweep();

-- off: everything as before
select pg_temp.back('a1', pg_temp.ask());
select test.eq('switched off: a To do, no question', (pg_temp.todos('a1'), (select count(*) from app.ask_question))::text, '(1,0)');
select test.eq('off shows nothing', app.ask_read(test.id('staff:AskAdmin'), 'list') ->> 'on', 'false');
insert into app.ask_audience (key, label, roles) values ('operations', 'Operations', '{operations}'), ('finance', 'Finance', '{finance}');
update app.ask_audience set sees_money = true, sees_contact = true where key = 'finance';
select test.throws('staff switch nothing on', format('select app.ask_do(%L, ''settings'', ''{"enabled": true}'')', test.id('staff:AskOps')), '%administrators%');
select app.ask_do(test.id('staff:AskAdmin'), 'settings', '{"enabled": true}');
select test.throws('a rule that fits every text is refused', format('select app.ask_do(%L, ''settings'', ''{"safety_words": ".*"}'')', test.id('staff:AskAdmin')), '%does not fit%');
select test.throws('and one that is no rule', format('select app.ask_do(%L, ''settings'', ''{"money_out_words": "(("}'')', test.id('staff:AskAdmin')), '%does not fit%');

-- no question in it: a To do as before
select pg_temp.back('a2', null);
select test.eq('no question: a To do', (pg_temp.todos('a2'), (pg_temp.q('a2')).id is null)::text, '(1,t)');
-- for the Admins
select test.ok('the step says which question it became', pg_temp.back('a3', pg_temp.ask()) ? 'question');
select test.eq('a question, and no To do', (pg_temp.todos('a3'), (pg_temp.q('a3')).status)::text, '(0,open)');
select test.eq('it rings both Admins once and nobody else', (pg_temp.rang('a3', 'AskAdmin'), pg_temp.rang('a3', 'AskAdmin2'), pg_temp.rang('a3', 'AskOps'), pg_temp.rang('a3', 'AskFin'))::text, '(1,1,0,0)');
select test.eq('the alert opens exactly this question', (select url from app.alert where staff_id = test.id('staff:AskAdmin') and code = 'ask' order by created_at desc limit 1), '/admin/ask?q=' || (pg_temp.q('a3')).id);
select test.eq('the advised answer comes first, and the person can take it', (select string_agg(o ->> 'label', '|') from jsonb_array_elements((pg_temp.q('a3')).options) o), 'Yes, 3 pm|No, keep 2 pm|I''ll handle it');
select test.ok('staff do not see a question for the Admins', pg_temp.sees('AskOps', 'a3') is null);
select test.throws('and cannot answer it', format('select app.ask_do(%L, ''answer'', %L)', test.id('staff:AskOps'), jsonb_build_object('id', (pg_temp.q('a3')).id, 'key', 'o1')), '%not yours%');
select test.throws('nor put it off', format('select app.ask_do(%L, ''later'', %L)', test.id('staff:AskOps'), jsonb_build_object('id', (pg_temp.q('a3')).id, 'in', '30')), '%not yours%');
select test.throws('an agent cannot answer one', format('select app._ask_answer((select staff_id from app.agent_role where role = ''sales''), %L, ''o1'', null, ''web'')', (pg_temp.q('a3')).id), '%not yours%');
-- the same matter again
insert into app.agent_item (role, source, source_ref, title) values ('sales', 'inbox', 'chat:a3@900', 'Chat a3 waits');
select pg_temp.back('a3', pg_temp.ask(null, 'May they bring a dog?'));
select test.eq('the same matter: one question, nobody rung again', ((select count(*) from app.ask_question where conv = 'chat:a3'), pg_temp.rang('a3', 'AskAdmin'))::text, '(1,1)');
select test.ok('what is new stands in it', (pg_temp.q('a3')).body like '%Also asked: May they bring a dog?');
insert into app.agent_item (role, source, source_ref, title) values ('sales', 'inbox', 'chat:a3@901', 'Chat a3 waits');
select pg_temp.back('a3', null, 'They wrote again: 4 pm works too.');
select test.eq('a hand-back with no question joins the open one: no To do', (pg_temp.todos('a3'), (pg_temp.q('a3')).body like '%Since then: They wrote again: 4 pm works too.')::text, '(0,t)');
-- put off, by one
select app.ask_do(test.id('staff:AskAdmin'), 'later', jsonb_build_object('id', (pg_temp.q('a3')).id, 'in', '30'));
select test.eq('put off for one person only', (pg_temp.sees('AskAdmin', 'a3') ->> 'off_until' is not null, pg_temp.sees('AskAdmin2', 'a3') ->> 'off_until' is null)::text, '(t,t)');
select test.throws('only the times of the setting', format('select app.ask_do(%L, ''later'', %L)', test.id('staff:AskAdmin'), jsonb_build_object('id', (pg_temp.q('a3')).id, 'in', '900')), 'Choose when%');
select test.ok('until the morning is the next morning', (app.ask_do(test.id('staff:AskAdmin'), 'later', jsonb_build_object('id', (pg_temp.q('a3')).id, 'in', 'morning')) ->> 'until')::timestamptz between now() and now() + interval '25 hours');
update app.ask_question set needed_by = now() + interval '20 minutes' where id = (pg_temp.q('a3')).id;
select test.ok('never put off past the time it is needed', (pg_temp.sees('AskAdmin', 'a3') ->> 'off_until')::timestamptz <= now() + interval '20 minutes');
-- the first answer counts
insert into app.push_outbox (payload) values ('{"url": "/other"}');
select test.ok('pushes wait', (select count(*) >= 2 from app.push_outbox where payload ->> 'url' like '%' || (pg_temp.q('a3')).id));
select test.throws('an answer that is not there is refused', format('select app.ask_do(%L, ''answer'', %L)', test.id('staff:AskAdmin2'), jsonb_build_object('id', (pg_temp.q('a3')).id, 'key', 'o9')), 'Pick one%');
select test.throws('and an empty one', format('select app.ask_do(%L, ''answer'', %L)', test.id('staff:AskAdmin2'), jsonb_build_object('id', (pg_temp.q('a3')).id, 'text', ' ')), 'Tap an answer%');
select test.eq('an Admin answers', app.ask_do(test.id('staff:AskAdmin2'), 'answer', jsonb_build_object('id', (pg_temp.q('a3')).id, 'key', 'o1')) ->> 'answer_text', 'Yes, 3 pm');
select test.throws('the second answer is refused', format('select app.ask_do(%L, ''answer'', %L)', test.id('staff:AskAdmin'), jsonb_build_object('id', (pg_temp.q('a3')).id, 'key', 'o2')), 'AskAdmin2 answered this first: Yes, 3 pm');
select test.eq('and changes nothing', (pg_temp.q('a3')).answer_text, 'Yes, 3 pm');
select test.eq('no alert of it is left unread', (select count(*) from app.alert where code = 'ask' and read_at is null and url like '%' || (pg_temp.q('a3')).id), 0::bigint);
select test.eq('no push of it goes out later, and others stay', ((select count(*) from app.push_outbox where payload ->> 'url' like '%' || (pg_temp.q('a3')).id), (select count(*) from app.push_outbox where payload ->> 'url' = '/other'))::text, '(0,1)');
select test.eq('the other Admin''s screen learns who answered', (pg_temp.sees('AskAdmin', 'a3') ->> 'status', pg_temp.sees('AskAdmin', 'a3') ->> 'answered_by', pg_temp.sees('AskAdmin', 'a3') ->> 'mine')::text, '(answered,AskAdmin2,false)');
select test.eq('it is kept for learning', (select count(*) from app.ak_learned), 1::bigint);
create temp table ak as select i.* from app.agent_item i where i.answer_of = (pg_temp.q('a3')).id;
select test.ok('the same agent gets the answer, first in its queue', (select count(*) = 1 and bool_and(role = 'sales' and status = 'queued' and priority = 1 and source_ref like 'chat:a3@decided-%' and detail like 'A person of our team decided: Yes, 3 pm' || E'\nTell the customer%' and detail like '%Never quote this note, never name who%') from ak));
select test.ok('with no name of the person in it', (select detail !~ 'AskAdmin' from ak));
select test.ok('what was decided goes with new work about it', app._ask_known((select id from app.agent_item where source_ref = 'chat:a3@901'), 'Open it') like 'Open it%WHAT WE ASKED A PERSON ABOUT THIS%"Can they come an hour later?" An Admin answered%Yes, 3 pm%');
-- the agent fails on the answer
create function pg_temp.fin(p_id uuid, r text, a jsonb default null) returns text language sql volatile as $$
  update app.agent_item set status = 'running', claimed_at = now(), attempts = attempts + 1 where id = p_id; select pg_temp.op('finish', jsonb_strip_nulls(jsonb_build_object('id', p_id, 'result', r, 'summary', 'It broke.', 'ask', a))) ->> 'status' $$;
select pg_temp.fin(id, 'failed') from ak;
select test.eq('an answer that met a fault is tried again, with no To do', ((select status from app.agent_item where id = (select id from ak)), pg_temp.todos('a3'))::text, '(queued,0)');
select pg_temp.fin(id, 'failed') from ak;
select pg_temp.fin(id, 'failed') from ak;
select test.ok('after three times it stands in a To do, with question and answer', (select detail like '%Asked: Can they come an hour later?%The answer: Yes, 3 pm%' from app.todo where source = 'agent_handback:sales:chat:a3' and done_at is null));

-- staff
select pg_temp.back('a4', pg_temp.ask('operations', 'Can Zoe Maple come at 3 pm?', 'Zoe Maple, 416 555 0100, zoe@example.test, asks.'));
select test.eq('the staff of that audience are rung, nobody else', (pg_temp.rang('a4', 'AskOps'), pg_temp.rang('a4', 'AskOps2'), pg_temp.rang('a4', 'AskAdmin'), pg_temp.rang('a4', 'AskFin'))::text, '(1,1,0,0)');
select test.ok('staff see the first name, no phone number and no email', (select x ->> 'title' = 'Can Zoe come at 3 pm?' and regexp_replace(x::text, '[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}|\d{4}-\d\d-\d\d[T ][0-9:.]+([+-]\d\d:?\d\d)?', '', 'g') !~ 'Maple|0100|example' and x ->> 'who' = 'Zoe, order a4' from (select pg_temp.sees('AskOps', 'a4') x) y));
select test.eq('it covers their screen, not the Admin''s', (pg_temp.sees('AskOps', 'a4') ->> 'opens', pg_temp.sees('AskAdmin', 'a4') ->> 'opens')::text, '(true,false)');
select test.eq('the button opens the record on their own side', (pg_temp.sees('AskOps', 'a4') ->> 'url', pg_temp.sees('AskAdmin', 'a4') ->> 'url')::text, '(/staff/orders/a4,/admin/orders/a4)');
select test.ok('another audience sees nothing of it', pg_temp.sees('AskFin', 'a4') is null);
select test.eq('not late yet: it stays with them', (app.ask_sweep(now() + interval '1 hour'), (pg_temp.q('a4')).passed_up_at is null)::text, '(0,t)');
select app.ask_sweep(now() + interval '3 hours 1 minute');
select test.eq('left too long it goes to the Admins too, and staff are not rung twice', (pg_temp.rang('a4', 'AskAdmin'), pg_temp.rang('a4', 'AskOps'), pg_temp.sees('AskAdmin', 'a4') ->> 'opens')::text, '(1,1,true)');
select app.ask_sweep(now() + interval '4 hours');
select test.eq('once', pg_temp.rang('a4', 'AskAdmin'), 1::bigint);
select app.ask_do(test.id('staff:AskOps'), 'answer', jsonb_build_object('id', (pg_temp.q('a4')).id, 'text', 'Yes, tell them 3 pm'));
select test.ok('what staff say is a fact, not a decision on money', (select detail like '%not a decision on a price or money%' and detail !~ 'This decides' from app.agent_item where answer_of = (pg_temp.q('a4')).id));
select pg_temp.back('a5', pg_temp.ask('operations', 'They want a discount of $20, yes?'));
select test.eq('a question with money goes to the Admins, whoever the agent named', ((pg_temp.q('a5')).audience, pg_temp.rang('a5', 'AskOps'))::text, '(admin,0)');
select pg_temp.back('a6', pg_temp.ask('finance', 'They want a discount of $20, yes?'));
select test.eq('an audience that may see money gets it', (pg_temp.q('a6')).audience, 'finance');
select pg_temp.back('a8', pg_temp.ask('nobody_here'));
select test.eq('an audience that does not exist: the Admins', (pg_temp.q('a8')).audience, 'admin');
update app.staff set active = false where id in (test.id('staff:AskOps'), test.id('staff:AskOps2'));
select test.throws('who left reads nothing', format('select app.ask_read(%L, ''list'')', test.id('staff:AskOps')), 'Sign in again%');
select pg_temp.back('a9', pg_temp.ask('operations'));
select test.eq('nobody of that audience is there: the Admins', (pg_temp.q('a9')).audience, 'admin');
update app.staff set active = true where id in (test.id('staff:AskOps'), test.id('staff:AskOps2'));
create or replace function app._ask_person(p_audience text, p_item app.agent_item, p_about jsonb) returns uuid language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select s.id from app.staff s where s.name = 'AskOps2' $$;
select pg_temp.back('a10', pg_temp.ask('operations'));
select test.eq('one person is asked, a colleague is not', (pg_temp.rang('a10', 'AskOps2'), pg_temp.rang('a10', 'AskOps'), pg_temp.sees('AskOps', 'a10') is null)::text, '(1,0,t)');

-- money out and safety: the To do stays, the question points to it
select pg_temp.back('a11', pg_temp.ask('operations', 'Shall I refund them?'));
select test.eq('money out: the To do stays and the question points to it, for the Admins', (pg_temp.todos('a11'), (pg_temp.q('a11')).todo_id is not null, (pg_temp.q('a11')).audience, (pg_temp.q('a11')).options)::text, '(1,t,admin,[])');
select test.throws('nobody approves money with an answer', format('select app.ask_do(%L, ''answer'', %L)', test.id('staff:AskAdmin'), jsonb_build_object('id', (pg_temp.q('a11')).id, 'text', 'Yes')), 'Open the To do%');
select pg_temp.back('a12', pg_temp.ask('operations', 'What now?', 'There was an accident, they give no details.'));
select test.eq('safety too, and it rings at once', (pg_temp.todos('a12'), (pg_temp.q('a12')).todo_id is not null, (pg_temp.q('a12')).urgent, (select tier from app.alert where url like '%' || (pg_temp.q('a12')).id limit 1))::text, '(1,t,t,urgent)');
update app.todo set done_at = now() where source = 'agent_handback:sales:chat:a11';
select app.ask_sweep();
select test.eq('the To do is closed: the question is over', ((pg_temp.q('a11')).status, (pg_temp.q('a12')).status)::text, '(ended,open)');
-- a To do that nobody took gives its place
insert into app.agent_item (role, source, source_ref, title) values ('sales', 'inbox', 'chat:a2@950', 'Chat a2 waits');
select pg_temp.back('a2', pg_temp.ask());
select test.eq('one of the two: the open To do makes room for the question', (pg_temp.todos('a2'), (pg_temp.q('a2')).status)::text, '(0,open)');
insert into app.agent_item (role, source, source_ref, title) values ('sales', 'inbox', 'chat:a1@950', 'Chat a1 waits');
update app.todo set assignee = test.id('staff:AskAdmin') where source = 'agent_handback:sales:chat:a1';
select pg_temp.back('a1', pg_temp.ask());
select test.eq('a To do somebody took stays: no question', (pg_temp.todos('a1'), (pg_temp.q('a1')).id is null)::text, '(1,t)');
-- over by itself
insert into app.ak_wrote values ('chat:a5');
update app.ak_order set over = true where ref = 'a6';
select app.ask_sweep();
select test.eq('a person wrote to them: over', ((pg_temp.q('a5')).status, (pg_temp.q('a5')).ended_why)::text, '(ended,"A person answered them")');
select test.eq('the order is gone: over, and its alert too', ((pg_temp.q('a6')).ended_why, (select count(*) from app.alert where read_at is null and url like '%' || (pg_temp.q('a6')).id))::text, '("The order was cancelled",0)');
select test.throws('no answer to one that is over', format('select app.ask_do(%L, ''answer'', %L)', test.id('staff:AskAdmin'), jsonb_build_object('id', (pg_temp.q('a6')).id, 'key', 'o1')), 'This needs no answer any more: The order was cancelled');
-- they take it
select app.ask_do(test.id('staff:AskAdmin'), 'answer', jsonb_build_object('id', (pg_temp.q('a8')).id, 'key', 'own'));
select test.eq('taken over: their own To do, and nothing for the agent', ((select count(*) from app.todo where source = 'ask_own:' || (pg_temp.q('a8')).id and assignee = test.id('staff:AskAdmin')), (select count(*) from app.agent_item where answer_of = (pg_temp.q('a8')).id))::text, '(1,0)');
select pg_temp.back('a7', pg_temp.ask());
select app.ask_do(test.id('staff:AskAdmin'), 'answer', jsonb_build_object('id', (pg_temp.q('a7')).id, 'key', 'o1'));
select test.eq('a fault in the learning stops no answer', (pg_temp.q('a7')).status, 'answered');
select pg_temp.fin((select id from app.agent_item where answer_of = (pg_temp.q('a7')).id), 'hand_back', pg_temp.ask());
select test.eq('nobody is asked the same twice: a To do', (pg_temp.todos('a7'), (select count(*) from app.ask_question where conv = 'chat:a7'))::text, '(1,1)');
insert into app.agent_person_only (conv) values ('chat:a13'), ('chat:a9');
select pg_temp.back('a13', pg_temp.ask());
select test.eq('a person keeps that conversation: a To do', (pg_temp.todos('a13'), (pg_temp.q('a13')).id is null)::text, '(1,t)');
select app.ask_do(test.id('staff:AskAdmin'), 'answer', jsonb_build_object('id', (pg_temp.q('a9')).id, 'key', 'o1'));
select test.eq('kept by a person after it was asked: the answer is a To do, the agent does not write', ((select count(*) from app.todo where source = 'ask_own:' || (pg_temp.q('a9')).id), (select count(*) from app.agent_item where answer_of = (pg_temp.q('a9')).id))::text, '(1,0)');
-- when it is needed
update app.ak_order set at = now() + interval '3 hours' where ref = 'a14'; update app.ak_order set at = now() + interval '20 hours' where ref = 'a15'; update app.ak_order set test = true where ref = 'a16';
select pg_temp.back('a14', pg_temp.ask()), pg_temp.back('a15', pg_temp.ask()), pg_temp.back('a16', pg_temp.ask());
select test.eq('it starts soon: urgent, and needed an hour before', ((pg_temp.q('a14')).urgent, (pg_temp.q('a14')).needed_by = now() + interval '2 hours' or abs(extract(epoch from (pg_temp.q('a14')).needed_by - now() - interval '2 hours')) < 5, (pg_temp.q('a15')).urgent)::text, '(t,t,f)');
select test.eq('a test record rings nobody and counts nowhere', (pg_temp.rang('a16', 'AskAdmin'), (app.ask_read(test.id('staff:AskAdmin'), 'count') ->> 'open')::integer = (select count(*) from app.ask_question where status = 'open' and not test))::text, '(0,t)');
-- words
select test.eq('an agent never says it is free, and writes no long dash', app._ask_plain('Free slot ' || chr(8212) || ' feel free, toll-free, for free. Is 3' || chr(8211) || '4 free?'), 'Available slot, feel welcome, toll-free, at no charge. Is 3-4 available?');
select test.eq('nothing usable: yes and no', (select string_agg(o ->> 'key', ',') from jsonb_array_elements(app._ask_options('[{"label": "One"}, "x", 5]')) o), 'go,no,own');
-- look first
create temp table ac as select pg_temp.at('a17') as id;
select test.ok('before it asks it looks', pg_temp.op('ask_check', jsonb_build_object('id', id, 'ask', pg_temp.ask())) ->> 'why' like 'Look first%') from ac;
select pg_temp.op('call', jsonb_build_object('id', id, 'tool', 'read', 'args', '{"id": "a17"}'::jsonb)) from ac;
select test.eq('then it may ask', pg_temp.op('ask_check', jsonb_build_object('id', id, 'ask', pg_temp.ask())) ->> 'ask', 'true') from ac;
insert into app.ask_question (agent, matter, conv, title) values ('sales', 'x', 'chat:a17', 'May they come?');
select test.ok('not when it is open already', pg_temp.op('ask_check', jsonb_build_object('id', id, 'ask', pg_temp.ask())) ->> 'known' like '%is open.') from ac;
select test.ok('the count of a day is readable', (app.ask_read(test.id('staff:AskAdmin'), 'count') ->> 'today')::integer > 5 and jsonb_array_length(app.ask_read(test.id('staff:AskAdmin'), 'count') -> 'days') = 14);
select test.throws('for the Admins', format('select app.ask_read(%L, ''count'')', test.id('staff:AskOps')), '%administrators%');

-- by number, on another channel
insert into app.alert_prefs (staff_id, quiet_on, quiet_from, quiet_until) values (test.id('staff:AskAdmin2'), true, 0, 1439) on conflict (staff_id) do update set quiet_on = true, quiet_from = 0, quiet_until = 1439;
create function pg_temp.due(p_chat text, p_name text, p_in interval) returns bigint language sql stable as $$ select count(*) from app.ask_due('chatapp', now() + p_in) d where d.question_id = (pg_temp.q(p_chat)).id and d.staff_id = test.id('staff:' || p_name) $$;
select pg_temp.back('a18', pg_temp.ask()), pg_temp.back('a19', pg_temp.ask());
select test.eq('the app goes first: other channels after ten minutes', (pg_temp.due('a18', 'AskAdmin', '9 minutes'), pg_temp.due('a18', 'AskAdmin', '11 minutes'), pg_temp.due('a18', 'AskOps', '11 minutes'))::text, '(0,1,0)');
select test.eq('quiet hours hold it, an urgent one goes', (pg_temp.due('a18', 'AskAdmin2', '11 minutes'), pg_temp.due('a14', 'AskAdmin2', '6 minutes'))::text, '(0,1)');
update app.alert set read_at = now() where staff_id = test.id('staff:AskAdmin') and url like '%' || (pg_temp.q('a19')).id;
select test.eq('opened in the app: not sent elsewhere', pg_temp.due('a19', 'AskAdmin', '11 minutes'), 0::bigint);
create function pg_temp.msg(p_chat text, p_name text, p_to text) returns jsonb language sql volatile as $$ select app.ask_message((pg_temp.q(p_chat)).id, test.id('staff:' || p_name), 'chatapp', p_to, 'https://kit.test') $$;
create function pg_temp.says(p_to text, p_text text) returns text language sql volatile as $$ select coalesce(app.ask_reply('chatapp', p_to, p_text) ->> 'reply', 'not handled') $$;
select test.ok('the message has the numbers, and the link of this question', (select m ->> 'text' like E'Sales asks: Can they come an hour later?\n%1. Yes, 3 pm (the day is quiet)\n2. No, keep 2 pm\n3. I''ll handle it\n4. Something else: send 4: and your words\n%' and m ->> 'url' = 'https://kit.test/admin/ask?q=' || (pg_temp.q('a18')).id from (select pg_temp.msg('a18', 'AskAdmin', 'num1') m) x));
select test.eq('no number twice at one address', pg_temp.msg('a19', 'AskAdmin', 'num1') ->> 'first_no', '5');
select test.ok('sent once', pg_temp.msg('a18', 'AskAdmin', 'num1') is null and pg_temp.due('a18', 'AskAdmin', '11 minutes') = 0);
select test.ok('never to somebody who may not see it', pg_temp.msg('a18', 'AskOps', 'num2') is null);
select test.eq('money out has a link and no numbers', (pg_temp.back('a20', pg_temp.ask(null, 'Shall I refund them?')) is not null, pg_temp.msg('a20', 'AskAdmin', 'num1') ->> 'first_no' is null)::text, '(t,t)');
select test.eq('a sentence is no answer', (pg_temp.says('num1', '1-2 days is fine'), pg_temp.says('num1', '10:30 works'), pg_temp.says('num1', 'hello'), pg_temp.says('num9', '1'))::text, '("not handled","not handled","not handled","not handled")');
select test.ok('a plain yes decides nothing', pg_temp.says('num1', 'yes') like 'Nothing is decided yet.%');
select test.ok('a number with doubt decides nothing', pg_temp.says('num1', '1, maybe, let me call first') like 'Nothing is decided yet.%');
select test.ok('two numbers decide nothing', pg_temp.says('num1', '1, 2') like 'One number in each message%');
select test.ok('own words need words', pg_temp.says('num1', '4') like 'Send 4: and your answer%');
select test.eq('after all that it is still open', (pg_temp.q('a18')).status, 'open');
select test.ok('the number is the answer', pg_temp.says('num1', ' 2. ') like '%has your answer to "Can they come an hour later?": No, keep 2 pm');
select test.eq('and is kept with its way', ((pg_temp.q('a18')).status, (pg_temp.q('a18')).answer_key, (pg_temp.q('a18')).answer_via)::text, '(answered,o2,chatapp)');
select test.ok('a second number changes nothing', pg_temp.says('num1', '1') like '%was answered already, by AskAdmin: No, keep 2 pm');
select test.ok('own words', pg_temp.says('num1', '8: Ask them for a photo') like '%Ask them for a photo');
select pg_temp.back('a21', pg_temp.ask());
select pg_temp.msg('a21', 'AskAdmin2', 'num3');
update app.staff set active = false where id = test.id('staff:AskAdmin2');
select test.eq('who left answers nothing', (pg_temp.says('num3', '1'), (pg_temp.q('a21')).status)::text, '("not handled",open)');
update app.staff set active = true where id = test.id('staff:AskAdmin2');

-- what the review of Jan 2 found
create or replace function app._ask_person(p_audience text, p_item app.agent_item, p_about jsonb) returns uuid language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select null::uuid $$;
create function pg_temp.new(p_chat text, p_n integer) returns void language sql volatile as $$ insert into app.agent_item (role, source, source_ref, title) values ('sales', 'inbox', 'chat:' || p_chat || '@' || p_n, 'Chat ' || p_chat || ' waits') $$;
-- an Admin's answer with money or a contact in it, to a question of staff
select pg_temp.back(x, pg_temp.ask('operations')) from unnest(array['a22', 'a23', 'a24']) x;
select app.ask_do(test.id('staff:AskAdmin'), 'answer', jsonb_build_object('id', (pg_temp.q('a22')).id, 'text', 'Yes, and take $40 off'));
select app.ask_do(test.id('staff:AskAdmin'), 'answer', jsonb_build_object('id', (pg_temp.q('a23')).id, 'text', 'Call Ms Maple first'));
select app.ask_do(test.id('staff:AskAdmin'), 'answer', jsonb_build_object('id', (pg_temp.q('a24')).id, 'text', 'Yes, 3 pm, tell them'));
select test.eq('staff without that right read only who answered', (pg_temp.sees('AskOps', 'a22') ->> 'answered_by', pg_temp.sees('AskOps', 'a22') ->> 'answer_text', pg_temp.sees('AskOps', 'a23') ->> 'answer_text', pg_temp.sees('AskOps', 'a24') ->> 'answer_text')::text, '(AskAdmin,,,"Yes, 3 pm, tell them")');
select test.eq('another Admin reads all of it', pg_temp.sees('AskAdmin2', 'a22') ->> 'answer_text', 'Yes, and take $40 off');
select test.throws('nor does the refusal say it', format('select app.ask_do(%L, ''answer'', %L)', test.id('staff:AskOps'), jsonb_build_object('id', (pg_temp.q('a22')).id, 'key', 'o1')), 'AskAdmin answered this first');
select test.ok('a number or an email counts too', app._ask_has_contact('Use zoe@example.test') and app._ask_has_contact('It is +44 20 7946 0958') and not app._ask_has_contact('Yes ,  3 pm, on 02-03-2026 14:00'));
-- names and numbers
select test.eq('each part of the name after the first is gone, alone too', app._ask_first_only('Mr Maple and Ana Lucia Maple-Jones: is jones home? Ana''s bag, the van de luxe', 'Ana Lucia van Maple-Jones'), 'Mr and Ana: is home? Ana''s bag, the de luxe');
select test.eq('foreign numbers are gone, dates and prices stay', app._ask_first_only('a +44 20 7946 0958 b 0049 30 1234567 c 07700 900123 d 06 12 34 56 78 e 02-03-2026 14:00 f 2026-03-02 g 1200', 'Zoe Maple'), 'a b c d e 02-03-2026 14:00 f 2026-03-02 g 1200');
update app.ak_order set name = null where ref = 'a25';
select pg_temp.back('a25', pg_temp.ask('operations', 'Can Zoe Maple come later?'));
select test.eq('nobody knows the name: the Admins', ((pg_temp.q('a25')).audience, pg_temp.rang('a25', 'AskOps'))::text, '(admin,0)');
-- a To do for the same matter, or a person who takes the chat
select pg_temp.back(x, pg_temp.ask('operations')) from unnest(array['a26', 'a27', 'a28', 'a29']) x;
update app.ask_question set asked_at = now() - interval '10 minutes' where conv in ('chat:a26', 'chat:a27', 'chat:a28', 'chat:a29');
select pg_temp.new('a26', 950);
select pg_temp.back('a26', null, 'They want $50 back of it.');
select test.eq('news that staff may not read is a To do', pg_temp.todos('a26'), 1::bigint);
insert into app.agent_person_only (conv, set_by) values ('chat:a27', test.id('staff:AskOps')), ('chat:a28', null);
select app.ask_sweep();
select test.eq('then the question ends, and the To do says what was asked', ((pg_temp.q('a26')).ended_why, (select detail like '%The agent had asked: Can they come an hour later?' from app.todo where source = 'agent_handback:sales:chat:a26' and done_at is null))::text, '("It is in a To do now",t)');
select test.eq('a person took the chat: over. Nobody by name: the Admins hear of it', ((pg_temp.q('a27')).ended_why, (pg_temp.q('a28')).status, (pg_temp.q('a28')).passed_up_at is not null, pg_temp.rang('a28', 'AskAdmin'), (pg_temp.q('a29')).passed_up_at is null)::text, '("A person writes to them now",open,t,1,t)');
-- a daily check, whatever its date
insert into app.agent_item (role, source, source_ref, title, status, claimed_at, attempts) values ('sales', 'routine', 'check-2026-03-01', 'Daily check', 'running', now(), 1), ('sales', 'routine', 'check-2026-03-02', 'Daily check', 'running', now(), 1);
select pg_temp.op('finish', jsonb_build_object('id', i.id, 'result', 'hand_back', 'summary', 'Looked.', 'ask', pg_temp.ask(null, 'Which list do I use?'))) from app.agent_item i where i.source_ref like 'check-2026-%' order by i.source_ref;
select test.eq('a daily check asks once, not once a day', (select count(*) from app.ask_question where title = 'Which list do I use?'), 1::bigint);
-- a question that points to a To do ends when somebody has it
select test.eq('safety waits for somebody', (pg_temp.q('a12')).status, 'open');
update app.todo set assignee = test.id('staff:AskAdmin2') where id = (pg_temp.q('a12')).todo_id;
select app.ask_sweep();
select test.eq('somebody took it: the others are left alone', (pg_temp.q('a12')).ended_why, 'Somebody took the To do');
-- until the morning is not the time it goes to the Admins
select test.eq('staff see no "needed by" that is only ours, and "morning" stays the morning', (pg_temp.sees('AskOps', 'a29') ->> 'needed_by', (pg_temp.q('a29')).pass_up_by is not null,
  (app.ask_do(test.id('staff:AskOps'), 'later', jsonb_build_object('id', (pg_temp.q('a29')).id, 'in', 'morning')) ->> 'until')::timestamptz > now())::text, '(,t,t)');
update app.ask_later set until = now() + interval '9 hours' where question_id = (pg_temp.q('a29')).id;
select test.ok('put off for nine hours is nine hours', (pg_temp.sees('AskOps', 'a29') ->> 'off_until')::timestamptz > now() + interval '8 hours 59 minutes');
select app.ask_sweep(now() + interval '3 hours 1 minute');
select test.ok('and the Admins still get it in time', (pg_temp.q('a29')).passed_up_at is not null and pg_temp.rang('a29', 'AskAdmin') = 1);
-- "I'll handle it", for work that came from a To do
insert into app.todo (title, source, role) values ('Order paper', 'manual', 'finance'), ('Water the plants', 'manual', 'operations');
insert into app.agent_item (role, source, source_ref, title, status, claimed_at, attempts) select 'sales', 'todo', t.id::text, t.title, 'running', now(), 1 from app.todo t where t.title in ('Order paper', 'Water the plants');
create or replace function app._ask_about(p_item app.agent_item, p_ask jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce((select jsonb_build_object('entity', 'order', 'ref', o.ref, 'name', o.name, 'what', 'order ' || o.ref) from app.ak_order o where o.ref = split_part(split_part(p_item.source_ref, '@', 1), ':', 2)), '{"name": "Zoe"}'::jsonb) $$;
select pg_temp.op('finish', jsonb_build_object('id', i.id, 'result', 'hand_back', 'summary', 'Looked.', 'ask', pg_temp.ask('operations', 'Which one: ' || i.title || '?'))) from app.agent_item i where i.source = 'todo' and i.title in ('Order paper', 'Water the plants');
select app.ask_do(test.id('staff:AskOps'), 'answer', jsonb_build_object('id', q.id, 'key', 'own')) from app.ask_question q where q.title like 'Which one: %';
select test.eq('a To do of another role is not given to them: they get their own. One of their role is theirs', (select string_agg(t.title || '=' || coalesce(t.assignee = test.id('staff:AskOps'), false), ', ' order by t.title) from app.todo t where t.title in ('Order paper', 'Water the plants') or t.title like 'You took this: Which one%'),
  'Order paper=false, Water the plants=true, You took this: Which one: Order paper?=true');
-- somebody asks to be deleted
select pg_temp.back('a30', pg_temp.ask(null, 'Can Zoe Maple come later?', 'Zoe Maple, zoe@example.test, asks.'));
select pg_temp.msg('a30', 'AskAdmin', 'num7');
select app.ask_do(test.id('staff:AskAdmin'), 'answer', jsonb_build_object('id', (pg_temp.q('a30')).id, 'text', 'Yes, tell Zoe Maple')) is not null;
create temp table gone as select (pg_temp.q('a30')).id, (pg_temp.q('a25')).id as open_id;
select test.eq('every word about a person goes, by their conversation and by their record', app.ask_forget('{chat:a30}', 'order', '{a25}'), 2);
select test.eq('from the question, its alerts, its numbers and the agent''s work', ((select count(*) from app.ask_question q, gone g where q.id in (g.id, g.open_id) and regexp_replace(to_jsonb(q)::text, '[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}', '', 'g') ~* 'zoe|maple|a30|a25'), (select count(*) from app.alert a, gone g where a.url like '%' || g.id or a.url like '%' || g.open_id),
  (select count(*) from app.ask_number n, gone g where n.question_id = g.id), (select count(*) from app.agent_item i, gone g where (i.answer_of = g.id or i.question_id = g.id) and (i.ask is not null or coalesce(i.detail, '') ~ 'Maple')))::text, '(0,0,0,0)');
select test.eq('that it was asked and who answered stays; an open one is over', (select (q.status, q.answered_by = test.id('staff:AskAdmin'), (select o.status from app.ask_question o where o.id = g.open_id))::text from app.ask_question q, gone g where q.id = g.id), '(answered,t,ended)');

-- an item after a phone call, handed back with a question that became a To do: its words go too, those about another caller stay
insert into app.agent_item (role, source, source_ref, title, status, finished_at, about_ref, ask) select r.role, 'routine', 'call:' || c, 'Do what was agreed in a phone call', 'handed_back', now(), 'chat:' || c, '{"question": "Can Zoe Maple come later?"}' from (select role from app.agent_role limit 1) r, (values ('a90'), ('a91')) v (c);
select app.ask_forget('{chat:a90}');
select test.eq('and from an item after their phone call', (select string_agg(source_ref || (ask is null), ' ' order by source_ref) from app.agent_item where source_ref in ('call:a90', 'call:a91')), 'call:a90true call:a91false');
delete from app.agent_item where source_ref in ('call:a90', 'call:a91');

-- paused and switched off
select test.eq('paused is no question', (select count(*) from app.ask_question where title like 'Agents are paused%'), 0::bigint);
select app.reply_watch(now());
select app.ask_do(test.id('staff:AskAdmin'), 'settings', '{"enabled": false}');
select test.eq('switched off: no question is left open, each is a To do again', ((select count(*) from app.ask_question where status = 'open'), pg_temp.todos('a21'), pg_temp.todos('a14'))::text, '(0,1,1)');
select test.eq('a browser role reads no table and calls no function of it', ((select count(*) from pg_class c where c.relnamespace = 'app'::regnamespace and c.relname ~ '^ask_' and c.relkind = 'r' and (has_table_privilege('authenticated', c.oid, 'select') or has_table_privilege('anon', c.oid, 'select') or not c.relrowsecurity)),
  (select count(*) from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname ~ '^_?ask_' and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute') or not has_function_privilege('service_role', p.oid, 'execute'))))::text, '(0,0)');
drop trigger ak_push on app.alert; drop function app.ak_push(); drop table app.push_outbox;
create or replace function app._agent_person_wrote(p_conv text, p_since timestamptz) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select false $$;
create or replace function app._ask_about(p_item app.agent_item, p_ask jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select '{}'::jsonb $$;
create or replace function app._ask_person(p_audience text, p_item app.agent_item, p_about jsonb) returns uuid language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select null::uuid $$;
create or replace function app._ask_over(p_question app.ask_question) returns text language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select null::text $$;
create or replace function app._ask_learned(p_question uuid) returns void language sql security definer set search_path = pg_catalog, pg_temp as $$ select null::void $$;
drop table app.ak_chat, app.ak_order, app.ak_wrote, app.ak_learned;
