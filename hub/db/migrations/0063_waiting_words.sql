-- 0063 (REQ-141): what a waiting person wrote reaches the People waiting list and the owner's email, and the hub knows when that
-- email was delivered.
--   1. The minute reading of a business's open To dos kept only their ids. Now new words on a To do we already hold are taken too:
--      a business may send only new To dos in its changes, not an edited one.
--   2. A new lead or request shows the person's own message when the business sends one (the optional field "message"), and the days
--      a request asks for.
--   3. A chat with two To dos (the message nobody answered, and the agent that gave it to a person) showed one of the two by
--      chance. Now the person's words are first and the agent's reason follows.
--   4. A new lead or request takes the words of a To do on its own page also when that To do is for a role that answers customers:
--      every real business sets a role, so until now these words never showed. What staff or an agent wrote there stays with that role.
--   5. An email in a site's inbox was called a live chat. It is a message.
--   6. A text or a voicemail on the shared line shows what was said.
--   7. hub.email_outbox: when Amazon SES says an email was delivered or came back (app.mail_event, /api/webhooks/ses).
-- docs/changes/hub-0063.md. Tests: hub/db/tests/50_waiting_words.sql, hub/src/lib/server/waiting.test.ts.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- A text with its full stop, so two can follow each other. One that ends with ? or ! keeps it.
create function app._sentence(p text) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select nullif(regexp_replace(rtrim(p, '. '), '([^?!])$', '\1.'), '');
$$;
-- A person's own words, as a To do gives them.
create function app._their_words(p text) returns boolean language sql immutable set search_path = pg_catalog, pg_temp as $$
  select coalesce(p ~ '^They (wrote|said): ', false);
$$;
-- The days a request asks for. A business that keeps whole days sends midnight UTC.
create function app._waiting_days(p_from timestamptz, p_to timestamptz) returns text language sql stable set search_path = pg_catalog, pg_temp as $$
  select 'For ' || string_agg(distinct_day, ' to ' order by o) from (
    select to_char(case when (t at time zone 'UTC')::time = '00:00' then t at time zone 'UTC' else t at time zone 'America/Toronto' end, 'FMMonth FMDD') as distinct_day, min(o) as o
      from (values (p_from, 1), (p_to, 2)) v(t, o) where t is not null group by 1) x;
$$;

-- ------------------------------------------------------------------------------------------------ 1 and 2. what a business says
select pg_temp.patch_fn('app.waiting_save(text,jsonb,jsonb,jsonb,timestamptz)'::regprocedure, $o$        r ->> 'next_step', v_url, null,$o$,
  $n$        concat_ws(' ', app._sentence('They wrote: ' || left(nullif(btrim(regexp_replace(r ->> 'message', '\s+', ' ', 'g')), ''), 400)),
          case v_kind when 'request' then app._sentence(app._waiting_days(app._feed_time(r ->> 'starts_at'), app._feed_time(r ->> 'ends_at'))) end, nullif(btrim(r ->> 'next_step'), '')), v_url, null,$n$);
select pg_temp.patch_fn('app.waiting_save(text,jsonb,jsonb,jsonb,timestamptz)'::regprocedure, $o$  if jsonb_typeof(p_todos -> 'ids') = 'object' then
$o$, $n$  if jsonb_typeof(p_todos -> 'rows') = 'array' then
    update hub.todo t set title = n.title, detail = n.detail, role = n.role, url = n.url, synced_at = now()
      from (select distinct on (x ->> 'id') x ->> 'id' as id, app._plain(x ->> 'title', 200) as title, nullif(app._plain(x ->> 'detail', 500), '') as detail, nullif(x ->> 'role', '') as role, app._biz_url(p_business, x ->> 'url') as url
              from jsonb_array_elements(p_todos -> 'rows') x order by x ->> 'id') n
     where t.business = p_business and t.ext_id = n.id and t.ext_id not like 'hub:%' and t.synced_at < p_at and n.title <> '' and (t.title, t.detail, t.role, t.url) is distinct from (n.title, n.detail, n.role, n.url);
  end if;
  if jsonb_typeof(p_todos -> 'ids') = 'object' then
$n$);

-- ------------------------------------------------------------------------------------------------ 5. an email is a message
select pg_temp.patch_fn('app._waiting_kind(text,text,text)'::regprocedure, $o$    when p_url ~ '/(staff|admin)/(chat|chats|inbox)([/?#]|$)' then 'chat'$o$,
  $n$    when p_url ~ '/(staff|admin)/inbox\?(.*&)?c=(mailx?|lead)(:|%3A)' then 'message'
    when p_url ~ '/(staff|admin)/(chat|chats|inbox)([/?#]|$)' then 'chat'$n$);

-- ------------------------------------------------------------------------------------------------ 6. the shared line
-- The last three texts or voicemails of a thread that nobody dealt with, oldest first. Only for a business on the line: its
-- people read the whole thread on the Phone page.
create function app._line_words(p_business text, p_ext text) returns text language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select case when bool_or(x.said) then 'They said: ' else 'They wrote: ' end || string_agg(x.words, ' / ' order by x.at)
    -- the whole detail holds 500 characters: three at 150 fit, so a long early one never cuts the newest away; one alone may be longer
    from (select e.at, e.channel = 'call' as said, left(btrim(regexp_replace(coalesce(nullif(btrim(e.body), ''), e.voicemail_text), '\s+', ' ', 'g')), case when count(*) over () = 1 then 450 else 150 end) as words
            from hub.comms_event e
           where p_ext ~ '^hub:(reply|agent):.*:[0-9a-f-]{36}$' and app._line_biz(p_business) and e.thread_id = case when p_ext ~ '^hub:(reply|agent):.*:[0-9a-f-]{36}$' then right(p_ext, 36)::uuid end
             and e.direction = 'in' and e.handled_at is null and coalesce(nullif(btrim(e.body), ''), nullif(btrim(e.voicemail_text), '')) is not null
           order by e.at desc limit 3) x;
$$;
select pg_temp.patch_fn('app._waiting_todos()'::regprocedure, $o$x.wk, x.title, x.detail, x.url$o$,
  $n$x.wk, x.title, case when x.ext_id like 'hub:%' then left(app._plain(coalesce(app._sentence(app._line_words(x.business, x.ext_id)) || ' ', '') || coalesce(x.detail, ''), 500), 500) else x.detail end, x.url$n$);

-- ------------------------------------------------------------------------------------------------ 3. the person's words first
select pg_temp.patch_fn('app.waiting_tick(timestamptz)'::regprocedure, $o$  for r in select distinct on (x.business, x.key) x.* from app._waiting_todos() x
$o$, $n$  for r in with t as materialized (select * from app._waiting_todos())
           select distinct on (x.business, x.key) x.business, x.key, x.kind, x.title, x.url, x.role, min(x.opened_at) over (partition by x.business, x.key) as opened_at,
                  -- several To dos about one person: what they wrote, then what the others say, never one for another role
                  (select case when count(*) = 1 then min(y.detail) else string_agg(app._sentence(y.detail), ' ' order by not app._their_words(y.detail), y.o) end
                     from (select z.detail, min(z.opened_at) as o from t z where z.business = x.business and z.key = x.key and z.role is not distinct from x.role and z.detail is not null group by z.detail) y) as detail
             from t x
$n$);
select pg_temp.patch_fn('app.waiting_tick(timestamptz)'::regprocedure, $o$(x.role is not null), (x.detail is null), x.opened_at loop$o$, $n$(x.role is not null), not app._their_words(x.detail), (x.detail is null), x.opened_at loop$n$);

-- ------------------------------------------------------------------------------------------------ 4. a lead with the words of its To do
create or replace function app._waiting_lines() returns table (business text, business_name text, ext_id text, kind text, who text, title text, detail text, url text, role text, assignee uuid, since timestamptz, told_at timestamptz)
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select w.business, b.name, w.ext_id, w.kind, w.who, w.title,
         case when app._their_words(d.words) and not app._their_words(w.detail) then concat_ws(' ', app._sentence(d.words), w.detail) else coalesce(w.detail, d.words) end,
         case when w.url like '/%' then app._hub_url() || w.url else w.url end, w.role, w.assignee, w.since, w.told_at
    from hub.waiting w join hub.business b on b.slug = w.business and b.status = 'live'
    left join lateral (select coalesce(t.detail, t.title) as words from hub.todo t where w.ext_id not like 'todo:%' and app._waiting_page(w.url) and t.business = w.business and t.url = w.url and t.status = 'open'
         -- a To do for one role gives only the person's own words to the others: what staff or an agent wrote on it stays with that
         -- role. The roles are the ones that see a new lead or request themselves (app.portal_waiting)
         and (t.role is null or app._their_words(t.detail) and t.role in ('sales', 'service', 'support', 'guest_support', 'marketing', 'dispatch', 'delivery'))
       order by not app._their_words(t.detail), (t.detail is null), t.opened_at desc limit 1) d on true
   where w.closed_at is null;
$$;
select pg_temp.patch_fn('app._waiting_mail(text,text,jsonb,text)'::regprocedure, $o$coalesce(' ' || rtrim(r ->> 'detail', '. ') || '.', '')$o$, $n$coalesce(' ' || app._sentence(r ->> 'detail'), '')$n$);

-- ------------------------------------------------------------------------------------------------ 7. delivered, or came back
alter table hub.email_outbox add column delivered_at timestamptz, add column returned_at timestamptz;
create index email_outbox_message_id on hub.email_outbox (message_id) where message_id is not null;
-- What Amazon SES reports about an email the hub sent. The topic also carries the mail of other sites: only our own message ids are
-- written. An email that came back says why; no address is put on the never-email list here (app.email_suppress is a person's choice
-- for a staff address: a sign-in code goes to the same one).
create function app.mail_event(p jsonb) returns int language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r jsonb; v_n int := 0; v int;
begin
  for r in select * from jsonb_array_elements(case when jsonb_typeof(p -> 'events') = 'array' then p -> 'events' else '[]' end) loop
    continue when coalesce(r ->> 'message_id', '') = '' or r ->> 'kind' not in ('delivery', 'bounce', 'complaint');
    update hub.email_outbox set delivered_at = case when r ->> 'kind' = 'delivery' then coalesce(delivered_at, app._feed_time(r ->> 'at'), now()) else delivered_at end,
       returned_at = case when r ->> 'kind' <> 'delivery' then coalesce(returned_at, app._feed_time(r ->> 'at'), now()) else returned_at end,
       error = case when r ->> 'kind' <> 'delivery' then left(app._plain(coalesce(r ->> 'detail', r ->> 'kind'), 300), 300) else error end
     where message_id = r ->> 'message_id' and status = 'sent';
    get diagnostics v = row_count; v_n := v_n + v;
  end loop;
  return v_n;
end $$;
revoke all on function app._sentence(text), app._their_words(text), app._waiting_days(timestamptz,timestamptz), app._line_words(text,text), app._waiting_lines(), app.mail_event(jsonb) from public;
grant execute on function app.mail_event(jsonb) to hub_app;
