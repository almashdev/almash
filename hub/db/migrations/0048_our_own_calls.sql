-- 0048 (REQ-143): our own outgoing call that nobody picked up is never a missed call of the customer, whatever the phone system names it, and
-- the hub's agents serve callers first near the spend limit. docs/changes/hub-0048.md. Tests: hub/db/tests/37_missed_calls.sql, 21_role_agents.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- the direction we stored when the call began decides, not the name of a later event
create function app._own_call() returns trigger language plpgsql set search_path = pg_catalog, public, pg_temp as $$
begin new.status := 'ended'; return new; end $$;
create trigger comms_event_own_call before insert or update of status on hub.comms_event for each row
  when (new.channel = 'call' and new.direction = 'out' and new.status = 'missed') execute function app._own_call();
update hub.comms_event set status = 'ended' where channel = 'call' and direction = 'out' and status = 'missed';

select pg_temp.patch_fn('app.agent_op(text, text, jsonb)'::regprocedure, $o$status = 'queued' order by priority$o$,
  $n$status = 'queued' and (source = 'line' or p_args -> 'waiting' is distinct from 'true'::jsonb) order by priority$n$);

revoke all on function app._own_call() from public;
