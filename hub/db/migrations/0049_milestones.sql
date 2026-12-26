-- 0049 (REQ-144): the owner is told by email when the number of visitors on the sites at once, or of requests in one day,
-- reaches a milestone: for each business, and for all businesses together. Each step is told once a day; a count that jumps
-- past several steps is told once, at the highest. The counts come every minute (src/lib/server/milestones.ts).
-- 'carmacars' is a source of two numbers only, read from its counts feed: it counts in the total and has no line of its own
-- here (its own Admin alerts say its milestones). docs/changes/hub-0049.md. Tests: hub/db/tests/45_milestones.sql.
create table hub.milestone_count (
  source       text primary key check (length(source) between 1 and 60),
  live_now     integer not null default 0 check (live_now >= 0),
  live_at      timestamptz,
  requests     integer not null default 0 check (requests >= 0),
  requests_day date
);
create table hub.milestone_hit (
  scope  text not null,               -- a business, or 'all'
  metric text not null check (metric in ('live', 'requests')),
  day    date not null,
  step   integer not null check (step > 0),
  at     timestamptz not null,
  primary key (scope, metric, day, step)
);
insert into app.audit_exempt values ('milestone_count', 'two numbers from each business, written every minute'), ('milestone_hit', 'the milestones already told');
insert into hub.setting (key, value) values ('milestones.email', '"info@almash.ca"'), ('milestones.steps', '[5,10,25,50,100,250,500,1000,2500,5000,10000,25000,50000]') on conflict (key) do nothing;

-- What one source answered. A number that was not read is null and leaves the last one.
create function app.milestone_save(p_source text, p_live integer, p_requests integer, p_at timestamptz) returns void
language sql security definer set search_path = pg_catalog, public, pg_temp as $$
  insert into hub.milestone_count as c (source, live_now, live_at, requests, requests_day)
  values (p_source, coalesce(greatest(p_live, 0), 0), case when p_live is not null then p_at end, coalesce(greatest(p_requests, 0), 0), case when p_requests is not null then (p_at at time zone 'America/Toronto')::date end)
  on conflict (source) do update set
    live_now = case when p_live is null then c.live_now else excluded.live_now end, live_at = coalesce(excluded.live_at, c.live_at),
    requests = case when p_requests is null then c.requests else excluded.requests end, requests_day = coalesce(excluded.requests_day, c.requests_day);
$$;

-- After the counts: the new milestones, in one email. Returns how many it names.
create function app.milestone_tick(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  v_to text := (select value #>> '{}' from hub.setting where key = 'milestones.email');
  v_day date := (p_now at time zone 'America/Toronto')::date;
  r record; v_step integer; v_lines text[] := '{}';
begin
  for r in
    with c as (
      select source, case when live_at > p_now - interval '3 minutes' then live_now else 0 end as live, case when requests_day = v_day then requests else 0 end as requests
        from hub.milestone_count
       where source = 'carmacars' or source in (select slug from hub.business where status = 'live')
    ), s as (
      select 'all' as scope, 'All businesses' as name, 0 as sort, coalesce(sum(live), 0)::int as live, coalesce(sum(requests), 0)::int as requests from c
      union all
      select c.source, b.name, 1, c.live, c.requests from c join hub.business b on b.slug = c.source
    )
    select s.scope, s.name, m.metric, m.total from s cross join lateral (values ('live', s.live), ('requests', s.requests)) m(metric, total)
     order by s.sort, s.name, m.metric
  loop
    select max(x::int) into v_step from hub.setting t, jsonb_array_elements_text(t.value) x where t.key = 'milestones.steps' and x::int <= r.total;
    continue when v_step is null or exists (select 1 from hub.milestone_hit h where h.scope = r.scope and h.metric = r.metric and h.day = v_day and h.step >= v_step);
    insert into hub.milestone_hit values (r.scope, r.metric, v_day, v_step, p_now) on conflict do nothing;
    continue when not found;   -- another tick told it first
    v_lines := array_append(v_lines, r.name || ': ' || case r.metric
      when 'live' then format('%s visitors on the site at once (%s now).', v_step, r.total)
      else format('%s requests in one day (%s so far).', v_step, r.total) end);
  end loop;
  delete from hub.milestone_hit where day < v_day - 400;
  if cardinality(v_lines) = 0 or nullif(btrim(v_to), '') is null then return 0; end if;
  if cardinality(v_lines) = 1 then
    perform app._mail_addr(v_to, null, 'milestone', 'Milestone. ' || rtrim(v_lines[1], '.'), 'A milestone', v_lines, 'Open the hub', app._hub_url() || '/visitors', null);
  else
    perform app._mail_addr(v_to, null, 'milestone', format('%s milestones reached', cardinality(v_lines)), 'Milestones', v_lines, 'Open the hub', app._hub_url() || '/visitors', null);
  end if;
  return cardinality(v_lines);
end $$;

select app._lock_tables();
revoke all on function app.milestone_save(text, integer, integer, timestamptz), app.milestone_tick(timestamptz) from public;
grant execute on function app.milestone_save(text, integer, integer, timestamptz), app.milestone_tick(timestamptz) to hub_app;
