-- 0005 the portal's own copies (D6) and the combined portal's reads (spec 6.6). The sync worker writes these every
-- 30 seconds from each business's /internal/v1/changes; the portal reads only this database, so a slow or stopped
-- business can never slow a page. Visibility is enforced here: every app.portal_* function takes the staff id and
-- returns only businesses where that person has an active membership (the owner sees all), and role-tagged rows only
-- for a matching role or an admin role.

create table hub.todo (
  business text not null references hub.business, ext_id text not null,
  kind text not null, title text not null, detail text,
  priority smallint not null default 2 check (priority between 1 and 3),
  due_at timestamptz, role text, assignee uuid references hub.staff,
  status text not null check (status in ('open','snoozed','done')),
  url text not null,
  opened_at timestamptz not null, closed_at timestamptz, synced_at timestamptz not null default now(),
  primary key (business, ext_id)
);
create index on hub.todo (assignee, status, due_at);
create index on hub.todo (business, status, priority, opened_at desc);
create table hub.alert (
  business text not null references hub.business, ext_id text not null,
  severity text not null check (severity in ('info','warn','urgent')),
  title text not null, detail text, role text, url text not null,
  raised_at timestamptz not null, cleared_at timestamptz, synced_at timestamptz not null default now(),
  primary key (business, ext_id)
);
create index on hub.alert (business, raised_at desc) where cleared_at is null;
create table hub.alert_seen (staff_id uuid not null references hub.staff, business text not null, ext_id text not null,
  seen_at timestamptz not null default now(), primary key (staff_id, business, ext_id));
create table hub.activity (
  id bigserial primary key,
  business text not null references hub.business, ext_id text not null,
  at timestamptz not null, actor_staff uuid references hub.staff, actor_label text not null,
  verb text not null, object_kind text not null, object_id text not null,
  summary text not null,
  url text, unique (business, ext_id)
);
create index on hub.activity (at desc);
create index on hub.activity (business, at desc);
create index on hub.activity (actor_staff, at desc);
create table hub.money_day (
  business text not null references hub.business, day date not null, currency char(3) not null,
  gross_cents bigint not null, refunds_cents bigint not null, fees_cents bigint not null,
  net_cents bigint not null, payouts_cents bigint not null, outstanding_cents bigint not null,
  orders_count int not null, synced_at timestamptz not null default now(),
  primary key (business, day, currency)
);
create table hub.count_now (
  business text not null references hub.business, metric text not null check (metric ~ '^[a-z][a-z0-9_]{1,40}$'), value bigint not null,
  synced_at timestamptz not null default now(), primary key (business, metric)
);
create table hub.sync_state (
  business text not null references hub.business, stream text not null check (stream in ('changes','money','meta','customers')),
  cursor text, last_ok_at timestamptz, last_error text, fail_count int not null default 0,
  last_try_at timestamptz,
  primary key (business, stream)
);

-- ------------------------------------------------------------------------------------------------ sync helpers
-- The small pure helpers below carry no SET clause on purpose: a function with one cannot be inlined, and they run per row.
-- No email address or phone number in a title or summary, whatever a business sends (7.2).
create function app._plain(p text, p_max int default 300) returns text language sql immutable as $$
  select left(regexp_replace(regexp_replace(coalesce(p, ''), '[^@\s<>()]+@[^@\s<>()]+\.[a-zA-Z]{2,}', '[email]', 'g'),
                             '\+?[0-9][0-9 ().-]{8,}[0-9]', '[phone]', 'g'), p_max);
$$;

-- A deep link stays inside the business's own site: a path is put on its public address, anything else becomes the
-- site's home page (no javascript:, no other host).
create function app._biz_url(p_business text, p_url text) returns text language sql stable set search_path = pg_catalog, public, pg_temp as $$
  select case
    when p_url ~ '^/[^/\\]' or p_url = '/' then b.public_url || p_url
    when p_url like b.public_url || '/%' then p_url
    else b.public_url || '/' end
  from hub.business b where b.slug = p_business;
$$;

create function app._staff_ref(p text) returns uuid language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select s.id from hub.staff s where p ~ '^[0-9a-f-]{36}$' and s.id = p::uuid;
$$;

create function app._sync_ok(p_business text, p_stream text, p_cursor text) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  insert into hub.sync_state as s (business, stream, cursor, last_ok_at, last_try_at, fail_count)
  values (p_business, p_stream, p_cursor, now(), now(), 0)
  on conflict (business, stream) do update set cursor = coalesce(excluded.cursor, s.cursor), last_ok_at = now(), last_try_at = now(),
     fail_count = 0, last_error = null;
  -- the first success clears the hub's own "not updating" alert
  update hub.alert set cleared_at = now() where business = p_business and ext_id = 'hub:sync:' || p_stream and cleared_at is null;
end $$;

-- What to fetch this tick, per business. Three failures in a row: every 2 minutes instead of every 30 seconds.
-- Money every 10 minutes, the role list (meta) and customers every 5 minutes.
create function app.sync_plan() returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('business', b.slug, 'streams', st.streams, 'cursor', c.cursor, 'customers_cursor', cu.cursor)
           order by b.sort, b.slug), '[]')
    from hub.business b
    left join hub.sync_state c on c.business = b.slug and c.stream = 'changes'
    left join hub.sync_state cu on cu.business = b.slug and cu.stream = 'customers'
    cross join lateral (
      select coalesce(jsonb_agg(x.stream order by x.ord), '[]') as streams
        from (values (1, 'changes', interval '0'), (2, 'money', interval '10 minutes'), (3, 'meta', interval '5 minutes'), (4, 'customers', interval '5 minutes')) x(ord, stream, every)
      left join hub.sync_state s on s.business = b.slug and s.stream = x.stream
       where s.business is null
          or (s.fail_count >= 3 and s.last_try_at < now() - interval '2 minutes')
          or (s.fail_count between 1 and 2)
          or (s.fail_count = 0 and (s.last_ok_at is null or s.last_ok_at <= now() - x.every))
    ) st
   where b.status <> 'paused' and exists (select 1 from hub.service_key k where k.business = b.slug and k.direction = 'hub_to_biz' and k.retired_at is null);
$$;

create function app.sync_failed(p_business text, p_stream text, p_error text) returns void language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_fails int;
begin
  insert into hub.sync_state as s (business, stream, fail_count, last_error, last_try_at)
  values (p_business, p_stream, 1, left(p_error, 300), now())
  on conflict (business, stream) do update set fail_count = s.fail_count + 1, last_error = left(p_error, 300), last_try_at = now()
  returning fail_count into v_fails;
  if v_fails = 3 then
    insert into hub.alert (business, ext_id, severity, title, detail, url, raised_at)
    select p_business, 'hub:sync:' || p_stream, 'warn', b.name || ' is not updating',
           'The hub could not read ' || p_stream || ' three times in a row; it keeps trying every 2 minutes. Last error: ' || left(p_error, 200),
           b.public_url || '/', now()
      from hub.business b where b.slug = p_business
    on conflict (business, ext_id) do update set cleared_at = null, raised_at = now(), detail = excluded.detail;
  end if;
end $$;

-- GET /internal/v1/changes: to-dos, alerts and activity changed since the cursor, and the tiles' counts.
create function app.sync_changes(p_business text, p jsonb, p_next_cursor text) returns jsonb language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
declare r jsonb; n_t int := 0; n_a int := 0; n_x int := 0;
begin
  if jsonb_typeof(p) <> 'object' then raise exception 'changes payload must be a JSON object' using errcode = '22023'; end if;
  for r in select * from jsonb_array_elements(coalesce(p -> 'todos', '[]')) loop
    insert into hub.todo as t (business, ext_id, kind, title, detail, priority, due_at, role, assignee, status, url, opened_at, closed_at, synced_at)
    values (p_business, r ->> 'id', left(coalesce(r ->> 'kind', 'todo'), 40), app._plain(r ->> 'title', 200), nullif(app._plain(r ->> 'detail', 500), ''),
            least(3, greatest(1, coalesce((r ->> 'priority')::int, 2))), (r ->> 'due_at')::timestamptz, nullif(r ->> 'role', ''),
            app._staff_ref(r ->> 'assignee_staff_id'),
            case when r ->> 'status' in ('open','snoozed','done') then r ->> 'status' else 'open' end,
            app._biz_url(p_business, r ->> 'url'), coalesce((r ->> 'opened_at')::timestamptz, now()), (r ->> 'closed_at')::timestamptz, now())
    on conflict (business, ext_id) do update set kind = excluded.kind, title = excluded.title, detail = excluded.detail, priority = excluded.priority,
       due_at = excluded.due_at, role = excluded.role, assignee = excluded.assignee, status = excluded.status, url = excluded.url,
       opened_at = excluded.opened_at, closed_at = excluded.closed_at, synced_at = now();
    n_t := n_t + 1;
  end loop;
  for r in select * from jsonb_array_elements(coalesce(p -> 'alerts', '[]')) loop
    continue when (r ->> 'id') like 'hub:%';
    insert into hub.alert (business, ext_id, severity, title, detail, role, url, raised_at, cleared_at, synced_at)
    values (p_business, r ->> 'id', case when r ->> 'severity' in ('info','warn','urgent') then r ->> 'severity' else 'info' end,
            app._plain(r ->> 'title', 200), nullif(app._plain(r ->> 'detail', 500), ''), nullif(r ->> 'role', ''), app._biz_url(p_business, r ->> 'url'),
            coalesce((r ->> 'raised_at')::timestamptz, now()), (r ->> 'cleared_at')::timestamptz, now())
    on conflict (business, ext_id) do update set severity = excluded.severity, title = excluded.title, detail = excluded.detail, role = excluded.role,
       url = excluded.url, raised_at = excluded.raised_at, cleared_at = excluded.cleared_at, synced_at = now();
    n_a := n_a + 1;
  end loop;
  for r in select * from jsonb_array_elements(coalesce(p -> 'activity', '[]')) loop
    insert into hub.activity (business, ext_id, at, actor_staff, actor_label, verb, object_kind, object_id, summary, url)
    values (p_business, r ->> 'id', coalesce((r ->> 'at')::timestamptz, now()), app._staff_ref(r ->> 'actor_staff_id'),
            app._plain(coalesce(r ->> 'actor_label', 'system'), 80), left(coalesce(r ->> 'verb', 'changed'), 40), left(coalesce(r ->> 'object_kind', 'item'), 40),
            left(coalesce(r ->> 'object_id', ''), 128), app._plain(r ->> 'summary', 300), case when r ? 'url' then app._biz_url(p_business, r ->> 'url') end)
    on conflict (business, ext_id) do nothing;
    n_x := n_x + 1;
  end loop;
  if jsonb_typeof(p -> 'counts') = 'object' then
    insert into hub.count_now as c (business, metric, value, synced_at)
    select p_business, k, (v #>> '{}')::bigint, now() from jsonb_each(p -> 'counts') e(k, v)
     where k ~ '^[a-z][a-z0-9_]{1,40}$' and jsonb_typeof(v) = 'number'
    on conflict (business, metric) do update set value = excluded.value, synced_at = now();
  end if;
  perform app._sync_ok(p_business, 'changes', p_next_cursor);
  return jsonb_build_object('todos', n_t, 'alerts', n_a, 'activity', n_x);
end $$;

-- GET /internal/v1/money/days: one row per day and currency, replaced.
create function app.sync_money(p_business text, p_rows jsonb) returns int language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare n int;
begin
  insert into hub.money_day as m (business, day, currency, gross_cents, refunds_cents, fees_cents, net_cents, payouts_cents, outstanding_cents, orders_count, synced_at)
  select p_business, (r ->> 'day')::date, upper(r ->> 'currency'), (r ->> 'gross_cents')::bigint, (r ->> 'refunds_cents')::bigint, (r ->> 'fees_cents')::bigint,
         (r ->> 'net_cents')::bigint, (r ->> 'payouts_cents')::bigint, (r ->> 'outstanding_cents')::bigint, (r ->> 'orders_count')::int, now()
    from jsonb_array_elements(coalesce(p_rows, '[]')) r
   where r ->> 'currency' ~ '^[A-Za-z]{3}$'
  on conflict (business, day, currency) do update set gross_cents = excluded.gross_cents, refunds_cents = excluded.refunds_cents, fees_cents = excluded.fees_cents,
     net_cents = excluded.net_cents, payouts_cents = excluded.payouts_cents, outstanding_cents = excluded.outstanding_cents, orders_count = excluded.orders_count, synced_at = now();
  get diagnostics n = row_count;
  perform app._sync_ok(p_business, 'money', null);
  return n;
end $$;

-- GET /internal/v1/meta: the business's roles. A role no membership uses any more is removed; one still held stays.
create function app.sync_meta(p_business text, p_meta jsonb) returns int language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare n int;
begin
  insert into hub.role_catalog as rc (business, role, label, description, is_admin, functions)
  select p_business, r ->> 'role', left(coalesce(r ->> 'label', r ->> 'role'), 60), left(coalesce(r ->> 'description', ''), 300),
         coalesce((r ->> 'is_admin')::boolean, false),
         coalesce((select array_agg(f) from jsonb_array_elements_text(coalesce(r -> 'functions', '[]')) f), '{}')
    from jsonb_array_elements(coalesce(p_meta -> 'roles', '[]')) r
   where r ->> 'role' ~ '^[a-z][a-z0-9_]{1,30}$'
  on conflict (business, role) do update set label = excluded.label, description = excluded.description, is_admin = excluded.is_admin, functions = excluded.functions
  where (rc.label, rc.description, rc.is_admin, rc.functions) is distinct from (excluded.label, excluded.description, excluded.is_admin, excluded.functions);
  get diagnostics n = row_count;
  delete from hub.role_catalog rc where rc.business = p_business
     and rc.role not in (select r ->> 'role' from jsonb_array_elements(coalesce(p_meta -> 'roles', '[]')) r where r ? 'role')
     and not exists (select 1 from hub.membership m where m.business = rc.business and m.role = rc.role)
     and not exists (select 1 from hub.hire_candidate h where h.business = rc.business and h.role = rc.role);
  perform app._sync_ok(p_business, 'meta', null);
  return n;
end $$;

-- GET /internal/v1/customers/changes: the directory's keys and links (rules in app._directory_apply).
create function app.sync_customers(p_business text, p_rows jsonb, p_next_cursor text) returns int language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
declare r jsonb; n int := 0;
begin
  for r in select * from jsonb_array_elements(coalesce(p_rows, '[]')) limit 200 loop
    perform app._directory_apply(p_business, r);
    n := n + 1;
  end loop;
  perform app._sync_ok(p_business, 'customers', p_next_cursor);
  return n;
end $$;

-- ------------------------------------------------------------------------------------------------ portal reads
-- The business day is Toronto's (the businesses' own money days are Toronto days too).
create function app._today() returns date language sql stable as $$
  select (now() at time zone 'America/Toronto')::date;
$$;
create function app._row_visible(p_role text, v_role text, v_admin boolean) returns boolean language sql immutable as $$
  select p_role is null or v_admin or p_role = v_role;
$$;
-- Money: the owner and admin roles, or the finance role.
create function app._money_ok(v_role text, v_admin boolean) returns boolean language sql immutable as $$
  select v_admin or v_role = 'finance';
$$;

create function app.portal_me(p_staff uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select jsonb_build_object(
    'is_owner', (select is_owner from hub.staff where id = p_staff),
    'businesses', coalesce((select jsonb_agg(jsonb_build_object('slug', b.slug, 'name', b.name, 'role', v.role, 'is_admin', v.is_admin,
                                   'money', app._money_ok(v.role, v.is_admin), 'public_url', b.public_url, 'status', b.status) order by b.sort, b.slug)
                              from app._vis(p_staff) v join hub.business b on b.slug = v.business), '[]'),
    'unseen_alerts', (select count(*) from app._vis(p_staff) v join hub.alert a on a.business = v.business and a.cleared_at is null
                       and app._row_visible(a.role, v.role, v.is_admin)
                      where not exists (select 1 from hub.alert_seen s where s.staff_id = p_staff and s.business = a.business and s.ext_id = a.ext_id)));
$$;

-- Today: one column per business, with how fresh it is and whether it stopped updating.
create function app.portal_today(p_staff uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'slug', b.slug, 'name', b.name, 'role', v.role, 'status', b.status, 'public_url', b.public_url,
      'synced_at', ss.last_ok_at, 'not_updating', coalesce(ss.fail_count >= 3, false), 'never_synced', ss.last_ok_at is null,
      'counts', (select coalesce(jsonb_object_agg(c.metric, c.value), '{}') from hub.count_now c where c.business = b.slug),
      'todos', (select coalesce(jsonb_agg(x order by x.priority, x.due_at nulls last, x.opened_at), '[]') from (
                  select t.ext_id as id, t.title, t.priority, t.due_at, t.url, t.opened_at, t.role, t.assignee = p_staff as mine
                    from hub.todo t where t.business = b.slug and t.status = 'open' and app._row_visible(t.role, v.role, v.is_admin)
                   order by t.priority, t.due_at nulls last, t.opened_at limit 5) x),
      'open_todos', (select count(*) from hub.todo t where t.business = b.slug and t.status = 'open' and app._row_visible(t.role, v.role, v.is_admin)),
      'alerts', (select coalesce(jsonb_agg(x order by x.sev, x.raised_at desc), '[]') from (
                  select a.ext_id as id, a.severity, a.title, a.url, a.raised_at, case a.severity when 'urgent' then 1 when 'warn' then 2 else 3 end as sev
                    from hub.alert a where a.business = b.slug and a.cleared_at is null and app._row_visible(a.role, v.role, v.is_admin)
                   order by sev, a.raised_at desc limit 5) x),
      'money', case when app._money_ok(v.role, v.is_admin) then jsonb_build_object(
                  'today', (select coalesce(jsonb_agg(jsonb_build_object('currency', m.currency, 'net_cents', m.net_cents, 'orders', m.orders_count)), '[]')
                              from hub.money_day m where m.business = b.slug and m.day = app._today()),
                  'week', (select coalesce(jsonb_agg(jsonb_build_object('currency', w.currency, 'net_cents', w.net, 'orders', w.orders)), '[]')
                             from (select m.currency, sum(m.net_cents)::bigint as net, sum(m.orders_count)::bigint as orders
                                     from hub.money_day m where m.business = b.slug and m.day > app._today() - 7 group by m.currency) w)) end)
    order by b.sort, b.slug), '[]')
    from app._vis(p_staff) v join hub.business b on b.slug = v.business
    left join hub.sync_state ss on ss.business = b.slug and ss.stream = 'changes';
$$;

create function app.portal_todos(p_staff uuid, p_business text default null, p_role text default null, p_assignee text default null,
                                 p_status text default 'open') returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_agg(x order by x.priority, x.due_at nulls last, x.opened_at), '[]') from (
    select t.business, b.name as business_name, t.ext_id as id, t.kind, t.title, t.detail, t.priority, t.due_at, t.role, t.status, t.url, t.opened_at, t.closed_at,
           t.assignee, s.name as assignee_name, t.synced_at
      from app._vis(p_staff) v join hub.todo t on t.business = v.business and app._row_visible(t.role, v.role, v.is_admin)
      join hub.business b on b.slug = t.business left join hub.staff s on s.id = t.assignee
     where (p_business is null or t.business = p_business) and (p_role is null or t.role = p_role)
       and (p_assignee is null or (p_assignee = 'me' and t.assignee = p_staff) or (p_assignee = 'none' and t.assignee is null) or t.assignee::text = p_assignee)
       and (p_status is null or t.status = p_status)
     order by t.priority, t.due_at nulls last, t.opened_at limit 500) x;
$$;

-- After a business accepted an action, the copy changes at once (the next sync confirms it).
create function app.todo_after_action(p_staff uuid, p_business text, p_ext_id text, p_action text, p_params jsonb, p_audit_id text, p_request_id text)
returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if p_business not in (select business from app._vis(p_staff)) then raise exception 'No access.' using errcode = '42501'; end if;
  perform app._act(p_staff);
  if p_action = 'todo.close' then update hub.todo set status = 'done', closed_at = now() where business = p_business and ext_id = p_ext_id;
  elsif p_action = 'todo.snooze' then update hub.todo set status = 'snoozed' where business = p_business and ext_id = p_ext_id;
  elsif p_action = 'todo.assign' then update hub.todo set assignee = app._staff_ref(p_params ->> 'staff_id') where business = p_business and ext_id = p_ext_id;
  end if;
  perform app._audit_write('action_sent', p_business, split_part(p_action, '.', 1), p_ext_id,
                           jsonb_build_object('action', p_action, 'audit_id', p_audit_id, 'request_id', p_request_id));
end $$;

create function app.portal_alerts(p_staff uuid, p_open boolean default true) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_agg(x order by x.sev, x.raised_at desc), '[]') from (
    select a.business, b.name as business_name, a.ext_id as id, a.severity, a.title, a.detail, a.role, a.url, a.raised_at, a.cleared_at,
           case a.severity when 'urgent' then 1 when 'warn' then 2 else 3 end as sev,
           exists (select 1 from hub.alert_seen s where s.staff_id = p_staff and s.business = a.business and s.ext_id = a.ext_id) as seen
      from app._vis(p_staff) v join hub.alert a on a.business = v.business and app._row_visible(a.role, v.role, v.is_admin)
      join hub.business b on b.slug = a.business
     where (p_open and a.cleared_at is null) or (not p_open and a.cleared_at > now() - interval '7 days')
     order by sev, a.raised_at desc limit 300) x;
$$;

create function app.alert_mark_seen(p_staff uuid, p_business text default null, p_ext_id text default null) returns int language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
declare n int;
begin
  insert into hub.alert_seen (staff_id, business, ext_id)
  select p_staff, a.business, a.ext_id from app._vis(p_staff) v join hub.alert a on a.business = v.business and app._row_visible(a.role, v.role, v.is_admin)
   where a.cleared_at is null and (p_business is null or (a.business = p_business and a.ext_id = p_ext_id))
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

create function app.portal_activity(p_staff uuid, p_business text default null, p_actor uuid default null, p_before bigint default null)
returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_agg(x order by x.at desc, x.id desc), '[]') from (
    select a.id, a.business, b.name as business_name, a.at, a.actor_staff, a.actor_label, a.verb, a.object_kind, a.object_id, a.summary, a.url
      from app._vis(p_staff) v join hub.activity a on a.business = v.business join hub.business b on b.slug = a.business
     where (p_business is null or a.business = p_business) and (p_actor is null or a.actor_staff = p_actor) and (p_before is null or a.id < p_before)
     order by a.at desc, a.id desc limit 100) x;
$$;

-- Money: per business and currency over the range, plus the days, for finance and admin roles only.
create function app.portal_money(p_staff uuid, p_from date, p_to date) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  with vis as (select v.business from app._vis(p_staff) v where app._money_ok(v.role, v.is_admin)),
  m as (select * from hub.money_day m where m.business in (select business from vis) and m.day between p_from and least(p_to, p_from + 400))
  select jsonb_build_object(
    'totals', (select coalesce(jsonb_agg(x order by x.business, x.currency), '[]') from (
                 select m.business, b.name as business_name, m.currency, sum(gross_cents)::bigint as gross_cents, sum(refunds_cents)::bigint as refunds_cents,
                        sum(fees_cents)::bigint as fees_cents, sum(net_cents)::bigint as net_cents, sum(payouts_cents)::bigint as payouts_cents,
                        (array_agg(outstanding_cents order by day desc))[1] as outstanding_cents, sum(orders_count)::bigint as orders_count, max(m.synced_at) as synced_at
                   from m join hub.business b on b.slug = m.business group by m.business, b.name, m.currency) x),
    'all', (select coalesce(jsonb_agg(x order by x.currency), '[]') from (
              select currency, sum(net_cents)::bigint as net_cents, sum(gross_cents)::bigint as gross_cents, sum(orders_count)::bigint as orders_count from m group by currency) x),
    'days', (select coalesce(jsonb_agg(x order by x.day desc, x.currency), '[]') from (
               select day, currency, sum(net_cents)::bigint as net_cents, sum(orders_count)::bigint as orders_count from m group by day, currency) x),
    'businesses', (select coalesce(jsonb_agg(business), '[]') from vis));
$$;

select app._lock_tables();
select app.attach_audit();
select app._grant_server();
