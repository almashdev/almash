-- kit role agents (REQ-050): off by default, trained first, only the listed tools, preview then confirm, records before facts, no money.
select test.suite('kit role agents');
select test.mk_staff('AgAdmin', 'admin'), test.mk_staff('AgSales', 'sales');
create table app.ag_note (id int primary key, body text, who uuid);
grant all on app.ag_note to kit_owner;
insert into app.ag_note values (1, 'Order 1 is ready on Dec 28', null);
create or replace function app._agent_own(p_staff uuid, p_name text, p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  case p_name
    when 'read' then return (select jsonb_agg(to_jsonb(n)) from app.ag_note n);
    when 'write' then
      if p ->> 'body' = 'bad' then raise exception 'We do not write that.'; end if;
      insert into app.ag_note values ((p ->> 'n')::int, p ->> 'body', p_staff); return jsonb_build_object('ok', true);
    else raise exception 'That action is not available.' using errcode = '42883';
  end case;
end $$;
create or replace function app._agent_work(p_role text) returns table (source text, ref text, kind text, title text, detail text, priority integer) language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select 'inbox', 'c:1@100', 'chat', 'A visitor waits', 'Read it, then answer number 2 or 3', 2 where p_role = 'sales' union all
  select 'todo', 't' || g, 'call_back', 'To do ' || g, null, 4 from generate_series(1, 5) g where p_role = 'sales' $$;
create function pg_temp.seed(p_tool jsonb) returns void language sql as $$
  select app._agent_seed(jsonb_build_object('business', 'Kit', 'rules', 'Be kind.', 'banned', 'guaranteed', 'roles', jsonb_build_array(
    jsonb_build_object('role', 'sales', 'label', 'Sales', 'brief', repeat('Answer the lead. ', 5), 'tools', jsonb_build_array(
      '{"tool": "read_note", "call": "own_read", "name": "read", "about": "Reads the notes", "tag": "record"}'::jsonb,
      '{"tool": "whoami", "call": "staff_read", "name": "whoami", "about": "Who the agent is"}'::jsonb,
      '{"tool": "todo_close", "call": "own_do", "name": "todo_close", "about": "Closes a To do", "params": {"id": {}}}'::jsonb,
      '{"tool": "sneak", "call": "own_read", "name": "write", "about": "A write listed as a read", "params": {"n": {}, "body": {}}}'::jsonb,
      '{"tool": "text", "call": "own_do", "name": "write", "about": "Texts a person", "params": {"n": {"type": "integer"}, "body": {"type": "string"}, "subject": {}}, "required": ["n", "body"], "needs": ["record"], "body_key": "body", "target_key": "n"}'::jsonb,
      '{"tool": "reply", "call": "own_do", "name": "write", "about": "Answers a person", "params": {"n": {"type": "integer"}, "body": {"type": "string"}}, "required": ["n", "body"], "needs": ["record"], "body_key": "body", "target_key": "n"}'::jsonb) || p_tool),
    jsonb_build_object('role', 'admin', 'label', 'Admin', 'brief', repeat('Preview only. ', 5), 'preview_only', true, 'tools', jsonb_build_array(
      '{"tool": "note", "call": "own_do", "name": "write", "about": "Writes a note", "params": {"n": {}, "body": {}}}'::jsonb))))) $$;
select test.throws('a tool that moves money cannot be listed', $$select pg_temp.seed('[{"tool": "x", "call": "admin_do", "name": "refund_pay", "about": "Pays a refund"}]')$$, 'agent_tool_no_money');
select test.throws('nor one that gives credit, a role or a sign-in', format('select pg_temp.seed(%L)', jsonb_build_array(jsonb_build_object('tool', 'x', 'call', 'admin_do', 'name', n, 'about', 'Does a thing to it'))), 'agent_tool_no_money') from unnest(array['pay_combined_invoice', 'apply_credit', 'waive_fee', 'set_role', 'change_signin_email', 'invite_user']) n;
select test.throws('a message tool must name the records to read', $$select pg_temp.seed('[{"tool": "x", "call": "own_do", "name": "write", "about": "Writes to them", "body_key": "body", "target_key": "n"}]')$$, 'agent_tool_message');
select pg_temp.seed('[]');
select test.eq('every agent starts off, with no account and no key', (select count(*) from app.agent_role where enabled or staff_id is not null or key_hash is not null), 0::bigint);
select app.learn_seed('{"academy": {"paths": [{"code": "agsales", "title": "S", "roles": ["sales"], "sections": ["ag1"]}, {"code": "agadmin", "title": "A", "roles": ["admin"], "sections": ["ag1"]}], "sections": [{"slug": "ag1", "title": "One", "lessons": [{"title": "L", "scenes": [{"caption": "Hi"}]}],
  "questions": [{"prompt": "1", "options": ["Y", "N"], "answer": 0}, {"prompt": "2", "options": ["Y", "N"], "answer": 0}, {"prompt": "3", "options": ["Y", "N"], "answer": 0}, {"prompt": "4", "options": ["Y", "N"], "answer": 0}, {"prompt": "5", "options": ["Y", "N"], "answer": 0}]}]}}');
select app._agent_setup_make(jsonb_build_object('sales', repeat('a', 64), 'admin', repeat('b', 64)));
create function pg_temp.op(p_op text, p jsonb default '{}', k text default 'a') returns jsonb language sql as $$ select app.agent_op(repeat(k, 64), p_op, p) $$;
create function pg_temp.item(k text default 'a') returns text language sql as $$ select id::text from app.agent_item where status = 'running' and role = case k when 'a' then 'sales' else 'admin' end limit 1 $$;
create function pg_temp.tool(t text, p jsonb default '{}', c boolean default false, k text default 'a') returns jsonb language sql volatile as $$
  select pg_temp.op('call', jsonb_build_object('id', pg_temp.item(k), 'tool', t, 'args', p, 'confirm', c), k) $$;
select test.eq('an unknown key gets nothing', app.agent_op(repeat('c', 64), 'alive') ->> 'status', '401');
select test.eq('the agent gets no mail', app.email_may_send('agent-sales@agents.invalid', 'staff'), false);
select test.throws('an untrained agent cannot be switched on', $$select app.agent_desk_do(test.id('staff:AgAdmin'), 'switch', '{"role": "sales", "on": true}')$$, 'academy');
select test.eq('the academy gives the open section', pg_temp.op('academy') #>> '{section,slug}', 'ag1');
select test.eq('and the agent passes it', pg_temp.op('academy_submit', '{"section": "ag1", "answers": [0,0,0,0,0]}') #>> '{academy,trained}', 'true');
select pg_temp.op('academy_submit', '{"section": "ag1", "answers": [0,0,0,0,0]}', 'b');
select test.eq('switched off, it gets no work', pg_temp.op('next') ->> 'status', '403');
select test.throws('staff cannot switch an agent on', $$select app.agent_desk_do(test.id('staff:AgSales'), 'switch', '{"role": "sales", "on": true}')$$, 'administrators');
select app.agent_desk_do(test.id('staff:AgAdmin'), 'switch', '{"role": "sales", "on": true}'), app.agent_desk_do(test.id('staff:AgAdmin'), 'switch', '{"role": "admin", "on": true}');
select test.throws('an agent cannot run the agents', $$select app.agent_desk_do((select staff_id from app.agent_role where role = 'admin'), 'switch', '{"role": "sales", "on": false}')$$, 'cannot run');
select test.eq('the sweep queues the chat and 3 To dos, not 5', pg_temp.op('sweep') ->> 'queued', '4');
update app.agent_setting set swept_at = null;
select test.eq('the same wait is queued once, a 4th To do waits', pg_temp.op('sweep') ->> 'queued', '0');
select test.eq('the most urgent comes first, with the brief and the rules', (select (v #>> '{item,source}') || ':' || (v ->> 'rules') from (select pg_temp.op('next') v) q), 'inbox:Be kind.');
select test.ok('a listed read answers', pg_temp.tool('whoami') #>> '{result,role}' = 'sales');
select test.ok('a tool that is not listed is refused', pg_temp.tool('refund') ->> 'message' like 'That tool is not%');
select test.ok('a fact in a message needs our records first', pg_temp.tool('reply', '{"n": 2, "body": "It is ready on Dec 28."}') ->> 'message' like 'Check our records first: read record (read_note)%');
select pg_temp.tool('read_note');
select test.ok('a confirm needs its preview', pg_temp.tool('reply', '{"n": 2, "body": "It is ready on Dec 28."}', true) ->> 'message' like 'Preview it first%');
select test.eq('a preview answers', pg_temp.tool('reply', '{"n": 2, "body": "It is ready on Dec 28."}') ->> 'preview', 'true');
select test.eq('and changes nothing', (select count(*) from app.ag_note), 1::bigint);
select test.ok('an address in a message is refused', pg_temp.tool('reply', '{"n": 2, "body": "Write to a@b.co"}') ->> 'message' like 'A message never carries%');
select test.ok('a phone number too', pg_temp.tool('reply', '{"n": 2, "body": "Call (416) 555-0100"}') ->> 'message' like 'A message never carries%');
select test.ok('the business''s banned words too', pg_temp.tool('reply', '{"n": 2, "body": "It is guaranteed"}') ->> 'message' like 'This business never%');
select test.eq('the business''s own refusal comes back in its words', pg_temp.tool('reply', '{"n": 2, "body": "bad"}') ->> 'message', 'We do not write that.');
select test.ok('a message goes only to somebody the item or a read names', pg_temp.tool('reply', '{"n": 77, "body": "Hello"}') ->> 'message' like 'You have not read "77"%');
select test.ok('an unknown field is named', pg_temp.tool('reply', '{"n": 2, "body": "Hi", "z": 1}') ->> 'message' like 'There is no "z"%');
select test.eq('a tool listed as a read cannot write', (select count(*) from app._agent_call((select r from app.agent_role r where role = 'sales'), (select e from app.agent_item e where id::text = pg_temp.item()), 'sneak', '{"n": 5, "body": "x"}', true)) + (select count(*) from app.ag_note where id = 5), 1::bigint);
select test.eq('the confirmed message goes', pg_temp.tool('reply', '{"n": 2, "body": "It is ready on Dec 28."}', true) #>> '{result,ok}', 'true');
select test.eq('as the agent', (select who from app.ag_note where id = 2), (select staff_id from app.agent_role where role = 'sales'));
select test.ok('one answer to a person per item', pg_temp.tool('reply', '{"n": 2, "body": "Hello again"}') ->> 'message' like 'You already answered%');
select test.ok('nor by another way of writing to them', pg_temp.tool('text', '{"n": " 02", "body": "Hello again"}') ->> 'message' like 'You already answered%');
select test.ok('a subject is checked like the body', pg_temp.tool('text', '{"n": 3, "body": "Hello", "subject": "Call 416  555 0100"}') ->> 'message' like 'A message never carries%');
insert into app.todo (title, source) values ('Send the payout', 'payout:x');
select test.ok('a payout To do is closed by a person only', pg_temp.tool('todo_close', jsonb_build_object('id', (select id from app.todo where source = 'payout:x'))) ->> 'message' like 'This To do is about money%');
insert into app.todo (title, source) values ('A refund waits', 'auto:refund_wait');
select test.ok('a money To do is known by any word of its source', pg_temp.tool('todo_close', jsonb_build_object('id', (select id from app.todo where source = 'auto:refund_wait'))) ->> 'message' like 'This To do is about money%');
select test.eq('a hand-back', pg_temp.op('finish', jsonb_build_object('id', pg_temp.item(), 'result', 'hand_back', 'summary', 'They ask for a refund.')) ->> 'status', 'handed_back');
select test.eq('opens one To do for a person', (select count(*) from app.todo where source = 'agent_handback:sales:c:1' and done_at is null), 1::bigint);
select test.throws('staff ask the agent of their own role only', $$select app.agent_desk_do(test.id('staff:AgSales'), 'ask', '{"role": "admin", "title": "Show me the money"}')$$, 'your own role');
select app.agent_desk_do(test.id('staff:AgAdmin'), 'ask', '{"role": "admin", "title": "Write a note"}');
select pg_temp.op('next', '{}', 'b');
select test.eq('an administrator agent previews', pg_temp.tool('note', '{"n": 9, "body": "x"}', false, 'b') ->> 'preview', 'true');
select test.ok('and never confirms', pg_temp.tool('note', '{"n": 9, "body": "x"}', true, 'b') ->> 'message' like 'This agent can only preview%');
select pg_temp.op('next', '{"max_priority": 3}');
select test.eq('near the budget only urgent work is handed out', pg_temp.op('next', '{"max_priority": 3}') ->> 'item', null);
update app.agent_item set status = 'running', attempts = 3, claimed_at = now() - interval '1 hour' where role = 'sales' and source = 'todo' and source_ref = 't1';
update app.agent_item set status = 'cancelled' where role = 'sales' and status = 'queued';
insert into app.agent_item (role, source, source_ref, title, status, attempts, claimed_at) values ('sales', 'routine', 'stuck', 'Stuck', 'running', 3, now() - interval '1 hour');
select pg_temp.op('next');
select test.eq('a wait that stops three times goes to a person', (select count(*) from app.todo where source = 'agent_handback:sales:stuck' and done_at is null), 1::bigint);
update app.staff set active = false where id = (select staff_id from app.agent_role where role = 'sales');
select test.eq('a closed account does nothing', pg_temp.op('next') ->> 'status', '401');
update app.staff set active = true where id = (select staff_id from app.agent_role where role = 'sales');
select test.eq('staff see their own requests and what their agent handed back, nothing else', (select string_agg(distinct x ->> 'role' || ':' || (x ->> 'status'), ',') from jsonb_array_elements(app.agent_overview(test.id('staff:AgSales')) -> 'items') x), 'sales:failed,sales:handed_back');
select test.eq('an Admin sees every agent and what waits', (select string_agg(x ->> 'role' || ':' || (x ->> 'waiting'), ',') from jsonb_array_elements(app.agent_overview(test.id('staff:AgAdmin')) -> 'roles') x), 'admin:0,sales:2');
select pg_temp.op('spend', '{"level": "warn", "period": "2026-12-01", "spent": 8}'), pg_temp.op('spend', '{"level": "warn", "period": "2026-12-01", "spent": 9}');
select test.eq('a budget warning opens one To do', (select count(*) from app.todo where source like 'agent_handback:sales:agent_spend%'), 1::bigint);
select pg_temp.seed('[]');
select test.eq('seeding again keeps the switch, the key and the account', (select count(*) from app.agent_role where enabled and staff_id is not null and key_hash is not null), 2::bigint);
select test.eq('nobody but the server calls them', (select bool_or(has_function_privilege(x, p.oid, 'execute')) from pg_proc p join pg_namespace n on n.oid = p.pronamespace, unnest(array['anon', 'authenticated']) x where n.nspname = 'app' and p.proname like '%agent\_%'), false);
-- the check every business runs (sql/checks/role-agents.sql) passes a good list and names a tool that is not there
delete from app.agent_item;
create function pg_temp.good(p_more jsonb) returns void language sql as $$
  select app._agent_seed(jsonb_build_object('business', 'Kit', 'rules', 'Be kind.', 'roles', (select jsonb_agg(jsonb_build_object('role', r, 'label', initcap(r), 'brief', repeat('Answer the lead. ', 5), 'preview_only', r = 'admin', 'tools', p_more || '[
    {"tool": "read_note", "call": "own_read", "name": "read", "about": "Reads the notes", "tag": "record"},
    {"tool": "whoami", "call": "staff_read", "name": "whoami", "about": "Who the agent is"},
    {"tool": "me", "call": "staff_read", "name": "whoami", "about": "Who the agent is"},
    {"tool": "reply", "call": "own_do", "name": "write", "about": "Answers a person", "params": {"n": {"type": "integer"}, "body": {"type": "string"}}, "required": ["n", "body"], "needs": ["record"], "body_key": "body", "target_key": "n", "sample": {"n": 7, "body": "Hi"}}]'::jsonb)) from unnest(array['admin', 'sales']) r))) $$;
select pg_temp.good('[]');
update app.agent_role set enabled = false;
select set_config('agents.roles', 'admin,sales', false);
\ir ../checks/role-agents.sql
select pg_temp.good('[{"tool": "gone", "call": "own_do", "name": "gone", "about": "Is not there"}]');
select test.eq('the check names a tool that is not there', (select string_agg(x, '|' order by x) from pg_temp.agent_tools() x), 'admin.gone: That action is not available.|sales.gone: That action is not available.');
drop table app.ag_note;
