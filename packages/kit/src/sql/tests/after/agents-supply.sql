-- kit: somebody who wants to work with us is no customer (REQ-145): agents-supply.sql.tmpl on follow-ups.sql.tmpl
select test.suite('kit agents supply');
delete from app.agent_item; delete from app.agent_role; delete from app.fx_talk; delete from app.lead where email like '%@follow.test';
create or replace function app._agent_trained(p_role text) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select true $$;
create temp table noon as select (date_trunc('day', now() at time zone 'America/Toronto') + interval '12 hours') at time zone 'America/Toronto' as t;
insert into app.lead (id, email, source, status, created_at, last_contact_at) select ('00000000-0000-4000-8000-00000000000' || n)::uuid, 'p' || n || '@follow.test', s, 'contacted', t - interval '3 days', t - d
  from noon, (values (1, 'website', interval '30 hours'), (2, 'shops', interval '25 hours')) v(n, s, d);
select app._agent_seed(jsonb_build_object('business', 'Kit', 'rules', 'x', 'roles', (select jsonb_agg(jsonb_build_object('role', r, 'label', initcap(r), 'brief', repeat('Answer the lead. ', 5), 'tools', jsonb_build_array(
  jsonb_build_object('tool', tool, 'call', 'own_read', 'name', 'lead', 'about', 'Opens a lead', 'params', '{"id": {}}'::jsonb, 'required', '["id"]'::jsonb, 'tag', 'lead'),
  jsonb_build_object('tool', 'write', 'call', 'own_do', 'name', 'write', 'about', 'Writes to a lead', 'params', '{"id": {}, "text": {}}'::jsonb, 'required', '["id", "text"]'::jsonb, 'needs', '["lead"]'::jsonb, 'body_key', 'text', 'target_key', 'id')))) from (values ('sales', 'lead'), ('ops', 'shop_lead')) v(r, tool))));
select app._agent_setup_make(jsonb_build_object('sales', repeat('e', 64), 'ops', repeat('f', 64)));
select app._agent_switch('sales', true);
create function pg_temp.work(p_role text) returns text language sql as $$ select string_agg(right(split_part(w.ref, '@', 1), 1) || ' ' || w.priority || ' ' || coalesce(substring(w.detail from 'They want to work with us: a print shop\. They are no customer'), 'a customer') || ' ' || substring(w.detail from 'with (\w+), id'), '; ' order by w.priority, w.ref)
  from app._agent_follow_work('sales', (select t from noon)) f join app._agent_work_of(p_role) w on w.ref = f.ref $$;
-- the work list reads the clock: this test gives it noon
do $$ begin execute replace(pg_get_functiondef('app._agent_work(text)'::regprocedure), 'app._agent_follow_work(p_role)', 'app._agent_follow_work(p_role, (date_trunc(''day'', now() at time zone ''America/Toronto'') + interval ''12 hours'') at time zone ''America/Toronto'')'); end $$;
select test.eq('while their own role is off the role of the leads keeps them, and knows who they are', pg_temp.work('sales'), '2 3 They want to work with us: a print shop. They are no customer lead; 1 4 a customer lead');
select test.eq('and the other gets nothing', pg_temp.work('ops'), null::text);
select app._agent_switch('ops', true);
select test.eq('a customer stays with sales', pg_temp.work('sales'), '1 4 a customer lead');
select test.eq('who wants to work with us goes to those who work with them, first', pg_temp.work('ops'), '2 3 They want to work with us: a print shop. They are no customer shop_lead');
select test.eq('supply side first in the list of follow-ups too', (select string_agg(right(split_part(ref, '@', 1), 1), '' order by n) from app._agent_follow_work('sales', (select t from noon)) with ordinality f(source, ref, kind, title, detail, priority, n)), '21');
update app.agent_setting set swept_at = null; select app._agent_sweep((select t from noon));
select test.eq('each queued once, with its role', (select string_agg(role || ' ' || right(split_part(source_ref, '@', 1), 1), ', ' order by role) from app.agent_item where source_ref like '%@follow-%'), 'ops 2, sales 1');
select app._agent_switch('ops', false);
select test.eq('what the one role did is not done again by the other', (select count(*) from app._agent_follow_due((select t from noon))), 0::bigint);
update app.lead set status = 'won' where email = 'p2@follow.test';
select test.eq('the same consent and the same end as every lead', (select count(*) from app._agent_follow_ups((select t from noon)) where lead_id = '00000000-0000-4000-8000-000000000002'), 0::bigint);
select test.eq('a ref with or without the word lead', (select string_agg(coalesce(app._agent_supply_of(p || '00000000-0000-4000-8000-000000000002' || s), '-'), ', ') from (values ('lead:', '@follow-1'), ('', '@follow-1'), ('', ''), ('chat:', '@1'), ('', 'x')) v(p, s)), 'a print shop, a print shop, a print shop, -, -');
select test.eq('an item of no lead is nobody', app._agent_supply_of('chat:x@1') is null and app._agent_supply_of(null) is null and app._agent_supply_of('lead:zz@1') is null, true);
select test.eq('no browser may call these', (select count(*) from pg_proc p, unnest(array['anon', 'authenticated', 'service_role']) r where p.pronamespace = 'app'::regnamespace and p.proname like '\_agent\_supply%' and has_function_privilege(r, p.oid, 'execute')), 0::bigint);
