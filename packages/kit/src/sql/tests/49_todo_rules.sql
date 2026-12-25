-- kit todo-rules (todo-rules.sql.tmpl): the right role, one To do per person, handed-back work, staff requests, a fault that comes back.
select test.suite('kit to do rules');
begin;
select test.mk_staff('TrAdmin', 'admin'), test.mk_staff('TrAdmin2', 'admin'), test.mk_staff('TrSales', 'sales');
insert into app.todo_rule (src, role, one_person) values ('tr_lead', 'sales', true), ('tr_enquiry', 'sales', true), ('tr_call', 'sales', false);
insert into app.todo_rule (src, role, admin_only, ask) values ('tr_ask', 'admin', 'Only an Admin shows a phone number.', true);
select test.throws('an Admin rule without a reason is refused', $$insert into app.todo_rule (src, role) values ('tr_none', 'admin')$$, 'check');

-- 1. the role
insert into app.todo (title, source) values ('tr card', 'card_refused:1'), ('tr payout', 'payout_approve:1'), ('tr handed', 'agent_handback:sales:chat:9'), ('tr spend', 'agent_handback:sales:agent_spend:warn:2026-12-01'), ('tr own', null);
insert into app.todo (title, source, role) values ('tr named', 'card_refused:2', 'sales');
select test.eq('each To do goes to its role, a named role stays', (select string_agg(title || '=' || coalesce(role, 'none'), ', ' order by title) from app.todo where title like 'tr %'),
  'tr card=finance, tr handed=sales, tr named=sales, tr own=none, tr payout=admin, tr spend=admin');
set local app.todo_strict = 'on';
select test.throws('with the check on, an Admin To do needs its reason', $$insert into app.todo (title, source, role) values ('tr x', 'tr_unknown:1', 'admin')$$, 'admin_only');
insert into app.todo (title, source, role) values ('tr fine', 'bug:1', 'admin');
delete from app.todo where title like 'tr %';

-- 2. one To do for each person
create temp table tr_lead as select gen_random_uuid() as id, n, 'tr' || case when n = 3 then 3 else 1 end || '@example.test' as email from generate_series(1, 3) n;
insert into app.lead (id, email) select id, email from tr_lead;
create function pg_temp.lead(p_n int, p_src text, p_title text, p_who uuid default null) returns void language sql as $$
  insert into app.todo (title, source, url, assignee, priority) select p_title, p_src || ':' || p_n, '/staff/leads/' || id, p_who, 3 - p_n % 2 from tr_lead where n = p_n $$;
select pg_temp.lead(2, 'tr_lead', 'tr first'), pg_temp.lead(1, 'tr_enquiry', 'tr second'), pg_temp.lead(3, 'tr_lead', 'tr other person'), pg_temp.lead(1, 'tr_call', 'tr missed call');
select test.eq('the second To do about one person joins the first; another person and a missed call keep their own', (select string_agg(title, ', ' order by title) from app.todo where title like 'tr %'), 'tr first, tr missed call, tr other person');
select test.eq('the first one says so and is as urgent as the second', (select detail || ' ' || priority from app.todo where title = 'tr first'), 'Also: tr second 2');
select pg_temp.lead(1, 'tr_enquiry', 'tr second');
select test.eq('raised again, it adds nothing', (select detail from app.todo where title = 'tr first'), 'Also: tr second');
insert into app.todo (title, detail, source, url, priority) select 'tr third', 'Wants Friday 3 PM', 'tr_enquiry:33', '/staff/leads/' || id, 3 from tr_lead where n = 1;
select test.eq('what it says is kept', (select detail from app.todo where title = 'tr first'), E'Also: tr second\nAlso: tr third: Wants Friday 3 PM');
insert into app.todo (title, detail, source, url, priority) select 'tr long', repeat('x', 1900), 'tr_enquiry:34', '/staff/leads/' || id, 3 from tr_lead where n = 1;
select test.eq('one that does not fit keeps its own To do', (select count(*) from app.todo where title = 'tr long'), 1::bigint);
delete from app.todo where title = 'tr long';
select set_config('app.staff_id', '', true);
update app.todo set done_at = now() where title = 'tr first';
select test.eq('a job closes only its own part: the rest opens again as one', (select string_agg(title || '/' || source || '/' || coalesce(detail, ''), '|') from app.todo where done_at is null and title in ('tr second', 'tr third')), 'tr second/tr_enquiry:1/Also: tr third: Wants Friday 3 PM');
select set_config('app.staff_id', test.id('staff:TrSales')::text, true);
update app.todo set done_at = now() where title = 'tr second' and done_at is null;
select test.eq('a person who ticks it off did all of it', (select count(*) from app.todo where done_at is null and title in ('tr second', 'tr third')), 0::bigint);
select set_config('app.staff_id', '', true);
delete from app.todo where title in ('tr first', 'tr second', 'tr third');
select pg_temp.lead(2, 'tr_lead', 'tr first');
select pg_temp.lead(1, 'tr_enquiry', 'tr given', test.id('staff:TrSales'));
select test.eq('one given to a person stays theirs', (select count(*) from app.todo where title = 'tr given'), 1::bigint);
update app.todo set snoozed_until = now() + interval '1 day' where title in ('tr first', 'tr given');
select pg_temp.lead(1, 'tr_enquiry', 'tr while paused');
select test.eq('a paused To do hides nothing new', (select count(*) from app.todo where title = 'tr while paused'), 1::bigint);
update app.todo set snoozed_until = null, who = null where title in ('tr first', 'tr while paused');
select test.eq('the To dos open from before are merged too', app.todo_rules_apply(), 1);
select test.eq('the oldest stays', (select string_agg(title, ',') from app.todo where title in ('tr first', 'tr while paused') and done_at is null), (select title from app.todo where title in ('tr first', 'tr while paused') order by created_at, id limit 1));
update app.todo set done_at = now() where title in ('tr first', 'tr while paused') and done_at is null;
select test.eq('when a job closes it, the other opens again in its own row', (select count(*) || ' ' || count(*) filter (where done_at is null) from app.todo where title in ('tr first', 'tr while paused')), '2 1');
delete from app.todo where title like 'tr %';

-- 3. work an agent handed back
create or replace function app._agent_work(p_role text) returns table (source text, ref text, kind text, title text, detail text, priority integer) language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select 'inbox', 'chat:7@200', 'chat', 'A visitor waits', null, 2 where p_role = 'sales' and current_setting('test.waits', true) = 'yes' $$;
delete from app.todo where source like 'agent_handback:%';
create function pg_temp.back(p_source text, p_ref text, p_outcome text, p_ago interval, p_status text default 'handed_back') returns void language plpgsql as $$
declare i app.agent_item;
begin
  insert into app.agent_item (role, source, source_ref, kind, title, priority, status, outcome, created_at, finished_at) values ('sales', p_source, p_ref, 'x', 'tr item', 2, p_status, p_outcome, now() - p_ago, now() - p_ago) returning * into i;
  if p_status <> 'done' then perform app._agent_handback(i); end if;
end $$;
select set_config('test.waits', 'yes', true);
select pg_temp.back('inbox', 'chat:7@100', 'They ask for a discount', '3 hours'), pg_temp.back('inbox', 'chat:7@200', 'They ask again', '2 hours');
select test.eq('one To do for one conversation, the newest note first', (select string_agg(detail, '|') from app.todo where source = 'agent_handback:sales:chat:7'), E'They ask again\nThey ask for a discount');
select test.eq('it stays while the person waits', app._agent_handbacks_tick(now()), 0);
select set_config('test.waits', 'no', true);
select test.eq('and closes once they have an answer', app._agent_handbacks_tick(now()), 1);
select pg_temp.back('inbox', 'chat:5@100', 'Wants a refund', '2 hours');
insert into app.agent_call (item_id, tool, hash, state) select id, 'reply', 'x', 'done' from app.agent_item where source_ref = 'chat:5@100';
select test.eq('not when the agent only said that the team is looking at it', app._agent_handbacks_tick(now()), 0);
update app.todo set done_at = now() where source = 'agent_handback:sales:chat:5';
select pg_temp.back('routine', 'daily:2026-12-20', 'Two things', '3 hours'), pg_temp.back('routine', 'daily:2026-12-21', 'One thing', '2 hours');
select test.eq('daily checks share one To do', (select count(*) from app.todo where source like 'agent_handback:sales:daily%' and done_at is null), 1::bigint);
select pg_temp.back('routine', 'daily:2026-12-22', 'All good', '1 hour', 'done');
select test.eq('a later check that went through closes it', app._agent_handbacks_tick(now()), 1);
select set_config('test.waits', 'yes', true);
select pg_temp.back('inbox', 'chat:7@300', 'Agents are paused: the credit is used.', '50 minutes');
update app.agent_role set enabled = true where role = 'sales';
select test.eq('still paused: a person has it', app._agent_handbacks_tick(now()), 0);
select pg_temp.back('inbox', 'chat:8@300', 'Answered', '20 minutes', 'done');
select test.eq('the agents work again: it goes back to them', app._agent_handbacks_tick(now()), 1);
select test.eq('as a new item in their queue', (select status from app.agent_item where source_ref = 'chat:7@300'), 'queued');
insert into app.todo (title, source) values ('tr month', 'agent_handback:sales:agent_spend:pause:2026-11-01'), ('tr this month', 'agent_handback:sales:agent_spend:pause:' || to_char(now() at time zone 'UTC', 'YYYY-MM-01'));
select app.reply_watch(date_trunc('hour', now()));
select test.eq('the watch closes the budget To do of an earlier month, not of this one', (select string_agg(title, ',') from app.todo where title like 'tr %month' and done_at is null), 'tr this month');

-- 4. staff requests
select set_config('app.staff_id', test.id('staff:TrSales')::text, true);
insert into app.todo (title, source, url) values ('TrSales asks for a number', 'tr_ask:1', '/staff/leads/x');
select test.eq('the Admins hear about a request, not the asker', (select count(*) filter (where s.name like 'TrAdmin%') || ' ' || count(*) filter (where s.name = 'TrSales') from app.alert a join app.staff s on s.id = a.staff_id where a.code = 'staff_request'), '2 0');
select set_config('app.staff_id', test.id('staff:TrAdmin')::text, true);
update app.todo set done_at = now() where source = 'tr_ask:1';
set constraints all immediate;
insert into app.todo (title, source) values ('TrSales asks with no page', 'tr_ask:2');
select test.eq('a request without a page is still written, and heard', (select count(*) from app.todo where source = 'tr_ask:2'), 1::bigint);
select test.eq('the asker hears that it was closed', (select count(*) from app.alert where code = 'staff_request_decided' and staff_id = test.id('staff:TrSales')), 1::bigint);
create table app.tr_refund (id int, amount_cents bigint, status text, asked_by uuid, decided_by uuid, why text);
create trigger tr_told after update of status on app.tr_refund for each row execute function app.ask_answered('refund', '/staff/approvals', 'why');
insert into app.tr_refund values (1, 12050, 'waiting', test.id('staff:TrSales')), (2, 100, 'waiting', test.id('staff:TrSales'));
update app.tr_refund set status = 'declined', decided_by = test.id('staff:TrAdmin'), why = 'The rental was used' where id = 1;
update app.tr_refund set status = 'approved', decided_by = test.id('staff:TrSales') where id = 2;
select test.eq('and the answer with its reason, never about their own decision', (select string_agg(title || ': ' || body, '|') from app.alert where url = '/staff/approvals' and staff_id = test.id('staff:TrSales')), 'Your refund request of $120.50 was declined: The rental was used');

-- 5. a fault that comes back
create function pg_temp.fault() returns uuid language plpgsql as $$
declare v uuid;
begin
  insert into app.heal_incident (fingerprint, source, key, title) values ('tr:fault', 'queue', 'tr', 'tr fault') returning id into v;
  perform app.heal_escalate(v, 'No safe fix is known for it.', now());
  return v;
end $$;
create temp table tr_i as select pg_temp.fault() as id;
create temp table tr_b as select bug_report_id as id from app.heal_incident where id = (select id from tr_i);
update app.heal_incident set status = 'healed', healed_at = now() where id = (select id from tr_i);
select test.eq('a quiet fault leaves its report open', (select status from app.bug_report where id = (select id from tr_b)), 'new');
create temp table tr_i2 as select pg_temp.fault() as id;
select test.eq('seen again, it stays one report', (select h.bug_report_id = (select id from tr_b) from app.heal_incident h where h.id = (select id from tr_i2)), true);
update app.bug_report set status = 'fixed', fixed_in = '1.2', status_changed_at = now() where id = (select id from tr_b);
select app.heal_report_back((select id from tr_i), now());
select test.eq('right after the fix nothing opens', (select status from app.bug_report where id = (select id from tr_b)), 'fixed');
select app.heal_report_back((select id from tr_i), now() + interval '23 hours');
select test.eq('nor while the emails from before the fix still count', (select status from app.bug_report where id = (select id from tr_b)), 'fixed');
select app.heal_report_back((select id from tr_i), now() + interval '25 hours');
select test.eq('later it opens again and says why', (select status || (admin_notes like '%the fault came back after 1.2.') from app.bug_report where id = (select id from tr_b)), 'triagedtrue');
update app.bug_report set status = 'wont_fix', status_changed_at = now() where id = (select id from tr_b);
select app.heal_report_back((select id from tr_i), now() + interval '25 hours');
select test.eq('one that will not be fixed stays decided', (select status from app.bug_report where id = (select id from tr_b)), 'wont_fix');
commit;
