-- 0025 (REQ-099): the role agents' runner reports its monthly API spend. At 75% (warn) and 90% (pause) of the plan's credit it calls
-- the step "spend", which raises one hub alert for each level and credit period, so the Admin hears about it even when no item
-- is waiting. The step works for an agent that is switched off. Tests: hub/db/tests/21_role_agents.sql.
-- Same step as CarmaCars 6340. app.agent_op is replaced with its own live definition, two texts added.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.agent_op(text, text, jsonb)'::regprocedure,
  $o$'thread', 'finish') then$o$, $n$'thread', 'finish', 'spend') then$n$);

select pg_temp.patch_fn('app.agent_op(text, text, jsonb)'::regprocedure,
  $o$  -- the runner lists what this role must learn$o$,
  $n$  -- the spend alert: one hub alert for each level (warn, pause) and credit period
  if p_op = 'spend' then
    if a ->> 'level' not in ('warn', 'pause') then return jsonb_build_object('ok', false, 'status', 400, 'error', 'level must be warn or pause'); end if;
    v_biz := coalesce((select slug from hub.business where slug = 'almash'), (select slug from hub.business order by sort, slug limit 1));
    if v_biz is null then return jsonb_build_object('ok', true, 'alert', false); end if;
    insert into hub.alert (business, ext_id, severity, title, detail, url, raised_at)
    values (v_biz, 'hub:agent-spend:' || (a ->> 'level') || ':' || case when a ->> 'period' ~ '^[0-9-]{10}$' then a ->> 'period' else '' end,
      case when a ->> 'level' = 'pause' then 'urgent' else 'warn' end,
      case when a ->> 'level' = 'pause' then 'Agents paused: the monthly API credit is nearly used' else 'Agents have used 75% of the monthly API credit' end,
      format('The %s agent runner reports $%s of the $%s monthly credit used (period from %s). %s', r.label,
        case when a ->> 'spent' ~ '^[0-9]{1,6}(\.[0-9]{1,4})?$' then a ->> 'spent' else '?' end,
        case when a ->> 'credit' ~ '^[0-9]{1,6}$' then a ->> 'credit' else '?' end,
        case when a ->> 'period' ~ '^[0-9-]{10}$' then a ->> 'period' else '?' end,
        case when a ->> 'level' = 'pause' then 'The agents take no new work until the credit resets or the Admin raises the limit; waiting items are handed to people.' else 'At 90% the agents pause.' end),
      '/agents', now())
    on conflict (business, ext_id) do nothing;
    return jsonb_build_object('ok', true, 'alert', true);
  end if;

  -- the runner lists what this role must learn$n$);
