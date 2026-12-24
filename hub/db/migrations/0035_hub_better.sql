-- 0041: the improvements built from the REQ-116 ideas list (docs/almash-port/hub-improvements-dec24.md): health per business,
-- monthly goals, saved views, the weekly summary, a person's calls and texts, teammates, and each person's own devices.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into hub.setting (key, value) values
  ('leads.cold_hours', '48'),                                          -- an open lead with no contact for this long is going cold
  ('digest.weekly', '{"on": true, "at": "08:00"}') on conflict (key) do nothing;   -- Mondays, only to people who switched it on

-- ---------------------------------------------------------------------------------------- is each business up
create table hub.biz_health (
  business   text primary key references hub.business,
  up         boolean not null,
  since      timestamptz not null default now(),                       -- when it last went up or down
  checked_at timestamptz not null default now(),
  version    text check (length(version) <= 80),
  version_at timestamptz,                                              -- when the hub first saw this version: the last deploy
  schema     text check (length(schema) <= 20),
  db_schema  text check (length(db_schema) <= 20),
  message    text check (length(message) <= 300)
);
insert into app.audit_exempt (table_name, why) values ('biz_health', 'a copy of each business''s health answer, refreshed every 5 minutes');

create function app.health_due() returns text[] language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(array_agg(b.slug order by b.sort, b.slug), '{}') from hub.business b left join hub.biz_health h on h.business = b.slug
   where b.status <> 'paused' and (h.checked_at is null or h.checked_at < now() - interval '5 minutes' or (not h.up and h.checked_at < now() - interval '1 minute'))
     and exists (select 1 from hub.service_key k where k.business = b.slug and k.direction = 'hub_to_biz' and k.retired_at is null);
$$;
create function app.health_save(p_business text, p_up boolean, p jsonb) returns void language sql security definer set search_path = pg_catalog, public, pg_temp as $$
  insert into hub.biz_health as h (business, up, version, version_at, schema, db_schema, message)
  values (p_business, p_up, left(p ->> 'version', 80), case when p ->> 'version' is not null then now() end, left(p ->> 'schema', 20), left(p ->> 'db_schema', 20), left(p ->> 'message', 300))
  on conflict (business) do update set up = excluded.up, since = case when h.up = excluded.up then h.since else now() end, checked_at = now(),
     version_at = case when excluded.version is null or excluded.version is not distinct from h.version then h.version_at else now() end,
     version = coalesce(excluded.version, h.version), schema = coalesce(excluded.schema, h.schema), db_schema = coalesce(excluded.db_schema, h.db_schema), message = excluded.message;
$$;

-- One row per business the person is an admin of: up, version, last sync, last paid day, and the jobs whose last run failed.
create function app.brand_health(p_staff uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('business', b.slug, 'name', b.name, 'up', h.up, 'since', h.since, 'checked_at', h.checked_at, 'version', h.version, 'version_at', h.version_at,
      'schema', h.schema, 'db_schema', h.db_schema, 'message', case when h.up then null else h.message end,
      'last_sync', (select s.last_ok_at from hub.sync_state s where s.business = b.slug and s.stream = 'changes'),
      'last_paid_day', (select max(m.day) from hub.money_day m where m.business = b.slug and m.gross_cents > 0),
      'failing', (select coalesce(jsonb_agg(jsonb_build_object('job', f.job, 'at', f.at, 'note', f.note) order by f.at desc), '[]') from (
          select j.job, coalesce(j.finished_at, j.started_at) as at, j.note from (select distinct on (r.job) r.* from hub.job_runs r where r.business = b.slug order by r.job, r.started_at desc) j where j.ok is false
          union all
          select 'reading ' || s.stream, s.last_try_at, s.last_error from hub.sync_state s where s.business = b.slug and s.fail_count >= 3) f))
      order by b.sort, b.slug), '[]')
    from app._vis(p_staff) v join hub.business b on b.slug = v.business left join hub.biz_health h on h.business = b.slug where v.is_admin;
$$;

-- ---------------------------------------------------------------------------------------- monthly goals
create table hub.money_goal (
  business    text not null references hub.business,
  currency    char(3) not null default 'CAD' check (currency ~ '^[A-Z]{3}$'),
  month_cents bigint not null check (month_cents between 100 and 100000000000),
  set_by      uuid not null references hub.staff,
  updated_at  timestamptz not null default now(),
  primary key (business, currency)
);
create index on hub.money_goal (set_by);
-- the owner sets a goal for net earnings in a month; zero takes it away
create function app.goal_save(p_actor uuid, p_business text, p_currency text, p_month_cents bigint) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  perform app._require_owner(p_actor); perform app._act(p_actor);
  if coalesce(p_month_cents, 0) = 0 then delete from hub.money_goal where business = p_business and currency = upper(p_currency); return; end if;
  insert into hub.money_goal (business, currency, month_cents, set_by) values (p_business, upper(p_currency), p_month_cents, p_actor)
  on conflict (business, currency) do update set month_cents = excluded.month_cents, set_by = excluded.set_by, updated_at = now();
end $$;
-- this month so far, the same days of last month, the goal, and the month this pace leads to
create function app.portal_goals(p_staff uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  with d as (select app._today() as t, date_trunc('month', app._today())::date as m0, (date_trunc('month', app._today()) - interval '1 month')::date as p0,
                    extract(day from app._today())::int as dom, extract(day from date_trunc('month', app._today()) + interval '1 month - 1 day')::int as days),
  vis as (select v.business from app._vis(p_staff) v where app._money_ok(v.role, v.is_admin)),
  cur as (select m.business, m.currency::text as currency, sum(m.net_cents) filter (where m.day >= d.m0) as net,
                 sum(m.net_cents) filter (where m.day between d.p0 and least(d.p0 + d.dom - 1, d.m0 - 1)) as prev
            from hub.money_day m, d where m.business in (select business from vis) and m.day between d.p0 and d.t group by 1, 2),
  k as (select business, currency from cur union select g.business, g.currency::text from hub.money_goal g where g.business in (select business from vis))
  select coalesce(jsonb_agg(jsonb_build_object('business', k.business, 'name', b.name, 'currency', k.currency, 'net_cents', coalesce(c.net, 0)::bigint, 'prev_cents', c.prev::bigint,
      'goal_cents', g.month_cents, 'pace_cents', round(coalesce(c.net, 0) / d.dom * d.days)::bigint, 'day', d.dom, 'days', d.days) order by b.sort, b.slug, k.currency), '[]')
    from k cross join d join hub.business b on b.slug = k.business left join cur c on c.business = k.business and c.currency = k.currency
    left join hub.money_goal g on g.business = k.business and g.currency = k.currency;
$$;

-- ---------------------------------------------------------------------------------------- saved views
create table hub.saved_view (
  id       uuid primary key default gen_random_uuid(),
  staff_id uuid not null references hub.staff on delete cascade,
  path     text not null check (path in ('/leads', '/orders', '/todos', '/money', '/reports', '/activity')),
  name     text not null check (length(btrim(name)) between 1 and 40),
  -- filters only: a word search could hold a customer's name, so q is refused
  query    text not null check (query ~ '^[a-z]+=[A-Za-z0-9_-]+(&[a-z]+=[A-Za-z0-9_-]+){0,7}$' and query !~ '(^|&)q='),
  created_at timestamptz not null default now(),
  unique (staff_id, path, name)
);
create function app.view_save(p_staff uuid, p_path text, p_name text, p_query text) returns uuid language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v uuid;
begin
  if not app._is_team(p_staff) then raise exception 'No access.' using errcode = '42501'; end if;
  perform app._act(p_staff);
  if (select count(*) from hub.saved_view where staff_id = p_staff) >= 30 then raise exception 'You have 30 saved views. Remove one first.' using errcode = '22023'; end if;
  insert into hub.saved_view (staff_id, path, name, query) values (p_staff, p_path, btrim(p_name), p_query)
  on conflict (staff_id, path, name) do update set query = excluded.query returning id into v;
  return v;
exception when check_violation then raise exception 'Choose at least one filter first, then save it with a short name.' using errcode = '22023';
end $$;
create function app.view_drop(p_staff uuid, p_id uuid) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  perform app._act(p_staff);
  delete from hub.saved_view where id = p_id and staff_id = p_staff;
  if not found then raise exception 'That view is gone.' using errcode = 'P0002'; end if;
end $$;
create function app.views_mine(p_staff uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'path', path, 'name', name, 'query', query) order by path, name), '[]') from hub.saved_view where staff_id = p_staff;
$$;

-- ---------------------------------------------------------------------------------------- the weekly summary
-- One week, Monday to Sunday, for each business the person is an admin of; only this week and the last one (To dos and
-- alerts older than 14 days are cleaned up). Money only where the person may see it.
create function app.week_summary(p_staff uuid, p_last boolean default true) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  with w as (select app._week_of(now()) - case when p_last then 7 else 0 end as d0),
  r as (select d0, d0 + 6 as d1, (d0::timestamp at time zone 'America/Toronto') as t0, ((d0 + 7)::timestamp at time zone 'America/Toronto') as t1 from w)
  select jsonb_build_object('from', (select d0 from r), 'to', (select d1 from r), 'businesses', coalesce((select jsonb_agg(jsonb_build_object('slug', b.slug, 'name', b.name,
      'money', case when app._money_ok(v.role, v.is_admin) then (select coalesce(jsonb_agg(jsonb_build_object('currency', x.currency, 'net_cents', x.net, 'prev_cents', x.prev, 'orders', x.orders) order by x.currency), '[]') from (
          select m.currency, coalesce(sum(m.net_cents) filter (where m.day >= r.d0), 0)::bigint as net, (sum(m.net_cents) filter (where m.day < r.d0))::bigint as prev, coalesce(sum(m.orders_count) filter (where m.day >= r.d0), 0)::bigint as orders
            from hub.money_day m where m.business = b.slug and m.day between r.d0 - 7 and r.d1 group by m.currency) x) end,
      'todos_done', (select count(*) from hub.todo t where t.business = b.slug and t.status = 'done' and t.closed_at >= r.t0 and t.closed_at < r.t1),
      'todos_open', (select count(*) from hub.todo t where t.business = b.slug and t.status = 'open'),
      'todos_late', (select count(*) from hub.todo t where t.business = b.slug and t.status = 'open' and t.due_at < now()),
      'approved', (select count(*) from hub.approval a where a.business = b.slug and a.status in ('approved', 'declined') and a.decided_at >= r.t0 and a.decided_at < r.t1),
      'waiting', (select count(*) from hub.approval a where a.business = b.slug and a.status = 'pending'),
      'alerts', (select count(*) from hub.alert a where a.business = b.slug and a.severity <> 'info' and a.raised_at >= r.t0 and a.raised_at < r.t1),
      'counts', (select coalesce(jsonb_agg(jsonb_build_object('metric', c.metric, 'first', c.first, 'last', c.last) order by c.metric), '[]') from (
          select d.metric, (array_agg(d.value order by d.day))[1] as first, (array_agg(d.value order by d.day desc))[1] as last from hub.count_day d where d.business = b.slug and d.day between r.d0 and r.d1 group by d.metric) c))
      order by b.sort, b.slug) from r cross join app._vis(p_staff) v join hub.business b on b.slug = v.business where v.is_admin), '[]'));
$$;
alter table hub.notify_pref add column digest_weekly boolean not null default false;
select pg_temp.patch_fn('app.notify_get(uuid)'::regprocedure, $o$    'locked',$o$, $n$    'digest_weekly', coalesce((select digest_weekly from hub.notify_pref where staff_id = p_actor), false),
    'locked',$n$);
select pg_temp.patch_fn('app.notify_get(uuid)'::regprocedure, $o$'zone', 'America/Toronto'$o$, $n$'weekly', (select value ->> 'at' from hub.setting where key = 'digest.weekly'), 'zone', 'America/Toronto'$n$);
select pg_temp.patch_fn('app.notify_set(uuid,jsonb)'::regprocedure, $o$(staff_id, digest_morning, digest_eod, updated_at)$o$, $n$(staff_id, digest_morning, digest_eod, digest_weekly, updated_at)$n$);
select pg_temp.patch_fn('app.notify_set(uuid,jsonb)'::regprocedure, $o$coalesce((p ->> 'digest_eod')::boolean, false), now())$o$, $n$coalesce((p ->> 'digest_eod')::boolean, false), coalesce((p ->> 'digest_weekly')::boolean, false), now())$n$);
select pg_temp.patch_fn('app.notify_set(uuid,jsonb)'::regprocedure, $o$digest_eod = excluded.digest_eod,$o$, $n$digest_eod = excluded.digest_eod, digest_weekly = excluded.digest_weekly,$n$);

-- Monday's email, to an owner or admin who switched it on: counts and a link, never an amount (the rule of every hub email)
create function app.weekly_queue(p_now timestamptz default now()) returns integer language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare c jsonb := app._setting('digest.weekly'); v_local timestamp := p_now at time zone 'America/Toronto'; s hub.staff; w jsonb; b jsonb; v_paras text[]; n int := 0; v_hub text := replace(app._welcome_url(), '/welcome', '');
begin
  if not coalesce((c ->> 'on')::boolean, false) or extract(isodow from v_local) <> 1 or v_local::time < coalesce((c ->> 'at')::time, '08:00') then return 0; end if;
  for s in select x.* from hub.staff x join hub.notify_pref p on p.staff_id = x.id and p.digest_weekly where x.status = 'active' and x.totp_confirmed_at is not null and app._is_admin(x.id)
            and not exists (select 1 from hub.email_outbox o where o.dedupe_key = 'digest:weekly:' || x.id || ':' || v_local::date) loop
    w := app.week_summary(s.id); v_paras := array[]::text[];
    for b in select * from jsonb_array_elements(w -> 'businesses') loop
      v_paras := v_paras || ((b ->> 'name') || ': ' || (b ->> 'todos_done') || ' To dos done, ' || (b ->> 'todos_open') || ' open, ' || (b ->> 'approved') || ' decisions made, ' || (b ->> 'waiting') || ' waiting.');
    end loop;
    continue when cardinality(v_paras) = 0;
    perform app._mail(s.id, 'staff_digest_weekly', 'Your week at Almash', 'Last week, ' || split_part(s.name, ' ', 1), v_paras, 'Open the week', v_hub || '/week', 'digest:weekly:' || s.id || ':' || v_local::date);
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------------------------------- one person across businesses
-- The calls and texts of one directory person, for staff on the shared line who may see that person. No message text: the thread has it.
create function app.person_calls(p_staff uuid, p_person uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_agg(x order by x.at desc), '[]') from (
    select e.at, e.channel, e.direction, e.status, e.thread_id from hub.phone_thread t join hub.comms_event e on e.thread_id = t.id
     where t.person_id = p_person and app._on_line(p_staff)
       and exists (select 1 from hub.person_link l join app._vis(p_staff) v on v.business = l.business where l.person_id = p_person)
     order by e.at desc limit 30) x;
$$;

-- Who works in each business this person is an admin of: the names a lead or a To do can be given to.
create function app.portal_team(p_staff uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_object_agg(x.business, x.people), '{}') from (
    select v.business, (select coalesce(jsonb_agg(jsonb_build_array(s.id, s.name) order by s.name), '[]') from hub.staff s
              where s.status = 'active' and (s.is_owner or exists (select 1 from hub.membership m where m.staff_id = s.id and m.business = v.business and m.status = 'active' and m.role <> 'demo_reviewer'))) as people
      from app._vis(p_staff) v where v.is_admin) x;
$$;

-- The roles a person may hire for: every business for the owner, their own for an admin (the form asked an admin to type a role's code).
create function app.hire_role_options(p_staff uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('business', r.business, 'role', r.role, 'label', r.label) order by b.sort, r.is_admin desc, r.label), '[]')
    from hub.role_catalog r join hub.business b on b.slug = r.business where app._hire_ok(p_staff, r.business) and r.role <> 'demo_reviewer';
$$;

-- ---------------------------------------------------------------------------------------- my own devices
create function app.my_sessions(p_staff uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'created_at', x.created_at, 'last_seen_at', x.last_seen_at, 'user_agent', x.user_agent) order by x.last_seen_at desc), '[]')
    from hub.session x where x.staff_id = p_staff and x.revoked_at is null and x.expires_at > now() and x.aal = 'aal2';
$$;
create function app.my_session_end(p_staff uuid, p_session uuid) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  perform app._act(p_staff);
  update hub.session set revoked_at = now(), revoke_reason = 'self' where id = p_session and staff_id = p_staff and revoked_at is null;
  if not found then raise exception 'That device is already signed out.' using errcode = 'P0002'; end if;
  perform app._audit_write('session_revoke', null, 'session', p_session::text, '{"by": "self"}');
  return jsonb_build_object('businesses', coalesce((select jsonb_agg(v.business) from app._vis(p_staff) v), '[]'::jsonb));
end $$;

select app._lock_tables();
select app.attach_audit();
revoke all on function app.health_due(), app.health_save(text,boolean,jsonb), app.brand_health(uuid), app.goal_save(uuid,text,text,bigint), app.portal_goals(uuid), app.view_save(uuid,text,text,text), app.view_drop(uuid,uuid),
  app.views_mine(uuid), app.week_summary(uuid,boolean), app.weekly_queue(timestamptz), app.person_calls(uuid,uuid), app.portal_team(uuid), app.hire_role_options(uuid), app.my_sessions(uuid), app.my_session_end(uuid,uuid) from public;
grant execute on function app.health_due(), app.health_save(text,boolean,jsonb), app.brand_health(uuid), app.goal_save(uuid,text,text,bigint), app.portal_goals(uuid), app.view_save(uuid,text,text,text), app.view_drop(uuid,uuid),
  app.views_mine(uuid), app.week_summary(uuid,boolean), app.weekly_queue(timestamptz), app.person_calls(uuid,uuid), app.portal_team(uuid), app.hire_role_options(uuid), app.my_sessions(uuid), app.my_session_end(uuid,uuid) to hub_app;
