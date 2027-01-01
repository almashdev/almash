-- 0051 (REQ-153): every week, is each open business still found by search engines and named by AI assistants?
--   1. hub.found_check: what a crawler meets on the business's own site (lib/server/found-read.ts reads one site a minute): the
--      faults, and how many addresses its sitemaps list. A site with a fault is read again an hour later, then each day.
--   2. hub.found_answer: which of the ten fixed questions (src/content/found-questions.ts) named the business, per assistant and
--      week. People ask them; the Growth page or the server job answers-record keeps the result (app.found_answers_save).
--   3. Three To dos for each business, each with one email when it opens: 'site' (two reads in a row with a fault, or a fifth fewer
--      addresses than usual), 'answers' (an assistant names us for fewer questions than the time before) and 'late'
--      (an assistant was not asked for nine days). Each closes itself when it is right again.
-- docs/changes/hub-0051.md. Tests: hub/db/tests/46_found_online.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create table hub.found_check (
  business  text not null references hub.business,
  week_of   date not null,
  read_at   timestamptz not null,
  addresses integer not null check (addresses >= 0),       -- listed in the sitemaps (for a list of sitemap files: the files)
  usual     integer not null check (usual >= 0),           -- what it listed before it dropped: kept until it is back or a person closed the To do
  low_since timestamptz,                                   -- a fifth under the usual since then
  faults    text[] not null default '{}',
  bad_reads integer not null default 0 check (bad_reads >= 0),   -- reads in a row with a fault, over the weeks
  bad_since timestamptz,
  primary key (business, week_of),
  check ((bad_since is not null) = (bad_reads > 0))
);
create table hub.found_answer (
  business  text not null references hub.business,
  engine    text not null check (engine in ('chatgpt', 'gemini', 'claude')),
  week_of   date not null,
  named     smallint[] not null default '{}' check (named <@ '{1,2,3,4,5,6,7,8,9,10}'::smallint[]),   -- the numbers of the questions that named us
  at        timestamptz not null,                          -- asked
  saved_at  timestamptz not null default now(),
  primary key (business, engine, week_of)
);
insert into app.audit_exempt values ('found_check', 'the server''s weekly reads'), ('found_answer', 'a weekly count, kept per week');

-- the first results, January 1 2027 (docs/seo/found-online.md)
insert into hub.found_answer (business, engine, week_of, at)
select b.slug, e, '2026-12-28', '2027-01-01 08:00+00' from hub.business b, unnest(array['chatgpt', 'gemini']) e where b.slug in ('cleanguys', 'ajar', 'boook', 'zillions');

-- what is wrong now: one row for each To do that should be open, and since when
create function app._found_wrong(p_business text, p_now timestamptz) returns table (key text, since timestamptz, title text, detail text)
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare c hub.found_check; v_name text := (select name from hub.business where slug = p_business); v_lines text[]; v_at timestamptz;
begin
  select * into c from hub.found_check where business = p_business order by week_of desc limit 1;
  if c.bad_reads >= 2 then
    return query select 'site'::text, c.bad_since, format('%s: search engines meet a fault', v_name), left(array_to_string(c.faults, ' '), 500);
  elsif c.low_since is not null then
    return query select 'site'::text, c.low_since, format('%s: fewer pages offered to search engines', v_name), format('The sitemaps list fewer addresses than the usual %s.', c.usual);
  end if;
  select array_agg(x.line order by x.engine), max(x.saved_at) into v_lines, v_at from (
    select distinct on (a.engine) a.engine, a.saved_at, cardinality(a.named) as n, lag(cardinality(a.named)) over (partition by a.engine order by a.week_of) as before,
      format('%s named us for %s of 10 questions.', case a.engine when 'chatgpt' then 'ChatGPT' else initcap(a.engine) end, cardinality(a.named)) || format(' The time before it was %s.', lag(cardinality(a.named)) over (partition by a.engine order by a.week_of)) as line
      from hub.found_answer a where a.business = p_business order by a.engine, a.week_of desc) x where x.n < x.before;
  if v_lines is not null then
    return query select 'answers'::text, v_at, format('%s: AI assistants name us less', v_name), array_to_string(v_lines, ' ');
  end if;
  -- each assistant on its own; one that was never asked counts from the first time any was
  select array_agg(x.label order by x.label), max(x.last) into v_lines, v_at from (
    select e.label, coalesce((select max(a.at) from hub.found_answer a where a.business = p_business and a.engine = e.engine), (select min(a.at) from hub.found_answer a where a.business = p_business)) as last
      from (values ('chatgpt', 'ChatGPT'), ('gemini', 'Gemini'), ('claude', 'Claude')) e(engine, label)) x where x.last < p_now - interval '9 days';
  if v_lines is not null then
    return query select 'late'::text, v_at + interval '9 days', format('%s: the weekly AI questions were not asked', v_name), format('Ask %s the ten questions on the Growth page, under Found online, and record which ones named us.', array_to_string(v_lines, ', '));
  end if;
end $$;

-- opens, changes and closes the To dos of one business to match; one email for the ones that open
create function app._found_todos(p_business text, p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r record; t hub.todo; v_want text[] := '{}'; v_lines text[] := '{}'; v_url text := '/growth?view=found&business=' || p_business;
  v_role text := coalesce((select role from hub.role_catalog where business = p_business and is_admin order by role limit 1), 'admin');
begin
  if exists (select 1 from hub.business where slug = p_business and status = 'live') then
    for r in select * from app._found_wrong(p_business, p_now) loop
      v_want := v_want || ('hub:found:' || r.key);
      select * into t from hub.todo where business = p_business and ext_id = 'hub:found:' || r.key for update;
      -- a person who closed it is not asked again about the same fault
      if t.ext_id is null or (t.status = 'done' and r.since > t.closed_at) then
        insert into hub.todo (business, ext_id, kind, title, detail, priority, role, status, url, opened_at)
        values (p_business, 'hub:found:' || r.key, 'growth', r.title, r.detail, 2, v_role, 'open', v_url, p_now)
        on conflict (business, ext_id) do update set title = excluded.title, detail = excluded.detail, role = excluded.role, status = 'open', opened_at = p_now, closed_at = null, synced_at = p_now;
        v_lines := v_lines || (r.title || '. ' || r.detail);
      elsif t.status <> 'done' then
        update hub.todo set title = r.title, detail = r.detail, role = v_role, synced_at = p_now where business = p_business and ext_id = t.ext_id;
      end if;
    end loop;
  end if;
  update hub.todo set status = 'done', closed_at = p_now, synced_at = p_now
   where business = p_business and ext_id like 'hub:found:%' and status <> 'done' and not (ext_id = any (v_want));
  if cardinality(v_lines) > 0 then
    perform app._mail_addr((select value #>> '{}' from hub.setting where key = 'milestones.email'), null, 'found_online',
      case when cardinality(v_lines) = 1 then split_part(v_lines[1], '. ', 1) else (select name from hub.business where slug = p_business) || ': harder to find online' end,
      'Found online', v_lines, 'Open the Growth page', app._hub_url() || v_url, null);
  end if;
  return cardinality(v_lines);
end $$;

-- the next site to read: never read, read a week ago, or a fault to look at again (after an hour, then each day)
create function app.found_due(p_now timestamptz default now()) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce((select jsonb_build_object('business', b.slug, 'url', b.public_url)
    from hub.business b left join lateral (select f.read_at, f.bad_reads from hub.found_check f where f.business = b.slug order by f.week_of desc limit 1) c on true
   where b.status = 'live' and b.public_url like 'https://%'
     and (c.read_at is null or c.read_at <= p_now - case c.bad_reads when 0 then interval '7 days' when 1 then interval '1 hour' else interval '1 day' end)
   order by c.read_at nulls first, b.slug limit 1), 'null'::jsonb);
$$;

create function app.found_store(p_business text, p_addresses integer, p_faults text[], p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_bad boolean := cardinality(p_faults) > 0; v_was hub.found_check; v_usual integer; v_low timestamptz;
begin
  select * into v_was from hub.found_check where business = p_business order by week_of desc limit 1;
  v_usual := v_was.usual; v_low := v_was.low_since;
  if not v_bad or v_was.business is null then
    -- a person who closed the To do takes the lower number as the new usual
    if v_usual is null or p_addresses >= v_usual * 0.8 or exists (select 1 from hub.todo where business = p_business and ext_id = 'hub:found:site' and status = 'done' and closed_at > v_low)
      then v_usual := p_addresses; v_low := null; else v_low := coalesce(v_low, p_now); end if;
  end if;
  insert into hub.found_check (business, week_of, read_at, addresses, usual, low_since, faults, bad_reads, bad_since)
  values (p_business, app._week_of(p_now), p_now, p_addresses, v_usual, v_low, p_faults, case when v_bad then coalesce(v_was.bad_reads, 0) + 1 else 0 end, case when v_bad then coalesce(v_was.bad_since, p_now) end)
  on conflict (business, week_of) do update set read_at = excluded.read_at, addresses = excluded.addresses, usual = excluded.usual, low_since = excluded.low_since, faults = excluded.faults, bad_reads = excluded.bad_reads, bad_since = excluded.bad_since;
  return app._found_todos(p_business, p_now);
end $$;

-- each day: a question check that is late is told although nothing was read
create function app.found_tick(p_now timestamptz default now()) returns integer language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r record; n integer := 0;
begin
  if extract(hour from p_now at time zone 'America/Toronto') < 9 then return 0; end if;
  for r in select distinct a.business from hub.found_answer a join hub.business b on b.slug = a.business and b.status = 'live' loop n := n + app._found_todos(r.business, p_now); end loop;
  return n;
end $$;

-- one assistant's week: {business: [numbers of the questions that named it]}. p_staff null: the server job. Saved again, it replaces.
create function app.found_answers_save(p_staff uuid, p_engine text, p_day date, p jsonb) returns integer
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r record; n integer := 0; v_week date := app._week_of(p_day::timestamp at time zone 'America/Toronto');
begin
  if p_engine not in ('chatgpt', 'gemini', 'claude') then raise exception 'Choose ChatGPT, Gemini or Claude.' using errcode = '22023'; end if;
  if p_day > app._today() or p_day < app._today() - 60 then raise exception 'Give the day the questions were asked, in the last 60 days.' using errcode = '22023'; end if;
  for r in select key as business, array(select distinct x::smallint from jsonb_array_elements_text(value) x order by 1) as named from jsonb_each(p) loop
    if p_staff is not null and not app._growth_ok(p_staff, r.business) then raise exception 'Only that business''s admins and growth operator can do this.' using errcode = '42501'; end if;
    if not r.named <@ '{1,2,3,4,5,6,7,8,9,10}'::smallint[] then raise exception 'The questions are numbered 1 to 10.' using errcode = '22023'; end if;
    if p_staff is not null then perform app._act(p_staff); end if;
    insert into hub.found_answer (business, engine, week_of, named, at) values (r.business, p_engine, v_week, r.named, p_day::timestamp at time zone 'America/Toronto' + interval '12 hours')
    on conflict (business, engine, week_of) do update set named = excluded.named, at = excluded.at, saved_at = excluded.saved_at;
    perform app._found_todos(r.business, now());
    n := n + 1;
  end loop;
  return n;
end $$;

-- the Growth page: the last twelve weeks of each business the person works on
select pg_temp.patch_fn('app.growth_view(uuid)'::regprocedure, $o$    'no_date', $o$, $n$    'found', coalesce((select jsonb_agg(jsonb_build_object('business', x.business, 'business_name', m.name, 'week_of', x.week_of, 'addresses', c.addresses, 'faults', coalesce(to_jsonb(c.faults), '[]'),
        'named', (select jsonb_object_agg(a.engine, to_jsonb(a.named)) from hub.found_answer a where a.business = x.business and a.week_of = x.week_of)) order by x.week_of desc, m.sort, m.slug)
      from (select business, week_of from hub.found_check union select business, week_of from hub.found_answer) x join mine m on m.slug = x.business
      left join hub.found_check c on c.business = x.business and c.week_of = x.week_of where x.week_of > app._today() - 84), '[]'),
    'no_date', $n$);

select app._lock_tables();
revoke all on function app._found_wrong(text,timestamptz), app._found_todos(text,timestamptz), app.found_due(timestamptz), app.found_store(text,integer,text[],timestamptz), app.found_tick(timestamptz), app.found_answers_save(uuid,text,date,jsonb) from public;
grant execute on function app.found_due(timestamptz), app.found_store(text,integer,text[],timestamptz), app.found_tick(timestamptz), app.found_answers_save(uuid,text,date,jsonb) to hub_app;
