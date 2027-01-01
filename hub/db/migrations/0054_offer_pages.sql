-- 0054 (REQ-155): every live page of every open business is told to Bing and the engines that share its notices (IndexNow).
--   hub.page_offer keeps how far each site's sitemaps were told (lib/server/offer-pages.ts). A site starts on the day it opens, at
--   most `offer.daily` addresses a day (10,000; 0 stops it). A send that fails waits a day, and three in a row open a To do.
-- docs/changes/hub-0054.md. Tests: hub/db/tests/49_offer_pages.sql, hub/src/lib/offer-walk.test.ts.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create table hub.page_offer (
  business text primary key references hub.business,
  file     text,                                                  -- the next sitemap file to tell
  file_no  integer not null default 0 check (file_no >= 0),       -- its number in the order, for when it is gone
  pos      integer not null default 0 check (pos >= 0),           -- its addresses already told
  offered  bigint not null default 0 check (offered >= 0),        -- told in all
  day      date,                                                  -- the day of the last send (Toronto) and what it told
  day_sent integer not null default 0 check (day_sent >= 0),
  sent_at  timestamptz,
  tried_at timestamptz not null,
  next_at  timestamptz not null,
  fails    integer not null default 0 check (fails >= 0),         -- in a row
  fail_since timestamptz,
  error    text,
  done_at  timestamptz,                                           -- every page told; new ones go out by the site's own queue
  check ((fail_since is not null) = (fails > 0))
);
insert into app.audit_exempt values ('page_offer', 'how far the server told each site''s pages to Bing');
insert into hub.setting (key, value) values ('offer.daily', '10000') on conflict (key) do nothing;

-- taking a site holds it for an hour: when the answer of Bing cannot be stored, the same pages do not go out again each minute
create function app.offer_due(p_now timestamptz default now()) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v jsonb;
begin
  select jsonb_build_object('business', b.slug, 'url', b.public_url, 'file', o.file, 'file_no', coalesce(o.file_no, 0), 'pos', coalesce(o.pos, 0), 'max', x.room) into v
    from hub.business b left join hub.page_offer o on o.business = b.slug
    cross join lateral (select least(10000, (select (value #>> '{}')::integer from hub.setting where key = 'offer.daily'))
      - case when o.day = (p_now at time zone 'America/Toronto')::date then o.day_sent else 0 end as room) x
   where b.status = 'live' and b.public_url like 'https://%' and o.done_at is null and coalesce(o.next_at, p_now) <= p_now and x.room > 0
   order by o.tried_at nulls first, b.slug limit 1;
  if v is null then return 'null'::jsonb; end if;
  insert into hub.page_offer (business, tried_at, next_at) values (v ->> 'business', p_now, p_now + interval '1 hour')
  on conflict (business) do update set tried_at = excluded.tried_at, next_at = excluded.next_at;
  return v;
end $$;

create function app.offer_store(p_business text, p_file text, p_file_no integer, p_pos integer, p_sent integer, p_end boolean, p_now timestamptz default now()) returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_day date := (p_now at time zone 'America/Toronto')::date; v_open boolean := exists (select 1 from hub.page_offer where business = p_business and fails >= 3);
begin
  insert into hub.page_offer as o (business, file, file_no, pos, offered, day, day_sent, sent_at, tried_at, next_at, done_at)
  values (p_business, p_file, p_file_no, p_pos, p_sent, v_day, p_sent, p_now, p_now, p_now, case when p_end then p_now end)
  on conflict (business) do update set file = excluded.file, file_no = excluded.file_no, pos = excluded.pos, offered = o.offered + p_sent,
    day = v_day, day_sent = case when o.day = v_day then o.day_sent else 0 end + p_sent, sent_at = p_now, tried_at = p_now, next_at = p_now, fails = 0, fail_since = null, error = null, done_at = excluded.done_at;
  if v_open then perform app._found_todos(p_business, p_now); end if;
end $$;

-- nothing was told: the same pages again tomorrow (Bing asks a sender it refused to wait)
create function app.offer_fail(p_business text, p_error text, p_now timestamptz default now()) returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_fails integer;
begin
  insert into hub.page_offer as o (business, tried_at, next_at, fails, fail_since, error) values (p_business, p_now, p_now + interval '1 day', 1, p_now, p_error)
  on conflict (business) do update set tried_at = p_now, next_at = p_now + interval '1 day', fails = o.fails + 1, fail_since = coalesce(o.fail_since, p_now), error = p_error
  returning fails into v_fails;
  if v_fails >= 3 then perform app._found_todos(p_business, p_now); end if;
end $$;

select pg_temp.patch_fn('app._found_wrong(text,timestamptz)'::regprocedure, $o$  select array_agg(x.line order by x.engine), max(x.saved_at) into v_lines, v_at from ($o$,
$n$  return query select 'bing'::text, o.fail_since, format('%s: Bing does not get our pages', v_name), format('%s sends in a row failed. The last answer: %s', o.fails, o.error)
    from hub.page_offer o where o.business = p_business and o.fails >= 3;
  select array_agg(x.line order by x.engine), max(x.saved_at) into v_lines, v_at from ($n$);

select pg_temp.patch_fn('app.growth_view(uuid)'::regprocedure, $o$    'found', $o$, $n$    'offers', coalesce((select jsonb_agg(jsonb_build_object('business', o.business, 'business_name', m.name, 'offered', o.offered, 'sent_on', o.day, 'done', o.done_at is not null, 'error', o.error) order by m.sort, m.slug)
      from hub.page_offer o join mine m on m.slug = o.business), '[]'),
    'found', $n$);

select app._lock_tables();
revoke all on function app.offer_due(timestamptz), app.offer_store(text,text,integer,integer,integer,boolean,timestamptz), app.offer_fail(text,text,timestamptz) from public;
grant execute on function app.offer_due(timestamptz), app.offer_store(text,text,integer,integer,integer,boolean,timestamptz), app.offer_fail(text,text,timestamptz) to hub_app;
