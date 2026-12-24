-- 0034: what running the hub as every role found (REQ-116, REQ-038).
-- Changes to what people may see and do, and to what the feed survives; no table is removed.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- 1. Unanswered and Search show an approval only to the people whose Inbox shows it: they used the rule for To dos, where
--    "no role" means everyone, so Sales read admin and money approvals there.
select pg_temp.patch_fn('app.portal_unanswered(uuid)'::regprocedure, $o$a.status = 'pending' and app._row_visible(a.role, v.role, v.is_admin)$o$, $n$a.status = 'pending' and app._approval_visible(a.role, a.money, v.role, v.is_admin)$n$);
select pg_temp.patch_fn('app.portal_search(uuid,text)'::regprocedure, $o$join hub.approval a on a.business = v.business and app._row_visible(a.role, v.role, v.is_admin)$o$, $n$join hub.approval a on a.business = v.business and a.status <> 'gone' and app._approval_visible(a.role, a.money, v.role, v.is_admin)$n$);

-- 2. A To do is changed only by a person who can see it. The hub asks before it sends anything to the business.
create function app.todo_check(p_staff uuid, p_business text, p_ext_id text) returns void language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_status text;
begin
  select t.status into v_status from app._vis(p_staff) v join hub.todo t on t.business = v.business and app._row_visible(t.role, v.role, v.is_admin)
   where t.business = p_business and t.ext_id = p_ext_id;
  if v_status is null then raise exception 'You do not have access to that To do.' using errcode = '42501'; end if;
  if v_status = 'done' then raise exception 'That To do is already closed.' using errcode = '22023'; end if;
end $$;
alter table hub.todo add column snoozed_until timestamptz;
-- the hub's own To dos that were snoozed before now have no date: they come back at once
update hub.todo set snoozed_until = now() where ext_id like 'hub:%' and status = 'snoozed';
create or replace function app.todo_after_action(p_staff uuid, p_business text, p_ext_id text, p_action text, p_params jsonb, p_audit_id text, p_request_id text) returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if p_business not in (select business from app._vis(p_staff)) then raise exception 'No access.' using errcode = '42501'; end if;
  if p_action like 'todo.%' and exists (select 1 from app._vis(p_staff) v join hub.todo t on t.business = v.business and not app._row_visible(t.role, v.role, v.is_admin)
                                         where t.business = p_business and t.ext_id = p_ext_id) then
    raise exception 'You do not have access to that To do.' using errcode = '42501';
  end if;
  perform app._act(p_staff);
  if p_action = 'todo.close' then update hub.todo set status = 'done', closed_at = now(), snoozed_until = null where business = p_business and ext_id = p_ext_id;
  elsif p_action = 'todo.snooze' then
    update hub.todo set status = 'snoozed', snoozed_until = least(coalesce((p_params ->> 'until')::timestamptz, now() + interval '1 day'), now() + interval '7 days') where business = p_business and ext_id = p_ext_id;
  elsif p_action = 'todo.assign' then update hub.todo set assignee = app._staff_ref(p_params ->> 'staff_id') where business = p_business and ext_id = p_ext_id;
  end if;
  perform app._audit_write('action_sent', p_business, split_part(p_action, '.', 1), p_ext_id,
                           jsonb_build_object('action', p_action, 'audit_id', p_audit_id, 'request_id', p_request_id));
end $$;
-- a snoozed To do of the hub comes back at the time the person chose; a business's own comes back with its feed
select pg_temp.patch_fn('app.tick_clean()'::regprocedure, $o$  return jsonb_build_object('codes'$o$,
  $n$  update hub.todo set status = 'open', snoozed_until = null where ext_id like 'hub:%' and status = 'snoozed' and snoozed_until <= now();
  return jsonb_build_object('codes'$n$);
select pg_temp.patch_fn('app.growth_tick(timestamptz)'::regprocedure, $o$ext_id like 'hub:growth:promo:%' and status = 'snoozed'$o$, $n$ext_id like 'hub:growth:promo:%' and status = 'snoozed' and coalesce(snoozed_until, p_now) <= p_now$n$);

-- 3. Who decides an application: the hub only for its own applicants. A business approval whose id starts the same way
--    goes to that business (app.approval_check answers 'hire' or 'hub').
select pg_temp.patch_fn('app.approval_check(uuid,text,text)'::regprocedure, $o$  if v_decide is null then$o$,
  $n$  if v_decide is null and exists (select 1 from app._vis(p_staff) v join hub.hire_candidate h on h.business = v.business and v.is_admin
                                   where h.business = p_business and 'application:' || h.id = p_ext_id) then return 'hire'; end if;
  if v_decide is null then$n$);

-- 4. Earnings: the hub only ever read the last four days, so "this month" and "a year" were four days long. Once a day
--    the worker reads the whole range; the cursor holds the day of the last full read.
select pg_temp.patch_fn('app.sync_plan()'::regprocedure, $o$    cross join lateral ($o$, $n$    left join hub.sync_state mo on mo.business = b.slug and mo.stream = 'money'
    cross join lateral ($n$);
select pg_temp.patch_fn('app.sync_plan()'::regprocedure, $o$'customers_cursor', cu.cursor)$o$, $n$'customers_cursor', cu.cursor, 'money_cursor', mo.cursor)$n$);
drop function app.sync_money(text, jsonb);
create function app.sync_money(p_business text, p_rows jsonb, p_cursor text default null) returns integer language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare n int;
begin
  if jsonb_typeof(p_rows) <> 'array' then raise exception 'money days must be a list' using errcode = '22023'; end if;
  insert into hub.money_day as m (business, day, currency, gross_cents, refunds_cents, fees_cents, net_cents, payouts_cents, outstanding_cents, orders_count, synced_at)
  select p_business, (r ->> 'day')::date, upper(r ->> 'currency'), (r ->> 'gross_cents')::bigint, (r ->> 'refunds_cents')::bigint, (r ->> 'fees_cents')::bigint,
         (r ->> 'net_cents')::bigint, (r ->> 'payouts_cents')::bigint, (r ->> 'outstanding_cents')::bigint, (r ->> 'orders_count')::int, now()
    from jsonb_array_elements(p_rows) r
   where r ->> 'currency' ~ '^[A-Za-z]{3}$'
  on conflict (business, day, currency) do update set gross_cents = excluded.gross_cents, refunds_cents = excluded.refunds_cents, fees_cents = excluded.fees_cents,
     net_cents = excluded.net_cents, payouts_cents = excluded.payouts_cents, outstanding_cents = excluded.outstanding_cents, orders_count = excluded.orders_count, synced_at = now();
  get diagnostics n = row_count;
  perform app._sync_ok(p_business, 'money', p_cursor);
  return n;
end $$;

-- 5. One bad row never stops a business's feed: it is left out, counted, and named on the Businesses page.
create function app._feed_list(p jsonb) returns jsonb language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end;
$$;
-- A date nobody can read is no date: the row still arrives.
create function app._feed_time(p text) returns timestamptz language plpgsql stable set search_path = pg_catalog, pg_temp as $$
begin return nullif(p, '')::timestamptz; exception when data_exception then return null; end $$;
-- A To do or an alert that could not be taken in is itself an alert, for 7 days.
create function app._feed_left_out(p_business text, p_kind text, r jsonb, p_error text) returns void language sql security definer set search_path = pg_catalog, public, pg_temp as $$
  insert into hub.alert (business, ext_id, severity, title, detail, url, raised_at)
  select b.slug, 'hub:feed:' || p_kind || ':' || left(coalesce(r ->> 'id', '?'), 128), 'warn', 'The hub could not read ' || case when p_kind = 'todo' then 'a To do' else 'an alert' end || ' of ' || b.name,
         app._plain(coalesce(r ->> 'title', 'It has no title') || '. Open it in the business. Reason: ' || p_error, 500), b.public_url || '/', now()
    from hub.business b where b.slug = p_business
  on conflict (business, ext_id) do update set cleared_at = null, raised_at = now(), detail = excluded.detail;
$$;
create or replace function app.sync_changes(p_business text, p jsonb, p_next_cursor text) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r jsonb; n_t int := 0; n_a int := 0; n_x int := 0; n_bad int := 0; v_err text;
begin
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'changes payload must be a JSON object' using errcode = '22023'; end if;
  for r in select * from jsonb_array_elements(app._feed_list(p -> 'todos')) loop
    continue when (r ->> 'id') like 'hub:%';
    begin
      insert into hub.todo as t (business, ext_id, kind, title, detail, priority, due_at, role, assignee, status, url, opened_at, closed_at, synced_at)
      values (p_business, r ->> 'id', left(coalesce(r ->> 'kind', 'todo'), 40), app._plain(r ->> 'title', 200), nullif(app._plain(r ->> 'detail', 500), ''),
              app._feed_priority(r ->> 'priority'), app._feed_time(r ->> 'due_at'), nullif(r ->> 'role', ''),
              app._staff_ref(r ->> 'assignee_staff_id'),
              case when r ->> 'status' in ('open','snoozed','done') then r ->> 'status' else 'open' end,
              app._biz_url(p_business, r ->> 'url'), coalesce(app._feed_time(r ->> 'opened_at'), now()), app._feed_time(r ->> 'closed_at'), now())
      on conflict (business, ext_id) do update set kind = excluded.kind, title = excluded.title, detail = excluded.detail, priority = excluded.priority,
         due_at = excluded.due_at, role = excluded.role, assignee = excluded.assignee, status = excluded.status, url = excluded.url,
         opened_at = excluded.opened_at, closed_at = excluded.closed_at, synced_at = now();
      n_t := n_t + 1;
    exception when data_exception or integrity_constraint_violation then n_bad := n_bad + 1; v_err := 'a To do: ' || sqlerrm; perform app._feed_left_out(p_business, 'todo', r, sqlerrm);
    end;
  end loop;
  for r in select * from jsonb_array_elements(app._feed_list(p -> 'alerts')) loop
    continue when (r ->> 'id') like 'hub:%';
    begin
      insert into hub.alert (business, ext_id, severity, title, detail, role, url, raised_at, cleared_at, synced_at)
      values (p_business, r ->> 'id', app._feed_severity(r ->> 'severity'),
              app._plain(r ->> 'title', 200), nullif(app._plain(r ->> 'detail', 500), ''), nullif(r ->> 'role', ''), app._biz_url(p_business, r ->> 'url'),
              coalesce(app._feed_time(r ->> 'raised_at'), now()), app._feed_time(r ->> 'cleared_at'), now())
      on conflict (business, ext_id) do update set severity = excluded.severity, title = excluded.title, detail = excluded.detail, role = excluded.role,
         url = excluded.url, raised_at = excluded.raised_at, cleared_at = excluded.cleared_at, synced_at = now();
      n_a := n_a + 1;
    exception when data_exception or integrity_constraint_violation then n_bad := n_bad + 1; v_err := 'an alert: ' || sqlerrm; perform app._feed_left_out(p_business, 'alert', r, sqlerrm);
    end;
  end loop;
  for r in select * from jsonb_array_elements(app._feed_list(p -> 'activity')) loop
    begin
      insert into hub.activity (business, ext_id, at, actor_staff, actor_label, verb, object_kind, object_id, summary, url)
      values (p_business, r ->> 'id', coalesce(app._feed_time(r ->> 'at'), now()), app._staff_ref(r ->> 'actor_staff_id'),
              app._plain(coalesce(r ->> 'actor_label', 'system'), 80), left(coalesce(r ->> 'verb', 'changed'), 40), left(coalesce(r ->> 'object_kind', 'item'), 40),
              left(coalesce(r ->> 'object_id', ''), 128), app._plain(r ->> 'summary', 300), case when r ? 'url' then app._biz_url(p_business, r ->> 'url') end)
      on conflict (business, ext_id) do nothing;
      n_x := n_x + 1;
    exception when data_exception or integrity_constraint_violation then n_bad := n_bad + 1; v_err := 'an activity row: ' || sqlerrm;
    end;
  end loop;
  if jsonb_typeof(p -> 'counts') = 'object' then
    insert into hub.count_now as c (business, metric, value, synced_at)
    select p_business, k, round((v #>> '{}')::numeric)::bigint, now() from jsonb_each(p -> 'counts') e(k, v)
     where k ~ '^[a-z][a-z0-9_]{1,40}$' and jsonb_typeof(v) = 'number'
    on conflict (business, metric) do update set value = excluded.value, synced_at = now();
  end if;
  update hub.alert set cleared_at = now() where business = p_business and ext_id like 'hub:feed:%' and cleared_at is null and raised_at < now() - interval '7 days';
  perform app._sync_ok(p_business, 'changes', p_next_cursor);
  if n_bad > 0 then update hub.sync_state set last_error = left(n_bad || ' rows left out, the last one ' || v_err, 300) where business = p_business and stream = 'changes'; end if;
  return jsonb_build_object('todos', n_t, 'alerts', n_a, 'activity', n_x, 'left_out', n_bad);
end $$;

-- 6. Activity: "Older" continues where the page ended. It was ordered by time and paged by id, so rows were skipped or shown twice.
select pg_temp.patch_fn('app.portal_activity(uuid,text,uuid,bigint)'::regprocedure, $o$(p_before is null or a.id < p_before)$o$,
  $n$(p_before is null or (a.at, a.id) < (select o.at, o.id from hub.activity o where o.id = p_before))$n$);

select app._lock_tables();
select app.attach_audit();
revoke all on function app.todo_check(uuid,text,text), app.sync_money(text,jsonb,text), app._feed_list(jsonb), app._feed_time(text), app._feed_left_out(text,text,jsonb,text) from public;
-- by name, as in 0030: app._grant_server() would also open the reply watch's hooks
grant execute on function app.todo_check(uuid,text,text), app.sync_money(text,jsonb,text) to hub_app;
