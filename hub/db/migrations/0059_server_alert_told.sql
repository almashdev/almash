-- 0059_server_alert_told: a fault the server reports reaches the owner by email and on the phone (REQ-160). Until now it was only a
-- line on the Alerts page and a number in the morning summary. See docs/changes/hub-0059.md. Tests: hub/db/tests/42_waits_and_causes.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare
  d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then
    raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120);
  end if;
  execute replace(d, p_old, p_new);
end $$;

-- when the owner was told of this alert; what is open now was there before and is not told again
-- locks-ok: one small update; cleared alerts are deleted after 14 days (0006), so the table stays short
alter table hub.alert add column told_at timestamptz;
update hub.alert set told_at = now() where ext_id like 'hub:server:%' and cleared_at is null;

-- The business a fault is about, by its short name: the server ends the fault's name with it (health-strain-ajar), or names one of
-- its containers (health-container-ajar-web-blue). Null: the whole server.
create function app._server_alert_business(p_key text) returns text language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select b.slug from hub.business b where p_key ~ ('-' || b.slug || '(-(web|auth|rest|storage)(-[a-z]+)?)?$') order by length(b.slug) desc limit 1;
$$;
-- How bad: 1 to 4 visitors see it (the website does not answer, a container is down, the database does not answer), 11 to 14 they may soon
-- (near its limit, started again, memory, the minute job), 21 the rest (a backup, a certificate).
create function app._server_alert_rank(p_key text) returns int language sql immutable set search_path = pg_catalog, public, pg_temp as $$
  select case when p_key like 'health-healthz-%' then 1 when p_key like 'health-container-%-web-%' then 2 when p_key like 'health-container-%' then 3 when p_key like 'health-db-%' then 4
              when p_key like 'health-strain-%' then 11 when p_key like 'health-restarted-%' then 12 when p_key like 'health-memory-%' then 13 when p_key like 'health-tick-%' or p_key like 'tick-%' then 14 else 21 end;
$$;
select pg_temp.patch_fn('app.server_alert(text,boolean,text)'::regprocedure, $o$'The server reports a fault: ' || p_key, coalesce(p_message, ''), '/businesses')$o$,
  $n$coalesce(coalesce((select name from hub.business where slug = app._server_alert_business(p_key)), case when p_key like 'health-strain-%' then 'The Almash server' end)
      || case when p_key like 'health-strain-%' then ' is close to its limit' when p_key like 'health-healthz-%' then ' does not answer' end, 'The server reports a fault: ' || p_key),
    coalesce(p_message, ''), '/businesses' || coalesce('#b-' || app._server_alert_business(p_key), ''))$n$);

-- Every minute, before the staff email and phone alerts go. One business is one matter: its open faults are one message that names the
-- worst and lists the rest, at most once in two hours, and once more when it gets worse (it was near its limit, now it is down).
-- A site near its limit is told at once (the server looked twice); any other fault when it is still there after 4 minutes, two looks
-- later, so a release is silent. The phone alert carries no number and no name of a person.
create function app.server_alert_tell() returns int language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare g record; a hub.alert; v uuid; v_n int := 0; v_plain boolean; v_url text; v_key text; v_more text;
begin
  for g in
    with x as materialized (
      select h.ext_id, h.raised_at, h.told_at, h.cleared_at is null as open, substr(h.ext_id, 12) as key from hub.alert h where h.ext_id like 'hub:server:%' and h.severity = 'urgent'),
    y as materialized (
      select x.*, app._server_alert_rank(key) as rank, coalesce(app._server_alert_business(key), key) as about, (key like 'health-strain-%' or raised_at <= now() - interval '4 minutes') as ripe from x)
    select about, (array_agg(ext_id order by rank, raised_at) filter (where open and ripe))[1] as worst, array_agg(ext_id) filter (where open and ripe) as all_open
      from y group by about
    having bool_or(open and ripe and (told_at is null or told_at < raised_at))
       -- told in the last two hours: only when it is worse now
       and (min(rank) filter (where open and ripe)) / 10 < coalesce((min(rank) filter (where told_at > now() - interval '2 hours')) / 10, 99)
       -- something worse is a minute old: one message, when that has lasted too. A site near its limit does not wait
       and (coalesce(bool_or(open and key like 'health-strain-%'), false) or (min(rank) filter (where open and ripe)) / 10 <= (min(rank) filter (where open)) / 10)
  loop
    select * into a from hub.alert where ext_id = g.worst and cleared_at is null for update;
    continue when not found;
    v_plain := a.ext_id ~ '^hub:server:health-(strain|healthz)-' and a.title not like 'The server reports%';
    v_url := '/alerts?on=' || a.ext_id;
    select string_agg(coalesce(nullif(h.detail, ''), h.title), '; ' order by app._server_alert_rank(substr(h.ext_id, 12)), h.ext_id) into v_more from hub.alert h where h.ext_id = any (g.all_open) and h.ext_id <> a.ext_id;
    for v in select s.id from hub.staff s where s.is_owner and s.status = 'active' and not s.is_demo loop
      v_key := 'server-alert:' || a.ext_id || ':' || (extract(epoch from now()) * 1000)::bigint || ':' || v;
      perform app._mail(v, 'staff_server_alert', a.title, a.title,
        array_remove(array[coalesce(nullif(a.detail, ''), 'The server gave no more details.'), 'Also: ' || v_more,
          'Found on ' || to_char(a.raised_at at time zone 'America/Toronto', 'FMMonth FMDD, FMHH12:MI am') || '. The alert clears by itself when it is over.'], null),
        'Open the alert', app._hub_url() || v_url, v_key);
      insert into hub.push_outbox (staff_id, title, body, url, dedupe_key)
      values (v, case when v_plain then a.title else 'The Almash server reports a fault' end,
              case when a.ext_id like 'hub:server:health-strain-%' then 'It still works. Open the alert to see what is happening and what to do.' else 'Open the alert to see what it is.' end, v_url, v_key) on conflict (dedupe_key) do nothing;
    end loop;
    update hub.alert set told_at = now() where ext_id = any (g.all_open);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

revoke all on function app._server_alert_business(text), app._server_alert_rank(text), app.server_alert_tell() from public;
grant execute on function app.server_alert_tell() to hub_app;
