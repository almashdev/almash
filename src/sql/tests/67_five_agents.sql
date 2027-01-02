-- kit five agents (REQ-162): a role whose agent goes is a desk of another agent. One key and one switch for each of the five, and every
-- desk keeps its account, its tools, its limits and its past.
select test.suite('kit five agents');
select test.mk_staff('FvAdmin', 'admin'), test.mk_staff('FvOps', 'ops'), test.mk_staff('FvCrew', 'crew'), test.mk_staff('FvSupport', 'support'), test.mk_staff('FvFinance', 'finance');
delete from app.agent_item; delete from app.agent_role; delete from app.agent_person_only;
update app.todo set done_at = now() where done_at is null;
create table app.fv_wait (role text, source text, ref text, kind text, priority int);
create table app.fv_sent (n text, body text, who text);
grant all on app.fv_wait, app.fv_sent to kit_owner;
create or replace function app._agent_work(p_role text) returns table (source text, ref text, kind text, title text, detail text, priority integer) language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select w.source, w.ref, w.kind, 'Somebody waits', 'Look at it', w.priority from app.fv_wait w where w.role = p_role $$;
create or replace function app._agent_people(p_ref text) returns text[] language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select null::text[] $$;
create or replace function app._agent_own(p_staff uuid, p_name text, p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_role text := (select role from app.staff where id = p_staff);
begin
  if p_name = 'read' then return jsonb_build_object('number', p -> 'n', 'as', v_role); end if;
  if p_name = 'books' and v_role <> 'finance' then raise exception 'This is for finance only.'; end if;
  if p_name = 'books' then return jsonb_build_object('as', v_role); end if;
  insert into app.fv_sent values (p ->> 'n', p ->> 'body', v_role);
  delete from app.fv_wait where ref like 'chat:' || (p ->> 'n') || '@%';
  return jsonb_build_object('ok', true, 'as', v_role);
end $$;
-- an earlier test makes every agent trained: here the real rule
create or replace function app._agent_trained(p_role text) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select coalesce((app._agent_ready(p_role) ->> 'trained')::boolean, false) $$;
create function pg_temp.fseed(p_roles text[] default array['support', 'leads', 'ops', 'crew', 'admin', 'finance', 'growth'], p_admin jsonb default '[]') returns void language sql as $$
  select app._agent_seed(jsonb_build_object('business', 'Kit', 'rules', 'Be kind.', 'roles', (select jsonb_agg(jsonb_build_object('role', r, 'label', initcap(r), 'brief', repeat('The work of ' || r || '. ', 5), 'preview_only', r = 'admin', 'tools',
    '[{"tool": "read_chat", "call": "own_read", "name": "read", "about": "Reads a conversation", "params": {"n": {}}, "tag": "chat"},
      {"tool": "reply", "call": "own_do", "name": "write", "about": "Answers a person", "params": {"n": {}, "body": {}}, "required": ["n", "body"], "needs": ["chat"], "body_key": "body", "target_key": "n"}]'::jsonb
    || case when r = 'finance' then '[{"tool": "books", "call": "own_read", "name": "books", "about": "Reads the books"}]' else '[]' end::jsonb
    || case when r = 'admin' then p_admin else '[]' end)) from unnest(p_roles) r))) $$;
create function pg_temp.five(p jsonb default '{}') returns void language sql as $$
  select app._agent_five('{"customer_service": {"role": "support"}, "sales": {"role": "leads", "staff_role": "support", "split_from": "support", "split_kinds": ["lead"]}, "operations": {"role": "ops", "desks": ["crew", "admin"]}, "finance": {"role": "finance"}, "growth": {"role": "growth", "staff_role": "support"}}'::jsonb || p) $$;
create function pg_temp.op(k text, p_op text, p jsonb default '{}') returns jsonb language sql as $$ select app.agent_op(md5(k) || md5(k), p_op, p) $$;
create function pg_temp.keys(variadic k text[]) returns jsonb language sql as $$ select app._agent_setup_make((select jsonb_object_agg(x, md5(x) || md5(x)) from unnest(k) x)) $$;
create function pg_temp.study(k text) returns text language plpgsql as $$
declare s text; v jsonb; n text := ''; begin
  loop v := pg_temp.op(k, 'academy'); s := v #>> '{section,slug}'; exit when s is null or length(n) > 200; n := n || ' ' || s;
    perform pg_temp.op(k, 'academy_submit', jsonb_build_object('section', s, 'answers', '[0,0,0,0,0]'::jsonb)); end loop;
  return btrim(n) || ' ' || (v #>> '{academy,trained}'); end $$;
create function pg_temp.sweep() returns text language sql as $$ update app.agent_setting set swept_at = null where true; select pg_temp.op('support', 'sweep') ->> 'queued' $$;
create function pg_temp.tool(k text, p_id text, t text, p jsonb, c boolean default false) returns jsonb language sql as $$ select pg_temp.op(k, 'call', jsonb_build_object('id', p_id, 'tool', t, 'args', p, 'confirm', c)) $$;
create function pg_temp.answer(k text, p_id text, n text) returns text language sql as $$
  select pg_temp.tool(k, p_id, 'read_chat', jsonb_build_object('n', n)); select pg_temp.tool(k, p_id, 'reply', jsonb_build_object('n', n, 'body', 'Hello, we have it.'));
  select coalesce(r #>> '{result,as}', r ->> 'message') from pg_temp.tool(k, p_id, 'reply', jsonb_build_object('n', n, 'body', 'Hello, we have it.'), true) r $$;
create function pg_temp.fin(k text, p_id text, p_result text default 'done') returns text language sql as $$ select coalesce(v ->> 'status', v::text) from pg_temp.op(k, 'finish', jsonb_build_object('id', p_id, 'result', p_result, 'summary', 'Looked at it.')) v $$;
create function pg_temp.who(p_refs text) returns text language sql volatile as $$ select string_agg(source_ref || ':' || role, ' ' order by source_ref) from app.agent_item where source_ref ~ p_refs $$;
create function pg_temp.todo(p_src text) returns text language sql volatile as $$ select string_agg(role, ' ') from app.todo where source = p_src and done_at is null $$;
select app.learn_seed(jsonb_build_object('academy', jsonb_build_object('paths', (select jsonb_agg(jsonb_build_object('code', 'fv' || r, 'title', r, 'roles', jsonb_build_array(r), 'sections', jsonb_build_array('fv' || r))) from unnest(array['support', 'ops', 'crew', 'admin', 'finance']) r),
  'sections', (select jsonb_agg(jsonb_build_object('slug', 'fv' || r, 'title', r, 'lessons', '[{"title": "L", "scenes": [{"caption": "Hi"}]}]'::jsonb, 'questions', (select jsonb_agg(jsonb_build_object('prompt', g::text, 'options', '["Y", "N"]'::jsonb, 'answer', 0)) from generate_series(1, 5) g))) from unnest(array['support', 'ops', 'crew', 'admin', 'finance']) r))));

-- as it was: an agent for every staff role, each with its key, trained and on
select pg_temp.fseed();
select pg_temp.keys('support', 'ops', 'crew', 'admin', 'finance');
select pg_temp.study(k) from unnest(array['support', 'ops', 'crew', 'admin', 'finance']) k;
select app._agent_switch(k, true) from unnest(array['support', 'ops', 'crew', 'admin', 'finance']) k;
insert into app.fv_wait values ('crew', 'inbox', 'chat:c1@1', 'chat', 1), ('crew', 'routine', 'week:2027-01', 'weekly', 4), ('ops', 'inbox', 'chat:o1@1', 'chat', 2), ('admin', 'todo', 'td1', 'call_back', 3);
select test.eq('before: each role has its own work', pg_temp.sweep(), '4');
create temp table was as select pg_temp.op('crew', 'next') as v;
create temp table said as select pg_temp.tool('crew', v #>> '{item,id}', 'read_chat', '{"n": "c1"}') as r from was;

-- 1. five agents, each row once
select test.throws('all five teams are named', $$select app._agent_five('{"sales": {"role": "leads"}}')$$, 'all five teams');
select test.throws('a row is an agent or a desk, once', $$select pg_temp.five('{"finance": {"role": "finance", "desks": ["crew"]}}')$$, 'Named twice');
select test.throws('no row is left out', $$select pg_temp.five('{"operations": {"role": "ops", "desks": ["crew"]}}')$$, 'no agent and no desk: admin');
select test.throws('a new agent takes a staff role that exists', $$select pg_temp.five('{"growth": {"role": "growth", "staff_role": "marketer"}}')$$, 'there before it');
select test.throws('two agents never share a name', $$select pg_temp.five('{"finance": {"role": "finance", "name": "Olivia"}}')$$, 'same name');
select pg_temp.five();
select test.eq('five agents with five names', (select string_agg(team || ':' || role || ':' || name, ' ' order by team) from app.agent_role where gone_to is null), 'customer_service:support:Olivia finance:finance:Victoria growth:growth:Skye operations:ops:Gordon sales:leads:Felix');
select test.eq('the rest are desks of an agent, never of a desk', (select string_agg(d.role || '>' || a.role || coalesce('>' || a.gone_to, ''), ' ' order by d.role) from app.agent_role d join app.agent_role a on a.role = d.gone_to), 'admin>ops crew>ops');
select test.throws('a desk cannot have a team or a desk of its own', $$update app.agent_role set team = 'sales' where role = 'crew'$$, 'agent_role_desk');
select test.eq('no name is shown to customers', (select count(*) from app.agent_role where name_shown), 0::bigint);
select test.eq('the new agents start off', (select string_agg(role || ':' || enabled, ' ' order by role) from app.agent_role where staff_role is not null), 'growth:false leads:false');
select pg_temp.five();
select test.eq('said again, nothing changes', (select count(*) from app.agent_role where enabled), 5::bigint);

-- 12. the old keys until the new ones are made, and 2. the same account and the same answer
select test.eq('the key of a gone role opens its agent', pg_temp.op('crew', 'alive') ->> 'role', 'ops');
select test.eq('an item that was running goes on, same account, same answer', pg_temp.tool('ops', v #>> '{item,id}', 'read_chat', '{"n": "c1"}') -> 'result', (select r -> 'result' from said)) from was;
select test.eq('with the tools of its desk', (select string_agg(t ->> 'name', ' ' order by t ->> 'name') from jsonb_array_elements(pg_temp.op('ops', 'tools', jsonb_build_object('id', v #>> '{item,id}')) -> 'tools') t), 'pass_to read_chat reply') from was;
select test.eq('it answers as the crew''s account', pg_temp.answer('crew', v #>> '{item,id}', 'c1'), 'crew') from was;
select test.eq('and finishes', pg_temp.fin('ops', v #>> '{item,id}'), 'done') from was;
select pg_temp.keys('support', 'ops', 'crew', 'admin', 'finance', 'leads', 'growth');
select test.eq('after the keys are made again the old ones are refused', (select string_agg(k || ':' || coalesce(pg_temp.op(k, 'alive') ->> 'status', 'ok'), ' ') from unnest(array['crew', 'admin', 'ops']) k), 'crew:401 admin:401 ops:ok');
select test.eq('a desk never gets a key of its own', (select count(*) from app.agent_role where gone_to is not null and key_hash is not null), 0::bigint);
select test.eq('and keeps its account', (select string_agg(s.role, ' ' order by s.role) from app.agent_role r join app.staff s on s.id = r.staff_id where r.gone_to is not null), 'admin crew');

-- 3. and 4. every item once, by its desk; what was done does not come again
select test.eq('a new look finds nothing twice', pg_temp.sweep(), '0');
create temp table took as select pg_temp.op('ops', 'next') as v;
select test.eq('the most urgent of all desks first', (select (v ->> 'role') || ' ' || (v ->> 'brief' like 'The work of ops.%') || ' ' || (v #>> '{item,title}') from took), 'ops true Somebody waits');
select pg_temp.answer('ops', v #>> '{item,id}', 'o1'), pg_temp.fin('ops', v #>> '{item,id}') from took;
update took set v = pg_temp.op('ops', 'next');
select test.eq('then the admin desk, with its own brief', (select (v ->> 'role') || ' ' || (v ->> 'brief' like 'The work of admin.%') from took), 'admin true');

-- the admin desk previews; a plain tool may be set free, money and decisions never
select test.eq('the desk only previews', v ->> 'preview_only', 'true') from took;
insert into app.fv_wait values ('admin', 'inbox', 'chat:a1@1', 'chat', 1);
select pg_temp.fin('ops', v #>> '{item,id}') from took;
select pg_temp.sweep();
update took set v = pg_temp.op('ops', 'next');
select test.ok('a preview tool is not confirmed', pg_temp.answer('ops', v #>> '{item,id}', 'a1') like 'This agent can only preview%') from took;
select test.throws('no approval, decision or publish is set free: ' || n, format('select pg_temp.fseed(p_admin => %L)', jsonb_build_array(jsonb_build_object('tool', 'x', 'call', 'own_do', 'name', n, 'about', 'Does a thing to it', 'preview', false))), 'agent_tool_preview')
  from unnest(array['review_set', 'booking_approve', 'catalog_add', 'listing_publish', 'social_decide', 'deal_discount', 'record_accept', 'claim_reject', 'claim_decline', 'papers_verify', 'order_confirm', 'claim_settle', 'hold_release', 'offer_send']) n;
select test.throws('nor what prepares money', $$select pg_temp.fseed(p_admin => '[{"tool": "x", "call": "own_do", "name": "ask", "about": "Does a thing to it", "prepares": true, "preview": false}]')$$, 'agent_tool_preview');
select pg_temp.fseed(p_admin => '[{"tool": "answer", "call": "own_do", "name": "write", "about": "Answers a crew", "params": {"n": {}, "body": {}}, "required": ["n", "body"], "needs": ["chat"], "body_key": "body", "target_key": "n", "preview": false}]');
select pg_temp.tool('ops', v #>> '{item,id}', 'answer', '{"n": "a1", "body": "Noted, thank you."}') from took;
select test.eq('a plain tool set free is completed', pg_temp.tool('ops', v #>> '{item,id}', 'answer', '{"n": "a1", "body": "Noted, thank you."}', true) #>> '{result,as}', 'admin') from took;
select test.ok('the rest of the desk still only previews, and says so', (select string_agg(t ->> 'name', ' ') = 'reply' from jsonb_array_elements(pg_temp.op('ops', 'tools') -> 'tools') t where t ->> 'about' like '%Preview only%'));
select pg_temp.fin('ops', v #>> '{item,id}') from took;

-- 5. a tool of another team stays closed
select pg_temp.op('ops', 'next');
select test.ok('a finance tool is not there inside a desk''s item', pg_temp.tool('ops', (select id::text from app.agent_item where status = 'running' and role = 'crew'), 'books', '{}') ->> 'message' like 'That tool is not%');
select pg_temp.fin('ops', (select id::text from app.agent_item where status = 'running' and role = 'crew'));
select test.eq('another agent cannot touch the item', pg_temp.op('finance', 'finish', jsonb_build_object('id', (select id from app.agent_item where role = 'crew' limit 1), 'result', 'done')) ->> 'status', '404');

-- 6. one switch
select test.throws('a desk has no switch', $$select app.agent_desk_do(test.id('staff:FvAdmin'), 'switch', '{"role": "crew", "on": false}')$$, 'works with its agent');
select app.agent_desk_do(test.id('staff:FvAdmin'), 'switch', '{"role": "ops", "on": false}');
select test.eq('off is off for every desk', (select bool_or(enabled) from app.agent_role where role in ('ops', 'crew', 'admin')), false);
insert into app.fv_wait values ('crew', 'inbox', 'chat:c2@1', 'chat', 1);
select test.eq('and no work starts', pg_temp.sweep() || (pg_temp.op('ops', 'next') ->> 'status'), '0403');
select app.agent_desk_do(test.id('staff:FvAdmin'), 'switch', '{"role": "ops", "on": true}');
select test.eq('no desk is on without its agent', (select count(*) from app.agent_role d join app.agent_role a on a.role = d.gone_to where d.enabled and not a.enabled), 0::bigint);

-- 7. training, desk by desk, with one key
delete from app.academy_attempt where staff_id = (select staff_id from app.agent_role where role = 'crew');
insert into app.fv_wait values ('ops', 'inbox', 'chat:o2@1', 'chat', 2);
select test.eq('an untrained desk gets no work, the others do', pg_temp.sweep() || (pg_temp.op('ops', 'next') ->> 'role'), '1ops');
select test.eq('the page says so', pg_temp.op('ops', 'alive') #>> '{academy,trained}', 'false');
select test.eq('and the card says on, with the desk in training', (select (x #>> '{academy,trained}') || (select string_agg(d ->> 'role', '') from jsonb_array_elements(x -> 'desks') d where not (d #>> '{academy,trained}')::boolean) from jsonb_array_elements(app.agent_overview(test.id('staff:FvAdmin')) -> 'roles') x where x ->> 'role' = 'ops'), 'truecrew');
delete from app.academy_attempt where staff_id = (select staff_id from app.agent_role where role = 'admin');
select test.eq('one quiz it cannot pass holds up no other desk', concat_ws(' ', pg_temp.op('ops', 'academy') #>> '{section,slug}', pg_temp.op('ops', 'academy', '{"skip": ["fvadmin"]}') #>> '{section,slug}', pg_temp.op('ops', 'academy_submit', '{"section": "fvcrew", "answers": [0,0,0,0,0]}') #>> '{result,passed}'), 'fvadmin fvcrew true');
select test.eq('with every open one skipped there is nothing to study, and it is not trained', pg_temp.op('ops', 'academy', '{"skip": ["fvadmin"]}') - 'ok' #- '{academy,sections}' #- '{academy,passed}', '{"section": null, "academy": {"trained": false}}');
select test.eq('the desk that passed is trained, the other is not', (select string_agg(r || ':' || app._agent_trained(r), ' ') from unnest(array['admin', 'crew']) r), 'admin:false crew:true');
select test.eq('the one key trains the desk''s account', pg_temp.study('ops'), 'fvadmin true');
select test.eq('then it works again', pg_temp.sweep(), '1');
select pg_temp.fin('ops', id::text, 'hand_back') from app.agent_item where status = 'running';

-- 9. and 11. a hand-back reaches people
select test.eq('handed back, the To do is for the desk''s staff', (select string_agg(role, ',') from app.todo where source = 'agent_handback:ops:chat:o2' and done_at is null), 'ops');
select pg_temp.op('ops', 'next');
select pg_temp.fin('ops', id::text, 'hand_back') from app.agent_item where status = 'running';
select test.eq('also for a desk', (select string_agg(role, ',') from app.todo where source = 'agent_handback:crew:chat:c2' and done_at is null), 'crew');
select test.eq('the crew sees its desk on the card of its agent', (select string_agg((x ->> 'name') || ':' || (x ->> 'role') || ':' || (x -> 'desks' -> 0 ->> 'role') || ':' || jsonb_array_length(x -> 'desks'), ' ') from jsonb_array_elements(app.agent_overview(test.id('staff:FvCrew')) -> 'roles') x), 'Gordon:ops:crew:1');
select test.eq('and what it handed back', (select string_agg(x ->> 'role', ' ') from jsonb_array_elements(app.agent_overview(test.id('staff:FvCrew')) -> 'items') x), 'crew');
select test.eq('an Admin sees five cards', (select string_agg((x ->> 'name') || ':' || (select string_agg(d ->> 'role', '+' order by n) from jsonb_array_elements(x -> 'desks') with ordinality q(d, n)), ' ') from jsonb_array_elements(app.agent_overview(test.id('staff:FvAdmin')) -> 'roles') x), 'Olivia:support Felix:leads Gordon:ops+admin+crew Victoria:finance Skye:growth');
select test.eq('with the numbers of all desks', (select (x ->> 'done_7d')::int = (select count(*) from app.agent_item where role in ('ops', 'crew', 'admin') and status = 'done') from jsonb_array_elements(app.agent_overview(test.id('staff:FvAdmin')) -> 'roles') x where x ->> 'role' = 'ops'), true);
select app.agent_desk_do(test.id('staff:FvCrew'), 'ask', '{"role": "crew", "title": "Look at my day"}');
select test.throws('a person asks the desk of their own role', $$select app.agent_desk_do(test.id('staff:FvCrew'), 'ask', '{"role": "ops", "title": "Look at my day"}')$$, 'your own role');
select app.agent_desk_do(test.id('staff:FvCrew'), 'answer', jsonb_build_object('id', (select id from app.agent_item where role = 'crew' and status = 'handed_back'), 'note', 'Tell them yes.'));
select test.eq('a person decides, the same desk answers', (select role || priority from app.agent_item where source_ref like 'chat:c2@decided-%'), 'crew1');
select test.ok('a decided item is not passed on', pg_temp.tool('ops', pg_temp.op('ops', 'next') #>> '{item,id}', 'pass_to', '{"to": "finance", "why": "They ask about a bill"}') ->> 'message' like 'A person decided%');
update app.agent_item set status = 'cancelled' where status in ('queued', 'running'); delete from app.fv_wait; update app.todo set done_at = now() where done_at is null;

-- 8. a new agent takes its part only while it is on and trained
insert into app.fv_wait values ('support', 'inbox', 'lead:l1@1', 'lead', 1), ('support', 'inbox', 'chat:s1@1', 'chat', 2);
select test.eq('while the new agent is off, the old one serves it all', pg_temp.sweep() || ' ' || pg_temp.who('^(lead:l1|chat:s1)'), '2 chat:s1@1:support lead:l1@1:support');
select test.eq('it trains as the staff role it works as', pg_temp.study('leads'), 'fvsupport true');
select test.eq('its account has that role', (select s.role || ':' || s.email from app.staff s join app.agent_role r on r.staff_id = s.id where r.role = 'leads'), 'support:agent-leads@agents.invalid');
select app._agent_switch('leads', true);
update app.agent_item set status = 'done', finished_at = now() where source_ref = 'lead:l1@1';
insert into app.fv_wait values ('support', 'inbox', 'lead:l2@1', 'lead', 1), ('support', 'inbox', 'chat:s2@1', 'chat', 2);
select test.eq('on, it takes what is new of its kind, and only that', pg_temp.sweep() || ' ' || pg_temp.who('^(lead:l[12]|chat:s2)'), '2 chat:s2@1:support lead:l1@1:support lead:l2@1:leads');
select pg_temp.op('leads', 'next');
select test.eq('it hands back to the people of that role', pg_temp.fin('leads', id::text, 'hand_back') || ' ' || pg_temp.todo('agent_handback:leads:lead:l2'), 'handed_back support') from app.agent_item where status = 'running' and role = 'leads';
select test.eq('who see it', (select count(*) from jsonb_array_elements(app.agent_overview(test.id('staff:FvSupport')) -> 'items') x where x ->> 'role' = 'leads'), 1::bigint);
update app.agent_item set finished_at = now() - interval '20 minutes' where source_ref = 'lead:l2@1';
select app._agent_handbacks_tick();
select test.eq('the To do stays while they wait on the list of the other one', (select count(*) from app.todo where source = 'agent_handback:leads:lead:l2' and done_at is null), 1::bigint);
delete from app.fv_wait where ref = 'lead:l2@1';
select app._agent_handbacks_tick();
select test.eq('and closes when they do not', (select count(*) from app.todo where source = 'agent_handback:leads:lead:l2' and done_at is null), 0::bigint);
select app._agent_switch('leads', false);
insert into app.fv_wait values ('support', 'inbox', 'lead:l3@1', 'lead', 1);
select test.eq('off again, the old one has it again', pg_temp.sweep() || ' ' || pg_temp.who('^lead:l3'), '1 lead:l3@1:support');
update app.agent_item set status = 'cancelled' where status in ('queued', 'running');

-- passing on: to the team it belongs to, twice at most
delete from app.fv_wait;
insert into app.fv_wait values ('support', 'inbox', 'chat:p1@1', 'chat', 2);
select pg_temp.sweep();
create temp table p as select pg_temp.op('support', 'next') #>> '{item,id}' as id;
select test.eq('the tool names the teams that are on', (select string_agg(x, ' ') from jsonb_array_elements(pg_temp.op('support', 'tools', (select jsonb_build_object('id', id) from p)) -> 'tools') t, jsonb_array_elements_text(t #> '{params,to,enum}') x where t ->> 'name' = 'pass_to'), 'finance operations');
select test.ok('a team that is off takes nothing', pg_temp.tool('support', id, 'pass_to', '{"to": "growth", "why": "They ask about posts"}') ->> 'message' like 'They cannot take%') from p;
select test.ok('nor does it pass to itself', pg_temp.tool('support', id, 'pass_to', '{"to": "customer_service", "why": "They ask about posts"}') ->> 'message' like 'They cannot take%') from p;
select test.ok('no number, id or address goes in the line: ' || w, pg_temp.tool('support', id, 'pass_to', jsonb_build_object('to', 'finance', 'why', w)) ->> 'message' like 'Say why in plain words%') from p, unnest(array['Write to bill 4410', 'See 00000000-aaaa', 'Mail a@b.example', 'See https://x.example']) w;
select test.eq('passed, with the line why', pg_temp.tool('support', id, 'pass_to', '{"to": "finance", "why": "They ask for a copy of the bill"}') ->> 'passed', 'true') from p;
select test.eq('the first item is over, and its finish is fine', pg_temp.fin('support', id) || (select ' ' || outcome from app.agent_item i where i.id::text = p.id), 'done Passed to finance: They ask for a copy of the bill') from p;
select test.eq('the other one has the same conversation, as urgent', (select role || priority || ' ' || split_part(source_ref, '@', 1) || ' ' || (detail like 'Another agent of ours passed this on to you: They ask for a copy of the bill%') from app.agent_item where status = 'queued'), 'finance2 chat:p1 true');
select test.eq('nobody else takes it meanwhile', pg_temp.sweep(), '0');
update p set id = pg_temp.op('finance', 'next') #>> '{item,id}';
select test.eq('it can go on once more', pg_temp.tool('finance', id, 'pass_to', '{"to": "operations", "why": "They ask about the day"}') ->> 'passed', 'true') from p;
update p set id = pg_temp.op('ops', 'next') #>> '{item,id}';
select test.ok('a third time it goes to a person', pg_temp.tool('ops', id, 'pass_to', '{"to": "finance", "why": "They ask about the bill"}') ->> 'message' like 'This item was passed on twice%') from p;
select test.eq('done without an answer while they still wait: a person gets it', pg_temp.fin('ops', id), 'handed_back') from p;
update app.agent_item set status = 'queued', finished_at = null, source_ref = source_ref || 'b' where id::text = (select id from p);
update p set id = pg_temp.op('ops', 'next') #>> '{item,id}';
select test.eq('the one who has it may answer', pg_temp.answer('ops', id, 'p1') || ' ' || pg_temp.fin('ops', id), 'ops done') from p;

-- what it wrote it also ends; and what a colleague asks stays with the agent of their role
insert into app.fv_wait values ('support', 'inbox', 'chat:p2@1', 'chat', 1);
select pg_temp.sweep();
update p set id = pg_temp.op('support', 'next') #>> '{item,id}';
select pg_temp.answer('support', id, 'p2') from p;
select test.ok('not passed on after it wrote to them', pg_temp.tool('support', id, 'pass_to', '{"to": "finance", "why": "They ask for a bill"}') ->> 'message' like 'You already wrote to them%') from p;
select pg_temp.fin('support', id) from p;
create function pg_temp.ask(p_who text) returns text language sql as $$ select app._agent_enqueue('support', 'staff', null, 'ask', 'Send the bill', null, 1, p_who::uuid)::text $$;
select pg_temp.ask(test.id('staff:FvSupport')::text); update p set id = pg_temp.op('support', 'next') #>> '{item,id}';
select test.ok('what a colleague asks is not passed on', pg_temp.tool('support', id, 'pass_to', '{"to": "finance", "why": "They ask for a bill"}') ->> 'message' like 'A colleague asked you this%') from p;
select pg_temp.fin('support', id) from p;
select pg_temp.ask((select staff_id::text from app.agent_role where role = 'admin')); update p set id = pg_temp.op('support', 'next') #>> '{item,id}';
select test.ok('nor what an agent asks, with any role', pg_temp.tool('support', id, 'pass_to', '{"to": "finance", "why": "They ask for a bill"}') ->> 'message' like 'A colleague asked you this%') from p;
select pg_temp.fin('support', id) from p;
select pg_temp.ask(test.id('staff:FvAdmin')::text); update p set id = pg_temp.op('support', 'next') #>> '{item,id}';
select test.eq('what an Admin asks is', pg_temp.tool('support', id, 'pass_to', '{"to": "finance", "why": "They ask for a bill"}') ->> 'passed', 'true') from p;
select test.eq('with who asked', (select role || ' ' || (asked_by = test.id('staff:FvAdmin')) from app.agent_item where status = 'queued'), 'finance true');
select pg_temp.op('finance', 'finish', jsonb_build_object('id', pg_temp.op('finance', 'next') #>> '{item,id}', 'result', 'done', 'summary', 'Sent.'));

-- a To do that only an Admin may settle stays theirs, also for a desk whose tool is set free
select pg_temp.fseed(p_admin => '[{"tool": "todo_read", "call": "own_read", "name": "read", "about": "Reads a To do", "params": {"id": {}}, "tag": "todo"}, {"tool": "todo_close", "call": "own_do", "name": "todo_close", "about": "Closes a To do", "params": {"id": {}}, "required": ["id"], "needs": ["todo"], "preview": false}]');
insert into app.todo (title, source) values ('A bug', 'bug:1'), ('Two answers', 'knowledge_clash:1'), ('Call the crew', 'plainwork:1'), ('Call the crew about Friday', 'manual:1'), ('Order new gloves', 'staff:1'), ('Look at the shelf', null), ('Send it by hand', 'payout:1');
insert into app.todo (title, detail, source) select w, null, 'manual:m' || n from unnest(array['Refund the guest', 'Send the payouts', 'Approve the new prices', 'Ask about the money', 'Release the deposit', 'Send Dana $200', 'Reimburse the crew', 'Charge the client', 'Sign off the new list', 'Cash owed to Sam', 'Authorise it']) with ordinality x(w, n) union all values ('Look at this', 'The e-transfer came in', 'staff:m0'), ('Pay the crew', null, null);
update app.todo_rule set admin_only = 'A person chose an Admin for it.' where src in ('staff', 'manual');
insert into app.fv_wait values ('admin', 'routine', 'day:1', 'daily', 1);
select pg_temp.sweep(); update p set id = pg_temp.op('ops', 'next') #>> '{item,id}';
insert into app.agent_call (item_id, tool, args, state, tag, opens, hash) select p.id::uuid, 'todo_read', '{}', 'read', 'todo', array_agg(t.id::text), 'x' from p, app.todo t where t.done_at is null group by 1;
create function pg_temp.close(p_src text) returns text language sql as $$ select coalesce(pg_temp.tool('ops', p.id, 'todo_close', jsonb_build_object('id', t.id)) ->> 'message', '-') from p, app.todo t where t.done_at is null and (t.source = p_src or t.title = p_src) $$;
select test.ok('an agent does not settle it: ' || s, pg_temp.close(s) like '%Only an Admin settles this To do%') from unnest(array['bug:1', 'knowledge_clash:1']) s;
select test.ok('nor does it say that a payout was sent', pg_temp.close('payout:1') not like 'Nothing changed yet%');
select test.ok('another one it may close, a colleague''s too: ' || s, pg_temp.close(s) like 'Nothing changed yet. This is what it would answer.%') from unnest(array['plainwork:1', 'manual:1', 'staff:1', 'Look at the shelf']) s;
select test.ok('but not about money or an approval: ' || s, pg_temp.close(s) like 'This To do is about money or an approval%') from unnest(array['manual:m1', 'manual:m2', 'manual:m3', 'manual:m4', 'manual:m5', 'manual:m6', 'manual:m7', 'manual:m8', 'manual:m9', 'manual:m10', 'manual:m11', 'staff:m0', 'Pay the crew']) s;
update app.todo_rule set admin_only = null where src in ('staff', 'manual');
select test.ok('nor where the rule of it has no such words', pg_temp.close('manual:m1') like 'This To do is about money or an approval%');
select pg_temp.fin('ops', id) from p; delete from app.todo where source in ('bug:1', 'knowledge_clash:1', 'plainwork:1', 'payout:1') or source ~ '^(manual|staff):m?\d+$' or source is null and title in ('Look at the shelf', 'Pay the crew'); delete from app.fv_wait;
select pg_temp.fseed();

-- 10. a pause covers every desk, and 13. a later seed
insert into app.fv_wait values ('crew', 'inbox', 'chat:c9@1', 'chat', 2), ('ops', 'inbox', 'chat:o9@1', 'chat', 2);
select pg_temp.sweep();
select test.eq('a pause gives the waits of every desk to people', pg_temp.op('ops', 'pause_hold') ->> 'held', '2');
select test.throws('a seed that forgets an agent or a desk stops', $$select pg_temp.fseed(array['support', 'ops', 'finance'])$$, 'leaves out: admin, crew, growth, leads');
select app._agent_switch('leads', true);
select pg_temp.fseed();
select test.eq('a later seed leaves the five as they are', (select string_agg(role || ':' || enabled || coalesce('>' || gone_to, '') || coalesce('=' || name, ''), ' ' order by role) from app.agent_role), 'admin:true>ops crew:true>ops finance:true=Victoria growth:false=Skye leads:true=Felix ops:true=Gordon support:true=Olivia');
insert into app.fv_wait values ('crew', 'inbox', 'chat:c10@1', 'chat', 1), ('ops', 'inbox', 'chat:o10@1', 'chat', 2);
select pg_temp.sweep();
update app.staff set active = false where id = (select staff_id from app.agent_role where role = 'crew');
select test.eq('a suspended account stops its desk, not the others', pg_temp.op('ops', 'next') ->> 'role', 'ops');
update app.staff set active = true where id = (select staff_id from app.agent_role where role = 'crew');
-- the way back: a desk is an agent again, with a new key
update app.agent_role set gone_to = null where role = 'crew';
select pg_temp.keys('crew');
select test.eq('the way back', pg_temp.op('crew', 'alive') ->> 'role', 'crew');
select test.eq('nobody but the server calls them', (select bool_or(has_function_privilege(x, p.oid, 'execute')) from pg_proc p join pg_namespace n on n.oid = p.pronamespace, unnest(array['anon', 'authenticated']) x where n.nspname = 'app' and p.proname like '%agent\_%'), false);
select test.eq('the new helpers are open to the server exactly as the old ones', (select bool_or(has_function_privilege('service_role', p.oid, 'execute') <> has_function_privilege('service_role', 'app._agent_ready(text)', 'execute')) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname in ('_agent_five', '_agent_cards', '_agent_pass', '_agent_desk', '_agent_holder')), false);
update app.staff set active = false where email like 'agent-%@agents.invalid';
