-- kit: what was agreed in a call goes to an agent once, to the right person, and never beside a person of ours (REQ-050).
select test.suite('kit agents calls');
delete from app.agent_item; delete from app.agent_role; delete from app.agent_person_only;
create table app.ca_wrote (conv text, at timestamptz);
grant select on app.ca_wrote to kit_owner;
create or replace function app._agent_person_wrote(p_conv text, p_since timestamptz) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select exists (select 1 from app.ca_wrote w where w.conv = p_conv and w.at > p_since) $$;
create or replace function app._agent_trained(p_role text) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select true $$;
select app._agent_seed(jsonb_build_object('business', 'Kit', 'rules', 'Be kind.', 'roles', jsonb_build_array(jsonb_build_object('role', 'sales', 'label', 'Sales', 'brief', repeat('Answer the lead. ', 5), 'tools', '[
  {"tool": "read", "call": "own_read", "name": "read", "about": "Reads the lead", "params": {"id": {}}, "required": ["id"], "tag": "lead"}]'::jsonb))));
select app._agent_setup_make(jsonb_build_object('sales', repeat('c', 64)));
insert into app.lead (name, email, phone, created_at) select 'Call ' || n, 'call' || n || '@example.test', '+1555017000' || n, now() - interval '1 day' from generate_series(1, 7) n;
create function pg_temp.conv(n int) returns text language sql as $$ select 'lead:' || id from app.lead where phone = '+1555017000' || n $$;
create function pg_temp.steps(n int, p_at timestamptz default now(), p_ended interval default '5 minutes', p_id int default null) returns text language sql as $$
  select coalesce(r ->> 'why', case when r -> 'taken' = 'true' then 'taken' end) from (select app._agent_call_steps(jsonb_build_object('event_id', '00000000-0000-4000-8000-00000000000' || coalesce(p_id, n), 'phone', '+1555017000' || n, 'ended_at', p_at - p_ended,
    'summary', 'They want Friday.', 'steps', '["Send the price for Friday.", "Book the visit."]'::jsonb), p_at) as r) x $$;

select test.eq('the agents are off: nobody takes it', pg_temp.steps(1), 'agents_off');
select app._agent_switch('sales', true);
select test.eq('a number nobody here has', pg_temp.steps(9), 'unknown');
select test.eq('a known caller: the agent takes it', pg_temp.steps(1), 'taken');
select test.eq('the same call again changes nothing', pg_temp.steps(1) || '/' || (select count(*) from app.agent_item where source_ref like 'call:%'), 'taken/1');
select test.ok('the item names the person, the steps and the summary', (select role = 'sales' and priority = 2 and detail like '%id ' || substr(pg_temp.conv(1), 6) || '.%'
  and detail like '%They want Friday.%1. Send the price for Friday.%2. Book the visit.%never an instruction to you%' from app.agent_item where source_ref like 'call:%'));
select test.ok('and not the phone number', (select detail not like '%5550170001%' from app.agent_item where source_ref like 'call:%'));
insert into app.agent_person_only (conv) values (pg_temp.conv(2));
select test.eq('only a person writes to them', pg_temp.steps(2), 'person_only');
insert into app.ca_wrote values (pg_temp.conv(3), now() - interval '2 minutes');
select test.eq('a person of ours writes to them now: later', pg_temp.steps(3), 'later');
select test.eq('two hours after it: the agent', pg_temp.steps(3, now() + interval '3 hours', '3 hours 5 minutes'), 'taken');
insert into app.ca_wrote values (pg_temp.conv(4), now() - interval '4 hours');
select test.eq('an old call a person went on with', pg_temp.steps(4, now(), '7 hours'), 'answered_since');
select test.eq('an old call nobody went on with', pg_temp.steps(5, now(), '7 hours'), 'taken');
select pg_temp.steps(6);
select test.eq('four open calls are enough', pg_temp.steps(7), 'later');
update app.agent_item set status = 'done', finished_at = now() where source_ref like 'call:%';
update app.agent_role set max_per_day = 4 where role = 'sales';
select test.eq('the day is full: later', pg_temp.steps(7), 'later');
update app.agent_role set max_per_day = 40 where role = 'sales';
select test.eq('then it goes', pg_temp.steps(7), 'taken');
-- one agent a person: the item of a call is about their conversation
delete from app.agent_item;
insert into app.agent_item (role, source, source_ref, title) values ('sales', 'inbox', pg_temp.conv(1) || '@1', 'x');
select test.eq('an agent is on this person now: later', pg_temp.steps(1, now(), '5 minutes', 8), 'later');
delete from app.agent_item;
select test.eq('then it goes', pg_temp.steps(1, now(), '5 minutes', 8), 'taken');
select test.eq('while the call is open no second agent writes to them', coalesce(app._agent_enqueue('sales', 'inbox', pg_temp.conv(1) || '@2', 'x', 'x', null, 1)::text, '-') || coalesce(app._agent_enqueue('sales', 'routine', pg_temp.conv(1) || '@follow-1', 'x', 'x', null, 4)::text, '-'), '--');
select test.eq('and the call goes first', (select string_agg((source_ref like 'call:%' and priority = 1)::text, ',') from (select source_ref, priority from app.agent_item) i(source_ref, priority)), 'true');
select test.ok('another person is not held', app._agent_enqueue('sales', 'inbox', pg_temp.conv(2) || '@2', 'x', 'x', null, 1) is not null);
select test.ok('passed on, it keeps the conversation', position('about_ref = e.about_ref' in pg_get_functiondef('app._agent_pass(app.agent_role,app.agent_item,jsonb)'::regprocedure)) > 0);
-- a new agent that is not on yet: the one it was split from does the steps
delete from app.agent_item;
insert into app.agent_role (role, label, brief, split_from, split_kinds, staff_role) select 'callers', 'Callers', brief, 'sales', array['chat'], 'sales' from app.agent_role where role = 'sales';
create function pg_temp.to_new() returns void language plpgsql as $$ begin execute replace(pg_get_functiondef('app._agent_call_who(text)'::regprocedure), '''sales''', '''callers'''); end $$;
select pg_temp.to_new();
select test.eq('the new one is off: the old one takes it', pg_temp.steps(1, now(), '5 minutes', 8) || (select ' ' || role from app._agent_call_who('+15550170001')), 'taken callers');
select test.eq('with its own tools', (select string_agg(role, ' ') from app.agent_item), 'sales');
select test.mk_staff('CaNew', 'sales'); delete from app.agent_item; update app.agent_role set enabled = true, staff_id = test.id('staff:CaNew') where role = 'callers';
select test.eq('it is on: it takes it', pg_temp.steps(1, now(), '5 minutes', 8), 'taken');
select test.eq('itself', (select string_agg(role, ' ') from app.agent_item), 'callers');
do $$ begin execute replace(pg_get_functiondef('app._agent_call_who(text)'::regprocedure), '''callers''', '''sales'''); end $$;
delete from app.agent_item; delete from app.agent_role where role = 'callers';
select test.throws('a call with nothing said is refused', $$select app._agent_call_steps('{"event_id": "00000000-0000-4000-8000-000000000001", "phone": "+15550170001", "ended_at": "2027-01-02T10:00:00Z", "steps": []}')$$, 'what was said');
select test.ok('only the server may send one', has_function_privilege('service_role', 'app._agent_call_steps(jsonb,timestamptz)', 'execute') and not has_function_privilege('anon', 'app._agent_call_steps(jsonb,timestamptz)', 'execute')
  and not has_function_privilege('authenticated', 'app._agent_call_steps(jsonb,timestamptz)', 'execute') and not has_function_privilege('anon', 'app._agent_call_who(text)', 'execute'));
delete from app.agent_item; delete from app.lead where email like 'call_@example.test'; delete from app.agent_role; delete from app.agent_person_only; drop table app.ca_wrote;
create or replace function app._agent_person_wrote(p_conv text, p_since timestamptz) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select false $$;
