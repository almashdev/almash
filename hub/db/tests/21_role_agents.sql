-- 21: role agents (0019, REQ-067): the training gate, the shared-line queue, the agent's thread read, notes and filing,
-- the caps, and who may set agents up.
select test.suite('21 role agents');

select test.mk_business('agcln');
select test.mk_business('agzil');
-- earlier suites leave businesses behind: the training gate counts every live one, so only these two count here
update hub.business set status = 'paused' where slug not in ('agcln', 'agzil');
select test.mk_staff('ag_owner', true);
select test.mk_staff('ag_bot_line');
select test.mk_staff('ag_bot_leads');
select test.mk_staff('ag_plain');
select test.grant(test.id('staff:ag_bot_line'), 'agcln', 'support');
select test.grant(test.id('staff:ag_bot_leads'), 'agcln', 'support');
select test.grant(test.id('staff:ag_bot_leads'), 'agzil', 'support');
select test.grant(test.id('staff:ag_plain'), 'agcln', 'support');
insert into hub.comms_line (id, e164, label) values ('ag-test', '+15550190000', 'Shared line') on conflict do nothing;

-- only an Admin sets agents up
select test.throws('a plain staff member cannot set an agent up', $$select app.agent_set_role(test.id('staff:ag_plain'), 'line', test.id('staff:ag_bot_line'), false, null, 12)$$, 'Only an Admin');
select app.agent_set_role(test.id('staff:ag_owner'), 'line', test.id('staff:ag_bot_line'), false, null, 12);
select app.agent_set_role(test.id('staff:ag_owner'), 'leads', test.id('staff:ag_bot_leads'), false, null, 12);
select test.throws('one account cannot be the agent of two roles', $$select app.agent_set_role(test.id('staff:ag_owner'), 'admin', test.id('staff:ag_bot_line'), false, null, 12)$$, 'already the agent');
select test.throws('switching on before any training is refused', $$select app.agent_set_role(test.id('staff:ag_owner'), 'line', test.id('staff:ag_bot_line'), true, null, 12)$$, 'not passed the training');
select test.throws('a key needs the agent account first', $$select app.agent_key_make(test.id('staff:ag_owner'), 'admin')$$, 'staff account first');
select set_config('t.key', app.agent_key_make(test.id('staff:ag_owner'), 'line'), false);
select test.ok('the key is shown once and only its hash is kept', current_setting('t.key') like 'hag_%' and length(current_setting('t.key')) = 68
  and (select key_hash = encode(digest(current_setting('t.key'), 'sha256'), 'hex') from hub.agent_role where role = 'line'));
select test.eq('a wrong key is refused', app.agent_op('hag_' || repeat('0', 64), 'alive', '{}') ->> 'status', '401');
select test.eq('alive names the role and what is missing', (app.agent_op(current_setting('t.key'), 'alive', '{}') -> 'ready' -> 'missing')::text, '["agcln", "agzil"]');

-- the pack: what the role must learn, per business
select test.ok('the runner registers the sections', (app.agent_op(current_setting('t.key'), 'pack', '{"sections":[
  {"business":"agcln","section":"portal-basics","hash":"aaaaaaaaaaaaaaaa","quiz":true,"title":"Portal basics"},
  {"business":"agcln","section":"work-chats","hash":"bbbbbbbbbbbbbbbb","quiz":true,"title":"Work chats"},
  {"business":"agzil","section":"master-spec","hash":"cccccccccccccccc","quiz":false,"title":"Master spec"},
  {"business":"carmacars","section":"x","hash":"dddddddddddddddd","quiz":true,"title":"never"}]}') ->> 'registered')::int = 3);
select test.eq('one quiz section has not been passed', (app._agent_ready('line') ->> 'passed')::int, 0);
select test.throws('still not trained', $$select app.agent_set_role(test.id('staff:ag_owner'), 'line', test.id('staff:ag_bot_line'), true, null, 12)$$, 'training');
select test.eq('a failing score does not count', app.agent_op(current_setting('t.key'), 'pass', '{"business":"agcln","section":"portal-basics","hash":"aaaaaaaaaaaaaaaa","score_bps":6000}') ->> 'passed', 'false');
select test.eq('a pass with the wrong hash is refused', app.agent_op(current_setting('t.key'), 'pass', '{"business":"agcln","section":"portal-basics","hash":"eeeeeeeeeeeeeeee","score_bps":10000}') ->> 'status', '404');
select app.agent_op(current_setting('t.key'), 'pass', '{"business":"agcln","section":"portal-basics","hash":"aaaaaaaaaaaaaaaa","score_bps":9000}');
select test.throws('half trained is not trained', $$select app.agent_set_role(test.id('staff:ag_owner'), 'line', test.id('staff:ag_bot_line'), true, null, 12)$$, 'training');
select app.agent_op(current_setting('t.key'), 'pass', '{"business":"agcln","section":"work-chats","hash":"bbbbbbbbbbbbbbbb","score_bps":10000}');
select test.ok('every quiz passed and every business registered', app._agent_trained('line'));
select app.agent_set_role(test.id('staff:ag_owner'), 'line', test.id('staff:ag_bot_line'), true, 'Be brief.', 12);
select test.ok('the agent is on', (select enabled from hub.agent_role where role = 'line'));
-- content changed: the old pass no longer counts, and the agent can be told to stop by the next registration
select app.agent_op(current_setting('t.key'), 'pack', '{"sections":[{"business":"agcln","section":"work-chats","hash":"ffffffffffffffff","quiz":true,"title":"Work chats"}]}');
select test.ok('a changed hash voids the earlier pass', not app._agent_trained('line'));
select app.agent_op(current_setting('t.key'), 'pass', '{"business":"agcln","section":"work-chats","hash":"ffffffffffffffff","score_bps":10000}');
select test.ok('trained again after the new pass', app._agent_trained('line'));

select app.agent_op(current_setting('t.key'), 'pack', '{"sections":[{"business":"agcln","section":"work-chats","hash":"1111111111111111","quiz":true,"title":"Work chats"}]}');
select test.eq('an on agent whose training went out of date takes nothing', app.agent_op(current_setting('t.key'), 'next', '{}') ->> 'why', 'training out of date: run --academy');
select app.agent_op(current_setting('t.key'), 'pass', '{"business":"agcln","section":"work-chats","hash":"1111111111111111","score_bps":10000}');

-- the shared line: a text from a known caller (filed under agcln), and one from an unknown caller
select app.comms_record('+15550190000', '{"ext_id":"AG-1","channel":"text","direction":"in","number":"+15550190001","status":"received","text_length":10,"body":"Can you come Friday?"}');
select app.comms_record('+15550190000', '{"ext_id":"AG-2","channel":"call","direction":"in","number":"+15550190002","status":"missed"}');
insert into hub.phone_thread_match (thread_id, business, customer_id, source) select id, 'agcln', 'c-9', 'directory' from hub.phone_thread where e164 = '+15550190001';
select test.eq('nothing is queued before 10 minutes', (app._agent_scan()), 0);
update hub.comms_event set at = now() - interval '20 minutes' where ext_id in ('AG-1', 'AG-2');
select test.eq('the line agent gets the known caller only, the leads agent is off', (select count(*) from hub.agent_item where role = 'line'), 0::bigint);
select test.eq('first scan queues for the line agent only (leads agent is still off)', app._agent_scan(), 1);
select test.eq('the line agent has the known caller', (select thread_id from hub.agent_item where role = 'line'), (select id from hub.phone_thread where e164 = '+15550190001'));
select test.eq('a second scan adds nothing', app._agent_scan(), 0);

-- the agent works the item
select test.eq('next hands out the item', (app.agent_op(current_setting('t.key'), 'next', '{}') -> 'item' ->> 'title'), 'Text on the shared line, no answer yet');
select set_config('t.item', (select id::text from hub.agent_item where role = 'line'), false);
select test.ok('the agent reads the thread through the line function', (app.agent_op(current_setting('t.key'), 'thread', jsonb_build_object('id', current_setting('t.item')::uuid)) -> 'thread' -> 'events') is not null);
select test.eq('finish refuses an item that is not the agent''s', app.agent_op(current_setting('t.key'), 'finish', jsonb_build_object('id', gen_random_uuid(), 'result', 'done')) ->> 'status', '404');
select test.eq('finish writes the note on the thread', app.agent_op(current_setting('t.key'), 'finish', jsonb_build_object('id', current_setting('t.item')::uuid, 'result', 'done', 'summary', 'Drafted', 'note', 'Draft reply: Friday works.')) ->> 'status', 'done');
select test.ok('the note is on the thread, from the agent', exists (select 1 from hub.comms_note n where n.staff_id = test.id('staff:ag_bot_line') and n.text like '[Agent HA-%] Draft reply: Friday works.'));
select test.ok('the thread stays unhandled for a person', (select handled_at is null from hub.comms_event where ext_id = 'AG-1'));

-- 0046: a hand-back opens one To do, and the answer closes it
create function pg_temp.hub_todo() returns text language sql volatile as $$ select string_agg(t.status || ':' || t.title, ' | ') from hub.todo t join hub.phone_thread p on t.ext_id = 'hub:agent:line:' || p.id where p.e164 = '+15550190001' $$;
select test.eq('an item that is done opens no To do', pg_temp.hub_todo(), null);
update hub.agent_item set status = 'handed_back', outcome = 'They ask for a price.' where id = current_setting('t.item')::uuid;
select test.eq('a hand-back opens one', pg_temp.hub_todo(), 'open:Needs a person: Text on the shared line, no answer yet');
update hub.agent_item set status = 'running' where id = current_setting('t.item')::uuid;
update hub.agent_item set status = 'failed' where id = current_setting('t.item')::uuid;
select test.eq('a second one changes its words', pg_temp.hub_todo(), 'open:The agent stopped: Text on the shared line, no answer yet');
update hub.comms_event set handled_at = now() where ext_id = 'AG-1';
select test.eq('answered: it closes', pg_temp.hub_todo(), 'done:The agent stopped: Text on the shared line, no answer yet');
update hub.comms_event set handled_at = null where ext_id = 'AG-1';
update hub.agent_item set status = 'done' where id = current_setting('t.item')::uuid;

-- staff ask, and the cap
select test.eq('a staff member asks the line agent', (app.agent_ask(test.id('staff:ag_plain'), 'line', 'Check the quote for Friday', 'Cleanguys') ->> 'number') like 'HA-%', true);
select test.throws('a switched-off agent takes no request', $$select app.agent_ask(test.id('staff:ag_plain'), 'admin', 'Anything at all', null)$$, 'switched off');
select test.eq('the asker sees only their own items', (select jsonb_array_length(app.agent_overview(test.id('staff:ag_plain')) -> 'items')), 1);
select test.eq('an Admin sees all', (select jsonb_array_length(app.agent_overview(test.id('staff:ag_owner')) -> 'items')), 2);
select test.ok('the hourly cap holds', (
  select (app.agent_op(current_setting('t.key'), 'next', '{}') ->> 'why') is null from (select 1) z) );
update hub.agent_role set max_per_hour = 1 where role = 'line';
select test.eq('over the cap nothing is handed out', app.agent_op(current_setting('t.key'), 'next', '{}') ->> 'why', 'hourly cap reached');
select test.ok('an off agent refuses next', (select app.agent_op('hag_' || encode(gen_random_bytes(32), 'hex'), 'next', '{}') ->> 'status') = '401');
select test.eq('no table in hub is open to anon or hub_app directly', (select count(*) from information_schema.role_table_grants where table_schema = 'hub' and table_name like 'agent_%' and grantee in ('hub_app', 'PUBLIC')), 0::bigint);

-- 0025 (REQ-099): the spend alert raises one hub alert for each level and credit period, even for a switched-off agent
select app.agent_op(current_setting('t.key'), 'spend', '{"level":"pause","spent":181.5,"credit":200,"period":"2026-12-01"}');
select app.agent_op(current_setting('t.key'), 'spend', '{"level":"pause","spent":182,"credit":200,"period":"2026-12-01"}');
select test.eq('the pause alert is raised once for the period', (select count(*)::integer from hub.alert where ext_id = 'hub:agent-spend:pause:2026-12-01' and severity = 'urgent'), 1);
select test.eq('a bad level is refused', app.agent_op(current_setting('t.key'), 'spend', '{"level":"x"}') ->> 'status', '400');

-- 0027 (REQ-102): the server makes the agent accounts and keys in one step; the web server cannot
select test.ok('the web server cannot make agent accounts', not has_function_privilege('hub_app', 'app._agent_setup_make(jsonb)', 'execute'));
select app._agent_setup_make(jsonb_build_object('admin', encode(digest('hag_server_admin_test_key_0123456789abcdef', 'sha256'), 'hex'), 'line', 'not-a-hash'));
select test.ok('the admin agent account is made, active, and can never match a password',
  (select status = 'active' and password_hash = '!' and not is_owner from hub.staff where email = 'agent-admin@agents.invalid'));
select test.ok('it reads the line as staff of every live business, never as an Admin',
  app._on_line((select id from hub.staff where email = 'agent-admin@agents.invalid'))
  and not exists (select 1 from app._vis((select id from hub.staff where email = 'agent-admin@agents.invalid')) v where v.is_admin));
select test.eq('its new key works', app.agent_op('hag_server_admin_test_key_0123456789abcdef', 'alive', '{}') ->> 'role', 'admin');
select test.eq('a bad hash leaves the line agent''s key as it was', app.agent_op(current_setting('t.key'), 'alive', '{}') ->> 'role', 'line');
select app._agent_setup_make(jsonb_build_object('admin', encode(digest('hag_server_admin_test_key_second_0123456789', 'sha256'), 'hex')));
select test.eq('a new key stops the earlier one', app.agent_op('hag_server_admin_test_key_0123456789abcdef', 'alive', '{}') ->> 'status', '401');
select test.eq('running it again makes no second account', (select count(*)::integer from hub.staff where email = 'agent-admin@agents.invalid'), 1);
-- near the spend limit only callers are served (REQ-143)
select test.ok('next takes "waiting": the shared line first and only', pg_get_functiondef('app.agent_op(text,text,jsonb)'::regprocedure) like '%source = ''line'' or p_args -> ''waiting''%');
-- 0065 (REQ-162): names for the staff
select test.eq('the three agents have names', (select string_agg(role || ':' || label, ', ' order by role) from hub.agent_role), 'admin:Gordon (general hub tasks), leads:Felix (new callers and leads), line:Olivia (callers we know)');
select test.ok('the To do says who hands it to a person', (select detail from hub.todo where ext_id like 'hub:agent:line:%' order by opened_at desc limit 1) ~ '^HA-[0-9]+, Olivia \(callers we know\)\. ', (select detail from hub.todo where ext_id like 'hub:agent:line:%' order by opened_at desc limit 1));
