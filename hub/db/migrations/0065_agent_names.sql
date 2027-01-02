-- 0065 (REQ-162): the hub's three agents have the names of the agents that do the same work in a business. For the staff only: the label
-- is read on the Agents page, in a To do, in an alert and in the agent's own brief. No customer page, text or email holds it.
-- docs/changes/hub-0065.md. Test: hub/db/tests/21_role_agents.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

update hub.agent_role r set label = n.label, updated_at = now()
  from (values ('line', 'Olivia (callers we know)'), ('leads', 'Felix (new callers and leads)'), ('admin', 'Gordon (general hub tasks)')) n(role, label)
 where r.role = n.role;

-- "HA-12, Olivia (callers we know). ..." where it said "HA-12 (Shared line: answers for a known caller agent). ..."
select pg_temp.patch_fn('app._agent_item_todo()'::regprocedure, $o$'%s (%s agent). '$o$, $n$'%s, %s. '$n$);
