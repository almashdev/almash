-- 0047 (REQ-001): every person who waits for an answer in any business, in one list, and an email to the owner for each one.
-- Until now a new lead, a new request, a live chat that asked for a person and a message nobody answered were To dos inside each
-- business. Nothing told the owner unless they had signed in there.
--   1. hub.waiting: one row for a person who waits. New leads and new requests are read from each business every minute
--      (src/lib/server/waiting.ts); chats and messages come from the To dos the businesses already send every 30 seconds, and from
--      the shared line's own To dos. A row closes by itself when the business says it is handled.
--   2. The email: every new row is told once, at once, to the address in the setting waiting.email. It needs no hub sign-in to
--      arrive. Several at the same moment share one email. Past 12 emails in an hour the rest wait for the next one (a burst of
--      made-up requests never floods the mailbox). At 9:00 Toronto one email lists everybody who still waits from before.
--   3. A To do that a business closed was kept as open here: the contract's word is "closed" and the hub knew only "done" (0005,
--      0034). Now both are read, the rows kept wrongly are corrected, and once a minute an open To do the business no longer
--      lists as open is closed here too.
-- docs/changes/hub-0047.md. Tests: hub/db/tests/44_people_waiting.sql, hub/src/lib/server/waiting.test.ts.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ------------------------------------------------------------------------------------------------ 3. a closed To do is closed
select pg_temp.patch_fn('app.sync_changes(text,jsonb,text)'::regprocedure,
  $o$case when r ->> 'status' in ('open','snoozed','done') then r ->> 'status' else 'open' end$o$,
  $n$case when r ->> 'status' in ('closed','done') or r ->> 'closed_at' is not null then 'done' when r ->> 'status' = 'snoozed' then 'snoozed' else 'open' end$n$);
update hub.todo set status = 'done', synced_at = now() where status <> 'done' and closed_at is not null and ext_id not like 'hub:%';

-- ------------------------------------------------------------------------------------------------ 1. who waits
create table hub.waiting (
  business  text not null references hub.business (slug) on delete cascade,
  ext_id    text not null check (length(ext_id) between 1 and 200),
  kind      text not null check (kind in ('lead', 'request', 'chat', 'message')),
  who       text,                      -- a first name, when the business gave one
  title     text not null,
  detail    text,                      -- what they want, as far as the business said it
  url       text not null,
  role      text,                      -- the role the business's To do is for; null: everyone in the business
  since     timestamptz not null,
  told_at   timestamptz,               -- when the owner's email about it was queued
  closed_at timestamptz,
  primary key (business, ext_id)
);
create index waiting_open on hub.waiting (since) where closed_at is null;
insert into app.audit_exempt values ('waiting', 'a copy of what each business says, written every minute');
insert into hub.setting (key, value) values ('waiting.email', '"info@almash.ca"') on conflict (key) do nothing;

create function app._waiting_open(p_business text, p_id text, p_kind text, p_who text, p_title text, p_detail text, p_url text, p_role text, p_since timestamptz) returns void
language sql security definer set search_path = pg_catalog, public, pg_temp as $$
  insert into hub.waiting as w (business, ext_id, kind, who, title, detail, url, role, since)
  values (p_business, left(p_id, 200), p_kind, nullif(left(split_part(btrim(app._plain(p_who, 60)), ' ', 1), 40), ''), app._plain(p_title, 200), nullif(app._plain(p_detail, 500), ''), p_url, p_role, p_since)
  on conflict (business, ext_id) do update set kind = excluded.kind, who = coalesce(excluded.who, w.who), title = excluded.title, detail = coalesce(excluded.detail, w.detail), url = excluded.url, role = excluded.role,
     -- somebody who waits again after an answer is news again
     since = case when w.closed_at is null then w.since else excluded.since end, told_at = case when w.closed_at is null then w.told_at end, closed_at = null
   where (w.kind, w.title, w.url) is distinct from (excluded.kind, excluded.title, excluded.url) or w.closed_at is not null or w.role is distinct from excluded.role
      or (excluded.who is not null and w.who is distinct from excluded.who) or (excluded.detail is not null and w.detail is distinct from excluded.detail);
$$;

-- What one business answered: its new leads, its new requests and the ids of its open To dos. A part that could not be read, or
-- not to its end, is null: it opens and closes nothing. p_at: when the reading began, so a row that arrived meanwhile stays.
create function app.waiting_save(p_business text, p_leads jsonb, p_requests jsonb, p_open_todos jsonb, p_at timestamptz) returns void language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
declare r jsonb; v_ids text[]; v_id text; v_kind text; v_rows jsonb;
begin
  foreach v_kind in array array['lead', 'request'] loop
    v_rows := case v_kind when 'lead' then p_leads else p_requests end;
    continue when jsonb_typeof(v_rows) is distinct from 'array';
    v_ids := '{}';
    for r in select * from jsonb_array_elements(v_rows) loop
      continue when coalesce(r ->> 'id', '') = '';
      v_id := left(v_kind || ':' || (r ->> 'id'), 200);
      v_ids := v_ids || v_id;
      perform app._waiting_open(p_business, v_id, v_kind, r ->> 'name',
        case v_kind when 'lead' then 'New lead' || coalesce(' from ' || nullif(btrim(r ->> 'source'), ''), '') else 'New ' || replace(coalesce(nullif(r ->> 'kind', ''), 'request'), '_', ' ') || coalesce(' ' || nullif(r ->> 'number', ''), '') end,
        r ->> 'next_step', app._biz_url(p_business, r ->> 'url'), null, coalesce(app._feed_time(r ->> 'at'), p_at));
    end loop;
    update hub.waiting set closed_at = greatest(now(), p_at) where business = p_business and kind = v_kind and ext_id like v_kind || ':%' and closed_at is null and since < p_at and ext_id <> all (v_ids);
  end loop;
  if jsonb_typeof(p_open_todos) = 'array' then
    update hub.todo t set status = 'done', closed_at = coalesce(t.closed_at, now()), synced_at = now()
     where t.business = p_business and t.status = 'open' and t.ext_id not like 'hub:%' and t.synced_at < p_at and not (p_open_todos ? t.ext_id);
  end if;
end $$;

-- The businesses to read: the open ones.
create function app.waiting_businesses() returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_agg(slug order by slug), '[]') from hub.business where status = 'live';
$$;

-- A To do that means a person waits: a chat, a message on the shared line or in the site's own list of unanswered messages, or a
-- lead or request an agent gave to a person. Null: other work.
create function app._waiting_kind(p_ext text, p_kind text, p_url text) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case
    when p_ext like 'hub:reply:%' or p_ext like 'hub:agent:%' then 'message'
    when p_ext like 'hub:%' then null
    when p_url ~ '/(staff|admin)/(chat|chats|inbox)([/?#]|$)' then 'chat'
    when p_url ~ '/(staff|admin)/(unanswered|messages)([/?#]|$)' then 'message'
    when p_kind in ('agent_handback', 'reply_unanswered') and p_url ~ '/(staff|admin)/leads([/?#]|$)' then 'lead'
    when p_kind in ('agent_handback', 'reply_unanswered') and p_url ~ '/(staff|admin)/(requests|quotes|enquiries|orders|bookings|jobs|rentals|sales)([/?#]|$)' then 'request' end;
$$;

-- Every minute, after the reading: the To dos into the list, then the email. It returns how many people the email names.
create function app.waiting_tick(p_now timestamptz default now()) returns int language plpgsql volatile security definer set search_path = pg_catalog, public, pg_temp as $$
declare r record; v_to text := (select value #>> '{}' from hub.setting where key = 'waiting.email'); v_day text := to_char(p_now at time zone 'America/Toronto', 'YYYY-MM-DD');
  v_new jsonb; v_old jsonb; v_n int; v_sent uuid;
begin
  -- several To dos about one conversation are one person: the key is the page they open, unless that page is only a list
  for r in select distinct on (business, key) * from (
             select t.business, app._waiting_kind(t.ext_id, t.kind, t.url) as kind, t.title, t.detail, t.url, t.role, t.opened_at,
                    'todo:' || case when t.url ~ '(/[^/?#]*[0-9][^/?#]*|\?.+)$' then md5(t.url) else t.ext_id end as key
               from hub.todo t join hub.business b on b.slug = t.business and b.status = 'live' where t.status = 'open') x
            where x.kind is not null and not exists (select 1 from hub.waiting w where w.business = x.business and w.url = x.url and w.closed_at is null and w.ext_id not like 'todo:%')
            order by business, key, (detail is null), opened_at loop
    perform app._waiting_open(r.business, r.key, r.kind, null, r.title, r.detail, r.url, r.role, r.opened_at);
    -- the same person, told already as a new lead or request, whose To do was open before that: no second email
    update hub.waiting w set told_at = p_now where w.business = r.business and w.ext_id = r.key and w.told_at is null
       and exists (select 1 from hub.waiting l where l.business = w.business and l.url = w.url and l.ext_id not like 'todo:%' and l.told_at is not null and l.closed_at >= w.since);
  end loop;
  update hub.waiting w set closed_at = p_now where w.closed_at is null and w.ext_id like 'todo:%'
     and (not exists (select 1 from hub.todo t where t.business = w.business and t.status = 'open' and (w.ext_id = 'todo:' || t.ext_id or (t.url = w.url and w.ext_id = 'todo:' || md5(t.url))) and app._waiting_kind(t.ext_id, t.kind, t.url) is not null)
          or exists (select 1 from hub.waiting l where l.business = w.business and l.url = w.url and l.closed_at is null and l.ext_id not like 'todo:%'));
  delete from hub.waiting where closed_at < p_now - interval '30 days';
  if nullif(btrim(v_to), '') is null then return 0; end if;

  select coalesce(jsonb_agg(x order by x.since), '[]'), count(*) into v_new, v_n from (select * from app._waiting_lines() where told_at is null) x;
  if v_n > 0 and (select count(*) from hub.email_outbox where template = 'waiting_new' and created_at > p_now - interval '1 hour') < 12 then
    v_sent := app._waiting_mail(v_to, 'waiting_new', v_new, null);
    if v_sent is not null then update hub.waiting set told_at = p_now where closed_at is null and told_at is null; return v_n; end if;
  end if;
  if (p_now at time zone 'America/Toronto')::time >= '09:00' and not exists (select 1 from hub.email_outbox where dedupe_key = 'waiting-day:' || v_day) then
    select coalesce(jsonb_agg(x order by x.since), '[]'), count(*) into v_old, v_n from (select * from app._waiting_lines() where told_at < date_trunc('day', p_now at time zone 'America/Toronto') at time zone 'America/Toronto') x;
    if v_n > 0 then perform app._waiting_mail(v_to, 'waiting_day', v_old, 'waiting-day:' || v_day); return v_n; end if;
  end if;
  return 0;
end $$;

-- The open rows with the words of the To do that is about the same page.
create function app._waiting_lines() returns table (business text, business_name text, ext_id text, kind text, who text, title text, detail text, url text, role text, since timestamptz, told_at timestamptz)
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select w.business, b.name, w.ext_id, w.kind, w.who, w.title,
         coalesce(w.detail, (select coalesce(t.detail, t.title) from hub.todo t where t.business = w.business and t.url = w.url and t.status = 'open' and w.ext_id not like 'todo:%' order by (t.detail is null), t.opened_at desc limit 1)),
         case when w.url like '/%' then app._hub_url() || w.url else w.url end, w.role, w.since, w.told_at
    from hub.waiting w join hub.business b on b.slug = w.business and b.status = 'live' where w.closed_at is null;
$$;

create function app._waiting_mail(p_to text, p_template text, p_rows jsonb, p_dedupe text) returns uuid language plpgsql volatile security definer set search_path = pg_catalog, public, pg_temp as $$
declare r jsonb; v_paras text[] := '{}'; v_n int := jsonb_array_length(p_rows); v_line text; v_head text; v_one jsonb := p_rows -> 0;
begin
  for r in select x from jsonb_array_elements(p_rows) with ordinality e(x, o) order by o limit 25 loop
    v_line := (r ->> 'business_name') || ': ' || case r ->> 'kind' when 'chat' then 'a live chat waits for an answer' when 'message' then 'a message waits for an answer' when 'lead' then 'a new lead' else 'a new request' end
      || coalesce(', from ' || (r ->> 'who'), '') || '. ' || rtrim(r ->> 'title', '. ') || '.' || coalesce(' ' || rtrim(r ->> 'detail', '. ') || '.', '')
      || ' Since ' || to_char((r ->> 'since')::timestamptz at time zone 'America/Toronto', 'FMMonth FMDD, FMHH12:MI am') || '.';
    v_paras := array_append(v_paras, case when v_n = 1 then v_line else v_line || ' Open it: ' || (r ->> 'url') end);
  end loop;
  if v_n > 25 then v_paras := array_append(v_paras, format('And %s more on the list.', v_n - 25)); end if;
  v_paras := array_append(v_paras, 'The page asks for your staff sign-in. The full list is ' || app._hub_url() || '/waiting');
  v_head := case when p_template = 'waiting_day' then format('Still waiting: %s %s', v_n, case when v_n = 1 then 'person' else 'people' end)
                 when v_n = 1 then (v_one ->> 'business_name') || case v_one ->> 'kind' when 'chat' then ': a live chat waits for you' when 'message' then ': a message waits for an answer' when 'lead' then ': a new lead' else ': a new request' end
                 else format('%s people wait for an answer', v_n) end;
  return app._mail_addr(p_to, null, p_template, v_head, v_head, v_paras, case when v_n = 1 then 'Open it' else 'Open the list' end, case when v_n = 1 then v_one ->> 'url' else app._hub_url() || '/waiting' end, p_dedupe);
end $$;

-- The Waiting page and its number in the menu.
create function app.portal_waiting(p_staff uuid, p_business text default null) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('business', l.business, 'business_name', l.business_name, 'id', l.ext_id, 'kind', l.kind, 'who', l.who, 'title', l.title, 'detail', l.detail, 'url', l.url,
           'since', l.since, 'told_at', l.told_at, 'minutes', floor(extract(epoch from now() - l.since) / 60)::int) order by l.since), '[]')
    from app._vis(p_staff) v join app._waiting_lines() l on l.business = v.business and app._row_visible(l.role, v.role, v.is_admin)
   where p_business is null or l.business = p_business;
$$;
select pg_temp.patch_fn('app.portal_badges(uuid)'::regprocedure, $o$'work', (select count(*)$o$,
  $n$'waiting', (select count(*) from app._vis(p_staff) v join hub.waiting w on w.business = v.business and w.closed_at is null and app._row_visible(w.role, v.role, v.is_admin) join hub.business b on b.slug = w.business and b.status = 'live'),
    'work', (select count(*)$n$);

select app._lock_tables();
select app.attach_audit();
revoke all on function app._waiting_open(text,text,text,text,text,text,text,text,timestamptz), app.waiting_save(text,jsonb,jsonb,jsonb,timestamptz), app._waiting_kind(text,text,text), app.waiting_tick(timestamptz),
  app._waiting_lines(), app._waiting_mail(text,text,jsonb,text), app.waiting_businesses(), app.portal_waiting(uuid,text) from public;
grant execute on function app.waiting_save(text,jsonb,jsonb,jsonb,timestamptz), app.waiting_tick(timestamptz), app.waiting_businesses(), app.portal_waiting(uuid,text) to hub_app;
