-- kit agent undo (REQ-112): what a confirmed call changed is kept, an Admin puts it back once, and only when nothing else happened to it since.
select test.suite('kit agent undo');
select test.mk_staff('AuAdmin', 'admin'), test.mk_staff('AuSales', 'sales');
create table app.au_lead (id uuid primary key default gen_random_uuid(), name text, status text not null default 'new', lost_why text, lost_at timestamptz, amount integer default 5, said text);
grant all on app.au_lead to kit_owner, service_role;
insert into app.au_lead (id, name) select ('00000000-0000-4000-8000-00000000000' || g)::uuid, 'Lead ' || g from generate_series(1, 6) g;
create or replace function app._agent_own(p_staff uuid, p_name text, p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  case p_name
    when 'lead' then return (select to_jsonb(l) from app.au_lead l where l.id = (p ->> 'id')::uuid);
    when 'lead_status' then update app.au_lead set status = p ->> 'status', lost_at = case when p ->> 'status' = 'lost' then now() end where id = (p ->> 'id')::uuid; return '{"ok": true}';
    when 'lead_close' then update app.au_lead set status = 'lost' where id = (p ->> 'id')::uuid; update app.todo set done_at = now() where source = 'au:' || (p ->> 'id') and done_at is null;
      if p ? 'tell' then insert into app.notification_outbox (to_address, subject, html, body_text, category) values ('x@example.test', 's', 'h', 'b', 'transactional'); end if; return '{"ok": true}';
    when 'lead_note' then return '{"ok": true}';
    else raise exception 'That action is not available.' using errcode = '42883';
  end case;
end $$;
create or replace function app._agent_undone(p_staff uuid, p_table text, p_id text, p_text text) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin update app.au_lead set said = p_text where id = p_id::uuid; end $$;
create function pg_temp.seed(p_undo jsonb) returns void language sql as $$
  select app._agent_seed(jsonb_build_object('business', 'Kit', 'rules', 'Be kind.', 'roles', jsonb_build_array(jsonb_build_object('role', 'sales', 'label', 'Sales', 'brief', repeat('Answer the lead. ', 5), 'tools', jsonb_build_array(
    '{"tool": "lead", "call": "own_read", "name": "lead", "about": "One lead", "params": {"id": {}}, "required": ["id"], "tag": "lead"}'::jsonb,
    '{"tool": "lead_note", "call": "own_do", "name": "lead_note", "about": "A note on it", "params": {"id": {}, "note": {}}, "needs": ["lead"], "undo": {"table": "app.au_lead", "label": "name", "path": "/staff/leads/{id}"}}'::jsonb,
    '{"tool": "lead_checkin", "call": "own_do", "name": "lead_note", "about": "Emails the page", "params": {"id": {}}, "needs": ["lead"], "undo": {"sent": true}}'::jsonb,
    '{"tool": "lead_close", "call": "own_do", "name": "lead_close", "about": "Closes it, with its To do", "params": {"id": {}, "tell": {}}, "needs": ["lead"], "undo": {"table": "app.au_lead", "label": "name", "cols": ["status"]}}'::jsonb,
    '{"tool": "lead_remind", "call": "own_do", "name": "lead_note", "about": "Emails a reminder", "params": {"id": {}}, "needs": ["lead"]}'::jsonb,
    '{"tool": "lead_status", "call": "own_do", "name": "lead_status", "about": "Its state", "params": {"id": {}, "status": {}}, "needs": ["lead"]}'::jsonb || jsonb_build_object('undo', p_undo)))))) $$;
select test.throws('an undo never sets an amount', $$select pg_temp.seed('{"table": "app.au_lead", "cols": ["amount"]}')$$, 'agent_tool_undo');
select test.throws('nor a note', $$select pg_temp.seed('{"table": "app.au_lead", "cols": ["notes"]}')$$, 'agent_tool_undo');
select test.throws('nor a rate', $$select pg_temp.seed('{"table": "app.au_lead", "cols": ["daily_rate"]}')$$, 'agent_tool_undo');
select test.throws('it names a table', $$select pg_temp.seed('{"cols": ["status"]}')$$, 'agent_tool_undo');
select test.lives('a tool may say it has none', $$select pg_temp.seed('null')$$);
select test.throws('nor leads out of the site', $$select pg_temp.seed('{"table": "app.au_lead", "cols": ["status"], "path": "https://evil.example"}')$$, 'agent_tool_undo');
select pg_temp.seed('{"table": "app.au_lead", "cols": ["status", "lost_why", "lost_at"], "label": "name", "path": "/staff/leads/{id}"}');
insert into app.agent_item (role, source, title, status, claimed_at) values ('sales', 'staff', 'Undo test', 'running', now());
create function pg_temp.tool(t text, p jsonb, c boolean default true) returns jsonb language sql volatile as $$
  select app._agent_call((select r from app.agent_role r where role = 'sales'), (select e from app.agent_item e where title = 'Undo test'), t, p, c) $$;
create function pg_temp.lead(n integer) returns jsonb language sql as $$ select jsonb_build_object('id', '00000000-0000-4000-8000-00000000000' || n) $$;
create function pg_temp.lose(n integer) returns text language sql volatile as $$
  select pg_temp.tool('lead', pg_temp.lead(n), false); select pg_temp.tool('lead_status', pg_temp.lead(n) || '{"status": "lost"}', false); select pg_temp.tool('lead_status', pg_temp.lead(n) || '{"status": "lost"}');
  select max(id)::text from app.agent_call where state = 'done' $$;
create function pg_temp.did(p_id text) returns jsonb language sql volatile as $$ select x from jsonb_array_elements(app.agent_overview(test.id('staff:AuAdmin')) -> 'did') x where x ->> 'id' = p_id $$;
create function pg_temp.undo(p_id text, p_as text default 'AuAdmin') returns jsonb language sql volatile as $$ select app.agent_desk_do(test.id('staff:' || p_as), 'undo', jsonb_build_object('id', p_id)) $$;
create temp table c as select pg_temp.lose(1) as id;
grant select on c to public;
select test.eq('the change is listed with its record and its page', (select pg_temp.did(id) - 'at' - 'number' - 'before' - 'after' from c), (select jsonb_build_object('id', id, 'role', 'sales', 'tool', 'lead_status', 'label', 'Lead 1', 'path', '/staff/leads/00000000-0000-4000-8000-000000000001', 'why', null, 'undone', null) from c));
select test.eq('and what it was', (select pg_temp.did(id) #>> '{before,status}' || ':' || (pg_temp.did(id) #>> '{after,status}') from c), 'new:lost');
select test.eq('a preview keeps nothing', (select count(*) from app.agent_call where state = 'preview' and (before is not null or after is not null)), 0::bigint);
select test.eq('staff see no list of changes', app.agent_overview(test.id('staff:AuSales')) -> 'did', '[]'::jsonb);
select test.throws('and undo nothing', format($$select pg_temp.undo(%L, 'AuSales')$$, (select id from c)), 'administrators');
set timezone to 'America/Toronto';
select test.eq('an Admin puts it back, whatever clock the session has', (select pg_temp.undo(id) ->> 'ok' from c), 'true');
set timezone to 'UTC';
select test.eq('every column of it', (select status || ':' || (lost_at is null)::text from app.au_lead where name = 'Lead 1'), 'new:true');
select test.eq('with a line on the record', (select said from app.au_lead where name = 'Lead 1'), 'Undid what the agent changed. Status: lost to new.');
select test.eq('and in the audit log', (select count(*) from app.audit_log where action = 'agent_undo'), 1::bigint);
select test.eq('the list says who undid it', (select pg_temp.did(id) #>> '{undone,by}' is not null from c), true);
select test.throws('once', format('select pg_temp.undo(%L)', (select id from c)), 'already undone');
-- a business whose status goes only forward: its guard lets this one record back, and nothing else
create function app.au_forward() returns trigger language plpgsql as $$ begin
  if old.status = 'lost' and new.status = 'new' and not app._agent_undoing('app.au_lead', new.id::text) then raise exception 'It goes only forward.'; end if; return new; end $$;
create trigger au_forward before update on app.au_lead for each row execute function app.au_forward();
update c set id = pg_temp.lose(6);
select test.throws('a guard still refuses a person', $$update app.au_lead set status = 'new' where name = 'Lead 6'$$, 'only forward');
begin;
select set_config('app.agent_undo', (select id from c) || '|app.au_lead|00000000-0000-4000-8000-000000000006', true);
select test.throws('and a session that only writes the setting', $$update app.au_lead set status = 'new' where name = 'Lead 6'$$, 'only forward');
commit;
begin;
select test.eq('an undo passes it', (select pg_temp.undo(id) ->> 'ok' from c), 'true');
select test.eq('and the way is closed again in the same transaction', current_setting('app.agent_undo', true), '');
commit;
drop trigger au_forward on app.au_lead; drop function app.au_forward();
update c set id = pg_temp.lose(2);
update app.au_lead set status = 'contacted' where name = 'Lead 2';
select test.throws('not when it was changed since', format('select pg_temp.undo(%L)', (select id from c)), 'changed again since');
select test.eq('and the refusal leaves it open to undo later', (select count(*) from app.agent_undo where call_id = (select id::bigint from c)), 0::bigint);
select pg_temp.tool('lead_note', pg_temp.lead(2) || '{"note": "x"}', false), pg_temp.tool('lead_note', pg_temp.lead(2) || '{"note": "x"}');
select test.eq('a note is listed with its record and stays', (select pg_temp.did(max(id)::text) ->> 'label' || ':' || (pg_temp.did(max(id)::text) ->> 'why') from app.agent_call where state = 'done'), 'Lead 2:A note stays on the record');
select pg_temp.tool('lead_remind', pg_temp.lead(2), false), pg_temp.tool('lead_remind', pg_temp.lead(2));
select test.eq('a reminder that went out says so', (select pg_temp.did(max(id)::text) ->> 'why' from app.agent_call where state = 'done'), 'Already sent');
select pg_temp.tool('lead_checkin', pg_temp.lead(2), false), pg_temp.tool('lead_checkin', pg_temp.lead(2));
select test.eq('and so does a tool whose name does not', (select pg_temp.did(max(id)::text) ->> 'why' from app.agent_call where state = 'done'), 'Already sent');
-- the To do that the same call closed opens again with the undo, and a call that wrote to the person has none
insert into app.todo (title, source) values ('Answer lead 5', 'au:00000000-0000-4000-8000-000000000005'), ('Answer lead 6', 'au:00000000-0000-4000-8000-000000000006');
update app.au_lead set status = 'new' where name in ('Lead 5', 'Lead 6');
select pg_temp.tool('lead', pg_temp.lead(5), false), pg_temp.tool('lead_close', pg_temp.lead(5), false), pg_temp.tool('lead_close', pg_temp.lead(5));
select test.eq('its To do is closed', (select count(*) from app.todo where source like 'au:%5' and done_at is null), 0::bigint);
select pg_temp.undo((select max(id)::text from app.agent_call where state = 'done'));
select test.eq('and open again after the undo', (select count(*) from app.todo where source like 'au:%5' and done_at is null), 1::bigint);
select pg_temp.tool('lead', pg_temp.lead(6), false), pg_temp.tool('lead_close', pg_temp.lead(6) || '{"tell": "yes"}', false), pg_temp.tool('lead_close', pg_temp.lead(6) || '{"tell": "yes"}');
select test.eq('it wrote to the person: already sent', (select pg_temp.did(max(id)::text) ->> 'why' from app.agent_call where state = 'done'), 'Already sent');
delete from app.todo where source like 'au:%';
update c set id = pg_temp.lose(3);
delete from app.au_lead where name = 'Lead 3';
select test.throws('not when the record is gone', format('select pg_temp.undo(%L)', (select id from c)), 'record is gone');
update c set id = pg_temp.lose(4);
create function app.au_tell() returns trigger language plpgsql as $$ begin insert into app.notification_outbox (to_address, subject, html, body_text, category) values ('x@example.test', 's', 'h', 'b', 'transactional'); return new; end $$;
create trigger au_tell after update on app.au_lead for each row when (new.status = 'new') execute function app.au_tell();
select test.throws('not when it would write to a customer', format('select pg_temp.undo(%L)', (select id from c)), 'write to a customer');
drop trigger au_tell on app.au_lead; drop function app.au_tell();
create function app.au_keep() returns trigger language plpgsql as $$ begin new.status := 'contacted'; return new; end $$;
create trigger au_keep before update on app.au_lead for each row when (new.status = 'new') execute function app.au_keep();
select test.throws('not when the business''s rules set something else', format('select pg_temp.undo(%L)', (select id from c)), 'cannot be put back');
drop trigger au_keep on app.au_lead; drop function app.au_keep();
-- the table moves on: the page still shows, and the agent still works
update c set id = pg_temp.lose(5);
alter table app.au_lead add constraint au_status check (status <> 'new') not valid;
select test.throws('not when the old value is no longer allowed', format('select pg_temp.undo(%L)', (select id from c)), 'cannot be put back');
alter table app.au_lead drop constraint au_status;
alter table app.au_lead alter column status drop default;
alter table app.au_lead alter column status type integer using length(status);
select test.eq('a column of another type says so', (select pg_temp.did(id) ->> 'why' from c), 'The old values no longer fit the record');
alter table app.au_lead alter column status type text using status::text;
select test.throws('a made up number is refused', $$select pg_temp.undo('1; drop')$$, 'no longer exists');
select test.eq('nobody calls them from outside', (select bool_or(has_function_privilege(x, p.oid, 'execute')) from pg_proc p, unnest(array['anon', 'authenticated']) x where p.pronamespace = 'app'::regnamespace and p.proname like '\_agent\_%'), false);
create table app.au_secret (id text primary key, v text);
revoke all on app.au_secret from service_role;
set role service_role;
select test.throws('and the server role reads no table through them that it cannot read itself', $$select app._agent_record('{"table": "app.au_secret"}', '{"id": "1"}')$$, 'permission denied');
select test.eq('a record that cannot be read stops no call', app._agent_keep('{"table": "app.au_secret", "cols": ["v"]}', '{"id": "1"}', true), null);
reset role;
drop table app.au_secret;
delete from app.agent_item;
drop table app.au_lead;
