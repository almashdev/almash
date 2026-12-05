-- 0020 (REQ-068; from CarmaCars unanswered desk, desk-wide search, what's new and reports): four read functions for the
-- portal. No new table. Each reads only what app._vis(staff) lets the person see, with the same role rules as the
-- To-dos, Alerts and Phone pages.
--   1. portal_unanswered: what waited too long. A text or missed call nobody handled, an approval nobody decided, an alert
--      nobody saw, a To do nobody took. The wait limits are settings (unanswered.minutes), not constants.
--   2. portal_search: one box over customers, To-dos, alerts, approvals and phone threads.
--   3. portal_whats_new: the tech updates the staff meeting deck already holds, as a feed any staff member can read.
--   4. portal_reports: each business's daily counts over a range (the KPI series), plus the counts right now.

insert into hub.setting (key, value) values ('unanswered.minutes', '{"line": 10, "approval": 240, "alert": 60, "todo": 1440}')
  on conflict (key) do nothing;

create function app._unanswered_limit(p_kind text) returns int language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce((select (s.value ->> p_kind)::int from hub.setting s where s.key = 'unanswered.minutes' and (s.value ->> p_kind) ~ '^[0-9]{1,5}$'),
                  case p_kind when 'line' then 10 when 'approval' then 240 when 'alert' then 60 else 1440 end);
$$;

create function app.portal_unanswered(p_staff uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select jsonb_build_object(
    'limits', jsonb_build_object('line', app._unanswered_limit('line'), 'approval', app._unanswered_limit('approval'), 'alert', app._unanswered_limit('alert'), 'todo', app._unanswered_limit('todo')),
    'line', case when not app._on_line(p_staff) then '[]'::jsonb else (
      select coalesce(jsonb_agg(x order by x.at), '[]') from (
        select t.id, t.e164 as number, coalesce(t.contact_name, app._line_name(t.person_id)) as name, e.channel, e.status, e.at,
               floor(extract(epoch from now() - e.at) / 60)::int as minutes
          from hub.phone_thread t
          join lateral (select e.* from hub.comms_event e where e.thread_id = t.id and e.direction = 'in' and e.status in ('missed', 'received') and e.handled_at is null
                         order by e.at desc limit 1) e on true
         where e.at < now() - make_interval(mins => app._unanswered_limit('line')) and e.at > now() - interval '7 days'
           and not exists (select 1 from hub.comms_event o where o.thread_id = t.id and o.direction = 'out' and o.at > e.at)
         order by e.at limit 100) x) end,
    'approvals', (select coalesce(jsonb_agg(x order by x.raised_at), '[]') from (
        select a.business, b.name as business_name, a.ext_id as id, a.title, a.url, a.raised_at, floor(extract(epoch from now() - a.raised_at) / 60)::int as minutes
          from app._vis(p_staff) v join hub.approval a on a.business = v.business and a.status = 'pending' and app._row_visible(a.role, v.role, v.is_admin)
          join hub.business b on b.slug = a.business
         where a.raised_at < now() - make_interval(mins => app._unanswered_limit('approval')) order by a.raised_at limit 100) x),
    'alerts', (select coalesce(jsonb_agg(x order by x.raised_at), '[]') from (
        select a.business, b.name as business_name, a.ext_id as id, a.severity, a.title, a.url, a.raised_at, floor(extract(epoch from now() - a.raised_at) / 60)::int as minutes
          from app._vis(p_staff) v join hub.alert a on a.business = v.business and a.cleared_at is null and app._row_visible(a.role, v.role, v.is_admin)
          join hub.business b on b.slug = a.business
         where a.raised_at < now() - make_interval(mins => app._unanswered_limit('alert'))
           and not exists (select 1 from hub.alert_seen s where s.business = a.business and s.ext_id = a.ext_id)
         order by a.raised_at limit 100) x),
    'todos', (select coalesce(jsonb_agg(x order by x.opened_at), '[]') from (
        select t.business, b.name as business_name, t.ext_id as id, t.title, t.url, t.priority, t.opened_at, floor(extract(epoch from now() - t.opened_at) / 60)::int as minutes
          from app._vis(p_staff) v join hub.todo t on t.business = v.business and t.status = 'open' and t.assignee is null and app._row_visible(t.role, v.role, v.is_admin)
          join hub.business b on b.slug = t.business
         where t.opened_at < now() - make_interval(mins => app._unanswered_limit('todo')) order by t.opened_at limit 100) x));
$$;

create function app.portal_search(p_staff uuid, p_q text) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  with q as (select replace(replace(replace(lower(btrim(coalesce(p_q, ''))), '\', ''), '%', ''), '_', '') as q)
  select case when length((select q from q)) < 2 then jsonb_build_object('q', (select q from q), 'people', '[]'::jsonb, 'todos', '[]'::jsonb, 'alerts', '[]'::jsonb, 'approvals', '[]'::jsonb, 'threads', '[]'::jsonb)
  else jsonb_build_object('q', (select q from q),
    'people', app.people_search(p_staff, (select q from q)),
    'todos', (select coalesce(jsonb_agg(x), '[]') from (
        select t.business, b.name as business_name, t.ext_id as id, t.title, t.status, t.url
          from app._vis(p_staff) v join hub.todo t on t.business = v.business and app._row_visible(t.role, v.role, v.is_admin) join hub.business b on b.slug = t.business, q
         where t.title ilike '%' || q.q || '%' or coalesce(t.detail, '') ilike '%' || q.q || '%' order by t.opened_at desc limit 10) x),
    'alerts', (select coalesce(jsonb_agg(x), '[]') from (
        select a.business, b.name as business_name, a.ext_id as id, a.title, a.severity, a.url
          from app._vis(p_staff) v join hub.alert a on a.business = v.business and app._row_visible(a.role, v.role, v.is_admin) join hub.business b on b.slug = a.business, q
         where a.title ilike '%' || q.q || '%' or coalesce(a.detail, '') ilike '%' || q.q || '%' order by a.raised_at desc limit 10) x),
    'approvals', (select coalesce(jsonb_agg(x), '[]') from (
        select a.business, b.name as business_name, a.ext_id as id, a.title, a.status, a.url
          from app._vis(p_staff) v join hub.approval a on a.business = v.business and app._row_visible(a.role, v.role, v.is_admin) join hub.business b on b.slug = a.business, q
         where a.title ilike '%' || q.q || '%' or coalesce(a.detail, '') ilike '%' || q.q || '%' order by a.raised_at desc limit 10) x),
    'threads', case when not app._on_line(p_staff) then '[]'::jsonb else (select coalesce(jsonb_agg(x), '[]') from (
        select t.id, t.e164 as number, coalesce(t.contact_name, app._line_name(t.person_id)) as name
          from hub.phone_thread t, q
         where t.e164 like '%' || regexp_replace(q.q, '[^0-9]', '', 'g') || '%' and regexp_replace(q.q, '[^0-9]', '', 'g') <> ''
            or coalesce(t.contact_name, app._line_name(t.person_id)) ilike '%' || q.q || '%'
         order by t.last_at desc limit 10) x) end)
  end;
$$;

create function app.portal_whats_new(p_staff uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_agg(x order by x.at desc), '[]') from (
    select u.id, u.at, u.business, b.name as business_name, u.title, u.summary
      from hub.tech_update u left join hub.business b on b.slug = u.business
     where exists (select 1 from app._vis(p_staff)) and (u.business is null or u.business in (select business from app._vis(p_staff)))
     order by u.at desc limit 50) x;
$$;

create function app.portal_reports(p_staff uuid, p_from date, p_to date) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  with vis as (select business from app._vis(p_staff))
  select jsonb_build_object(
    'now', (select coalesce(jsonb_agg(x order by x.business, x.metric), '[]') from (
              select n.business, b.name as business_name, n.metric, n.value, n.synced_at from hub.count_now n join vis on vis.business = n.business join hub.business b on b.slug = n.business) x),
    'days', (select coalesce(jsonb_agg(x order by x.business, x.metric, x.day), '[]') from (
              select d.business, d.metric, d.day, d.value from hub.count_day d join vis on vis.business = d.business
               where d.day between p_from and least(p_to, p_from + 400)) x),
    'names', (select coalesce(jsonb_object_agg(b.slug, b.name), '{}') from hub.business b join vis on vis.business = b.slug));
$$;

select app._lock_tables();
select app.attach_audit();
select app._grant_server();
