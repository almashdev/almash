-- 0027 (Almash REQ-102; from CarmaCars 6341 and REQ-1145): the role agents run on the Almash server, so their accounts and keys are
-- made there too, in one step, and no person signs in as an agent or copies a key. For each role given a hash:
--   1. the agent's staff account (agent-<role>@agents.invalid, active, no password that can match: it never signs in) is made once
--      and joined to every live business except CarmaCars and PiggyBank with that business's first non-admin role, so it reads the
--      shared line as staff do (app._vis), and nothing an Admin could do;
--   2. the role's key hash is replaced (the earlier key stops at once).
-- The secrets are made on the server and only their SHA-256 comes here. Not callable by the web server (name starts with "_"): the
-- agents' server script runs it (scripts/agents/make-keys.sh). Test: db/tests/21_role_agents.sql.
create function app._agent_setup_make(p_hashes jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r hub.agent_role; v_s uuid; v_done text[] := '{}'; v_owner uuid := (select id from hub.staff where is_owner and status = 'active');
begin
  if jsonb_typeof(p_hashes) <> 'object' then raise exception 'Send a hash for each role' using errcode = '22023'; end if;
  for r in select * from hub.agent_role order by role loop
    if coalesce(p_hashes ->> r.role, '') !~ '^[0-9a-f]{64}$' then continue; end if;
    v_s := r.staff_id;
    if v_s is null then
      insert into hub.staff (email, name, password_hash, status) values ('agent-' || r.role || '@agents.invalid', left('Agent ' || r.label, 120), '!', 'active')
      on conflict (email) do update set status = 'active', ended_at = null returning id into v_s;
    end if;
    insert into hub.membership (staff_id, business, role, granted_by)
    select v_s, b.slug, (select c.role from hub.role_catalog c where c.business = b.slug and not c.is_admin order by c.role limit 1), v_owner
      from hub.business b
     where b.status <> 'paused' and b.slug not in ('carmacars', 'piggybank')
       and exists (select 1 from hub.role_catalog c where c.business = b.slug and not c.is_admin)
    on conflict (staff_id, business) do nothing;
    update hub.agent_role set staff_id = v_s, key_hash = p_hashes ->> r.role, updated_at = now(), updated_by = v_owner where role = r.role;
    perform app._audit_write('agent_key_make', null, 'agent_role', r.role, '{"by":"server"}');
    v_done := v_done || r.role;
  end loop;
  return jsonb_build_object('ok', true, 'roles', to_jsonb(v_done));
end $$;
revoke all on function app._agent_setup_make(jsonb) from public;
