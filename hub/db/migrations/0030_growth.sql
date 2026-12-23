-- 0030 growth for every business (REQ-047): listings and backlinks, the promo calendar and the growth operator.
-- Ported from the CarmaCars web presence (5825, 7092), promo calendar (5823) and holiday date rules (3001); built once here for every business.
--   1. hub.growth_operator: the growth operator of a business, given by the owner to a person who already works there. They
--      and that business's admins see and work its Growth page (app._growth_ok).
--   2. hub.growth_target: each business's work list: profiles, directories and links to ask for, with the live page once made.
--      Every Monday from 9:00 Toronto the tick writes the week's counts (hub.growth_week) and opens one To do; each outcome a person
--      records goes to hub.growth_log, so the links made each week can be counted. Nothing is posted to another site.
--   3. hub.promo: one row for each business and occasion 7 to 120 days ahead, made by the tick from hub.occasion (date
--      rules, or fixed dates for the holidays that move). One To do lists the promos of the next 28 days still to plan. An operator's plan waits for
--      an admin (it gives money away); an admin's own plan is approved as it is saved. On its start day a To do asks to switch it on in the
--      business's own portal: the hub sends no email and makes no code.
-- To dos are the hub's own (ext_id hub:growth:...), only for live businesses. docs/changes/hub-0030.md. Tests: hub/db/tests/28_growth.sql.

create table hub.growth_operator (
  business text not null references hub.business, staff_id uuid not null references hub.staff,
  given_by uuid references hub.staff, given_at timestamptz not null default now(),
  primary key (business, staff_id)
);
create index on hub.growth_operator (staff_id);
create index on hub.growth_operator (given_by);

create table hub.growth_target (
  id          uuid primary key default gen_random_uuid(),
  business    text not null references hub.business,
  name        text not null check (length(btrim(name)) between 2 and 120),
  kind        text not null check (kind in ('profile','directory','backlink')),
  url         text check (url ~ '^https://[^[:space:]]+$' and length(url) <= 500),
  steps       text not null check (length(steps) between 10 and 1000),
  needs_owner boolean not null default false,
  asked_at    timestamptz,
  monthly     boolean not null default false,
  status      text not null default 'todo' check (status in ('todo','live','declined')),
  live_url    text check (live_url ~ '^https://[^[:space:]]+$' and length(live_url) <= 500),
  live_at     timestamptz,
  updated_by  uuid references hub.staff,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (business, name),
  check (status <> 'live' or live_url is not null)
);
create index on hub.growth_target (updated_by);

create table hub.growth_log (
  id bigserial primary key,
  target_id uuid not null references hub.growth_target, business text not null references hub.business,
  week_of date not null, at timestamptz not null default now(),
  outcome text not null check (outcome in ('live','not_live','needs_owner','declined')),
  url text, note text check (length(note) <= 500), staff_id uuid references hub.staff
);
create index on hub.growth_log (business, week_of);
create index on hub.growth_log (target_id);
create index on hub.growth_log (staff_id);

create table hub.growth_week (
  business text not null references hub.business, week_of date not null,
  open_count int not null, owner_count int not null, live_count int not null,
  checked_on date not null, primary key (business, week_of)
);

create table hub.occasion (
  code        text primary key check (code ~ '^[a-z][a-z0-9_]{1,30}$'),
  name        text not null check (length(name) between 2 and 80),
  rule        text not null check (rule in ('fixed','nth_weekday','weekday_before','easter','dates')),
  month       smallint check (month between 1 and 12),
  day         smallint check (day between 1 and 31),
  isodow      smallint check (isodow between 1 and 7),
  nth         smallint check (nth between 1 and 5),
  offset_days smallint not null default 0 check (offset_days between -60 and 60),
  dates       date[] not null default '{}',
  local_event boolean not null default false,
  check (rule in ('easter','dates') or month is not null),
  check (rule not in ('fixed','weekday_before') or day is not null),
  check (rule not in ('nth_weekday','weekday_before') or isodow is not null),
  check (rule <> 'nth_weekday' or nth is not null)
);
insert into hub.occasion (code, name, rule, month, day, isodow, nth, offset_days, dates, local_event) values
  ('new_year', 'New Year''s Day', 'fixed', 1, 1, null, null, 0, '{}', false),
  ('lunar_new_year', 'Lunar New Year', 'dates', null, null, null, null, 0, '{2027-02-06}', false),
  ('valentines_day', 'Valentine''s Day', 'fixed', 2, 14, null, null, 0, '{}', false),
  ('family_day', 'Family Day', 'nth_weekday', 2, null, 1, 3, 0, '{}', false),
  ('ramadan', 'Ramadan begins', 'dates', null, null, null, null, 0, '{2027-02-08}', false),
  ('eid_al_fitr', 'Eid al-Fitr', 'dates', null, null, null, null, 0, '{2027-03-09}', false),
  ('easter', 'Easter weekend', 'easter', null, null, null, null, -2, '{}', false),
  ('mothers_day', 'Mother''s Day', 'nth_weekday', 5, null, 7, 2, 0, '{}', false),
  ('eid_al_adha', 'Eid al-Adha', 'dates', null, null, null, null, 0, '{2027-05-16}', false),
  ('victoria_day', 'Victoria Day', 'weekday_before', 5, 25, 1, null, 0, '{}', false),
  ('fathers_day', 'Father''s Day', 'nth_weekday', 6, null, 7, 3, 0, '{}', false),
  ('canada_day', 'Canada Day', 'fixed', 7, 1, null, null, 0, '{}', false),
  ('civic_holiday', 'Civic Holiday', 'nth_weekday', 8, null, 1, 1, 0, '{}', false),
  ('labour_day', 'Labour Day and back to school', 'nth_weekday', 9, null, 1, 1, 0, '{}', false),
  ('thanksgiving', 'Thanksgiving', 'nth_weekday', 10, null, 1, 2, 0, '{}', false),
  ('diwali', 'Diwali', 'dates', null, null, null, null, 0, '{2027-10-29}', false),
  ('halloween', 'Halloween', 'fixed', 10, 31, null, null, 0, '{}', false),
  ('black_friday', 'Black Friday', 'nth_weekday', 11, null, 4, 4, 1, '{}', false),
  ('cyber_monday', 'Cyber Monday', 'nth_weekday', 11, null, 4, 4, 4, '{}', false),
  ('christmas', 'Christmas', 'fixed', 12, 25, null, null, 0, '{}', false),
  ('boxing_day', 'Boxing Day', 'fixed', 12, 26, null, null, 0, '{}', false),
  -- the usual days of the big Toronto events; staff confirm them with the organiser when they plan
  ('carnival', 'Toronto Caribbean Carnival parade', 'nth_weekday', 8, null, 1, 1, -2, '{}', true),
  ('cne', 'Canadian National Exhibition opens', 'nth_weekday', 9, null, 1, 1, -17, '{}', true);

create table hub.promo (
  id          uuid primary key default gen_random_uuid(),
  business    text not null references hub.business,
  occasion    text references hub.occasion,
  name        text not null check (length(btrim(name)) between 2 and 80),
  on_date     date not null,
  starts_on   date, ends_on date,
  offer       text check (length(offer) between 3 and 300),
  channels    text check (length(channels) <= 300),
  status      text not null default 'open' check (status in ('open','proposed','planned','live','ended','skipped','missed')),
  approved_by uuid references hub.staff,
  updated_by  uuid references hub.staff,
  created_at  timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (business, name, on_date),
  check (ends_on >= starts_on),
  check (status not in ('proposed','planned','live','ended') or (offer is not null and starts_on is not null and ends_on is not null)),
  check (status not in ('planned','live','ended') or approved_by is not null)
);
create index on hub.promo (occasion);
create index on hub.promo (approved_by);
create index on hub.promo (updated_by);

insert into app.audit_exempt values ('growth_log', 'a log'), ('growth_week', 'weekly counts');

-- ------------------------------------------------------------------------------------------------ helpers
create function app._growth_ok(p_staff uuid, p_business text) returns boolean language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select exists (select 1 from app._vis(p_staff) v where v.business = p_business
                  and (v.is_admin or exists (select 1 from hub.growth_operator g where g.business = v.business and g.staff_id = p_staff)));
$$;
create function app._biz_admin(p_staff uuid, p_business text) returns boolean language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select exists (select 1 from app._vis(p_staff) v where v.business = p_business and v.is_admin);
$$;

-- Easter Sunday (the Gregorian computus), and the day of an occasion in a year (null: a moving holiday with no date yet)
create function app._easter(y int) returns date language plpgsql immutable set search_path = pg_catalog as $$
declare a int; b int; c int; d int; e int; f int; g int; h int; i int; k int; l int; m int;
begin
  a := y % 19; b := y / 100; c := y % 100; d := b / 4; e := b % 4; f := (b + 8) / 25; g := (b - f + 1) / 3;
  h := (19 * a + b - d - g + 15) % 30; i := c / 4; k := c % 4; l := (32 + 2 * e + 2 * i - h - k) % 7; m := (a + 11 * h + 22 * l) / 451;
  return make_date(y, (h + l - 7 * m + 114) / 31, ((h + l - 7 * m + 114) % 31) + 1);
end $$;
create function app._occasion_on(o hub.occasion, y int) returns date language plpgsql immutable set search_path = pg_catalog as $$
declare d date;
begin
  if o.rule = 'fixed' then d := make_date(y, o.month, o.day);
  elsif o.rule = 'nth_weekday' then
    d := make_date(y, o.month, 1);
    d := d + ((o.isodow - extract(isodow from d)::int + 7) % 7) + 7 * (o.nth - 1);
  elsif o.rule = 'weekday_before' then
    d := make_date(y, o.month, o.day) - 1;
    d := d - ((extract(isodow from d)::int - o.isodow + 7) % 7);
  elsif o.rule = 'easter' then d := app._easter(y);
  else d := (select x from unnest(o.dates) x where extract(year from x) = y order by x limit 1);
  end if;
  return d + o.offset_days;
end $$;

-- the first work list of a business. Sites that need the owner's own sign-in are marked. A business with no place to visit
-- (setting growth.online_only) gets no map or local directory listing.
create function app._growth_seed(p_business text) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare b hub.business; v_online boolean := coalesce(app._setting('growth.online_only') ? p_business, false); v_as text;
begin
  select * into b from hub.business where slug = p_business;
  v_as := format(' Use the name %s, the website %s and the contact details exactly as in the site footer.', b.name, b.public_url);
  insert into hub.growth_target (business, name, kind, url, steps, needs_owner, monthly)
  select p_business, x.name, x.kind, x.url, x.steps || case when x.kind = 'backlink' then '' else v_as end, x.needs_owner, x.monthly
    from (values
      ('Google Business Profile', 'profile', 'https://business.google.com/', 'Create or claim the profile as a service-area business, verify it, then add hours, services and photos.', true, false, true),
      ('Bing Places', 'profile', 'https://www.bingplaces.com/', 'Import the Google Business Profile or create the listing, then verify it.', true, false, true),
      ('Apple Business Connect', 'profile', 'https://businessconnect.apple.com/', 'Claim the place card for Apple Maps and verify it.', true, false, true),
      ('Yelp for Business', 'profile', 'https://biz.yelp.com/', 'Claim or create the page and pick the closest category.', true, false, true),
      ('Yellow Pages Canada', 'directory', 'https://www.yellowpages.ca/', 'Add or claim the free listing.', false, false, true),
      ('Better Business Bureau', 'directory', 'https://www.bbb.org/', 'Add the free business listing.', true, false, true),
      ('Foursquare', 'directory', 'https://foursquare.com/', 'Add or claim the place.', false, false, true),
      ('LinkedIn company page', 'profile', 'https://www.linkedin.com/', 'Create the company page with a short description.', true, false, false),
      ('Facebook Page', 'profile', 'https://www.facebook.com/', 'Make sure the Page shows the website link and how to reach us.', true, false, false),
      ('Trustpilot', 'profile', 'https://business.trustpilot.com/', 'Claim the free business page. Only real customers are asked for reviews.', true, false, false),
      ('Crunchbase profile', 'profile', 'https://www.crunchbase.com/', 'Create the company profile. AI answers read it.', true, false, false),
      ('Competitor backlink gap', 'backlink', null, 'Once a month: put two competitors in a free backlink checker, keep the sites that link to them and not to us, ask the 10 easiest for a link, and add each one that agrees to this list.', false, true, false)
    ) x (name, kind, url, steps, needs_owner, monthly, place)
   where not (x.place and v_online)
  on conflict (business, name) do nothing;
end $$;
insert into hub.setting (key, value) values ('growth.online_only', '["almash","ajar","tokenrocket"]');

-- the To dos of one business, opened and closed to match its lists. p_monday: the weekly run, which opens the listings
-- To do again when a person closed it.
create function app._growth_todos(p_business text, p_today date, p_monday boolean default false) returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_live boolean := exists (select 1 from hub.business where slug = p_business and status = 'live');
  v_op uuid; v_role text; v_owner uuid := (select id from hub.staff where is_owner); n int; v_names text; r record; v_want text[] := '{}';
begin
  -- the operator (the first one given), whose role tags the To do (colleagues with the same role see its title too); with none, the business's admins see it
  select g.staff_id, m.role into v_op, v_role from hub.growth_operator g
    join hub.membership m on m.staff_id = g.staff_id and m.business = g.business and m.status = 'active'
    join hub.staff s on s.id = g.staff_id and s.status = 'active'
   where g.business = p_business order by g.given_at, g.staff_id limit 1;
  if v_role is null then
    v_role := coalesce((select role from hub.role_catalog where business = p_business and is_admin order by role limit 1), 'admin');
  end if;
  if v_live then
    select count(*), string_agg(name, ', ' order by name) filter (where rn <= 5) into n, v_names
      from (select name, row_number() over (order by name) rn from hub.growth_target where business = p_business and status = 'todo' and not needs_owner) t;
    if n > 0 then
      v_want := v_want || 'hub:growth:links'::text;
      insert into hub.todo as t (business, ext_id, kind, title, detail, priority, role, assignee, status, url, opened_at)
      values (p_business, 'hub:growth:links', 'growth', format('Listings and links to do this week: %s', n), left(v_names || '. Record what happened to each on the Growth page.', 500),
              3, v_role, v_op, 'open', '/growth?business=' || p_business, now())
      on conflict (business, ext_id) do update set title = excluded.title, detail = excluded.detail, role = excluded.role, assignee = excluded.assignee, synced_at = now(),
         status = case when p_monday then 'open' else t.status end, closed_at = case when p_monday then null else t.closed_at end,
         opened_at = case when p_monday and t.status = 'done' then now() else t.opened_at end;
    end if;
    -- the owner's own sign-ins: asked once for each site (asked_at), never repeated each week
    select count(*), string_agg(name, ', ' order by name) into n, v_names from hub.growth_target where business = p_business and status = 'todo' and needs_owner;
    if n > 0 and v_owner is not null then
      v_want := v_want || 'hub:growth:owner'::text;
      update hub.todo set title = format('Listings that need your own sign-in: %s', n), detail = left(v_names, 500), assignee = v_owner, synced_at = now()
       where business = p_business and ext_id = 'hub:growth:owner';
    end if;
    if n > 0 and v_owner is not null and exists (select 1 from hub.growth_target where business = p_business and status = 'todo' and needs_owner and asked_at is null) then
      update hub.growth_target set asked_at = now() where business = p_business and status = 'todo' and needs_owner and asked_at is null;
      insert into hub.todo as t (business, ext_id, kind, title, detail, priority, role, assignee, status, url, opened_at)
      values (p_business, 'hub:growth:owner', 'growth', format('Listings that need your own sign-in: %s', n), left(v_names, 500), 3,
              coalesce((select role from hub.role_catalog where business = p_business and is_admin order by role limit 1), 'admin'), v_owner, 'open', '/growth?business=' || p_business, now())
      on conflict (business, ext_id) do update set status = 'open', closed_at = null, opened_at = now();
    end if;
    -- one planning To do for the promos of the next 28 days
    select count(*), string_agg(name || ' (' || to_char(on_date, 'Mon FMDD') || ')', ', ' order by on_date) into n, v_names from hub.promo where business = p_business and status = 'open' and on_date <= p_today + 28;
    if n > 0 then
      v_want := v_want || 'hub:growth:plan'::text;
      insert into hub.todo as t (business, ext_id, kind, title, detail, priority, role, assignee, status, url, opened_at)
      values (p_business, 'hub:growth:plan', 'growth', format('Promos to plan: %s', n), left(v_names || '. Set the offer and the dates of each, or skip it.', 500),
              2, v_role, v_op, 'open', '/growth?view=promos&business=' || p_business, now())
      on conflict (business, ext_id) do update set title = excluded.title, detail = excluded.detail, role = excluded.role, assignee = excluded.assignee, synced_at = now(),
         status = case when p_monday then 'open' else t.status end, closed_at = case when p_monday then null else t.closed_at end,
         opened_at = case when p_monday and t.status = 'done' then now() else t.opened_at end;
    end if;
    for r in select p.*, case p.status when 'proposed' then 'approve' else 'start' end as step
               from hub.promo p where p.business = p_business and (p.status = 'proposed' or (p.status = 'planned' and p.starts_on <= p_today)) loop
      v_want := v_want || format('hub:growth:promo:%s:%s', r.id, r.step);
      insert into hub.todo as t (business, ext_id, kind, title, detail, priority, due_at, role, assignee, status, url, opened_at)
      values (p_business, format('hub:growth:promo:%s:%s', r.id, r.step), 'growth',
              case r.step when 'approve' then 'Approve the promo: ' else 'Switch on the promo: ' end || r.name,
              left(format('%s, %s to %s. %s', r.offer, to_char(r.starts_on, 'Mon FMDD'), to_char(r.ends_on, 'Mon FMDD'), coalesce(r.channels, '')), 500), 1, r.starts_on::timestamp at time zone 'America/Toronto',
              case r.step when 'approve' then coalesce((select role from hub.role_catalog where business = p_business and is_admin order by role limit 1), 'admin') else v_role end,
              case r.step when 'approve' then null else v_op end,
              'open', '/growth?view=promos&business=' || p_business, now())
      on conflict (business, ext_id) do update set title = excluded.title, detail = excluded.detail, due_at = excluded.due_at, role = excluded.role, assignee = excluded.assignee, synced_at = now(),
         -- a promo that changed after its To do closed asks again; one a person closed stays closed
         status = case when t.status = 'done' and r.updated_at > t.closed_at then 'open' else t.status end,
         closed_at = case when t.status = 'done' and r.updated_at > t.closed_at then null else t.closed_at end;
    end loop;
  end if;
  update hub.todo set status = 'done', closed_at = now(), synced_at = now()
   where business = p_business and ext_id like 'hub:growth:%' and status <> 'done' and ext_id <> all (v_want);
end $$;

-- ------------------------------------------------------------------------------------------------ the tick
-- Called every minute; each business is done once a day, from 9:00 Toronto. A business added later starts the same day.
create function app.growth_tick(p_now timestamptz default now()) returns int language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_local timestamp := p_now at time zone 'America/Toronto'; v_today date := v_local::date; v_week date := app._week_of(p_now);
  b hub.business; v_new boolean; n int := 0;
begin
  if extract(hour from v_local) < 9 then return 0; end if;
  for b in select x.* from hub.business x where not exists (select 1 from hub.growth_week w where w.business = x.slug and w.week_of = v_week and w.checked_on >= v_today) order by x.sort, x.slug loop
    perform app._growth_seed(b.slug);
    v_new := not exists (select 1 from hub.growth_week w where w.business = b.slug and w.week_of = v_week);
    -- a monthly step goes back on the list with the first run of the month
    if v_new and not exists (select 1 from hub.growth_week w where w.business = b.slug and w.week_of >= date_trunc('month', v_week)::date) then
      update hub.growth_target set status = 'todo', updated_at = now() where business = b.slug and monthly and status <> 'todo';
    end if;
    -- promos: the next 120 days, none for the parent company
    if b.slug <> 'almash' then
      insert into hub.promo (business, occasion, name, on_date)
      select b.slug, o.code, o.name, d.on_date from hub.occasion o
        cross join lateral (select app._occasion_on(o, y) as on_date from generate_series(extract(year from v_today)::int, extract(year from v_today)::int + 1) y) d
       where d.on_date between v_today + 7 and v_today + 120
         and not (o.local_event and coalesce(app._setting('growth.online_only') ? b.slug, false))
      on conflict (business, name, on_date) do nothing;
    end if;
    update hub.promo set updated_at = now(),
           status = case when status = 'live' then 'ended' else 'missed' end
     where business = b.slug and ((status = 'live' and ends_on < v_today) or (status = 'open' and on_date < v_today) or (status in ('proposed','planned') and ends_on < v_today));
    insert into hub.growth_week as w (business, week_of, open_count, owner_count, live_count, checked_on)
    select b.slug, v_week, count(*) filter (where status = 'todo' and not needs_owner), count(*) filter (where status = 'todo' and needs_owner), count(*) filter (where status = 'live'), v_today
      from hub.growth_target where business = b.slug
    on conflict (business, week_of) do update set checked_on = excluded.checked_on;
    perform app._growth_todos(b.slug, v_today, v_new);
    -- a snoozed promo step is back the next morning (the weekly To dos come back on Monday)
    update hub.todo set status = 'open' where business = b.slug and ext_id like 'hub:growth:promo:%' and status = 'snoozed';
    n := n + 1;
  end loop;
  return n;
end $$;

-- ------------------------------------------------------------------------------------------------ the page
create function app.growth_view(p_staff uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  with mine as materialized (select b.slug, b.name, b.sort, v.is_admin from app._vis(p_staff) v join hub.business b on b.slug = v.business where app._growth_ok(p_staff, b.slug))
  select jsonb_build_object(
    'is_owner', coalesce((select is_owner from hub.staff where id = p_staff), false),
    'businesses', coalesce((select jsonb_agg(jsonb_build_object('slug', m.slug, 'name', m.name, 'is_admin', m.is_admin,
        'operators', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name) order by g.given_at), '[]') from hub.growth_operator g join hub.staff s on s.id = g.staff_id
                       join hub.membership x on x.staff_id = g.staff_id and x.business = g.business and x.status = 'active' where g.business = m.slug and s.status = 'active'),
        'team', case when (select is_owner from hub.staff where id = p_staff) then (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name) order by s.name), '[]')
                       from hub.membership x join hub.staff s on s.id = x.staff_id where x.business = m.slug and x.status = 'active' and s.status = 'active' and not s.is_owner) end
      ) order by m.sort, m.slug) from mine m), '[]'),
    'targets', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'business', t.business, 'business_name', m.name, 'name', t.name, 'kind', t.kind, 'url', t.url, 'steps', t.steps,
        'needs_owner', t.needs_owner, 'status', t.status, 'live_url', t.live_url, 'live_at', t.live_at) order by (t.status = 'todo') desc, t.needs_owner, m.sort, t.name)
      from hub.growth_target t join mine m on m.slug = t.business), '[]'),
    'promos', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'business', p.business, 'business_name', m.name, 'is_admin', m.is_admin, 'name', p.name, 'on_date', p.on_date,
        'starts_on', p.starts_on, 'ends_on', p.ends_on, 'offer', p.offer, 'channels', p.channels, 'status', p.status) order by (coalesce(p.ends_on, p.on_date) >= app._today()) desc, p.on_date, m.sort, p.name)
      from hub.promo p join mine m on m.slug = p.business where coalesce(p.ends_on, p.on_date) >= app._today() - 60), '[]'),
    'no_date', coalesce((select jsonb_agg(o.name order by o.name) from hub.occasion o where o.rule = 'dates' and not exists (select 1 from unnest(o.dates) d where d >= app._today())), '[]'),
    'weeks', coalesce((select jsonb_agg(jsonb_build_object('business', w.business, 'business_name', m.name, 'week_of', w.week_of, 'open', w.open_count, 'owner', w.owner_count, 'live', w.live_count,
        'links', (select coalesce(jsonb_agg(jsonb_build_object('name', t.name, 'url', l.url) order by l.at), '[]') from hub.growth_log l join hub.growth_target t on t.id = l.target_id
                   where l.business = w.business and l.week_of = w.week_of and l.outcome = 'live')) order by w.week_of desc, m.sort, m.slug)
      from hub.growth_week w join mine m on m.slug = w.business where w.week_of > app._today() - 84), '[]'));
$$;

-- add a site ({business, name, kind, url, steps, needs_owner}) or record what happened ({id, outcome, live_url, note})
create function app.growth_target_save(p_staff uuid, p jsonb) returns uuid language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare t hub.growth_target; v_outcome text := p ->> 'outcome'; v_url text := nullif(btrim(p ->> 'live_url'), '');
begin
  if p ->> 'id' is null then
    if not app._growth_ok(p_staff, p ->> 'business') then raise exception 'Only that business''s admins and growth operator can do this.' using errcode = '42501'; end if;
    perform app._act(p_staff);
    if exists (select 1 from hub.growth_target where business = p ->> 'business' and name = btrim(p ->> 'name')) then raise exception 'That site is already on the list.' using errcode = '23505'; end if;
    insert into hub.growth_target (business, name, kind, url, steps, needs_owner, updated_by)
    values (p ->> 'business', btrim(p ->> 'name'), p ->> 'kind', nullif(btrim(p ->> 'url'), ''), btrim(p ->> 'steps'), coalesce((p ->> 'needs_owner')::boolean, false), p_staff)
    returning * into t;
  else
    select * into t from hub.growth_target where id = (p ->> 'id')::uuid for update;
    if t.id is null or not app._growth_ok(p_staff, t.business) then raise exception 'Only that business''s admins and growth operator can do this.' using errcode = '42501'; end if;
    perform app._act(p_staff);
    if v_outcome is null or v_outcome not in ('live','not_live','needs_owner','declined') then raise exception 'Choose what happened.' using errcode = '22023'; end if;
    if v_outcome = 'live' and (v_url is null or v_url !~ '^https://[^[:space:]]+$') then raise exception 'Give the address of the live page (https://...).' using errcode = '22023'; end if;
    update hub.growth_target set
      status = case v_outcome when 'live' then 'live' when 'declined' then 'declined' else 'todo' end,
      needs_owner = needs_owner or v_outcome = 'needs_owner', asked_at = case when v_outcome = 'needs_owner' then null else asked_at end,
      live_url = coalesce(case when v_outcome = 'live' then v_url end, live_url),
      live_at = case when v_outcome = 'live' then now() else live_at end, updated_by = p_staff, updated_at = now()
     where id = t.id;
    insert into hub.growth_log (target_id, business, week_of, outcome, url, note, staff_id)
    values (t.id, t.business, app._week_of(now()), v_outcome, case when v_outcome = 'live' then v_url end, nullif(btrim(p ->> 'note'), ''), p_staff);
  end if;
  perform app._growth_todos(t.business, app._today());
  return t.id;
end $$;

-- add a promo ({business, name, on_date}), or change one ({id, do: plan|approve|start|skip|reopen, ...})
create function app.growth_promo_save(p_staff uuid, p jsonb) returns uuid language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r hub.promo; v_do text := p ->> 'do'; v_admin boolean;
begin
  if p ->> 'id' is null then
    if not app._growth_ok(p_staff, p ->> 'business') then raise exception 'Only that business''s admins and growth operator can do this.' using errcode = '42501'; end if;
    perform app._act(p_staff);
    if (p ->> 'on_date')::date < app._today() then raise exception 'That day has passed.' using errcode = '22023'; end if;
    if exists (select 1 from hub.promo where business = p ->> 'business' and name = btrim(p ->> 'name') and on_date = (p ->> 'on_date')::date) then raise exception 'That promo is already on the calendar.' using errcode = '23505'; end if;
    insert into hub.promo (business, name, on_date, updated_by) values (p ->> 'business', btrim(p ->> 'name'), (p ->> 'on_date')::date, p_staff) returning * into r;
  else
    select * into r from hub.promo where id = (p ->> 'id')::uuid for update;
    if r.id is null or not app._growth_ok(p_staff, r.business) then raise exception 'Only that business''s admins and growth operator can do this.' using errcode = '42501'; end if;
    v_admin := app._biz_admin(p_staff, r.business);
    perform app._act(p_staff);
    if v_do = 'plan' and r.status in ('open','proposed','planned') then
      if nullif(btrim(p ->> 'offer'), '') is null or p ->> 'starts_on' is null or p ->> 'ends_on' is null then raise exception 'Give the offer, the first day and the last day.' using errcode = '22023'; end if;
      if (p ->> 'ends_on')::date < greatest((p ->> 'starts_on')::date, app._today()) then raise exception 'The last day must be today or later, and not before the first day.' using errcode = '22023'; end if;
      -- a change by the operator goes back to an admin, also when the promo was approved before
      update hub.promo set offer = btrim(p ->> 'offer'), channels = nullif(btrim(p ->> 'channels'), ''), starts_on = (p ->> 'starts_on')::date, ends_on = (p ->> 'ends_on')::date,
             status = case when v_admin then 'planned' else 'proposed' end, approved_by = case when v_admin then p_staff end, updated_by = p_staff, updated_at = now() where id = r.id;
    elsif v_do = 'approve' and r.status = 'proposed' then
      if not v_admin then raise exception 'An admin of the business approves the offer.' using errcode = '42501'; end if;
      update hub.promo set status = 'planned', approved_by = p_staff, updated_by = p_staff, updated_at = now() where id = r.id;
    elsif v_do = 'start' and r.status = 'planned' then
      update hub.promo set status = 'live', updated_by = p_staff, updated_at = now() where id = r.id;
    elsif v_do = 'skip' and r.status in ('open','proposed','planned') then
      update hub.promo set status = 'skipped', updated_by = p_staff, updated_at = now() where id = r.id;
    elsif v_do = 'reopen' and r.status = 'skipped' and r.on_date >= app._today() then
      update hub.promo set status = 'open', approved_by = null, updated_by = p_staff, updated_at = now() where id = r.id;
    else raise exception 'That step does not fit where this promo is now. Reload the page.' using errcode = '22023';
    end if;
  end if;
  perform app._growth_todos(r.business, app._today());
  return r.id;
end $$;

-- the owner gives or takes the growth operator job; the person already works in that business
create function app.growth_operator_set(p_actor uuid, p_business text, p_staff uuid, p_on boolean) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  perform app._require_owner(p_actor); perform app._act(p_actor);
  if p_on then
    if not exists (select 1 from hub.membership m join hub.staff s on s.id = m.staff_id where m.staff_id = p_staff and m.business = p_business and m.status = 'active' and s.status = 'active') then
      raise exception 'Give this person a role in that business first (Staff page).' using errcode = '22023';
    end if;
    insert into hub.growth_operator (business, staff_id, given_by) values (p_business, p_staff, p_actor) on conflict do nothing;
  else
    delete from hub.growth_operator where business = p_business and staff_id = p_staff;
  end if;
  perform app._growth_todos(p_business, app._today());
end $$;

-- the job ends with the person's work in that business: a later re-hire starts without it
create function app._growth_operator_gone() returns trigger language plpgsql set search_path = pg_catalog, public, pg_temp as $$
begin
  delete from hub.growth_operator where business = new.business and staff_id = new.staff_id;
  return null;
end $$;
create trigger membership_growth_operator after update of status on hub.membership for each row when (new.status = 'ended' and old.status <> 'ended') execute function app._growth_operator_gone();

-- the menu shows Growth to the people who may open it
create function app.growth_can(p_staff uuid) returns boolean language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select exists (select 1 from app._vis(p_staff) v where app._growth_ok(p_staff, v.business));
$$;

select app._lock_tables();
select app.attach_audit();
revoke all on function app._growth_ok(uuid,text), app._biz_admin(uuid,text), app._easter(int), app._occasion_on(hub.occasion,int), app._growth_seed(text), app._growth_todos(text,date,boolean),
  app.growth_tick(timestamptz), app.growth_view(uuid), app.growth_target_save(uuid,jsonb), app.growth_promo_save(uuid,jsonb), app.growth_operator_set(uuid,text,uuid,boolean), app.growth_can(uuid) from public;
-- by name, not app._grant_server(): that would also open the reply watch's hooks (0028) to the server
grant execute on function app.growth_tick(timestamptz), app.growth_view(uuid), app.growth_target_save(uuid,jsonb), app.growth_promo_save(uuid,jsonb), app.growth_operator_set(uuid,text,uuid,boolean), app.growth_can(uuid) to hub_app;
