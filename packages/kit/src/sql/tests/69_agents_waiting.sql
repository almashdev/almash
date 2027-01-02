-- kit: one agent a person, and a second look at who nobody answered (REQ-145): agents-waiting.sql.tmpl
select test.suite('kit agents waiting');
select test.mk_staff('WtSales', 'sales');
delete from app.agent_item; delete from app.agent_role; delete from app.fx_talk; delete from app.todo where source like 'agent_handback:%';
create table app.wt_wait (role text, source text, ref text, priority int default 2); grant all on app.wt_wait to kit_owner;
create table app.wt_who (conv text primary key, who text); grant all on app.wt_who to kit_owner;
create or replace function app._agent_work(p_role text) returns table (source text, ref text, kind text, title text, detail text, priority integer) language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select w.source, w.ref, 'x', 'Waits ' || w.ref, 'Open it.', w.priority from app.wt_wait w where w.role = p_role $$;
create or replace function app._agent_people(p_ref text) returns text[] language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select string_to_array(w.who, ' ') from app.wt_who w where w.conv = split_part(p_ref, '@', 1) $$;
create or replace function app._agent_person_wrote(p_conv text, p_since timestamptz) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select p_conv = 'chat:person' $$;
create or replace function app._agent_trained(p_role text) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select true $$;
select app._agent_seed(jsonb_build_object('business', 'Kit', 'rules', 'x', 'roles', (select jsonb_agg(jsonb_build_object('role', r, 'label', initcap(r), 'brief', repeat('Answer the lead. ', 5), 'tools', '[{"tool": "read", "call": "own_read", "name": "read", "about": "Reads the chat", "params": {"id": {}}, "required": ["id"], "tag": "chat"}]'::jsonb)) from unnest(array['sales', 'support']) r)));
select app._agent_setup_make(jsonb_build_object('sales', repeat('b', 64), 'support', repeat('c', 64)));
select app._agent_switch('sales', true), app._agent_switch('support', true);
create function pg_temp.sweep(p_now timestamptz default now()) returns integer language plpgsql as $$ begin update app.agent_setting set swept_at = null; return (app._agent_sweep(p_now) ->> 'queued')::integer; end $$;
create function pg_temp.open() returns text language sql as $$ select coalesce(string_agg(role || ' ' || source_ref, ', ' order by role, source_ref), '') from app.agent_item where status in ('queued', 'running') $$;
-- one person, a chat and a lead and a follow-up
insert into app.wt_who values ('chat:a', 'dana@example.test'), ('lead:a', 'dana@example.test'), ('lead:b', 'sam@example.test'), ('sale:n', null);
insert into app.wt_wait values ('sales', 'routine', 'lead:a@follow-1', 4), ('sales', 'routine', 'lead:b@follow-1', 4);
select test.eq('two people, two items', pg_temp.sweep(), 2);
insert into app.wt_wait values ('support', 'inbox', 'chat:a@1', 2);
select test.eq('who writes goes before their follow-up', (pg_temp.sweep(), pg_temp.open())::text, '(1,"sales lead:b@follow-1, support chat:a@1")');
select test.eq('and it waits while that one is open', pg_temp.sweep(), 0);
select test.ok('what a person asks goes in', app._agent_enqueue('sales', 'staff', 'lead:a@asked', 'ask', 'x', null, 2, test.id('staff:WtSales')) is not null);
delete from app.agent_item where source = 'staff';
update app.agent_item set status = 'running', attempts = 1 where source_ref = 'chat:a@1';
select test.eq('another wait of theirs waits too', app._agent_enqueue('sales', 'inbox', 'lead:a@2', 'x', 'x', null, 2), null::uuid);
select set_config('app.agent_item', (select id::text from app.agent_item where source_ref = 'chat:a@1'), false);
select test.ok('the item that runs may pass its own work on', app._agent_enqueue('sales', 'todo', 'lead:a@passed', 'x', 'x', null, 2) is not null);
select set_config('app.agent_item', '', false);
delete from app.agent_item where source_ref = 'lead:a@passed';
update app.agent_item set created_at = now() - interval '3 hours' where source_ref = 'chat:a@1';
select test.ok('nobody who writes waits longer than two hours for it', app._agent_enqueue('sales', 'inbox', 'lead:a@3', 'x', 'x', null, 2) is not null);
delete from app.agent_item where source_ref = 'lead:a@3';
select test.eq('a follow-up does', app._agent_enqueue('sales', 'routine', 'lead:a@follow-2', 'x', 'x', null, 4), null::uuid);
update app.agent_item set status = 'done', finished_at = now() where source_ref = 'chat:a@1'; delete from app.wt_wait where ref = 'chat:a@1';
select test.eq('then it comes back by itself', (pg_temp.sweep(), pg_temp.open())::text, '(1,"sales lead:a@follow-1, sales lead:b@follow-1")');
-- a follow-up that began is not thrown away
update app.agent_item set status = 'running', attempts = 1 where source_ref = 'lead:b@follow-1';
insert into app.wt_wait values ('sales', 'inbox', 'lead:b@9', 2);
select test.eq('an item that runs ends first', pg_temp.sweep(), 0);
select test.ok('a record of nobody is never held', app._agent_enqueue('sales', 'todo', 'sale:n@1', 'x', 'x', null, 3) is not null and app._agent_enqueue('sales', 'todo', 'sale:m@1', 'x', 'x', null, 3) is not null);

-- what one agent passed to another is nowhere else: it stays when that person writes, and goes first
delete from app.agent_item; delete from app.wt_wait;
insert into app.agent_item (role, source, source_ref, title, priority, passes) values ('sales', 'routine', 'lead:a@pass-1', 'x', 4, 1), ('sales', 'routine', 'lead:a@follow-9', 'x', 4, 0);
select app._agent_enqueue('support', 'inbox', 'chat:a@5', 'x', 'x', null, 2);
select test.eq('a passed item is not thrown away, a plain follow-up is', (select string_agg(source_ref || ':' || priority, ' ') from app.agent_item), 'lead:a@pass-1:2');
delete from app.agent_item;

-- a record of two people
insert into app.wt_who values ('sale:1', 'x@example.test shop@example.test'), ('sale:2', 'y@example.test shop@example.test'), ('lead:x', 'x@example.test');
select test.ok('two customers of one shop do not wait for each other', app._agent_enqueue('sales', 'inbox', 'sale:1@1', 'x', 'x', null, 2) is not null and app._agent_enqueue('support', 'inbox', 'sale:2@1', 'x', 'x', null, 2) is not null);
select test.eq('a follow-up to one of them does', app._agent_enqueue('sales', 'routine', 'lead:x@follow-1', 'x', 'x', null, 4), null::uuid);

-- closed as done, nobody answered
delete from app.agent_item; delete from app.wt_wait;
create temp table noon as select (date_trunc('day', now() at time zone 'America/Toronto') + interval '12 hours') at time zone 'America/Toronto' as t;
insert into app.wt_wait select 'sales', 'inbox', c || '@1', 2 from unnest(array['chat:q', 'chat:thanks', 'chat:person', 'chat:fresh', 'chat:kept']) c;
insert into app.agent_item (role, source, source_ref, title, status, created_at, finished_at) select 'sales', 'inbox', w.ref, 'x', 'done', t - interval '5 hours', t - case when w.ref like 'chat:fresh%' then interval '1 hour' else interval '4 hours' end from app.wt_wait w, noon;
insert into app.agent_person_only (conv) values ('chat:kept');
insert into app.fx_talk select 'x', r, null, t - interval '5 hours', false, b, 'Dana' from noon, (values ('q', 'Thanks! Can I still change the colour?'), ('thanks', 'Ok great, thank you so much!!')) v(r, b);
select test.eq('nobody is looked at in the night', app._agent_unanswered((select t - interval '5 hours' from noon)), 0);
select test.eq('who still waits gets a second look, once', (pg_temp.sweep((select t from noon)), pg_temp.open())::text, '(1,"sales chat:q@1@again")');
select test.ok('it says why', (select detail like 'A second look: AG-% ended and nobody has answered them.%' || chr(10) || 'Open it.' from app.agent_item where source_ref = 'chat:q@1@again'));
update app.agent_item set status = 'done', finished_at = t from noon where source_ref = 'chat:q@1@again';
select test.eq('never twice for a message', pg_temp.sweep((select t + interval '4 hours' from noon)), 1); -- the fresh one is 3 hours old now
select test.eq('that was the other one', pg_temp.open(), 'sales chat:fresh@1@again');
insert into app.wt_wait select 'sales', 'inbox', 'chat:m' || g || '@1', 2 from generate_series(1, 5) g;
insert into app.agent_item (role, source, source_ref, title, status, created_at, finished_at) select 'sales', 'inbox', 'chat:m' || g || '@1', 'x', 'done', t - interval '5 hours', t - interval '4 hours' from noon, generate_series(1, 5) g;
update app.agent_item set created_at = t from noon where source_ref like '%@again';
select test.eq('four a day for the business', app._agent_unanswered((select t from noon)), 2);
delete from app.agent_item; delete from app.fx_talk; delete from app.agent_role; delete from app.agent_person_only; drop table app.wt_wait, app.wt_who cascade;
create or replace function app._agent_work(p_role text) returns table (source text, ref text, kind text, title text, detail text, priority integer) language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select null::text, null::text, null::text, null::text, null::text, null::integer where false $$;
create or replace function app._agent_people(p_ref text) returns text[] language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select null::text[] $$;
create or replace function app._agent_person_wrote(p_conv text, p_since timestamptz) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select false $$;
