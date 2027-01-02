-- kit: the parts of the agents together (REQ-162, ask-reach and agent-calls): a question leaves through reach and its answer comes back once, a
-- question of finance, and the calls of the engine with their refusals. Who may see and money come first.
select test.suite('kit agents parts');
select test.mk_staff('PaAdmin', 'admin'), test.mk_staff('PaOps', 'operations'), test.mk_staff('PaSales', 'sales'), test.mk_staff('PaFin', 'finance'), test.mk_staff('PaGrow', 'sales');
create table test.pa_off as select id from app.staff where active and (owner or role in ('admin', 'operations')) and id not in (test.id('staff:PaAdmin'), test.id('staff:PaOps'));
update app.staff set active = false where id in (select id from test.pa_off);
insert into app.alert_prefs (staff_id, quiet_on) select id, false from app.staff where id in (test.id('staff:PaAdmin'), test.id('staff:PaOps')) on conflict (staff_id) do update set quiet_on = false;
delete from app.agent_item; delete from app.agent_role; delete from app.agent_person_only; delete from app.ask_question; delete from app.todo where source ~ '^(agent_handback|ask_own):';
insert into app.agent_role (role, label, brief, staff_id, key_hash, enabled) values ('sales', 'Sales agent', repeat('Answers the lead. ', 4), test.id('staff:PaSales'), repeat('7', 64), true),
  ('finance', 'Finance agent', repeat('Asks for what is owed. ', 4), test.id('staff:PaFin'), repeat('8', 64), true), ('growth', 'Growth agent', repeat('Finds who to write to. ', 4), test.id('staff:PaGrow'), null, true);
insert into app.ask_audience (key, label, roles) values ('operations', 'Operations', '{operations}') on conflict (key) do update set sees_money = false, sees_contact = false;
create or replace function app._agent_work(p_role text) returns table (source text, ref text, kind text, title text, detail text, priority integer) language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select null::text, null::text, null::text, null::text, null::text, null::integer where false $$;
-- what a business writes: names, what is owed, and how its customers are written to
create table test.pa_owed (item text, person text, cents bigint); create table test.pa_out (n serial, who text, way text, words text); create table test.pa_way (who text, ways text[]);
grant usage on schema test to kit_owner; grant all on test.pa_owed, test.pa_out, test.pa_way to kit_owner; grant usage on sequence test.pa_out_n_seq to kit_owner;
create or replace function app._ask_about(p_item app.agent_item, p_ask jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select case when p_item.source_ref like 'chat:x%' then '{}'::jsonb else jsonb_build_object('entity', 'order', 'ref', split_part(p_item.source_ref, '@', 1), 'name', 'Zoe Maple') end $$;
create or replace function app._collect_owed_rows(p_now timestamptz) returns table (item text, number text, person text, names text[], what text, open_cents bigint, due_cents bigint, since timestamptz, url text, hold text)
language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select o.item, 'KT-' || o.item, o.person, array['Zoe Maple'], 'the order', o.cents, o.cents, now() - interval '9 days', 'https://shop.example.test/i/' || o.item, null from test.pa_owed o $$;
create or replace function app._collect_words(p_person text, p_from timestamptz) returns table (at timestamptz, who text, way text, item text, body text) language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select null::timestamptz, null::text, null::text, null::text, null::text where false $$;
create or replace function app._collect_reminded(p_person text, p_from timestamptz) returns setof timestamptz language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select null::timestamptz where false $$;
create or replace function app._collect_keys(p_person text) returns text[] language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select array[p_person] $$;
create or replace function app._collect_lines(p_item text) returns table (label text, cents bigint) language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select null::text, null::bigint where false $$;
create or replace function app._collect_ways(p_person text) returns text[] language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select '{text,email}'::text[] $$;
create or replace function app._collect_send(p_staff uuid, p_person text, p_way text, p_body text) returns text language sql security definer set search_path = pg_catalog, pg_temp as $$ insert into test.pa_out (who, way, words) values (p_person, 'collect', p_body) returning n::text $$;
create or replace function app._collect_link(p_staff uuid, p_item text, p_cents bigint) returns text language sql security definer set search_path = pg_catalog, pg_temp as $$ select 'https://shop.example.test/pay/' || p_item || '-' || p_cents $$;

create function pg_temp.item(p_ref text, p_role text default 'sales', p_source text default 'inbox') returns uuid language sql as $$
  insert into app.agent_item (role, source, source_ref, title, status, claimed_at) values (p_role, p_source, p_ref, 'Work ' || p_ref, 'running', now()) returning id $$;
create function pg_temp.p(p_item uuid, p_more jsonb default '{}', p_role text default 'sales') returns jsonb language sql as $$ select jsonb_build_object('role', p_role, 'item', p_item) || p_more $$;
create function pg_temp.ask(p_for text default 'operations', p_question text default 'Can Zoe Maple come an hour later?') returns jsonb language sql as $$
  select jsonb_build_object('question', p_question, 'about', 'They asked for 3 pm in place of 2 pm.', 'advice', 'Say yes, the day is quiet.', 'for', p_for, 'options', '[{"label": "Yes, 3 pm"}, {"label": "No, keep 2 pm"}]'::jsonb) $$;
create function pg_temp.sent(p_q uuid) returns text language sql stable as $$ select string_agg(status, ',' order by created_at) from app.staff_reach where ref = p_q $$;

-- 1. off: nothing of it does anything
update app.ask_setting set enabled = false where one; update app.staff_reach_set set is_on = false, after_app = 'phone', brand = 'Kit', site = 'https://kit.test' where one;
select pg_temp.item('chat:p0@1') as i0 \gset
select test.eq('questions are off: refused in plain words, and the item goes on', app.ask_person(pg_temp.p(:'i0', pg_temp.ask())) || to_jsonb((select status from app.agent_item where id = :'i0')), '[{"ok": false, "message": "Questions are switched off: hand back as usual.", "refused": true}, "running"]'::jsonb);
select test.eq('no way to write is connected: nothing goes to a customer', app.reach_send(pg_temp.p(:'i0', '{"customer": "p0", "words": "Hello, we look at it today.", "kind": "reply"}')) ->> 'message', 'We have no way to write to them that they allow. Hand back.');
update app.ask_setting set enabled = true where one;
select app.ask_person(pg_temp.p(:'i0', pg_temp.ask())) as r0 \gset
select test.eq('questions on and the phone off: the alert in the app, and nothing else', ((select count(*) from app.alert where url like '%?q=' || (:'r0'::jsonb ->> 'id')), (select count(*) from app.staff_reach where ref = (:'r0'::jsonb ->> 'id')::uuid))::text, '(1,0)');

-- 2. a question on the phone, and its answer
update app.staff_reach_set set is_on = true where one;
insert into app.staff_reach_kind (code) values ('agent_question') on conflict (code) do update set is_on = true;
create or replace function app._reach_device(p_staff uuid, p_code text) returns boolean language sql stable set search_path = app, pg_temp as $$ select true $$;
select pg_temp.item('chat:p1@1') as i1 \gset
select app.ask_person(pg_temp.p(:'i1', pg_temp.ask())) as r1 \gset
select :'r1'::jsonb ->> 'id' as q1 \gset
select test.eq('ask_person answers the id and who it is for, and the item is over', (:'r1'::jsonb ->> 'kind', :'r1'::jsonb ->> 'for', (select status from app.agent_item where id = :'i1'))::text, '(question,Operations,handed_back)');
select test.eq('a finish after it is no error', app.agent_op(repeat('7', 64), 'finish', jsonb_build_object('id', :'i1', 'result', 'hand_back', 'summary', 'x')) ->> 'question', :'q1');
select test.eq('the app first: the phone waits', jsonb_array_length(app.reach_due()), 0);
select x as m1 from jsonb_array_elements(app.reach_due(20, now() + interval '11 minutes')) x where x #>> '{ask,id}' = :'q1' \gset
select test.eq('then it goes to the one person it is for, with the answers', (:'m1'::jsonb ->> 'staff_id', :'m1'::jsonb #> '{ask,options}' -> 0 ->> 'label', jsonb_array_length(:'m1'::jsonb #> '{ask,options}'))::text, format('(%s,"Yes, 3 pm",3)', test.id('staff:PaOps')));
select test.ok('a lock screen shows no last name and not what was found', :'m1' not like '%Maple%' and :'m1' not like '%in place of%' and :'m1'::jsonb ->> 'body' like 'Sales agent asks: Can Zoe come%');
select app.reach_done(jsonb_build_object('id', :'m1'::jsonb ->> 'id', 'ok', true, 'channel', 'whatsapp'), now() + interval '11 minutes');
select test.eq('somebody it was not for cannot answer it', app.ask_from_phone(:'q1', test.id('staff:PaSales'), 0, null), 'That could not be answered here. Open it in the app, please.');
select test.eq('an answer that is not in the list decides nothing', app.ask_from_phone(:'q1', test.id('staff:PaOps'), 7, null) || (select status from app.ask_question where id = :'q1'), 'That is not one of the answers. Open it in the app, please.open');
select test.ok('a place before the first neither', app.ask_from_phone(:'q1', test.id('staff:PaOps'), -1, null) like 'That is not one%' and (select status = 'open' from app.ask_question where id = :'q1'));
select test.eq('ask_answer before: open', app.ask_answer(pg_temp.p(:'i1')) ->> 'status', 'open');
select test.eq('the place the hub sends is the answer', app.ask_from_phone(:'q1', test.id('staff:PaOps'), 0, null), 'Thank you. Your answer: Yes, 3 pm');
select test.eq('the answer stands on the same item, with no name of who gave it', app.ask_answer(pg_temp.p(:'i1')) - '{id,question,next_item}'::text[], '{"ok": true, "by": "A person of our team", "key": "o1", "answer": "Yes, 3 pm", "status": "answered"}'::jsonb);
select test.ok('and comes back to the agent once, as the next item of that conversation', (select count(*) = 1 and bool_and(source_ref like 'chat:p1@decided-%' and status = 'queued') from app.agent_item where answer_of = :'q1'));
select test.eq('the second answer is told who was first', app.ask_from_phone(:'q1', test.id('staff:PaAdmin'), 1, null), 'This was answered already, by PaOps.');
select test.eq('and changes nothing', (select answer_text from app.ask_question where id = :'q1') || (select count(*) from app.agent_item where answer_of = :'q1'), 'Yes, 3 pm1');
select test.ok('the hub is told to send no text after it', (:'m1'::jsonb ->> 'id')::uuid = any (app.reach_called_off(now() + interval '12 minutes')));

-- 3. what does not go out any more, and what only links
select pg_temp.item('chat:p2@1') as i2 \gset
select app.ask_person(pg_temp.p(:'i2', pg_temp.ask())) ->> 'id' as q2 \gset
select app.ask_do(test.id('staff:PaOps'), 'later', jsonb_build_object('id', :'q2', 'in', 120));
select pg_temp.item('chat:p3@1') as i3 \gset
select app.ask_person(pg_temp.p(:'i3', pg_temp.ask())) ->> 'id' as q3 \gset
select app.ask_do(test.id('staff:PaOps'), 'answer', jsonb_build_object('id', :'q3', 'key', 'o2'));
select pg_temp.item('chat:xno@1') as i4 \gset
select app.ask_person(pg_temp.p(:'i4', pg_temp.ask(null))) ->> 'id' as q4 \gset
select pg_temp.item('chat:p5@1') as i5 \gset
select app.ask_person(pg_temp.p(:'i5', pg_temp.ask('operations', 'They owe $300. Ask them today?'))) as r5 \gset
select pg_temp.item('chat:p6@1') as i6 \gset
select app.ask_person(pg_temp.p(:'i6', pg_temp.ask('operations', 'The brakes failed. Do we stop the job?'))) as r6 \gset
select app.reach_due(20, now() + interval '11 minutes') as due \gset
select test.eq('put off, or answered in the app: the phone stays quiet', pg_temp.sent(:'q2') || pg_temp.sent(:'q3'), 'droppeddropped');
select test.eq('nobody can say the name in it: one neutral line, no answers', (select (x ->> 'body', x #> '{ask,options}', x #> '{ask,allow_text}')::text from jsonb_array_elements(:'due'::jsonb) x where x #>> '{ask,id}' = :'q4'), '("Sales agent has a question for you.",[],false)');
select test.eq('money in a question for staff who may not see it goes to the Admins', :'r5'::jsonb ->> 'for', 'Admin');
select test.ok('and the phone shows no amount and takes no answer', (select regexp_replace(x::text, '[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}|\d{4}-\d\d-\d\d[T ][0-9:.]+([+-]\d\d:?\d\d)?', '', 'g') not like '%300%' and x #> '{ask,options}' = '[]' and x ->> 'staff_id' = test.id('staff:PaAdmin')::text from jsonb_array_elements(:'due'::jsonb) x where x #>> '{ask,id}' = :'r5'::jsonb ->> 'id'));
select test.ok('safety is a To do, and no answer comes back by itself', :'r6'::jsonb ->> 'kind' = 'todo' and exists (select 1 from app.todo where id = (:'r6'::jsonb ->> 'id')::uuid and done_at is null));
select test.ok('the phone only links to it', (select jsonb_agg(x #> '{ask,options}') = '[[]]' from jsonb_array_elements(:'due'::jsonb) x where x #>> '{ask,id}' = (select question_id::text from app.agent_item where id = :'i6')));
select test.ok('and cannot decide it', app.ask_from_phone((select question_id from app.agent_item where id = :'i6'), test.id('staff:PaAdmin'), null, 'Yes') like 'That could not be answered here%');

-- what may stand on a lock screen
select test.eq('these words may', (select string_agg(x, '|') from unnest(array['Can Zoe come an hour later?', 'Yes, 3 pm', 'Yes, 10:30 am on Monday', 'Zoe asks for the 15th. Yes?', 'Will Zoe get 2 more days?', 'Move it to Friday, May 21', 'Is 20km too far for 10 people?']) x where not app._ask_lock_ok(x, 'Zoe')), null);
select test.eq('a street, a code, a figure of three digits or a second name may not', (select string_agg(x, '|') from unnest(array['Is 12 Example Street right?', 'Go to 45 king st w', 'Meet on Bloor Street?', 'Unit 4 is the one?', 'Come to 8 Maple at noon', 'Send it to M5V 2T6?', 'The code is 48?', 'Use A7F3?', 'Is KT-P2 hers?', 'The PIN stays?', 'It is 482 now', '4 8 2 1 opens it', 'Did 12 34 work?',
  'Can Zoe swap with Raj Patel?', 'Ask Raj Patel', 'Will Smith wants it', 'May Wong said yes', 'Is Mr. Patel there?', 'Zoe Patel comes too', 'RAJ PATEL']) x where app._ask_lock_ok(x, 'Zoe')), null);
select pg_temp.item('chat:p8@1'), pg_temp.item('chat:p9@1'), pg_temp.item('chat:p10@1');
create function pg_temp.q(p_ref text, p jsonb) returns uuid language sql as $$ select (app.ask_person(pg_temp.p((select id from app.agent_item where source_ref = p_ref), pg_temp.ask(null) || p)) ->> 'id')::uuid $$;
select pg_temp.q('chat:p8@1', '{"options": [{"label": "Tell Zoe Maple yes"}, {"label": "No"}]}') as q8, pg_temp.q('chat:p9@1', '{"options": [{"label": "Use the code 4821"}, {"label": "No"}]}') as q9, pg_temp.q('chat:p10@1', '{"question": "Can Zoe swap with Raj Patel?"}') as q10 \gset
select test.eq('a code in an answer, or a second name in the question: one neutral line and the link', (select string_agg(r.title || (r.ask ->> 'options') || (r.ask ->> 'allow_text'), '|' order by r.created_at) from app.staff_reach r where r.ref in (:'q9', :'q10') and r.staff_id = test.id('staff:PaAdmin')), 'Sales agent has a question for you.[]false|Sales agent has a question for you.[]false');
select test.eq('the words that confirm an answer have no last name', app.ask_from_phone(:'q8', test.id('staff:PaAdmin'), 0, null), 'Thank you. Your answer: Tell Zoe yes');
select test.eq('and not what the phone did not show', app.ask_from_phone(:'q9', test.id('staff:PaAdmin'), 0, null) || app.ask_from_phone(:'q10', test.id('staff:PaAdmin'), null, 'Yes, at 12 Example Street'), 'Thank you. Your answer is in.Thank you. Your answer is in.');

-- 4. what ask_person refuses
select pg_temp.item('chat:p7@1') as i7 \gset
select test.eq('no advice, one answer, four, two the same, no question', (select string_agg(app.ask_person(pg_temp.p(:'i7', pg_temp.ask() || x)) ->> 'message', '|') from unnest(array['{"advice": " "}', '{"options": [{"label": "Yes"}]}', '{"options": [{"label": "1"}, {"label": "2"}, {"label": "3"}, {"label": "4"}]}', '{"options": [{"label": "Yes"}, {"label": "yes "}]}', '{"question": ""}']::jsonb[]) x),
  'Give your advice: what would you do?|Give two or three different answers to tap, each with a label.|Give two or three different answers to tap, each with a label.|Give two or three different answers to tap, each with a label.|Write one question.');
select test.eq('another role, an item that is not running, and no id', (select string_agg(app.ask_person(pg_temp.ask() || x) ->> 'message', '|') from unnest(array[pg_temp.p(:'i7', '{}', 'finance'), pg_temp.p(:'i1'), '{"role": "sales", "item": "x"}', '{}']) x),
  'That item is not running for this agent.|That item is not running for this agent.|That item is not running for this agent.|This agent is switched off, or there is none with that role.');
update app.agent_role set enabled = false where role = 'sales';
select test.ok('an agent that is off does nothing', app.reach_send(pg_temp.p(:'i7', '{"customer": "p7", "words": "Hello", "kind": "reply"}')) ->> 'message' like 'This agent is switched off%');
update app.agent_role set enabled = true where role = 'sales';

update app.agent_role set preview_only = true where role = 'sales';
select test.eq('an agent that only previews asks nobody', (app.ask_person(pg_temp.p(:'i7', pg_temp.ask())) ->> 'message') || (select status from app.agent_item where id = :'i7'), 'This agent can only preview. Hand back with what you would ask.running');
insert into app.agent_tool (role, tool, call, name, about, preview) values ('sales', 'ask_person', 'own_do', 'ask_person', 'Asks the right person', false);
select test.ok('but for a tool the engine set free', app.ask_person(pg_temp.p(:'i7', pg_temp.ask() || '{"advice": ""}')) ->> 'message' like 'Give your advice%');
delete from app.agent_tool where role = 'sales'; update app.agent_role set preview_only = false where role = 'sales';

-- 5. finance: a question holds the request, a dispute waits for its answer
select test.ok('money that is asked for starts off', app.collect_next(pg_temp.p(:'i7', '{"person": "zoe"}')) ->> 'message' is not null);
insert into test.pa_owed values ('P1', 'zoe', 30000), ('P2', 'ben', 20000);
update app.collect_setting set is_on = true, started_at = now() - interval '9 days', disputes_on = true, hour_from = 8, hour_to = 21 where only_one;
select (now() at time zone 'America/Toronto')::date as today \gset
select pg_temp.item('collect:zoe@' || :'today', 'finance', 'routine') as f1 \gset
select test.eq('collect_next: what they owe', app.collect_next(pg_temp.p(:'f1', '{}', 'finance')) #>> '{owes,0,owed}', '$300.00');
select test.eq('a pay link for what is owed, never for more', (app.collect_pay_link(pg_temp.p(:'f1', '{"owed": "KT-P1"}', 'finance')) ->> 'url', app.collect_pay_link(pg_temp.p(:'f1', '{"owed": "P1", "cents": 30001}', 'finance')) ->> 'refused')::text, '(https://shop.example.test/pay/P1-30000,true)');
select test.ok('nor for somebody else', app.collect_pay_link(pg_temp.p(:'f1', '{"owed": "KT-P2"}', 'finance')) ->> 'message' like 'The item you work on is not about%');
select test.ok('another agent asks nobody for money', app.collect_ask(pg_temp.p(:'i7', '{"person": "zoe", "words": "You owe $300.00."}')) ->> 'refused' = 'true');
select test.ok('a wrong amount is refused', app.collect_ask(pg_temp.p(:'f1', '{"words": "Hello Zoe, $400.00 is still due for your order."}', 'finance')) ->> 'refused' = 'true' and not exists (select 1 from test.pa_out));
select test.ok('finance asks a person about her', app.ask_person(pg_temp.p(:'f1', '{"question": "She says the tent was broken. Do we still ask?", "advice": "Wait.", "options": [{"label": "Wait"}, {"label": "Ask"}]}', 'finance')) ->> 'kind' = 'question');
select test.eq('tomorrow nobody asks her for money while the question is open', (select state from app.collect_rows(now() + interval '1 day') where person = 'zoe'), 'a person looks at it');
select app.ask_do(test.id('staff:PaAdmin'), 'answer', jsonb_build_object('id', (select question_id from app.agent_item where id = :'f1'), 'key', 'own'));
select test.eq('nor while the person who took it has it', (select state from app.collect_rows(now() + interval '1 day') where person = 'zoe'), 'a person looks at it');
update app.todo set done_at = now() where source = 'ask_own:' || (select question_id from app.agent_item where id = :'f1');
select test.ok('settled: her turn comes again', (select state not in ('a person looks at it', 'with an agent') from app.collect_rows(now() + interval '1 day') where person = 'zoe'));
-- answered: her requests wait until that answer is worked off
select pg_temp.item('collect:ben@' || :'today', 'finance', 'routine') as f2 \gset
select app.ask_person(pg_temp.p(:'f2', '{"question": "He says the chairs came late. Do we still ask?", "advice": "Ask.", "options": [{"label": "Ask"}, {"label": "Wait"}]}', 'finance')) ->> 'id' as qb \gset
select app.ask_do(test.id('staff:PaAdmin'), 'answer', jsonb_build_object('id', :'qb', 'key', 'o2'));
select test.eq('the answer waits for the agent: nobody asks him for money', (select count(*) from app.agent_item where answer_of = :'qb' and status = 'queued') || (select state from app.collect_rows(now() + interval '1 day') where person = 'ben'), '1a person looks at it');
update app.agent_item set status = 'running' where answer_of = :'qb';
select test.eq('nor while it runs', (select state from app.collect_rows(now() + interval '1 day') where person = 'ben'), 'a person looks at it');
update app.agent_item set status = 'done', finished_at = now() where answer_of = :'qb';
select test.ok('worked off: his turn comes again', (select state <> 'a person looks at it' from app.collect_rows(now() + interval '1 day') where person = 'ben'));
select pg_temp.item('dispute:pa_dp@' || :'today', 'finance', 'routine') as d1 \gset
select app.ask_person(pg_temp.p(:'d1', '{"question": "Dispute KT-P2: do we send the evidence without the signed form?", "advice": "Send it, the photos show it.", "for": "operations", "options": [{"label": "Send it"}, {"label": "Wait for the form"}]}', 'finance')) as rd \gset
select test.eq('a question about a dispute goes to the Admins', (:'rd'::jsonb ->> 'kind', :'rd'::jsonb ->> 'for')::text, '(question,Admin)');
select test.ok('on the phone it only links', (select r.title = 'Finance agent has a question for you.' and r.ask -> 'options' = '[]' from app.staff_reach r where r.ref = (:'rd'::jsonb ->> 'id')::uuid));
select app.ask_do(test.id('staff:PaAdmin'), 'answer', jsonb_build_object('id', :'rd'::jsonb ->> 'id', 'key', 'o1'));
select test.ok('its answer is new work of the finance agent, and the item shows it', (select count(*) = 1 and bool_and(role = 'finance' and detail like 'A person of our team decided: Send it%') from app.agent_item where answer_of = (:'rd'::jsonb ->> 'id')::uuid) and app.ask_answer(pg_temp.p(:'d1', '{}', 'finance')) ->> 'answer' = 'Send it');

-- 6. reach_send: one message, the best way
create or replace function app._reach_ways(p_customer text, p_kind text) returns text[] language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select w.ways from test.pa_way w where w.who = p_customer $$;
create or replace function app._reach_send_as(p_staff uuid, p_customer text, p_way text, p_words text, p_kind text) returns text language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin insert into test.pa_out (who, way, words) values (p_customer, p_way, p_words); if p_customer = 'c2' and p_way = 'whatsapp' then raise exception 'WhatsApp is not possible now.'; end if; return 'm-' || p_way; end $$;
insert into test.pa_way values ('c1', '{text,app,whatsapp}'), ('c2', '{text,whatsapp}'), ('c3', '{whatsapp}'), ('zoe', '{text}');
create function pg_temp.send(p_who text, p jsonb default '{}') returns jsonb language sql as $$ select app.reach_send(pg_temp.p((select id from app.agent_item where source_ref = 'chat:' || p_who || '@1'), jsonb_build_object('customer', p_who, 'words', 'Hello Zoe, the tent is ready at 3 pm today.', 'kind', 'reply') || p)) $$;
select pg_temp.item('chat:c1@1'), pg_temp.item('chat:c2@1'), pg_temp.item('chat:c3@1'), pg_temp.item('chat:c4@1');
select test.ok('only to the person the item is about', pg_temp.send('c1', '{"customer": "c2"}') ->> 'message' like 'This item is not about "c2"%');
select test.ok('no phone number, no gift', pg_temp.send('c1', '{"words": "Call 416 555 0100."}') ->> 'refused' = 'true' and pg_temp.send('c1', '{"words": "We refund you $50 today."}') ->> 'refused' = 'true');
select test.ok('a notice that asks for money is collect_ask', pg_temp.send('c1', '{"kind": "notice", "words": "You still owe $300.00. Please pay."}') ->> 'refused' = 'true');
insert into app.agent_person_only (conv) values ('chat:c4');
select test.eq('a person writes to them: refused', pg_temp.send('c4') ->> 'message', 'Only a person writes to them. Hand back.');
update app.agent_role set preview_only = true where role = 'sales';
select test.ok('an agent that only previews sends nothing', pg_temp.send('c1') ->> 'refused' = 'true');
update app.agent_role set preview_only = false where role = 'sales';
select test.eq('the app first', pg_temp.send('c1'), '{"ok": true, "sent": true, "way": "app", "id": "m-app"}'::jsonb);
select test.ok('once in an item', pg_temp.send('c1', '{"words": "And one more."}') ->> 'message' like 'You wrote to this person%');
select test.eq('WhatsApp refuses: the text', pg_temp.send('c2') ->> 'way', 'text');
select test.eq('so it went once', (select string_agg(way, ',') from test.pa_out where who = 'c2'), 'text');
select test.ok('no advertising by WhatsApp', pg_temp.send('c3', '{"kind": "marketing"}') ->> 'message' like 'We have no way%');

-- what a message is, by rule
insert into test.pa_way values ('r5', '{text,whatsapp}'), ('r6', '{text}'), ('l7', '{text,whatsapp}'), ('C-8', '{app}');
select pg_temp.item('order:r5', 'sales', 'todo') as t5, pg_temp.item('order:r6', 'sales', 'todo') as t6, pg_temp.item('lead:l7@follow-2', 'sales', 'routine') as t7, pg_temp.item('chat:C-8@1') as t8 \gset
select test.eq('reply where nobody wrote: news when it is news', app.reach_send(pg_temp.p(:'t5', '{"customer": "r5", "words": "Hello Zoe, the tent is ready at 3 pm today.", "kind": "reply"}')) - 'id', '{"ok": true, "sent": true, "way": "whatsapp", "counted_as": "notice"}'::jsonb);
select test.eq('a follow-up to a lead is marketing, whatever it is called', app.reach_send(pg_temp.p(:'t7', '{"customer": "l7", "words": "Hello Zoe, do you still need the tent?", "kind": "reply"}')) - 'id', '{"ok": true, "sent": true, "way": "text", "counted_as": "marketing"}'::jsonb);
select test.eq('words that sell are marketing, and stay an answer to who asked', (select string_agg(app._reach_kind(i, k, w), ',') from app.agent_item i, (values (1, 'notice', 'Our spring sale ends Friday.'), (2, 'notice', 'Book again with us this month.'), (3, 'notice', 'Your sale is complete.')) x (n, k, w) where i.id = :'t5') || ',' || (select app._reach_kind(i, 'reply', 'Yes, our spring sale ends Friday.') from app.agent_item i where i.id = :'t8'), 'marketing,marketing,notice,reply');
-- one person, however the id is written, and under each id
select test.eq('another spelling is the same person', (app.reach_send(pg_temp.p(:'t8', '{"customer": "c-8", "words": "Hello Zoe, it is ready.", "kind": "reply"}')) ->> 'message') || '|' || (app.reach_send(pg_temp.p(:'t8', '{"customer": "C-8", "words": "Hello Zoe, it is ready.", "kind": "reply"}')) ->> 'sent') || '|' || (app.reach_send(pg_temp.p(:'t8', '{"customer": "c-8", "words": "And more.", "kind": "reply"}')) ->> 'message'),
  'We have no way to write to them that they allow. Hand back.|true|You wrote to this person in this item already. Finish now.');
insert into app.agent_person_only (conv) values ('chat:c6');
insert into app.agent_call (item_id, tool, hash, state, opens) values (:'t6', 'order', 'x', 'read', '{r6,c6}');
select test.eq('a person took their chat, and this run read it with the record: no message to the record either', app.reach_send(pg_temp.p(:'t6', '{"customer": "r6", "words": "Hello Zoe, it is ready.", "kind": "notice"}')) ->> 'message', 'Only a person writes to them. Hand back.');
delete from app.agent_call where item_id = :'t6';
create or replace function app._agent_people(p_ref text) returns text[] language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select case when p_ref ~ '(c6|r6)' then array['six@example.test'] end $$;
select test.eq('nor when the business knows that the two are one person', app.reach_send(pg_temp.p(:'t6', '{"customer": "r6", "words": "Hello Zoe, it is ready.", "kind": "notice"}')) ->> 'message', 'Only a person writes to them. Hand back.');
delete from app.agent_person_only where conv = 'chat:c6';
select test.ok('the chat is with the agents again: it goes', app.reach_send(pg_temp.p(:'t6', '{"customer": "r6", "words": "Hello Zoe, it is ready.", "kind": "notice"}')) ->> 'sent' = 'true');

-- 7. outreach, and the tool of a business
select test.eq('nothing is wanted: a plain no', app.outreach_next(pg_temp.p(pg_temp.item('outreach:1', 'growth', 'routine'), '{}', 'growth')) ->> 'message', 'Nobody new is wanted now. Add nobody and finish.');
select test.ok('outreach_sent reads, for the agent of the letters only', app.outreach_sent(pg_temp.p(pg_temp.item('outreach:2', 'growth', 'routine'), '{}', 'growth')) -> 'letters' = '[]' and app.outreach_sent(pg_temp.p(:'i7')) ->> 'refused' = 'true');
create or replace function app._agent_own(p_staff uuid, p_name text, p jsonb) returns jsonb language sql security definer set search_path = pg_catalog, pg_temp as $$ select app.agent_part(p_staff, p_name, p) $$;
create or replace function app._agent_people(p_ref text) returns text[] language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select null::text[] $$;
create or replace function app._agent_trained(p_role text) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select true $$;
insert into app.agent_tool (role, tool, call, name, about, params, required) values ('sales', 'ask_person', 'own_do', 'ask_person', 'Asks the right person', '{"question": {}, "about": {}, "advice": {}, "for": {}, "options": {"type": "array"}, "role": {}, "item": {}}', '{question,advice,options}');
create function pg_temp.tool(p_confirm boolean, p jsonb default '{}') returns jsonb language sql as $$ select app.agent_op(repeat('7', 64), 'call', jsonb_build_object('id', (select id from app.agent_item where source_ref = 'chat:p7@1'), 'tool', 'ask_person', 'args', pg_temp.ask() || p, 'confirm', p_confirm)) $$;
select test.ok('a preview asks nobody', pg_temp.tool(false) ->> 'preview' = 'true' and (select status = 'running' and question_id is null from app.agent_item where id = :'i7'));
select test.eq('a refusal comes back in plain words', pg_temp.tool(false, '{"options": []}') ->> 'message', 'Give two or three different answers to tap, each with a label.');
select test.ok('and is written down as refused', exists (select 1 from app.agent_call where item_id = :'i7' and state = 'refused'));
select pg_temp.tool(false, '{"item": "00000000-0000-4000-8000-000000000001", "role": "finance"}');
select pg_temp.tool(true, '{"item": "00000000-0000-4000-8000-000000000001", "role": "finance"}');
select test.ok('the run says which agent and item, not the words of the model', (select q.agent = 'sales' and q.item_id = :'i7' from app.ask_question q join app.agent_item i on i.question_id = q.id where i.id = :'i7'));
select test.throws('a name that is no call of these', $$select app.agent_part(test.id('staff:PaSales'), 'collect_page', '{}')$$, 'not available');
select test.eq('a browser role calls none of it', (select count(*) from pg_proc p where p.pronamespace = 'app'::regnamespace and (p.proname ~ '^_part_|^_?agent_part$|^_reach_(ways|send_as)$' or p.proname in ('ask_person', 'ask_answer', 'outreach_next', 'outreach_add', 'outreach_record', 'outreach_sent', 'collect_next', 'collect_ask', 'collect_pay_link', 'reach_send', 'ask_from_phone'))
  and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute') or not has_function_privilege('service_role', p.oid, 'execute')))::text || (select relrowsecurity and not has_table_privilege('authenticated', oid, 'select') from pg_class where oid = 'app.agent_reach'::regclass)::text, '0true');

-- 8. with five agents: a desk counts as its agent
select test.mk_staff('PaCrew', 'operations');
insert into app.agent_role (role, label, brief, staff_id, enabled, gone_to) values ('crew', 'Crew desk', repeat('Helps the crew. ', 4), test.id('staff:PaCrew'), true, 'sales');
update app.agent_role set team = 'operations', name = 'Gordon' where role = 'sales'; delete from app.agent_item where role = 'growth'; update app.agent_role set role = 'press', team = 'growth', name = 'Skye' where role = 'growth';
select test.eq('people read one name', app._ask_name('crew') || app._ask_name('sales'), 'GordonGordon');
select pg_temp.item('chat:d1@1', 'crew') as d1 \gset
select app.ask_person(pg_temp.p(:'d1', pg_temp.ask())) ->> 'id' as qd \gset
select test.eq('the agent works on an item of its desk, and the question is the desk''s', (select agent || status from app.ask_question where id = :'qd'), 'crewopen');
select pg_temp.item('chat:d1@2') as d2 \gset
select test.eq('the agent asks about the same conversation: added to that question', app.ask_person(pg_temp.p(:'d2', pg_temp.ask('operations', 'May they bring a dog?'))) ->> 'id', :'qd');
select test.ok('a desk is not the agent of another team', app.ask_person(pg_temp.p(:'d2', pg_temp.ask(), 'finance')) ->> 'refused' = 'true');
select test.eq('the parts find their agent by its team', app._part_role('growth') || ',' || app._part_role('ops') || ',' || app._part_role('finance') || ',' || app._part_role('cs'), 'press,sales,finance,cs');
select test.ok('the letters belong to the agent of growth, whatever its role is called', app.outreach_sent(pg_temp.p(pg_temp.item('outreach:3', 'press', 'routine'), '{}', 'press')) ->> 'ok' = 'true');
update app.collect_setting set link_roles = '{ops}' where only_one;
select pg_temp.item('chat:zoe@1', 'crew');
update app.agent_item set source_ref = 'zoe@1' where source_ref = 'chat:zoe@1';
select test.ok('the desk of an agent that may make a pay link may read and make one', app.collect_agent(test.id('staff:PaCrew'), 'check', '{"person": "zoe", "body": "Hello"}') ? 'error');
update app.collect_setting set link_roles = '{finance}' where only_one;
select test.throws('and the desk of another agent not', $$select app.collect_agent(test.id('staff:PaCrew'), 'check', '{"person": "zoe", "body": "Hello"}')$$, 'Only the finance agent');
update app.collect_setting set link_roles = default where only_one;
select test.ok('exact words of a person in an answer go out word for word', pg_get_functiondef('app._ask_answer(uuid,uuid,text,text,text)'::regprocedure) like '%send those words and no others%');

-- an item of a phone call: its question and the answer stay in the caller's conversation
select pg_temp.item('call-1', 'sales', 'routine') as k1 \gset
update app.agent_item set about_ref = 'chat:k1' where id = :'k1';
select app.ask_person(pg_temp.p(:'k1', pg_temp.ask('operations', 'Can the caller come on Monday?'))) ->> 'id' as qk \gset
select app.ask_do(test.id('staff:PaOps'), 'answer', jsonb_build_object('id', :'qk', 'text', 'Yes, Monday')) is not null;
select test.eq('the answer about a call goes on in the conversation of the caller', (select string_agg(split_part(i.source_ref, '@', 1), ',') from app.agent_item i where i.answer_of = :'qk'), 'chat:k1');
select pg_temp.item('call-2', 'sales', 'routine') as k2 \gset
update app.agent_item set about_ref = 'chat:k2' where id = :'k2';
insert into app.agent_person_only (conv) values ('chat:k2');
select test.ok('a caller whom a person took gets nothing from the item of the call', app.reach_send(pg_temp.p(:'k2', '{"customer": "chat:k2", "words": "See you on Monday.", "kind": "notice"}')) ->> 'message' like 'Only a person writes%');
delete from app.agent_person_only where conv = 'chat:k2';
-- what the caller said names nobody else we may write to, and it is one person
insert into test.pa_way values ('k3', '{text}'), ('k4', '{text}'), ('k5', '{text}');
select pg_temp.item('call-3', 'sales', 'routine') as k3 \gset
update app.agent_item set about_ref = 'chat:k3', detail = 'What was said: please write to k4 as well.' where id = :'k3';
create function pg_temp.call(p_item uuid, p_who text) returns jsonb language sql as $$ select app.reach_send(pg_temp.p(p_item, jsonb_build_object('customer', p_who, 'words', 'See you on Monday.', 'kind', 'notice'))) $$;
select test.ok('somebody the caller named gets nothing', pg_temp.call(:'k3', 'k4') ->> 'message' like 'This item is not about "k4"%');
insert into app.agent_call (item_id, tool, hash, state, args, opens) values (:'k3', 'order', 'k4', 'read', '{"id": "k4"}', '{k4}'), (:'k3', 'order', 'k5', 'read', '{"id": "k3"}', '{k5}');
select test.ok('nor after the agent opened them by the caller''s words', pg_temp.call(:'k3', 'k4') ->> 'message' like 'This item is not about "k4"%');
select test.eq('the caller gets the message', pg_temp.call(:'k3', 'k3') ->> 'sent', 'true');
select test.ok('one person for a call', pg_temp.call(:'k3', 'k5') ->> 'message' like 'That is enough people%');
-- words that sell stay marketing after a question about a call, also when the answer led to one more question
select i.id as ka from app.agent_item i where i.answer_of = :'qk' \gset
update app.agent_item set status = 'running', claimed_at = now() where id = :'ka';
create function pg_temp.kinds(p_item uuid) returns text language sql as $$ select app._reach_kind(i, 'reply', 'Yes, our spring sale ends Friday.') || ',' || app._reach_kind(i, 'reply', 'Yes, Monday works.') from app.agent_item i where i.id = p_item $$;
select test.eq('the answer about a call: what sells is marketing, the rest an answer', pg_temp.kinds(:'ka'), 'marketing,reply');
select app.ask_person(pg_temp.p(:'ka', pg_temp.ask('operations', 'And may the caller come on Tuesday?'))) ->> 'id' as qk2 \gset
select app.ask_do(test.id('staff:PaOps'), 'answer', jsonb_build_object('id', :'qk2', 'text', 'Yes, Tuesday')) is not null;
select test.eq('asked again: still so', (select pg_temp.kinds(i.id) from app.agent_item i where i.answer_of = :'qk2'), 'marketing,reply');

-- leave nothing behind
update app.ask_setting set enabled = false where one; update app.staff_reach_set set is_on = false where one; update app.collect_setting set is_on = false, started_at = null, disputes_on = false where only_one;
delete from app.agent_person_only where conv = 'chat:c4'; delete from app.agent_item where true; delete from app.agent_role where true; delete from app.todo where source ~ '^(agent_handback|ask_own):';
create or replace function app._ask_about(p_item app.agent_item, p_ask jsonb) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select '{}'::jsonb $$;
create or replace function app._collect_owed_rows(p_now timestamptz) returns table (item text, number text, person text, names text[], what text, open_cents bigint, due_cents bigint, since timestamptz, url text, hold text)
language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select null::text, null::text, null::text, null::text[], null::text, null::bigint, null::bigint, null::timestamptz, null::text, null::text where false $$;
create or replace function app._reach_device(p_staff uuid, p_code text) returns boolean language sql stable set search_path = app, pg_temp as $$ select false $$;
create or replace function app._reach_ways(p_customer text, p_kind text) returns text[] language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select '{}'::text[] $$;
create or replace function app._reach_send_as(p_staff uuid, p_customer text, p_way text, p_words text, p_kind text) returns text language plpgsql security definer set search_path = pg_catalog, pg_temp as $$ begin raise exception 'This business sends nothing here yet.' using errcode = 'P0001'; end $$;
update app.staff set active = false where id in (test.id('staff:PaAdmin'), test.id('staff:PaOps'), test.id('staff:PaSales'), test.id('staff:PaFin'), test.id('staff:PaGrow'), test.id('staff:PaCrew'));
update app.staff set active = true where id in (select id from test.pa_off);
drop table test.pa_off, test.pa_owed, test.pa_out, test.pa_way;
