-- 0041: the pages that carry our listings and links are read every week, and each business has posts ready to publish
-- (REQ-112; reference platform REQ-1331, REQ-1332, REQ-1334). On top of 0030 growth.
--   1. hub.growth_check: what the last read of a live page said. The server reads up to 3 pages a minute (lib/server/growth-read.ts):
--      'same' (our site is on it), 'gone' (404 or 410), 'no_link' (a page that linked to us and no longer does), 'unreadable' (the
--      site refuses a server or draws its page with a script). A gone page or a lost link is read again each day, any other each week.
--   2. Two To dos for each business: pages that are gone or lost our link (closes itself once the page is back, or a person
--      records a new page), and live pages neither the server nor a person has seen our site on for 14 days.
--   3. hub.growth_post: which ready post (the words are in src/content/growth-posts.ts) was published, and where. A published
--      post joins the list of links, so its page is read every week too. Nothing is published from here.
-- docs/changes/hub-0041.md. Tests: hub/db/tests/39_listing_checks.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create table hub.growth_check (
  target_id uuid primary key references hub.growth_target on delete cascade,
  result    text not null check (result in ('same','gone','no_link','unreadable')),
  read_at   timestamptz not null default now(),
  same_at   timestamptz,          -- the last read that found our site on the page
  bad_since timestamptz,          -- the first read of this stretch that found the page gone or the link lost
  check ((bad_since is not null) = (result in ('gone','no_link')))
);
create index on hub.growth_check (read_at);

create table hub.growth_post (
  business  text not null references hub.business,
  code      text not null check (code ~ '^[a-z0-9-]{3,60}$'),
  status    text not null check (status in ('posted','skipped')),
  target_id uuid references hub.growth_target,
  staff_id  uuid references hub.staff,
  at        timestamptz not null default now(),
  primary key (business, code),
  check ((status = 'posted') = (target_id is not null))
);
create index on hub.growth_post (target_id);
create index on hub.growth_post (staff_id);
insert into app.audit_exempt values ('growth_check', 'the server''s weekly reads');

-- 'lost': a page the server found gone or without our link, counted in the month's report. 'seen': a person looked and it still stands
alter table hub.growth_log drop constraint growth_log_outcome_check;
alter table hub.growth_log add constraint growth_log_outcome_check check (outcome in ('live','not_live','needs_owner','declined','lost','seen'));
-- a published answer with no link in it: its page only has to stand
alter table hub.growth_target drop constraint growth_target_kind_check;
alter table hub.growth_target add constraint growth_target_kind_check check (kind in ('profile','directory','backlink','post'));

-- the last time somebody or the server saw our site on the page
create function app._growth_seen(t hub.growth_target) returns timestamptz language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select greatest(t.live_at, (select c.same_at from hub.growth_check c where c.target_id = t.id));
$$;

-- the pages to read now: only of a live business, never read, read a week ago, or a day ago when something was wrong. The
-- monthly steps (no page of ours) are left out.
create function app.growth_read_due(p_limit int default 3, p_now timestamptz default now()) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'kind', x.kind, 'url', x.live_url, 'site', x.public_url)), '[]')
    from (select t.id, t.kind, t.live_url, b.public_url from hub.growth_target t join hub.business b on b.slug = t.business and b.status = 'live' left join hub.growth_check c on c.target_id = t.id
           where t.status = 'live' and not t.monthly
             and (c.target_id is null or c.read_at <= p_now - case when c.bad_since is not null then interval '1 day' else interval '7 days' end)
           order by c.read_at nulls first, t.id limit least(p_limit, 20)) x;
$$;

-- p_url: the page that was read. When a person recorded another page meanwhile, the answer is not about it and is dropped.
create function app.growth_read_store(p_target uuid, p_url text, p_result text, p_now timestamptz default now()) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare t hub.growth_target; v_was timestamptz; v_bad boolean;
begin
  select * into t from hub.growth_target where id = p_target and status = 'live' and live_url = p_url for update;
  if t.id is null then return; end if;
  select bad_since into v_was from hub.growth_check where target_id = t.id;
  -- a link is lost only on a page where the server saw it before; else the page may draw it with a script
  if p_result = 'no_link' and not exists (select 1 from hub.growth_check where target_id = t.id and same_at is not null) then p_result := 'unreadable'; end if;
  v_bad := p_result in ('gone','no_link');
  -- a page that refuses this one read says nothing about a page found gone before
  if p_result = 'unreadable' and v_was is not null then update hub.growth_check set read_at = p_now where target_id = t.id; return; end if;
  insert into hub.growth_check as c (target_id, result, read_at, same_at, bad_since)
  values (t.id, p_result, p_now, case when p_result = 'same' then p_now end, case when v_bad then p_now end)
  on conflict (target_id) do update set result = excluded.result, read_at = excluded.read_at, same_at = coalesce(excluded.same_at, c.same_at),
    bad_since = case when v_bad then coalesce(c.bad_since, p_now) end;
  if v_bad and v_was is null then
    insert into hub.growth_log (target_id, business, week_of, at, outcome, url) values (t.id, t.business, app._week_of(p_now), p_now, 'lost', t.live_url);
  end if;
  perform app._growth_todos(t.business, (p_now at time zone 'America/Toronto')::date);
end $$;

-- the two To dos
select pg_temp.patch_fn('app._growth_todos(text,date,boolean)'::regprocedure, $o$v_want text[] := '{}';$o$, $n$v_want text[] := '{}'; v_bad timestamptz;$n$);
select pg_temp.patch_fn('app._growth_todos(text,date,boolean)'::regprocedure, $o$    -- one planning To do for the promos of the next 28 days
$o$, $n$    -- pages the server found gone or without our link (0041): asks again on Monday, or when another one is found
    select count(*), string_agg(t.name || case c.result when 'gone' then ' (page gone)' else ' (link lost)' end, ', ' order by t.name), max(c.bad_since) into n, v_names, v_bad
      from hub.growth_target t join hub.growth_check c on c.target_id = t.id where t.business = p_business and t.status = 'live' and c.bad_since is not null;
    if n > 0 then
      v_want := v_want || 'hub:growth:lost'::text;
      insert into hub.todo as t (business, ext_id, kind, title, detail, priority, role, assignee, status, url, opened_at)
      values (p_business, 'hub:growth:lost', 'growth', format('Listings or links that are gone: %s', n), left('Put it back, or record the new page. ' || v_names, 500),
              2, v_role, v_op, 'open', '/growth?business=' || p_business, now())
      on conflict (business, ext_id) do update set title = excluded.title, detail = excluded.detail, role = excluded.role, assignee = excluded.assignee, synced_at = now(),
         status = case when t.status = 'done' and (p_monday or v_bad > t.closed_at) then 'open' else t.status end, closed_at = case when t.status = 'done' and (p_monday or v_bad > t.closed_at) then null else t.closed_at end,
         opened_at = case when t.status = 'done' and (p_monday or v_bad > t.closed_at) then now() else t.opened_at end;
    end if;
    -- pages nobody has seen for two weeks: the site refuses a server, so a person looks
    select count(*), string_agg(t.name, ', ' order by t.name) into n, v_names from hub.growth_target t left join hub.growth_check c on c.target_id = t.id
     where t.business = p_business and t.status = 'live' and not t.monthly and c.bad_since is null and (app._growth_seen(t) at time zone 'America/Toronto')::date <= p_today - 14;
    if n > 0 then
      v_want := v_want || 'hub:growth:look'::text;
      insert into hub.todo as t (business, ext_id, kind, title, detail, priority, role, assignee, status, url, opened_at)
      values (p_business, 'hub:growth:look', 'growth', format('Listings to look at: %s', n), left('Open each page, check the name, website and contact details, then press Record. ' || v_names, 500),
              3, v_role, v_op, 'open', '/growth?business=' || p_business, now())
      on conflict (business, ext_id) do update set title = excluded.title, detail = excluded.detail, role = excluded.role, assignee = excluded.assignee, synced_at = now(),
         status = case when p_monday then 'open' else t.status end, closed_at = case when p_monday then null else t.closed_at end,
         opened_at = case when p_monday and t.status = 'done' then now() else t.opened_at end;
    end if;
    -- one planning To do for the promos of the next 28 days
$n$);

-- a person's record starts the page afresh: the server reads the page they gave within minutes
select pg_temp.patch_fn('app.growth_target_save(uuid,jsonb)'::regprocedure, $o$    insert into hub.growth_log (target_id$o$, $n$    delete from hub.growth_check where target_id = t.id;
    insert into hub.growth_log (target_id$n$);
-- the same page recorded again is a look, not a new link
select pg_temp.patch_fn('app.growth_target_save(uuid,jsonb)'::regprocedure, $o$app._week_of(now()), v_outcome,$o$, $n$app._week_of(now()), case when v_outcome = 'live' and t.status = 'live' and t.live_url = v_url then 'seen' else v_outcome end,$n$);

-- a ready post was published ({business, code, name, url, links: its words link to us}), is not for us ({..., skip: true}), or goes back on the list ({..., undo: true})
create function app.growth_post_save(p_staff uuid, p jsonb) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_biz text := p ->> 'business'; v_code text := p ->> 'code'; v_url text := btrim(p ->> 'url'); v_id uuid; v_old hub.growth_post;
begin
  if not app._growth_ok(p_staff, v_biz) then raise exception 'Only that business''s admins and growth operator can do this.' using errcode = '42501'; end if;
  perform app._act(p_staff);
  select * into v_old from hub.growth_post where business = v_biz and code = v_code for update;
  if (p ->> 'undo')::boolean then
    if v_old.status is distinct from 'skipped' then raise exception 'Only a skipped post goes back on the list.' using errcode = '22023'; end if;
    delete from hub.growth_post where business = v_biz and code = v_code;
  elsif (p ->> 'skip')::boolean then
    if v_old.status = 'posted' then raise exception 'That post is published already.' using errcode = '22023'; end if;
    insert into hub.growth_post (business, code, status, staff_id) values (v_biz, v_code, 'skipped', p_staff) on conflict (business, code) do nothing;
  else
    if v_url is null or v_url !~ '^https://[^[:space:]]+$' then raise exception 'Give the address of the published post (https://...).' using errcode = '22023'; end if;
    if v_old.status = 'posted' then raise exception 'That post is published already. Change its page under Listings and links.' using errcode = '22023'; end if;
    insert into hub.growth_target as t (business, name, kind, steps, status, live_url, live_at, updated_by)
    values (v_biz, left('Post: ' || btrim(p ->> 'name'), 120), case when (p ->> 'links')::boolean then 'backlink' else 'post' end, 'A ready post we published. If the page is gone, publish it again and record the new page.', 'live', v_url, now(), p_staff)
    on conflict (business, name) do update set status = 'live', live_url = excluded.live_url, live_at = now(), updated_by = p_staff, updated_at = now() returning id into v_id;
    delete from hub.growth_check where target_id = v_id;
    insert into hub.growth_log (target_id, business, week_of, outcome, url, staff_id) values (v_id, v_biz, app._week_of(now()), 'live', v_url, p_staff);
    insert into hub.growth_post (business, code, status, target_id, staff_id) values (v_biz, v_code, 'posted', v_id, p_staff)
    on conflict (business, code) do update set status = 'posted', target_id = excluded.target_id, staff_id = excluded.staff_id, at = now();
  end if;
  perform app._growth_todos(v_biz, app._today());
end $$;

-- the page: what the last read said, the ready posts' state, and the last six months
select pg_temp.patch_fn('app.growth_view(uuid)'::regprocedure, $o$'live_at', t.live_at)$o$, $n$'live_at', t.live_at, 'seen_on', (app._growth_seen(t) at time zone 'America/Toronto')::date, 'monthly', t.monthly,
        'check', (select c.result from hub.growth_check c where c.target_id = t.id))$n$);
select pg_temp.patch_fn('app.growth_view(uuid)'::regprocedure, $o$'slug', m.slug, 'name', m.name, 'is_admin'$o$, $n$'slug', m.slug, 'name', m.name, 'public_url', (select b.public_url from hub.business b where b.slug = m.slug), 'live', (select b.status = 'live' from hub.business b where b.slug = m.slug), 'is_admin'$n$);
select pg_temp.patch_fn('app.growth_view(uuid)'::regprocedure, $o$    'no_date', $o$, $n$    'posts', coalesce((select jsonb_agg(jsonb_build_object('business', p.business, 'code', p.code, 'status', p.status, 'url', t.live_url)) from hub.growth_post p join mine m on m.slug = p.business
      left join hub.growth_target t on t.id = p.target_id), '[]'),
    'months', coalesce((select jsonb_agg(jsonb_build_object('business', x.business, 'business_name', m.name, 'month', x.month, 'made', x.made, 'lost', x.lost,
        'live', case when x.month = date_trunc('month', app._today())::date then (select count(*) from hub.growth_target t where t.business = x.business and t.status = 'live' and not t.monthly and not exists (select 1 from hub.growth_check c where c.target_id = t.id and c.bad_since is not null)) end,
        'sites', case when x.month = date_trunc('month', app._today())::date then (select count(distinct lower(regexp_replace(t.live_url, '^https://(www\.)?([^/:?#]+).*$', '\2'))) from hub.growth_target t where t.business = x.business and t.status = 'live' and t.kind = 'backlink' and not t.monthly and not exists (select 1 from hub.growth_check c where c.target_id = t.id and c.bad_since is not null)) end)
        order by x.month desc, m.sort, m.slug)
      from (select g.business, g.month, count(distinct l.target_id) filter (where l.outcome = 'live' and not t.monthly) as made, count(distinct l.target_id) filter (where l.outcome = 'lost') as lost
              from (select mm.slug as business, (date_trunc('month', app._today()) - make_interval(months => i))::date as month from mine mm cross join generate_series(0, 5) i) g
              left join hub.growth_log l on l.business = g.business and date_trunc('month', l.at at time zone 'America/Toronto')::date = g.month
              left join hub.growth_target t on t.id = l.target_id group by 1, 2) x join mine m on m.slug = x.business
     where x.made > 0 or x.lost > 0 or x.month = date_trunc('month', app._today())::date), '[]'),
    'no_date', $n$);

select app._lock_tables();
select app.attach_audit();
revoke all on function app._growth_seen(hub.growth_target), app.growth_read_due(int,timestamptz), app.growth_read_store(uuid,text,text,timestamptz), app.growth_post_save(uuid,jsonb) from public;
grant execute on function app.growth_read_due(int,timestamptz), app.growth_read_store(uuid,text,text,timestamptz), app.growth_post_save(uuid,jsonb) to hub_app;
