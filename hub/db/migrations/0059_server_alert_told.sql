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

-- The business a fault is about: the server ends the fault's name with it (health-strain-ajar).
create function app._server_alert_business(p_key text) returns hub.business language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select b from hub.business b where right(p_key, length(b.slug) + 1) = '-' || b.slug order by length(b.slug) desc limit 1;
$$;
select pg_temp.patch_fn('app.server_alert(text,boolean,text)'::regprocedure, $o$'The server reports a fault: ' || p_key, coalesce(p_message, ''), '/businesses')$o$,
  $n$case when p_key like 'health-strain-%' then coalesce((app._server_alert_business(p_key)).name, 'The Almash server') || ' is close to its limit' else 'The server reports a fault: ' || p_key end,
    coalesce(p_message, ''), '/businesses' || coalesce('#b-' || (app._server_alert_business(p_key)).slug, ''))$n$);

-- Every minute, before the staff email and phone alerts go: each open fault the owner was not told of, once. A site near its limit at
-- once (the server looked twice); any other fault when it is still there after 4 minutes, two looks later, so a release is silent.
-- A fault that comes and goes is told once in two hours. The phone alert carries no number and no name of a person.
create function app.server_alert_tell() returns int language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare a hub.alert; v uuid; v_n int := 0; v_strain boolean; v_url text; v_key text;
begin
  for a in select * from hub.alert x where x.ext_id like 'hub:server:%' and x.severity = 'urgent' and x.cleared_at is null
              and (x.told_at is null or (x.told_at < x.raised_at and x.told_at < now() - interval '2 hours'))
              and (x.ext_id like 'hub:server:health-strain-%' or x.raised_at <= now() - interval '4 minutes') for update loop
    v_strain := a.ext_id like 'hub:server:health-strain-%';
    v_url := '/alerts?on=' || a.ext_id;
    for v in select s.id from hub.staff s where s.is_owner and s.status = 'active' and not s.is_demo loop
      v_key := 'server-alert:' || a.ext_id || ':' || extract(epoch from a.raised_at)::bigint || ':' || v;
      perform app._mail(v, 'staff_server_alert', a.title, a.title,
        array[coalesce(nullif(a.detail, ''), 'The server gave no more details.'), 'Found on ' || to_char(a.raised_at at time zone 'America/Toronto', 'FMMonth FMDD, FMHH12:MI am') || '. The alert clears by itself when it is over.'],
        'Open the alert', app._hub_url() || v_url, v_key);
      insert into hub.push_outbox (staff_id, title, body, url, dedupe_key)
      values (v, case when v_strain then a.title else 'The Almash server reports a fault' end,
              case when v_strain then 'It still works. Open the alert to see what is happening and what to do.' else 'Open the alert to see what it is.' end, v_url, v_key) on conflict (dedupe_key) do nothing;
    end loop;
    update hub.alert set told_at = now() where business = a.business and ext_id = a.ext_id;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

revoke all on function app._server_alert_business(text), app.server_alert_tell() from public;
grant execute on function app.server_alert_tell() to hub_app;
