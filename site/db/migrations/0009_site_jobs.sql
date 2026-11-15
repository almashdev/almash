-- 0009 site jobs: the first-party beacon and live visitors, the careers copy synced from the hub, the old relay the
-- brand sites still call, job runs and watchdogs.
-- Beacon and visitors follow CarmaCars 0060_live_visitors_chat (sessions by a salted key, no third-party trackers);
-- watchdogs follow its section 29 pattern (a condition raises an alert once and clears it by itself).

-- ---------------------------------------------------------------- beacon: one row per page view, a session per visitor key
create table app.visit (
  sid        uuid primary key,
  visitor    text not null,
  started_at timestamptz not null default now(),
  last_at    timestamptz not null default now(),
  landing    text,
  referrer   text,
  device     text,
  utm        jsonb not null default '{}'::jsonb,
  pages      integer not null default 0,
  last_path  text,
  country    text check (country is null or country ~ '^[A-Z]{2}$')
);
create index visit_last on app.visit (last_at desc);
create index visit_visitor on app.visit (visitor, last_at desc);
alter table app.visit enable row level security;
revoke all on app.visit from public, anon, authenticated;

-- p: {sid, visitor, device, ref, landing, utm, country, events: [{k, path, d}]} (already cleaned by kit/track cleanBeacon)
create function app.track(p jsonb) returns void language plpgsql security definer set search_path = app as $$
declare e jsonb; v_path text; n integer := 0;
begin
  if not app.rate_limit('track:' || (p->>'visitor'), 240, interval '1 hour') then return; end if;
  for e in select * from jsonb_array_elements(coalesce(p->'events', '[]'::jsonb)) loop
    v_path := case when (e->>'path') ~ '^/[^ ]*$' then left(e->>'path', 500) else '/' end;
    insert into app.visitor_signal (visitor, kind, path, referrer, utm, detail)
    values (p->>'visitor', left(e->>'k', 40), v_path, nullif(left(p->>'ref', 120), ''), coalesce(p->'utm', '{}'::jsonb), coalesce(e->'d', '{}'::jsonb));
    if e->>'k' = 'page_view' then n := n + 1; end if;
  end loop;
  insert into app.visit as v (sid, visitor, landing, referrer, device, utm, pages, last_path, country)
  values ((p->>'sid')::uuid, p->>'visitor', nullif(left(p->>'landing', 300), ''), nullif(left(p->>'ref', 120), ''), nullif(p->>'device', ''), coalesce(p->'utm', '{}'::jsonb), n, v_path, nullif(p->>'country', ''))
  on conflict (sid) do update set last_at = now(), pages = v.pages + n, last_path = coalesce(excluded.last_path, v.last_path);
  perform app.live_bump(array['visitors']);
end $$;

create function app.visitors(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'live', coalesce((select jsonb_agg(to_jsonb(x) order by x.last_at desc) from (
        select sid, started_at, last_at, landing, last_path, referrer, device, pages, country from app.visit where last_at > now() - interval '5 minutes' order by last_at desc limit 100) x), '[]'::jsonb),
    'history', coalesce((select jsonb_agg(to_jsonb(x) order by x.last_at desc) from (
        select sid, started_at, last_at, landing, last_path, referrer, device, pages, country from app.visit where last_at <= now() - interval '5 minutes' order by last_at desc limit 200) x), '[]'::jsonb),
    'today', (select count(*) from app.visit where started_at >= date_trunc('day', now() at time zone 'America/Toronto') at time zone 'America/Toronto'),
    'top_pages', coalesce((select jsonb_agg(to_jsonb(t) order by t.views desc) from (
        select path, count(*) as views from app.visitor_signal where kind = 'page_view' and at > now() - interval '7 days' group by path order by count(*) desc limit 15) t), '[]'::jsonb)) $$;

-- ---------------------------------------------------------------- careers: a copy of the hub's open roles (the hub owns hiring)
create table app.careers_role (
  slug          text primary key check (slug ~ '^[a-z0-9][a-z0-9-]{1,60}$'),
  business      text not null,
  data          jsonb not null,
  status        text not null default 'open' check (status in ('open', 'gone')),
  first_seen_at timestamptz not null default now(),
  content_at    timestamptz not null default now(),
  synced_at     timestamptz not null default now()
);
alter table app.careers_role enable row level security;
revoke all on app.careers_role from public, anon, authenticated;
create table app.careers_sync (id boolean primary key default true check (id), last_ok_at timestamptz, last_try_at timestamptz, last_error text);
insert into app.careers_sync (id) values (true);
alter table app.careers_sync enable row level security;
revoke all on app.careers_sync from public, anon, authenticated;

-- The hub's feed replaces the copy: a role no longer in the feed (paused or filled) is gone and its pages answer 410.
create function app.careers_apply_feed(p_roles jsonb) returns integer language plpgsql security definer set search_path = app as $$
declare r jsonb; n integer := 0;
begin
  if jsonb_typeof(p_roles) <> 'array' then raise exception 'The roles feed must be a list.' using errcode = '22023'; end if;
  for r in select * from jsonb_array_elements(p_roles) loop
    continue when coalesce(r->>'slug', '') !~ '^[a-z0-9][a-z0-9-]{1,60}$';
    insert into app.careers_role as c (slug, business, data) values (r->>'slug', coalesce(r->>'business', 'almash'), r)
    on conflict (slug) do update set business = excluded.business, status = 'open', synced_at = now(),
      content_at = case when c.data is distinct from excluded.data or c.status = 'gone' then now() else c.content_at end, data = excluded.data;
    n := n + 1;
  end loop;
  update app.careers_role set status = 'gone', content_at = now() where status = 'open' and not exists (select 1 from jsonb_array_elements(p_roles) x where x->>'slug' = slug);
  update app.careers_sync set last_ok_at = now(), last_try_at = now(), last_error = null where id;
  return n;
end $$;
create function app.careers_sync_failed(p_error text) returns void language sql security definer set search_path = app as $$
  update app.careers_sync set last_try_at = now(), last_error = left(p_error, 200) where id $$;
create function app.careers_roles() returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'roles', coalesce((select jsonb_agg(c.data || jsonb_build_object('first_seen_at', c.first_seen_at, 'content_at', c.content_at) order by (c.data->>'sort')::integer nulls last, c.slug) from app.careers_role c where c.status = 'open'), '[]'::jsonb),
    'gone', coalesce((select jsonb_agg(slug) from app.careers_role where status = 'gone'), '[]'::jsonb),
    'as_of', (select last_ok_at from app.careers_sync where id)) $$;

-- ---------------------------------------------------------------- the old relay (existing site: /api/contact, /api/notify, /api/blogs)
create table app.blog_post (
  id           uuid primary key default gen_random_uuid(),
  brand_id     text not null references app.brand (id),
  slug         text not null check (slug ~ '^[a-z0-9][a-z0-9-]{1,120}$'),
  title        text not null,
  excerpt      text,
  html         text not null,
  seo_title    text,
  seo_description text,
  published_at timestamptz,
  created_at   timestamptz not null default now(),
  unique (brand_id, slug)
);
create index blog_post_brand on app.blog_post (brand_id, published_at desc);
create table app.relay_event (
  id       bigint generated always as identity primary key,
  at       timestamptz not null default now(),
  brand_id text references app.brand (id),
  kind     text not null,
  fields   text[] not null default '{}'
);
create index relay_event_at on app.relay_event (at desc);
create index relay_event_brand on app.relay_event (brand_id);
alter table app.blog_post enable row level security;
alter table app.relay_event enable row level security;
revoke all on app.blog_post, app.relay_event from public, anon, authenticated;

create function app.blog_posts(p_brand text, p_slug text default null) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'brand', brand_id, 'slug', slug, 'title', title, 'excerpt', excerpt, 'content', html, 'seo_title', seo_title,
      'seo_description', seo_description, 'published_at', published_at) order by published_at desc), '[]'::jsonb)
    from app.blog_post where brand_id = p_brand and published_at is not null and published_at <= now() and (p_slug is null or slug = p_slug) $$;
-- A brand app's status event: only the event type and the names of its fields are kept (never the values), and nothing is
-- emailed from Almash in another brand's name.
create function app.relay_record(p_brand text, p_kind text, p_fields text[], p_address_key text) returns boolean language plpgsql security definer set search_path = app as $$
begin
  if not app.rate_limit('relay:' || coalesce(p_address_key, 'x'), app.setting_int('relay_rate_hour', 30) * 10, interval '1 hour') then return false; end if;
  insert into app.relay_event (brand_id, kind, fields) values ((select id from app.brand where id = p_brand), left(p_kind, 60), coalesce(p_fields[1:40], '{}'));
  return true;
end $$;
create function app.relay_origins() returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce((select value from app.setting where key = 'relay_origins'), '[]'::jsonb)
      || coalesce((select jsonb_agg(url) from app.brand where active and url is not null), '[]'::jsonb) $$;

-- ---------------------------------------------------------------- job runs and watchdogs
create table app.job_state (
  name        text primary key,
  fails       integer not null default 0,
  last_ok_at  timestamptz,
  last_run_at timestamptz,
  last_error  text,
  last_ms     integer
);
alter table app.job_state enable row level security;
revoke all on app.job_state from public, anon, authenticated;

create function app.job_ran(p_name text, p_ok boolean, p_error text, p_ms integer) returns void language plpgsql security definer set search_path = app as $$
declare v_fails integer;
begin
  insert into app.job_state as j (name, fails, last_ok_at, last_run_at, last_error, last_ms)
  values (p_name, case when p_ok then 0 else 1 end, case when p_ok then now() end, now(), case when p_ok then null else left(p_error, 200) end, p_ms)
  on conflict (name) do update set fails = case when p_ok then 0 else j.fails + 1 end, last_ok_at = case when p_ok then now() else j.last_ok_at end,
    last_run_at = now(), last_error = case when p_ok then null else left(p_error, 200) end, last_ms = p_ms
  returning fails into v_fails;
  perform app.site_alert_set('job_' || p_name, v_fails >= 3, 'warn', 'A scheduled job keeps failing: ' || p_name, 'It failed ' || v_fails || ' times in a row.', '/staff/health');
end $$;

-- Conditions checked every five minutes. Returns the alerts whose state changed and have not been emailed yet.
create function app.watchdog() returns jsonb language plpgsql security definer set search_path = app as $$
declare v jsonb;
begin
  perform app.site_alert_set('outbox_stuck', exists (select 1 from app.notification_outbox where status = 'queued' and send_after < now() - interval '30 minutes' and category <> 'marketing'),
    'urgent', 'Emails are waiting to send', 'An email has been in the queue for more than 30 minutes. Check the email provider keys.', '/staff/outbox');
  perform app.site_alert_set('email_failed', exists (select 1 from app.notification_outbox where status = 'failed' and created_at > now() - interval '24 hours'),
    'warn', 'An email failed after every retry', 'Open the outbox to see which one and why.', '/staff/outbox');
  perform app.site_alert_set('careers_feed_stale', exists (select 1 from app.careers_sync where last_try_at is not null and (last_ok_at is null or last_ok_at < now() - interval '30 minutes')),
    'warn', 'The careers page is not updating', 'The role list from the hub has not synced for 30 minutes. The last good list is still shown.', '/staff/health');
  perform app.site_alert_set('enquiry_unanswered', exists (select 1 from app.lead where status = 'new' and created_at < now() - interval '24 hours'),
    'warn', 'An enquiry has waited a day', 'An enquiry is still new after 24 hours.', '/staff/enquiries?status=new');
  select coalesce(jsonb_agg(jsonb_build_object('code', code, 'title', title, 'detail', detail, 'url', url, 'cleared', cleared_at is not null)), '[]'::jsonb) into v
    from app.site_alert where notified_at is null;
  update app.site_alert set notified_at = now() where notified_at is null;
  return jsonb_build_object('changed', v, 'staff', coalesce((select jsonb_agg(email) from app.staff where active and (owner or role = 'admin')), '[]'::jsonb));
end $$;

-- Hourly housekeeping: old rate-limit windows, used sign-in tokens, visitor rows past their keep time.
create function app.housekeeping() returns void language plpgsql security definer set search_path = app as $$
begin
  perform app.rate_limit_purge();
  delete from app.sso_jti where expires_at < now();
  delete from app.idempotency where at < now() - interval '24 hours';
  delete from app.visitor_signal where at < now() - interval '90 days';
  delete from app.visit where last_at < now() - interval '90 days';
  delete from app.relay_event where at < now() - interval '90 days';
  delete from app.revoked_sessions where revoked_at < now() - interval '2 days';
end $$;

create function app.health_page() returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'jobs', coalesce((select jsonb_agg(to_jsonb(j) order by j.name) from app.job_state j), '[]'::jsonb),
    'alerts', coalesce((select jsonb_agg(to_jsonb(a) order by a.raised_at desc) from (select code, severity, title, detail, url, raised_at, cleared_at from app.site_alert order by raised_at desc limit 50) a), '[]'::jsonb),
    'careers', (select to_jsonb(c) - 'id' from app.careers_sync c where id),
    'outbox', (select jsonb_build_object('queued', count(*) filter (where status = 'queued'), 'sent_today', count(*) filter (where sent_at >= date_trunc('day', now())), 'failed', count(*) filter (where status = 'failed')) from app.notification_outbox),
    'schema', (select version from app.schema_marker)) $$;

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
    when 'staff_read:visitors' then return app.visitors(p);
    when 'staff_read:health' then return app.health_page();
    when 'staff_read:careers' then return app.careers_roles();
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
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.prokind = 'f' and p.proacl is null loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;
grant execute on function app.track(jsonb), app.careers_apply_feed(jsonb), app.careers_sync_failed(text), app.careers_roles(), app.blog_posts(text, text), app.relay_record(text, text, text[], text),
  app.relay_origins(), app.job_ran(text, boolean, text, integer), app.watchdog(), app.housekeeping(), app.setting_on(text) to service_role;
update app.schema_marker set version = 9, applied_at = now();
