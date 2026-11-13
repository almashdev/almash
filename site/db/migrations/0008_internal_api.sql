-- 0008 internal api: what the hub reads and does here (hub spec section 7). Views in schema internal_api return exactly the
-- documented columns; the server pages them through app.internal_list. The site's work item is the enquiry (kind enquiry).
-- New for Almash (the contract is the kit's; CarmaCars has no hub).

-- Site-level alerts for the hub (watchdogs): one row per code, cleared when the condition ends.
create table app.site_alert (
  code       text primary key check (code ~ '^[a-z][a-z0-9_]{1,60}$'),
  severity   text not null check (severity in ('info', 'warn', 'urgent')),
  title      text not null,
  detail     text,
  url        text,
  raised_at  timestamptz not null default now(),
  cleared_at timestamptz,
  changed_at timestamptz not null default now(),
  notified_at timestamptz
);
alter table app.site_alert enable row level security;
revoke all on app.site_alert from public, anon, authenticated;

alter table app.todo add column changed_at timestamptz not null default now();
create function app.touch_changed() returns trigger language plpgsql as $$ begin new.changed_at := now(); return new; end $$;
create trigger todo_touch before update on app.todo for each row execute function app.touch_changed();
create trigger site_alert_touch before update on app.site_alert for each row execute function app.touch_changed();
create index todo_changed on app.todo (changed_at);

-- Raise (or keep) an alert; clear it when the condition is gone. Returns true when the state changed.
create function app.site_alert_set(p_code text, p_on boolean, p_severity text default 'warn', p_title text default null, p_detail text default null, p_url text default null) returns boolean
language plpgsql security definer set search_path = app as $$
declare v app.site_alert;
begin
  select * into v from app.site_alert where code = p_code for update;
  if p_on then
    if v.code is null then insert into app.site_alert (code, severity, title, detail, url) values (p_code, p_severity, p_title, p_detail, p_url); return true; end if;
    if v.cleared_at is not null then update app.site_alert set severity = p_severity, title = p_title, detail = p_detail, url = p_url, raised_at = now(), cleared_at = null, notified_at = null where code = p_code; return true; end if;
    return false;
  end if;
  if v.code is not null and v.cleared_at is null then update app.site_alert set cleared_at = now(), notified_at = null where code = p_code; return true; end if;
  return false;
end $$;

-- Idempotency for POST /actions: the same key within 24 hours returns the first answer.
create table app.idempotency (key text primary key, answer jsonb not null, at timestamptz not null default now());
alter table app.idempotency enable row level security;
revoke all on app.idempotency from public, anon, authenticated;

create schema internal_api;
revoke all on schema internal_api from public;

create view internal_api.todos as
  select t.id::text as id, t.kind, t.title, null::text as detail, t.priority::text as priority, t.due::timestamptz as due_at, null::text as role,
         t.assignee::text as assignee_staff_id,
         case when t.done_at is not null then 'done' when t.snoozed_until > now() then 'snoozed' else 'open' end as status,
         case when t.lead_id is not null then '/staff/enquiries/' || t.lead_id else '/staff' end as url,
         t.created_at as opened_at, t.done_at as closed_at
    from app.todo t;

create view internal_api.alerts as
  select a.code as id, a.severity, a.title, a.detail, null::text as role, a.url, a.raised_at, a.cleared_at from app.site_alert a;

create view internal_api.activity as
  select a.id::text as id, a.at, case when a.actor ~ '^[0-9a-f-]{36}$' then a.actor end as actor_staff_id,
         case when a.actor ~ '^[0-9a-f-]{36}$' then coalesce((select s.name from app.staff s where s.id::text = a.actor), 'Staff') else coalesce(initcap(a.actor), 'System') end as actor_label,
         a.kind as verb,
         case when a.url like '/staff/enquiries/%' then 'enquiry' else 'site' end as object_kind,
         case when a.url like '/staff/enquiries/%' then split_part(a.url, '/', 4) else '' end as object_id,
         a.summary, a.url
    from app.activity a;

create view internal_api.leads as
  select l.id::text as id, l.created_at, l.status, l.source, case when l.name ~ '[@]|[0-9]{7,}' then null else l.name end as name,
         l.email is not null as has_email, l.phone is not null as has_phone, l.owner_id::text as assignee_staff_id, l.last_contact_at, l.next_step,
         null::bigint as value_cents, null::text as currency, l.id::text as customer_id, '/staff/enquiries/' || l.id as url
    from app.lead l where l.status <> 'spam';

create view internal_api.orders as
  select l.id::text as id, 'enquiry'::text as kind, 'ENQ-' || upper(left(l.id::text, 8)) as number, l.status,
         case l.status when 'new' then 'new' when 'won' then 'done' when 'lost' then 'cancelled' when 'spam' then 'cancelled' else 'active' end as status_group,
         l.created_at as placed_at, null::timestamptz as starts_at, null::timestamptz as ends_at, l.id::text as customer_id,
         case when l.name ~ '[@]|[0-9]{7,}' then null else l.name end as customer_name,
         0::bigint as total_cents, 0::bigint as paid_cents, 0::bigint as balance_cents, 'CAD'::text as currency, l.owner_id::text as assignee_staff_id, '/staff/enquiries/' || l.id as url
    from app.lead l where l.status <> 'spam';

create view internal_api.customers as
  select l.id::text as id, 'enquirer'::text as kind, l.name, l.email, false as email_verified, l.phone, false as phone_verified, l.updated_at, false as deleted
    from app.lead l where l.status <> 'spam';

create view internal_api.staff as
  select s.id::text as staff_id, s.role, '{}'::text[] as functions, s.last_sign_in_at as last_active_at,
         (select count(*)::integer from app.todo t where t.assignee = s.id and t.done_at is null) as open_todos, false as on_shift
    from app.staff s where s.active;

-- The site takes no payments: every day is zero. Kept so the hub's money sync has one shape for every business.
create view internal_api.money_days as
  select d::date::text as day, 'CAD'::text as currency, 0::bigint as gross_cents, 0::bigint as refunds_cents, 0::bigint as fees_cents, 0::bigint as net_cents,
         0::bigint as payouts_cents, 0::bigint as outstanding_cents, 0 as orders_count, 0::bigint as average_order_cents, '{}'::jsonb as by_method
    from generate_series(current_date - 400, current_date, interval '1 day') d;

-- One page of a view, newest first, keyset by (sort time, id). Returns up to p_limit + 1 rows: the extra row says there is more.
create function app.internal_list(p_view text, p_limit integer, p_after_t timestamptz, p_after_id text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = app as $$
declare v_sort text; v_where text := 'true'; v jsonb;
begin
  v_sort := case p_view when 'todos' then 'opened_at' when 'alerts' then 'raised_at' when 'activity' then 'at' when 'leads' then 'created_at' when 'orders' then 'placed_at' else null end;
  if v_sort is null then raise exception 'Unknown list.' using errcode = '22023'; end if;
  if p_view = 'todos' then v_where := '($4->>''status'' is null or v.status = $4->>''status'') and ($4->>''assignee'' is null or v.assignee_staff_id = $4->>''assignee'')';
  elsif p_view = 'alerts' then v_where := '($4->>''open'' is null or v.cleared_at is null)';
  elsif p_view in ('leads', 'orders') then v_where := '($4->>''status'' is null or v.status = $4->>''status'') and ($4->>''assignee'' is null or v.assignee_staff_id = $4->>''assignee'')'
    || ' and ($4->>''from'' is null or v.' || v_sort || ' >= ($4->>''from'')::timestamptz) and ($4->>''to'' is null or v.' || v_sort || ' < (($4->>''to'')::date + 1))'
    || case when p_view = 'orders' then ' and ($4->>''customer_id'' is null or v.customer_id = $4->>''customer_id'')' else '' end;
  end if;
  execute format('select coalesce(jsonb_agg(to_jsonb(x) order by x.%1$I desc, x.id desc), ''[]''::jsonb) from (select * from internal_api.%2$I v where ($1::timestamptz is null or (v.%1$I, v.id) < ($1, $2)) and %3$s order by v.%1$I desc, v.id desc limit $3) x',
                 v_sort, p_view, v_where)
    into v using p_after_t, coalesce(p_after_id, ''), greatest(1, least(p_limit, 200)) + 1, coalesce(p, '{}'::jsonb);
  return v;
end $$;

create function app.internal_staff() returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(to_jsonb(s) order by s.staff_id), '[]'::jsonb) from internal_api.staff s $$;

create function app.internal_money_days(p_from date, p_to date) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(to_jsonb(m) order by m.day desc), '[]'::jsonb) from internal_api.money_days m where m.day >= p_from::text and m.day <= p_to::text $$;

-- The directory sync: oldest change first, 200 a page; the cursor is the last row's (updated_at, id).
create function app.internal_customers_changes(p_after_t timestamptz, p_after_id text, p_limit integer) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(to_jsonb(x) order by x.updated_at, x.id), '[]'::jsonb) from (
    select * from internal_api.customers c where p_after_t is null or (c.updated_at, c.id) > (p_after_t, coalesce(p_after_id, ''))
     order by c.updated_at, c.id limit greatest(1, least(p_limit, 200)) + 1) x $$;

-- One person by id, email or phone (the shared line's caller lookup, inventory 10b): the fields of spec 7.3 plus the
-- additive items list ({kind, id, label, status, at, open}). Null when the number is not ours (the route answers 404).
create function app.internal_customer_lookup(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app as $$
declare v app.lead; v_email text; v_phone text;
begin
  select * into v from app.lead l where l.status <> 'spam' and (
      (p->>'id' is not null and l.id::text = p->>'id') or (p->>'email' is not null and l.email = lower(p->>'email')) or (p->>'phone' is not null and l.phone = p->>'phone'))
    order by l.created_at desc limit 1;
  if v.id is null then return null; end if;
  v_email := v.email; v_phone := v.phone;
  return jsonb_build_object('id', v.id::text, 'kind', 'enquirer', 'name', v.name, 'since', (select min(created_at) from app.lead l where (v_email is not null and l.email = v_email) or (v_phone is not null and l.phone = v_phone)),
    'orders_count', (select count(*)::integer from app.lead l where l.status <> 'spam' and ((v_email is not null and l.email = v_email) or (v_phone is not null and l.phone = v_phone))),
    'lifetime_cents', 0, 'currency', 'CAD', 'last_order_at', v.created_at,
    'open_orders', (select count(*)::integer from app.lead l where l.status in ('new', 'contacted', 'qualified', 'quoted') and ((v_email is not null and l.email = v_email) or (v_phone is not null and l.phone = v_phone))),
    'consent', jsonb_build_object(
      'email', coalesce((select c.status from app.contact_consent c where c.brand_id = 'almash' and c.channel = 'email' and c.email = v_email order by c.at desc limit 1), 'none'),
      'text', coalesce((select c.status from app.contact_consent c where c.brand_id = 'almash' and c.channel = 'text' and c.phone = v_phone order by c.at desc limit 1), 'none')),
    'flags', '[]'::jsonb, 'url', '/staff/enquiries/' || v.id,
    'items', coalesce((select jsonb_agg(jsonb_build_object('kind', 'lead', 'id', l.id::text, 'label', 'Enquiry: ' || l.topic, 'status', l.status, 'at', l.created_at, 'open', l.status in ('new', 'contacted', 'qualified', 'quoted')) order by l.created_at desc)
        from app.lead l where l.status <> 'spam' and ((v_email is not null and l.email = v_email) or (v_phone is not null and l.phone = v_phone))), '[]'::jsonb));
end $$;

create function app.internal_lead(p_id text) returns jsonb language sql stable security definer set search_path = app as $$
  select to_jsonb(v) || jsonb_build_object('email', l.email, 'phone', l.phone,
      'notes', coalesce((select jsonb_agg(jsonb_build_object('at', n.at, 'staff_id', n.staff_id::text, 'text', n.body) order by n.at desc) from app.lead_note n where n.lead_id = l.id), '[]'::jsonb))
    from internal_api.leads v join app.lead l on l.id::text = v.id where v.id = p_id $$;

create function app.internal_order(p_id text) returns jsonb language sql stable security definer set search_path = app as $$
  select to_jsonb(v) || jsonb_build_object('lines', '[]'::jsonb, 'payments', '[]'::jsonb,
      'timeline', coalesce((select jsonb_agg(jsonb_build_object('at', a.at, 'label', a.summary) order by a.at) from app.activity a where a.url = '/staff/enquiries/' || v.id), '[]'::jsonb))
    from internal_api.orders v where v.id = p_id $$;

-- Everything the 30 second sync needs in one call. No cursor: every open row. With a cursor: rows changed since.
create function internal_api.changes_since(p_cursor timestamptz) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'todos', coalesce((select jsonb_agg(to_jsonb(v)) from internal_api.todos v join app.todo t on t.id::text = v.id
        where case when p_cursor is null then t.done_at is null else t.changed_at > p_cursor or t.created_at > p_cursor end), '[]'::jsonb),
    'alerts', coalesce((select jsonb_agg(to_jsonb(v)) from internal_api.alerts v join app.site_alert a on a.code = v.id
        where case when p_cursor is null then a.cleared_at is null else a.changed_at > p_cursor end), '[]'::jsonb),
    'activity', coalesce((select jsonb_agg(to_jsonb(x)) from (select * from internal_api.activity v where p_cursor is null or v.at > p_cursor order by v.at desc limit 200) x), '[]'::jsonb),
    'counts', jsonb_build_object(
      'open_todos', (select count(*) from app.todo where done_at is null),
      'open_leads', (select count(*) from app.lead where status in ('new', 'contacted', 'qualified', 'quoted')),
      'open_orders', (select count(*) from app.lead where status in ('new', 'contacted', 'qualified', 'quoted')),
      'unanswered', (select count(*) from app.lead where status = 'new'),
      'open_alerts', (select count(*) from app.site_alert where cleared_at is null))) $$;
create function app.internal_changes(p_cursor timestamptz) returns jsonb language sql stable security definer set search_path = app as $$
  select internal_api.changes_since(p_cursor) $$;

create function app.internal_meta() returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('biz', 'almash', 'name', coalesce(app.setting_text('company_name'), 'Almash'),
    'roles', jsonb_build_array(
      jsonb_build_object('role', 'admin', 'label', 'Admin', 'description', 'Reads and changes everything on the site, settings included.', 'is_admin', true, 'functions', '[]'::jsonb),
      jsonb_build_object('role', 'staff', 'label', 'Staff', 'description', 'Answers enquiries and works the to-do list.', 'is_admin', false, 'functions', '[]'::jsonb)),
    'order_kinds', '["enquiry"]'::jsonb,
    'lead_statuses', '["new","contacted","qualified","quoted","won","lost","spam"]'::jsonb,
    'order_statuses', '["new","contacted","qualified","quoted","won","lost"]'::jsonb,
    'actions', (select jsonb_agg(jsonb_build_object('action', a, 'target_kind', split_part(a, '.', 1), 'roles', '["admin","staff"]'::jsonb, 'money', false))
                  from unnest(array['todo.close', 'todo.assign', 'todo.snooze', 'lead.assign', 'lead.note', 'lead.status', 'order.note']) a),
    'metrics', '["open_leads","unanswered","open_todos"]'::jsonb) $$;

-- The hub upserts staff here and ends access (spec 7.4).
create function app.internal_staff_sync(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_role text := case when p->>'role' in ('admin', 'almash_admin', 'owner') then 'admin' else 'staff' end;
begin
  if p->>'status' = 'ended' then
    update app.staff set active = false where id = (p->>'staff_id')::uuid;
    update app.todo set assignee = null where assignee = (p->>'staff_id')::uuid and done_at is null;
  else
    insert into app.staff as s (id, email, name, role, owner, active) values ((p->>'staff_id')::uuid, lower(p->>'email'), p->>'name', v_role, coalesce((p->>'owner')::boolean, false), true)
    on conflict (id) do update set email = excluded.email, name = excluded.name, role = excluded.role, active = true;
  end if;
  insert into app.audit_log (actor, action, subject, detail) values ('hub', 'staff_sync', p->>'staff_id', jsonb_build_object('status', coalesce(p->>'status', 'active')));
  return jsonb_build_object('ok', true);
end $$;

create function app.todo_close(p_id uuid, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app as $$
declare t app.todo;
begin
  select * into t from app.todo where id = p_id for update;
  if t.id is null then raise exception 'That to-do was not found.' using errcode = 'P0002'; end if;
  if t.kind = 'lead_reply' and exists (select 1 from app.lead where id = t.lead_id and status = 'new') then
    raise exception 'This to-do closes by itself when the enquiry is answered. Change the enquiry status first.' using errcode = '23P01';
  end if;
  update app.todo set done_at = coalesce(done_at, now()) where id = p_id;
  perform app.live_bump(array['todos']);
  return jsonb_build_object('id', p_id, 'status', 'done');
end $$;
create function app.todo_assign(p_id uuid, p_to uuid) returns jsonb language plpgsql security definer set search_path = app as $$
begin
  if not exists (select 1 from app.staff where id = p_to and active) then raise exception 'That person does not hold a role in this business.' using errcode = '22023'; end if;
  update app.todo set assignee = p_to where id = p_id;
  if not found then raise exception 'That to-do was not found.' using errcode = 'P0002'; end if;
  perform app.live_bump(array['todos']);
  return jsonb_build_object('id', p_id, 'assignee_staff_id', p_to);
end $$;
create function app.todo_snooze(p_id uuid, p_until timestamptz) returns jsonb language plpgsql security definer set search_path = app as $$
begin
  if p_until is null or p_until <= now() or p_until > now() + interval '7 days' then raise exception 'Snooze for up to 7 days.' using errcode = '22023'; end if;
  update app.todo set snoozed_until = p_until where id = p_id and done_at is null;
  if not found then raise exception 'That to-do was not found.' using errcode = 'P0002'; end if;
  perform app.live_bump(array['todos']);
  return jsonb_build_object('id', p_id, 'status', 'snoozed');
end $$;

-- POST /actions: through the door as the acting person, once per idempotency key, audited with via hub.
create function app.internal_action(p_staff uuid, p_key text, p_request text, p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_prior jsonb; v_name text; v_args jsonb; v_out jsonb; v_audit bigint; v_tid text := p->'target'->>'id'; v_params jsonb := coalesce(p->'params', '{}'::jsonb);
begin
  delete from app.idempotency where at < now() - interval '24 hours';
  select answer into v_prior from app.idempotency where key = p_key;
  if v_prior is not null then return v_prior; end if;
  if v_tid is null or v_tid !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'That target was not found.' using errcode = 'P0002'; end if;
  case p->>'action'
    when 'todo.close'  then v_name := 'todo_close';      v_args := jsonb_build_object('id', v_tid);
    when 'todo.assign' then v_name := 'todo_assign';     v_args := jsonb_build_object('id', v_tid, 'to', v_params->>'staff_id');
    when 'todo.snooze' then v_name := 'todo_snooze';     v_args := jsonb_build_object('id', v_tid, 'until', v_params->>'until');
    when 'lead.assign' then v_name := 'enquiry_assign';  v_args := jsonb_build_object('id', v_tid, 'to', v_params->>'staff_id');
    when 'lead.note'   then v_name := 'enquiry_note';    v_args := jsonb_build_object('id', v_tid, 'body', v_params->>'text');
    when 'lead.status' then v_name := 'enquiry_status';  v_args := jsonb_build_object('id', v_tid, 'status', v_params->>'status');
    when 'order.note'  then v_name := 'enquiry_note';    v_args := jsonb_build_object('id', v_tid, 'body', v_params->>'text');
    else raise exception 'That action is not supported here.' using errcode = '0A000';
  end case;
  v_out := app.door(p_staff, 'aal2', 'staff_do', v_name, v_args);
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'hub_action', p->>'action', jsonb_build_object('via', 'hub', 'request_id', p_request, 'target', v_tid))
    returning id into v_audit;
  v_out := jsonb_build_object('ok', true, 'result', v_out, 'audit_id', v_audit::text);
  insert into app.idempotency (key, answer) values (p_key, v_out);
  return v_out;
end $$;

create or replace function app.door_route(p_key text, p_staff uuid, p_role text, p_owner boolean, p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
begin
  case p_key
    when 'staff_read:whoami' then return jsonb_build_object('id', p_staff, 'role', p_role, 'owner', p_owner, 'name', (select name from app.staff where id = p_staff));
    when 'staff_read:enquiries' then return app.enquiries_list(p);
    when 'staff_read:enquiry' then return app.enquiry_get(p);
    when 'staff_read:staff' then return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'role', role) order by name) from app.staff where active), '[]'::jsonb);
    when 'staff_read:todos' then return coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'priority', t.priority, 'created_at', t.created_at, 'lead_id', t.lead_id) order by t.priority, t.created_at desc)
        from app.todo t where t.done_at is null and (t.snoozed_until is null or t.snoozed_until < now())), '[]'::jsonb);
    when 'staff_read:activity' then return coalesce((select jsonb_agg(to_jsonb(a) order by a.at desc) from (select id, at, kind, summary, url from app.activity order by at desc limit 100) a), '[]'::jsonb);
    when 'staff_read:outbox' then return coalesce((select jsonb_agg(to_jsonb(o) order by o.created_at desc) from (
        select id, subject, category, status, template, attempts, provider, last_error, created_at, sent_at from app.notification_outbox order by created_at desc limit 200) o), '[]'::jsonb);
    when 'staff_read:alerts' then return coalesce((select jsonb_agg(to_jsonb(a) order by a.raised_at desc) from (select code, severity, title, detail, url, raised_at from app.site_alert where cleared_at is null) a), '[]'::jsonb);
    when 'staff_do:enquiry_status' then return app.enquiry_set_status((p->>'id')::uuid, p->>'status', p_staff);
    when 'staff_do:enquiry_note' then return app.enquiry_add_note((p->>'id')::uuid, p->>'body', p_staff);
    when 'staff_do:enquiry_assign' then return app.enquiry_assign((p->>'id')::uuid, nullif(p->>'to', '')::uuid, p_staff);
    when 'staff_do:todo_close' then return app.todo_close((p->>'id')::uuid, p_staff);
    when 'staff_do:todo_assign' then return app.todo_assign((p->>'id')::uuid, (p->>'to')::uuid);
    when 'staff_do:todo_snooze' then return app.todo_snooze((p->>'id')::uuid, (p->>'until')::timestamptz);
    when 'admin_read:settings' then return coalesce((select jsonb_agg(jsonb_build_object('key', key, 'value', value, 'label', label, 'grp', grp, 'updated_at', updated_at) order by grp, key) from app.setting), '[]'::jsonb);
    when 'admin_read:audit' then return coalesce((select jsonb_agg(to_jsonb(a) order by a.at desc) from (select id, at, actor, action, subject from app.audit_log order by at desc limit 200) a), '[]'::jsonb);
    when 'admin_do:setting_save' then return app.setting_save(p, p_staff);
    else raise exception 'That action is not available.' using errcode = '42883';
  end case;
end $$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('app', 'internal_api') and p.prokind = 'f' and p.proacl is null loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;
grant execute on function app.internal_list(text, integer, timestamptz, text, jsonb), app.internal_staff(), app.internal_money_days(date, date), app.internal_customers_changes(timestamptz, text, integer),
  app.internal_customer_lookup(jsonb), app.internal_lead(text), app.internal_order(text), app.internal_changes(timestamptz), app.internal_meta(), app.internal_staff_sync(jsonb),
  app.internal_action(uuid, text, text, jsonb), app.site_alert_set(text, boolean, text, text, text, text) to service_role;
update app.schema_marker set version = 8, applied_at = now();
