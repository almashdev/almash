-- 0045: every page where a customer pays is read once a day from outside (REQ-001; ported from CarmaCars 7777, REQ-1408; PCI DSS
-- 6.4.3 and 11.6.1). A script that is not on the page's list, a script file changed without a release, or a changed or missing
-- security header raises one urgent alert for the business, which names the cause and closes when a read is clean again.
--   - hub.payment_page: the pages, where their scripts may come from, and what the last good read held. The address of a page
--     that opens with a private link carries a made-up link: the site answers "not found" with the same policy and layout scripts.
--   - The server reads and compares (src/lib/server/payment-pages.ts, src/lib/payment-page.ts). Due from 6:00 Toronto, once a day;
--     again a minute after a first difference (only the second one alerts), and each hour while the last read was not clean.
--   - A page that could not be read for two days is its own softer alert: the health check already watches a site that is down.
--   - Every completed read is a line in hub.job_runs: the proof that the check ran.
-- docs/changes/hub-0045.md, hub/docs/security/payment-pages.md. Tests: hub/db/tests/43_payment_pages.sql.
create table hub.payment_page (
  business     text not null check (business ~ '^[a-z][a-z0-9]{2,11}$'),   -- no foreign key: the list is written before a business opens
  path         text not null check (path ~ '^/[^[:space:]#\\]*$' and path !~ '^//'),
  script_hosts text[] not null,               -- other sites a script on the page may come from
  last_good    jsonb,                         -- what the last good read held (PageSnapshot in src/lib/payment-page.ts)
  found        jsonb,                         -- what a read that differs held, until it is clean or the owner accepts it
  result       text check (result in ('same','changed','unreadable')),
  causes       text[] not null default '{}',
  taken_at     timestamptz,                   -- the last time the server took it to read
  checked_at   timestamptz,                   -- the last read that was answered or failed
  good_at      timestamptz,
  again_at     timestamptz,                   -- a first difference: read again a minute later
  unread_since timestamptz,
  primary key (business, path),
  check ((result = 'changed') = (found is not null))
);
insert into app.audit_exempt values ('payment_page', 'the server''s daily reads; what the owner accepts is written to the log by itself');

insert into hub.payment_page (business, path, script_hosts)
select v.business, v.path, array['challenges.cloudflare.com'] || case v.cards
    -- the card form's own addresses, as the kit's policy names them
    when 'named' then array['static.airwallex.com','checkout.airwallex.com','static-demo.airwallex.com','checkout-demo.airwallex.com','applepay.cdn-apple.com']
    when 'any'   then array['*.airwallex.com','pay.google.com','applepay.cdn-apple.com']
    else '{}'::text[] end
  from (values
    ('ajar',        '/pay/hub-daily-page-check-0000', 'named'),
    ('boook',       '/pay/card/00000000-0000-4000-8000-000000000000?offer=00000000000000000000000000000000', 'named'),
    ('zillions',    '/checkout', 'none'),
    ('zillions',    '/order/000000000000000000000000000000000000000000000000', 'any'),
    ('zillions',    '/pay/hub-daily-page-check-0000', 'any'),
    ('cleanguys',   '/pay/hub-daily-page-check-0000', 'any'),
    ('adrunners',   '/pay/hub-daily-page-check-0000', 'any'),
    ('tokenrocket', '/pay/hub-daily-page-check-0000', 'none')) v (business, path, cards);

-- The pages to read now, taken so a restart or a second server does not read them again. Only of an open business.
create function app.payment_pages_take(p_limit int default 2, p_now timestamptz default now()) returns jsonb language sql volatile security definer set search_path = pg_catalog, public, pg_temp as $$
  with due as (
    select p.business, p.path, b.public_url from hub.payment_page p join hub.business b on b.slug = p.business and b.status = 'live'
     where case when p.again_at > p_now - interval '1 hour' then p.taken_at <= p_now - interval '50 seconds'
                else (p.taken_at is null or p.taken_at <= p_now - interval '1 hour')
                     and (p.again_at is not null or p.result = 'changed'
                          or ((p_now at time zone 'America/Toronto')::time >= '06:00'
                              and (p.good_at is null or (p.good_at at time zone 'America/Toronto')::date < (p_now at time zone 'America/Toronto')::date))) end
     order by p.again_at nulls last, p.taken_at nulls first, p.business, p.path limit least(p_limit, 10) for update of p skip locked),
  took as (update hub.payment_page p set taken_at = p_now from due d where p.business = d.business and p.path = d.path
    returning p.business, p.path, d.public_url, p.script_hosts, p.last_good)
  select coalesce(jsonb_agg(jsonb_build_object('business', business, 'path', path, 'site', public_url, 'hosts', to_jsonb(script_hosts), 'last', last_good)), '[]') from took;
$$;

-- One alert for a business, from all its pages.
create function app._payment_page_alert(p_business text, p_now timestamptz) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_sev text; v_title text; v_detail text; v_name text := (select name from hub.business where slug = p_business); v_old hub.alert;
begin
  select 'urgent', 'A page where customers pay changed: ' || v_name,
         left(string_agg(split_part(p.path, '?', 1) || ': ' || array_to_string(p.causes, '; '), '. ' order by p.path), 1200)
           || '. If a release or a setting explains it, the owner accepts it on the Businesses page. If nothing does, treat it as an attack: stop card payments on the site and look at the server.'
    into v_sev, v_title, v_detail from hub.payment_page p where p.business = p_business and p.result = 'changed' having count(*) > 0;
  if v_sev is null then
    select 'warn', 'A page where customers pay could not be checked for two days: ' || v_name,
           left(string_agg(split_part(p.path, '?', 1) || ': ' || array_to_string(p.causes, '; '), '. ' order by p.path), 1200) || '. Nothing on the page is known to be wrong. It is tried again every hour.'
      into v_sev, v_title, v_detail from hub.payment_page p where p.business = p_business and p.unread_since <= p_now - interval '2 days' having count(*) > 0;
  end if;
  if v_sev is null then
    update hub.alert set cleared_at = p_now where business = p_business and ext_id = 'hub:payment-page' and cleared_at is null;
    return;
  end if;
  select * into v_old from hub.alert where business = p_business and ext_id = 'hub:payment-page' for update;
  if v_old.cleared_at is null and v_old.severity = v_sev and v_old.detail = v_detail then return; end if;
  -- a new cause is news again for everyone who saw the last one
  delete from hub.alert_seen where business = p_business and ext_id = 'hub:payment-page';
  insert into hub.alert (business, ext_id, severity, title, detail, url, raised_at)
  values (p_business, 'hub:payment-page', v_sev, v_title, v_detail, '/businesses', p_now)
  on conflict (business, ext_id) do update set severity = excluded.severity, title = excluded.title, detail = excluded.detail, url = excluded.url, raised_at = excluded.raised_at, cleared_at = null;
end $$;

-- What a read said: {"unread": why} or {"causes": [...], "snapshot": {...}}.
create function app.payment_page_save(p_business text, p_path text, p jsonb, p_now timestamptz default now()) returns text language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r hub.payment_page; v_causes text[];
begin
  select * into r from hub.payment_page where business = p_business and path = p_path for update;
  if r.path is null then return null; end if;
  if p ? 'unread' then
    -- it says nothing about a difference found before: that one stands, and is read again
    update hub.payment_page set checked_at = case when result = 'changed' then checked_at else p_now end, unread_since = coalesce(unread_since, p_now),
        result = case when result = 'changed' then result else 'unreadable' end, causes = case when result = 'changed' then causes else array[left(p ->> 'unread', 200)] end
     where business = p_business and path = p_path;
    perform app._payment_page_alert(p_business, p_now);
    return 'unreadable';
  end if;
  if jsonb_typeof(p -> 'snapshot') is distinct from 'object' then raise exception 'A read needs what it found.' using errcode = '22023'; end if;
  select coalesce(array_agg(left(x, 400)), '{}') into v_causes from (select x from jsonb_array_elements_text(p -> 'causes') x limit 12) c;
  insert into hub.job_runs (job, business, started_at, finished_at, ok, note)
  values ('payment-page', p_business, coalesce(r.taken_at, p_now), p_now, true, left(split_part(p_path, '?', 1) || ': ' || case when v_causes = '{}' then 'as expected' else array_to_string(v_causes, '; ') end, 500));
  if v_causes = '{}' then
    update hub.payment_page set result = 'same', causes = '{}', last_good = p -> 'snapshot', found = null, checked_at = p_now, good_at = p_now, again_at = null, unread_since = null
     where business = p_business and path = p_path;
  elsif r.result is distinct from 'changed' and r.again_at is null then
    -- a release going live swaps the page under the read: a difference counts only when it is still there a minute later
    update hub.payment_page set again_at = p_now, unread_since = null where business = p_business and path = p_path;
    return 'again';
  else
    update hub.payment_page set result = 'changed', causes = v_causes, found = p -> 'snapshot', checked_at = p_now, again_at = null, unread_since = null
     where business = p_business and path = p_path;
  end if;
  perform app._payment_page_alert(p_business, p_now);
  return case when v_causes = '{}' then 'same' else 'changed' end;
end $$;

-- The owner says the change is ours: what was found becomes what is expected. p_causes: what the owner read before pressing.
create function app.payment_page_accept(p_actor uuid, p_business text, p_path text, p_causes text[]) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r hub.payment_page;
begin
  perform app._require_owner(p_actor); perform app._act(p_actor);
  select * into r from hub.payment_page where business = p_business and path = p_path for update;
  if r.result is distinct from 'changed' then raise exception 'This page is as expected now. Reload.' using errcode = '22023'; end if;
  if r.causes is distinct from p_causes then raise exception 'The page was read again and shows something else. Reload and look first.' using errcode = '22023'; end if;
  update hub.payment_page set result = 'same', causes = '{}', last_good = r.found, found = null, good_at = now(),
      script_hosts = array(select distinct h from (select unnest(r.script_hosts) union select jsonb_array_elements_text(coalesce(r.found -> 'hosts', '[]'))) x (h) order by h)
   where business = p_business and path = p_path;
  perform app._audit_write('payment_page_accept', p_business, 'payment_page', split_part(p_path, '?', 1), jsonb_build_object('causes', to_jsonb(r.causes)));
  perform app._payment_page_alert(p_business, now());
end $$;

-- For the Businesses page.
create function app.payment_pages_view(p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  perform app._require_owner(p_actor);
  return (select coalesce(jsonb_agg(jsonb_build_object('business', business, 'path', path, 'result', result, 'causes', to_jsonb(causes), 'checked_at', checked_at, 'good_at', good_at, 'again', again_at is not null) order by business, path), '[]') from hub.payment_page);
end $$;

select app._lock_tables();
select app.attach_audit();
revoke all on function app.payment_pages_take(int,timestamptz), app._payment_page_alert(text,timestamptz), app.payment_page_save(text,text,jsonb,timestamptz), app.payment_page_accept(uuid,text,text,text[]), app.payment_pages_view(uuid) from public;
grant execute on function app.payment_pages_take(int,timestamptz), app.payment_page_save(text,text,jsonb,timestamptz), app.payment_page_accept(uuid,text,text,text[]), app.payment_pages_view(uuid) to hub_app;
