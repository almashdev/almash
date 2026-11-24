-- 0015: one Admin inbox across every business. Approvals copied from each business's /internal/v1/changes (the
-- additive "approvals" list of the kit bridge), the hub's own hiring decisions beside them, To dos and alerts in one
-- list, earnings over any range with the previous period for the trend, the nav counts in one read, and one digest
-- email (and one phone alert) per person instead of one per business. Visibility follows app._vis: an approval shows
-- to that business's admin roles and to the role it names; one that moves money only to roles that may see money.
-- Deciding goes to the business (its door and rules); a money approval is only ever opened in the business (D7).

create table hub.approval (
  business     text not null references hub.business,
  ext_id       text not null check (ext_id ~ '^[a-z_]{2,20}:[A-Za-z0-9_-]{1,64}$'),
  kind         text not null check (kind ~ '^[a-z_]{2,20}$'),
  title        text not null,
  detail       text,
  amount_cents bigint,
  currency     char(3),
  money        boolean not null default false,
  decide       text not null default 'hub' check (decide in ('hub', 'portal')),
  role         text,
  requested_by text,
  url          text not null,
  raised_at    timestamptz not null,
  due_at       timestamptz,
  status       text not null default 'pending' check (status in ('pending', 'approved', 'declined', 'gone')),
  decided_at   timestamptz,
  decided_by   uuid references hub.staff,
  reason       text check (length(reason) <= 500),
  synced_at    timestamptz not null default now(),
  primary key (business, ext_id),
  check (not money or decide = 'portal')
);
create index on hub.approval (status, raised_at desc);
create index on hub.approval (decided_by);

-- ------------------------------------------------------------------------------------------------ sync
-- The business sends every item waiting now (at most 200). One it no longer sends was decided or withdrawn there:
-- it leaves the queue ('gone'), so the counts stay true.
create function app.sync_approvals(p_business text, p_rows jsonb) returns int language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
declare n int;
begin
  if jsonb_typeof(p_rows) <> 'array' then raise exception 'approvals must be a JSON array' using errcode = '22023'; end if;
  with r as (
    select x ->> 'id' as ext_id, x from jsonb_array_elements(p_rows) x
     where x ->> 'id' ~ '^[a-z_]{2,20}:[A-Za-z0-9_-]{1,64}$' limit 200)
  insert into hub.approval as a (business, ext_id, kind, title, detail, amount_cents, currency, money, decide, role, requested_by, url, raised_at, due_at, status, synced_at)
  select p_business, r.ext_id, coalesce(nullif(r.x ->> 'kind', ''), split_part(r.ext_id, ':', 1)), app._plain(r.x ->> 'title', 200), nullif(app._plain(r.x ->> 'detail', 400), ''),
         case when jsonb_typeof(r.x -> 'amount_cents') = 'number' then (r.x ->> 'amount_cents')::bigint end,
         case when r.x ->> 'currency' ~ '^[A-Za-z]{3}$' then upper(r.x ->> 'currency') end,
         coalesce((r.x ->> 'money')::boolean, false),
         case when coalesce((r.x ->> 'money')::boolean, false) or r.x ->> 'decide' = 'portal' then 'portal' else 'hub' end,
         nullif(r.x ->> 'role', ''), nullif(app._plain(r.x ->> 'requested_by', 80), ''), app._biz_url(p_business, r.x ->> 'url'),
         coalesce((r.x ->> 'raised_at')::timestamptz, now()), (r.x ->> 'due_at')::timestamptz, 'pending', now()
    from r
  on conflict (business, ext_id) do update set kind = excluded.kind, title = excluded.title, detail = excluded.detail, amount_cents = excluded.amount_cents,
     currency = excluded.currency, money = excluded.money, decide = excluded.decide, role = excluded.role, requested_by = excluded.requested_by, url = excluded.url,
     raised_at = excluded.raised_at, due_at = excluded.due_at, status = 'pending', decided_at = null, decided_by = null, reason = null, synced_at = now()
  where a.status in ('pending', 'gone') or a.decided_at < now() - interval '2 minutes';
  get diagnostics n = row_count;
  update hub.approval a set status = 'gone', synced_at = now()
   where a.business = p_business and a.status = 'pending'
     and a.ext_id not in (select x ->> 'id' from jsonb_array_elements(p_rows) x where x ? 'id');
  delete from hub.approval where business = p_business and status <> 'pending' and synced_at < now() - interval '30 days';
  return n;
end $$;

-- ------------------------------------------------------------------------------------------------ reads
create function app._approval_visible(p_role text, p_money boolean, v_role text, v_admin boolean) returns boolean language sql immutable as $$
  select (v_admin or p_role = v_role) and (not p_money or app._money_ok(v_role, v_admin));
$$;

-- The queue: every business's pending items plus the hub's own hiring decisions (applications waiting at 'applied').
create function app.portal_approvals(p_staff uuid, p_business text default null, p_kind text default null, p_status text default 'pending')
returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  with vis as (select * from app._vis(p_staff)),
  biz as (
    select a.business, b.name as business_name, a.ext_id as id, a.kind, a.title, a.detail, a.amount_cents, a.currency, a.money, a.decide, a.role,
           a.requested_by, a.url, a.raised_at, a.due_at, a.status, a.decided_at, a.reason, s.name as decided_by_name,
           (a.decide = 'hub') as can_decide
      from vis v join hub.approval a on a.business = v.business and app._approval_visible(a.role, a.money, v.role, v.is_admin)
      join hub.business b on b.slug = a.business left join hub.staff s on s.id = a.decided_by
     where (p_status = 'all' and a.status <> 'gone') or a.status = p_status),
  hire as (
    select h.business, b.name as business_name, 'application:' || h.id as id, 'application' as kind,
           h.name || ' applied for ' || coalesce(rc.label, h.role) as title, nullif(concat_ws(', ', 'Source: ' || h.source, case when h.score is not null then 'score ' || h.score end), '') as detail,
           null::bigint as amount_cents, null::char(3) as currency, false as money, 'hub' as decide, 'admin' as role, h.source as requested_by,
           '/hiring' as url, h.created_at as raised_at, h.next_at as due_at,
           case when h.stage = 'applied' then 'pending' when h.stage = 'declined' then 'declined' else 'approved' end as status,
           case when h.stage <> 'applied' then h.updated_at end as decided_at, null::text as reason, null::text as decided_by_name, true as can_decide
      from vis v join hub.hire_candidate h on h.business = v.business and v.is_admin
      join hub.business b on b.slug = h.business left join hub.role_catalog rc on rc.business = h.business and rc.role = h.role
     where (p_status = 'pending' and h.stage = 'applied') or (p_status = 'all' and h.updated_at > now() - interval '7 days')),
  q as (select * from biz union all select * from hire)
  select jsonb_build_object(
    'rows', coalesce((select jsonb_agg(to_jsonb(x) order by x.money, x.due_at nulls last, x.raised_at desc) from (
               select * from q where (p_business is null or q.business = p_business) and (p_kind is null or q.kind = p_kind)
               order by q.money, q.due_at nulls last, q.raised_at desc limit 500) x), '[]'),
    'by_business', coalesce((select jsonb_object_agg(business, n) from (select business, count(*) as n from q where status = 'pending' group by business) c), '{}'),
    'by_kind', coalesce((select jsonb_object_agg(kind, n) from (select kind, count(*) as n from q where status = 'pending' group by kind) c), '{}'),
    'names', coalesce((select jsonb_object_agg(b.slug, b.name) from hub.business b where b.slug in (select business from vis)), '{}'));
$$;

-- After a business accepted a decision (or the hub made its own hiring one), the copy changes at once and the hub
-- writes its action_sent audit row with the business's audit id.
create function app.approval_after_action(p_staff uuid, p_business text, p_ext_id text, p_approve boolean, p_reason text, p_audit_id text, p_request_id text)
returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if not exists (select 1 from app._vis(p_staff) v join hub.approval a on a.business = v.business and a.business = p_business and a.ext_id = p_ext_id
                  where app._approval_visible(a.role, a.money, v.role, v.is_admin)) then
    raise exception 'You do not have access to that item.' using errcode = '42501';
  end if;
  perform app._act(p_staff);
  update hub.approval set status = case when p_approve then 'approved' else 'declined' end, decided_at = now(), decided_by = p_staff, reason = left(p_reason, 500)
   where business = p_business and ext_id = p_ext_id;
  perform app._audit_write('action_sent', p_business, 'approval', p_ext_id,
                           jsonb_build_object('action', case when p_approve then 'approval.approve' else 'approval.decline' end, 'audit_id', p_audit_id, 'request_id', p_request_id));
end $$;

-- The hub's own hiring decision from the inbox: an application moves to screening, or is declined with the reason as a note.
create function app.application_decide(p_staff uuid, p_candidate uuid, p_approve boolean, p_reason text) returns void language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_stage text;
begin
  select stage into v_stage from hub.hire_candidate where id = p_candidate;
  if v_stage is null then raise exception 'That applicant was not found.' using errcode = 'P0002'; end if;
  if v_stage <> 'applied' then raise exception 'This application was already answered.' using errcode = '22023'; end if;
  if not p_approve and length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'Say why it is declined.' using errcode = '22023'; end if;
  perform app.hire_move(p_staff, p_candidate, case when p_approve then 'screen' else 'declined' end, nullif(btrim(coalesce(p_reason, '')), ''), null, null, null);
end $$;

-- To dos and alerts in one list, most urgent first (urgent alerts and urgent to-dos, then the rest).
create function app.portal_work(p_staff uuid, p_business text default null) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  with vis as (select * from app._vis(p_staff)),
  w as (
    select 'todo' as type, t.business, b.name as business_name, t.ext_id as id, t.title, t.detail, t.priority as rank, t.due_at, t.url, t.opened_at as at,
           t.assignee = p_staff as mine, s.name as assignee_name, null::text as severity, null::boolean as seen
      from vis v join hub.todo t on t.business = v.business and t.status = 'open' and app._row_visible(t.role, v.role, v.is_admin)
      join hub.business b on b.slug = t.business left join hub.staff s on s.id = t.assignee
    union all
    select 'alert', a.business, b.name, a.ext_id, a.title, a.detail, case a.severity when 'urgent' then 1 when 'warn' then 2 else 3 end, null, a.url, a.raised_at,
           false, null, a.severity, exists (select 1 from hub.alert_seen x where x.staff_id = p_staff and x.business = a.business and x.ext_id = a.ext_id)
      from vis v join hub.alert a on a.business = v.business and a.cleared_at is null and app._row_visible(a.role, v.role, v.is_admin)
      join hub.business b on b.slug = a.business)
  select coalesce(jsonb_agg(to_jsonb(w) order by w.rank, w.due_at nulls last, w.at desc), '[]')
    from (select * from w where p_business is null or w.business = p_business order by w.rank, w.due_at nulls last, w.at desc limit 500) w;
$$;

-- The nav counts in one read (the layout and the 30-second badge poll).
create function app.portal_badges(p_staff uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select jsonb_build_object(
    'approvals', (select coalesce(jsonb_array_length((app.portal_approvals(p_staff) -> 'rows')), 0)),
    'work', (select count(*) from app._vis(p_staff) v join hub.todo t on t.business = v.business and t.status = 'open' and app._row_visible(t.role, v.role, v.is_admin)),
    'mine', (select count(*) from hub.todo t where t.assignee = p_staff and t.status = 'open'),
    'unseen_alerts', (select count(*) from app._vis(p_staff) v join hub.alert a on a.business = v.business and a.cleared_at is null and app._row_visible(a.role, v.role, v.is_admin)
                       where not exists (select 1 from hub.alert_seen s where s.staff_id = p_staff and s.business = a.business and s.ext_id = a.ext_id)));
$$;

-- Earnings over a range for the roles that may see money: per business and currency, the same range just before it
-- (the trend), and the day series per business (the sparklines and the drill-down).
create function app.portal_earnings(p_staff uuid, p_from date, p_to date, p_business text default null) returns jsonb language sql stable security definer
set search_path = pg_catalog, public, pg_temp as $$
  with vis as (select v.business from app._vis(p_staff) v where app._money_ok(v.role, v.is_admin) and (p_business is null or v.business = p_business)),
  rng as (select p_from as f, least(p_to, p_from + 400) as t, (least(p_to, p_from + 400) - p_from + 1) as n),
  cur as (select m.* from hub.money_day m, rng where m.business in (select business from vis) and m.day between rng.f and rng.t),
  prev as (select m.* from hub.money_day m, rng where m.business in (select business from vis) and m.day between rng.f - rng.n and rng.f - 1),
  tot as (select business, currency, sum(gross_cents)::bigint as gross_cents, sum(refunds_cents)::bigint as refunds_cents, sum(fees_cents)::bigint as fees_cents,
                 sum(net_cents)::bigint as net_cents, sum(payouts_cents)::bigint as payouts_cents,
                 (array_agg(outstanding_cents order by day desc))[1] as outstanding_cents, sum(orders_count)::bigint as orders_count, max(synced_at) as synced_at
            from cur group by business, currency),
  ptot as (select business, currency, sum(gross_cents)::bigint as gross_cents, sum(net_cents)::bigint as net_cents, sum(payouts_cents)::bigint as payouts_cents,
                  sum(orders_count)::bigint as orders_count from prev group by business, currency)
  select jsonb_build_object(
    'from', (select f from rng), 'to', (select t from rng),
    'businesses', (select coalesce(jsonb_agg(jsonb_build_object('slug', b.slug, 'name', b.name, 'public_url', b.public_url) order by b.sort, b.slug), '[]') from hub.business b where b.slug in (select business from vis)),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('business', t.business, 'business_name', b.name, 'currency', t.currency, 'gross_cents', t.gross_cents, 'refunds_cents', t.refunds_cents,
               'fees_cents', t.fees_cents, 'net_cents', t.net_cents, 'payouts_cents', t.payouts_cents, 'outstanding_cents', t.outstanding_cents, 'orders_count', t.orders_count,
               'synced_at', t.synced_at, 'prev_net_cents', p.net_cents, 'prev_gross_cents', p.gross_cents, 'prev_orders_count', p.orders_count,
               'series', (select coalesce(jsonb_agg(jsonb_build_array(c.day, c.net_cents) order by c.day), '[]') from cur c where c.business = t.business and c.currency = t.currency))
               order by b.sort, b.slug, t.currency), '[]')
               from tot t join hub.business b on b.slug = t.business left join ptot p on p.business = t.business and p.currency = t.currency),
    'all', (select coalesce(jsonb_agg(x order by x.currency), '[]') from (
              select t.currency, sum(t.gross_cents)::bigint as gross_cents, sum(t.refunds_cents)::bigint as refunds_cents, sum(t.net_cents)::bigint as net_cents,
                     sum(t.payouts_cents)::bigint as payouts_cents, sum(t.outstanding_cents)::bigint as outstanding_cents, sum(t.orders_count)::bigint as orders_count,
                     (select sum(p.net_cents)::bigint from ptot p where p.currency = t.currency) as prev_net_cents,
                     (select sum(p.gross_cents)::bigint from ptot p where p.currency = t.currency) as prev_gross_cents,
                     (select coalesce(jsonb_agg(jsonb_build_array(d.day, d.net) order by d.day), '[]') from (select day, sum(net_cents)::bigint as net from cur c where c.currency = t.currency group by day) d) as series
                from tot t group by t.currency) x));
$$;

-- ------------------------------------------------------------------------------------------------ one digest
-- The approvals waiting for one person, by business, for the digest (no money figures in email: counts only).
create function app.digest_approvals(p_staff uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('business', x.business_name, 'count', x.n, 'kinds', x.kinds) order by x.n desc), '[]') from (
    select r ->> 'business_name' as business_name, count(*) as n, string_agg(distinct replace(r ->> 'kind', '_', ' '), ', ') as kinds
      from jsonb_array_elements(app.portal_approvals(p_staff) -> 'rows') r group by 1) x;
$$;

-- Queue the digest of this kind for everyone due: one email per person across every business (approvals, urgent and
-- open to-dos, unseen alerts), in the Almash look (app._mail), and one phone alert beside it. Nothing to say: no email.
create table hub.push_device (
  id          bigserial primary key,
  staff_id    uuid not null references hub.staff on delete cascade,
  token       text not null unique check (length(token) between 20 and 4096),
  platform    text not null check (platform in ('ios', 'android', 'web')),
  created_at  timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index on hub.push_device (staff_id);
create table hub.push_outbox (
  id          bigserial primary key,
  staff_id    uuid not null references hub.staff on delete cascade,
  title       text not null check (length(title) <= 120),
  body        text not null check (length(body) <= 300),
  url         text not null check (url ~ '^/'),
  dedupe_key  text unique,
  status      text not null default 'queued' check (status in ('queued', 'sent', 'failed', 'no_device')),
  created_at  timestamptz not null default now(),
  sent_at     timestamptz
);
create index on hub.push_outbox (status, created_at);
create index on hub.push_outbox (staff_id);
insert into app.audit_exempt values ('push_outbox', 'a log of queued phone alerts'), ('approval', 'a copy of each business''s queue; decisions are audited as action_sent');

create function app.digest_queue(p_kind text, p_now timestamptz default now()) returns int language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare d jsonb; v_appr jsonb; v_paras text[]; v_n int := 0; v_total int; v_todos int; v_urgent int; v_alerts int; b jsonb; v_hub text := app._welcome_url();
begin
  v_hub := left(v_hub, length(v_hub) - length('/welcome'));
  for d in select * from jsonb_array_elements(app.digest_due(p_kind, p_now)) loop
    v_appr := app.digest_approvals((d ->> 'staff_id')::uuid);
    select coalesce(sum((x ->> 'count')::int), 0) into v_total from jsonb_array_elements(v_appr) x;
    select coalesce(sum((x ->> 'open_todos')::int), 0), coalesce(sum((select count(*) from jsonb_array_elements(x -> 'todos') t where (t ->> 'priority')::int = 1)), 0),
           coalesce(sum(jsonb_array_length(x -> 'alerts')), 0)
      into v_todos, v_urgent, v_alerts from jsonb_array_elements(d -> 'businesses') x;
    continue when v_total + v_todos + v_alerts = 0;
    v_paras := array[]::text[];
    if v_total > 0 then
      v_paras := v_paras || (v_total || case when v_total = 1 then ' item waits' else ' items wait' end || ' for your decision.');
      for b in select * from jsonb_array_elements(v_appr) loop
        v_paras := v_paras || (b ->> 'business' || ': ' || (b ->> 'count') || ' (' || (b ->> 'kinds') || ')');
      end loop;
    end if;
    if v_todos > 0 then v_paras := v_paras || (v_todos || ' open to-dos' || case when v_urgent > 0 then ', ' || v_urgent || ' urgent' else '' end || '.'); end if;
    if v_alerts > 0 then v_paras := v_paras || (v_alerts || ' open alerts.'); end if;
    perform app._mail((d ->> 'staff_id')::uuid, 'staff_digest_' || p_kind,
      case p_kind when 'morning' then 'Your morning at Almash' else 'End of day at Almash' end || case when v_total > 0 then ': ' || v_total || ' to approve' else '' end,
      case p_kind when 'morning' then 'Good morning, ' else 'Before you sign off, ' end || split_part(d ->> 'name', ' ', 1),
      v_paras, 'Open the inbox', v_hub || '/inbox', d ->> 'dedupe_key');
    insert into hub.push_outbox (staff_id, title, body, url, dedupe_key)
    values ((d ->> 'staff_id')::uuid, case when v_total > 0 then v_total || ' to approve' else 'Your Almash day' end,
            left(array_to_string(v_paras[1:3], ' '), 300), '/inbox', 'push:' || (d ->> 'dedupe_key'))
    on conflict (dedupe_key) do nothing;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

create function app.push_device_save(p_staff uuid, p_token text, p_platform text) returns void language sql security definer set search_path = pg_catalog, public, pg_temp as $$
  insert into hub.push_device (staff_id, token, platform) values (p_staff, p_token, p_platform)
  on conflict (token) do update set staff_id = excluded.staff_id, platform = excluded.platform, last_seen_at = now();
$$;
create function app.push_due(p_limit int default 100) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'title', o.title, 'body', o.body, 'url', o.url,
           'tokens', (select coalesce(jsonb_agg(d.token), '[]') from hub.push_device d where d.staff_id = o.staff_id)) order by o.id), '[]')
    from (select * from hub.push_outbox where status = 'queued' and created_at > now() - interval '1 day' order by id limit least(greatest(p_limit, 1), 500)) o;
$$;
create function app.push_result(p_id bigint, p_status text) returns void language sql security definer set search_path = pg_catalog, public, pg_temp as $$
  update hub.push_outbox set status = p_status, sent_at = case when p_status = 'sent' then now() end where id = p_id and status = 'queued';
$$;
create function app.push_device_drop(p_token text) returns void language sql security definer set search_path = pg_catalog, public, pg_temp as $$
  delete from hub.push_device where token = p_token;
$$;

select app._lock_tables();
select app.attach_audit();
select app._grant_server();

-- Before the hub sends a decision: the person may see the item and the hub may decide it (never a money one).
create function app.approval_check(p_staff uuid, p_business text, p_ext_id text) returns text language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_decide text; v_status text;
begin
  select a.decide, a.status into v_decide, v_status from app._vis(p_staff) v join hub.approval a on a.business = v.business and a.business = p_business and a.ext_id = p_ext_id
   where app._approval_visible(a.role, a.money, v.role, v.is_admin);
  if v_decide is null then raise exception 'You do not have access to that item.' using errcode = '42501'; end if;
  if v_status <> 'pending' then raise exception 'This was already decided.' using errcode = '22023'; end if;
  if v_decide <> 'hub' then raise exception 'This moves money, so it is decided in the business portal.' using errcode = '22023'; end if;
  return v_decide;
end $$;
select app._grant_server();
