-- 0046 (REQ-050): a call or a text that a hub agent gives to a person, or stops on, opens one To do. Until now only a note on the
-- thread said so, and an item the agent stopped on three times said nothing at all.
-- One To do for each thread and role: a second hand-back of the same thread changes its words and opens no second one. It closes by
-- itself when nothing on the thread waits any more. A text that already has its "waits for a reply" To do (0028) keeps that one.
-- Tests: hub/db/tests/21_role_agents.sql.
create function app._agent_item_todo() returns trigger language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_biz text; v_label text;
begin
  if new.thread_id is null or new.source <> 'line' or not exists (select 1 from hub.comms_event e
       where e.thread_id = new.thread_id and e.direction = 'in' and e.status in ('missed', 'received') and e.handled_at is null)
     or exists (select 1 from hub.todo t where t.ext_id = 'hub:reply:text:' || new.thread_id and t.status <> 'done') then return null; end if;
  select coalesce(
    (select m.business from hub.phone_thread_match m where m.thread_id = new.thread_id and app._line_biz(m.business) order by m.filed_at desc, m.business limit 1),
    (select b.slug from hub.business b where b.slug = 'almash'), (select b.slug from hub.business b order by b.sort, b.slug limit 1)) into v_biz;
  if v_biz is null then return null; end if;
  select r.label into v_label from hub.agent_role r where r.role = new.role;
  insert into hub.todo as t (business, ext_id, kind, title, detail, priority, status, url, opened_at)
  values (v_biz, 'hub:agent:' || new.role || ':' || new.thread_id, 'agent_handback',
          left(case new.status when 'failed' then 'The agent stopped: ' else 'Needs a person: ' end || new.title, 140),
          left(format('%s (%s agent). ', new.number, v_label) || coalesce(new.outcome, 'Open the thread and answer.'), 2000), 1, 'open', '/phone?thread=' || new.thread_id, now())
  on conflict (business, ext_id) do update set title = excluded.title, detail = excluded.detail, synced_at = now(),
     opened_at = case when t.status = 'done' then now() else t.opened_at end, closed_at = null,
     status = case when t.status = 'done' then 'open' else t.status end;
  return null;
end $$;
create trigger agent_item_todo after update of status on hub.agent_item for each row
  when (new.status in ('handed_back', 'failed') and old.status is distinct from new.status) execute function app._agent_item_todo();

create function app._agent_todo_close() returns trigger language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if not exists (select 1 from hub.comms_event e where e.thread_id = new.thread_id and e.direction = 'in' and e.status in ('missed', 'received') and e.handled_at is null) then
    update hub.todo set status = 'done', closed_at = now(), synced_at = now()
     where ext_id = any (select 'hub:agent:' || r.role || ':' || new.thread_id from hub.agent_role r) and status <> 'done';
  end if;
  return null;
end $$;
create trigger agent_todo_close after update of handled_at on hub.comms_event for each row
  when (new.handled_at is not null and old.handled_at is null) execute function app._agent_todo_close();
create index todo_ext_id_agent on hub.todo (ext_id) where ext_id like 'hub:agent:%';
revoke all on function app._agent_item_todo(), app._agent_todo_close() from public;
