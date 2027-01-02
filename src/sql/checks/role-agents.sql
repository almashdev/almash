-- The check every business runs on its own agents (REQ-050), from a file in db/tests:
--   \ir ../../node_modules/@almash/kit/src/sql/checks/role-agents.sql
-- It makes the agents' accounts itself. It fails when a staff role has no agent, a listed tool does not exist behind the door,
-- a read refuses its role, or a tool or a message could move money or skip the records.
-- Before it, set the staff roles of the business:  select set_config('agents.roles', 'admin,sales', false);
-- Every tool with fields carries a sample in the agents file: for a read, values that work on an empty or seeded database; for a
-- write, values that reach the function (a refusal in plain words is fine, "not available" or a database error is not).
select test.eq('every staff role has an agent', (select string_agg(role, ',' order by role) from app.agent_role r where to_jsonb(r) ->> 'staff_role' is null), (select string_agg(x, ',' order by x) from unnest(string_to_array(current_setting('agents.roles'), ',')) x));
-- to_jsonb: a business without sql/five-agents.sql.tmpl has no desks and no new agent (staff_role) yet. Its "agents.roles" stays the list of staff roles
select test.eq('five agents, every other row is a desk of one', (select count(*) from app.agent_role r where to_jsonb(r) ->> 'team' is not null), 5::bigint) where exists (select 1 from app.agent_role r where coalesce(to_jsonb(r) ->> 'team', to_jsonb(r) ->> 'gone_to') is not null);
select test.eq('every agent is off until an Admin switches it on', (select count(*) from app.agent_role where enabled), 0::bigint);
select test.eq('every agent has tools to read and to act', (select string_agg(r.role, ',') from app.agent_role r where (select count(*) from app.agent_tool t where t.role = r.role and t.call like '%\_read') < 3 or not exists (select 1 from app.agent_tool t where t.role = r.role and t.call like '%\_do')), null);
select test.eq('every agent has an academy path to pass', (select string_agg(role, ',') from app.agent_role where (app._agent_ready(role) ->> 'sections')::int = 0), null);
select test.eq('every record a write needs can be read', (select string_agg(t.role || '.' || t.tool || ':' || n, ', ') from app.agent_tool t, unnest(t.needs) n where not exists (select 1 from app.agent_tool x where x.role = t.role and x.tag = n and x.call like '%\_read')), null);
select test.eq('every required field and message field is listed', (select string_agg(t.role || '.' || t.tool, ', ') from app.agent_tool t where not t.params ?& t.required or (t.body_key is not null and not (t.params ? t.body_key and (t.params ? t.target_key or t.fixed ? t.target_key)))), null);
select test.eq('the administrators'' agent only previews', (select string_agg(role, ',') from app.agent_role where role in ('admin', 'super_admin') and not preview_only), null);
select test.eq('the rules and briefs have no long dash, email address or phone number', (select string_agg(x, ',') from (select 'rules' x, rules b from app.agent_setting union all select role, brief from app.agent_role) q where b ~ ('[' || chr(8211) || chr(8212) || ']') or b ~* '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}' or b ~ '\d{3}[ .-]\d{3}[ .-]\d{4}'), null);
-- to_jsonb: a business without sql/agent-undo.sql.tmpl has no such column yet. An undo with no table only says "already sent"
select test.eq('every undo names a table and columns that exist', (select string_agg(format('%s.%s: %s', t.role, t.tool, x), ', ') from app.agent_tool t cross join lateral (select case when to_jsonb(t) #>> '{undo,table}' is not null then to_jsonb(t) -> 'undo' end u) q
  cross join lateral (select jsonb_array_elements_text(coalesce(q.u -> 'cols', '[]')) x union all select coalesce(q.u ->> 'by', 'id') union all select q.u ->> 'label') c
  where q.u is not null and x is not null and not exists (select 1 from pg_attribute a where a.attrelid = to_regclass(q.u ->> 'table') and a.attname = x and a.attnum > 0 and not a.attisdropped)), null);
select test.eq('and is found by a field the tool takes', (select string_agg(t.role || '.' || t.tool, ', ') from app.agent_tool t where to_jsonb(t) #>> '{undo,table}' is not null and not t.params ? coalesce(to_jsonb(t) #>> '{undo,key}', 'id')), null);
select app._agent_setup_make((select jsonb_object_agg(role, md5(role) || md5(role)) from app.agent_role));
create function pg_temp.agent_tools() returns setof text language plpgsql as $$
declare r app.agent_role; t app.agent_tool; e app.agent_item; v jsonb; m text;
begin
  for r in select * from app.agent_role order by role loop
    insert into app.agent_item (role, source, title, status, claimed_at) values (r.role, 'staff', 'Tool check', 'running', now()) returning * into e;
    -- the records first, so a write is judged on its own
    for t in select * from app.agent_tool x where x.role = r.role order by (x.call like '%\_do'), x.tool loop
      if t.call like '%\_do' then
        insert into app.agent_call (item_id, tool, tag, hash, state, answer) select e.id, 'check', n, 'x', 'read', t.sample::text from unnest(t.needs) n;
      end if;
      v := app._agent_call(r, e, t.tool, t.sample, false); m := v ->> 'message';
      if t.call like '%\_read' and v ? 'refused' then return next format('%s.%s: %s', r.role, t.tool, m);
      elsif v ? 'refused' and (m ~* '(is not available|does not exist|violates|invalid input syntax|cannot cast|null value|permission denied|There is no "|^"[a-z_]+" is needed|malformed)' or m ~* 'for (administrators|admin|finance|sales|operations|staff) ?(staff|only)?') then
        return next format('%s.%s: %s', r.role, t.tool, m);
      end if;
    end loop;
    perform 1 from app._agent_work(r.role); -- the waiting list runs for this role
    delete from app.agent_item where id = e.id;
  end loop;
end $$;
select test.eq('every tool of every agent works in its role', (select string_agg(x, E'\n') from pg_temp.agent_tools() x), null);
select test.eq('and none of them changed or queued anything', (select count(*) from app.agent_item), 0::bigint);
