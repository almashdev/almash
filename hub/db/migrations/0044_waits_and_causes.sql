-- 0044 (REQ-135, REQ-001; reference platform REQ-1228, REQ-1445): what waits, and why. Tests: hub/db/tests/42_waits_and_causes.sql.
--  1. Texts: a business's own notice that is old, goes to a number on the never-text list, or can wait at night is refused;
--     every reason the phone provider refuses for raises one alert with that cause.
--  2. The minute job: each step is recorded with its last good run; three failures in a row raise an alert.
--  3. Hub email: a waiting email expires, and one alert says why email is not going out.
--  4. A phone number belongs to its newest holder.
--  5. The server's own jobs and alerts reach the hub.
--  6. A text that waited over two hours for a reply raises one urgent alert.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- One alert of the hub itself, shown under Almash (or the first business). An open one keeps its time and takes the new words.
create function app._hub_alert(p_ext_id text, p_severity text, p_title text, p_detail text, p_url text) returns void language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  delete from hub.alert_seen s where s.ext_id = p_ext_id and not exists (select 1 from hub.alert a where a.ext_id = p_ext_id and a.cleared_at is null);
  insert into hub.alert (business, ext_id, severity, title, detail, url, raised_at)
  select b.slug, p_ext_id, p_severity, left(p_title, 200), left(p_detail, 500), p_url, now() from hub.business b order by (b.slug = 'almash') desc, b.sort, b.slug limit 1
  on conflict (business, ext_id) do update set severity = excluded.severity, title = excluded.title, detail = excluded.detail, url = excluded.url,
     raised_at = case when hub.alert.cleared_at is null then hub.alert.raised_at else now() end, cleared_at = null, synced_at = now()
   where hub.alert.cleared_at is not null or (hub.alert.severity, hub.alert.title, hub.alert.detail) is distinct from (excluded.severity, excluded.title, excluded.detail);
end $$;
create function app._hub_alert_clear(p_ext_id text) returns void language sql security definer set search_path = pg_catalog, public, pg_temp as $$
  update hub.alert set cleared_at = now() where ext_id = p_ext_id and cleared_at is null;
$$;

-- ------------------------------------------------------------------------------------------------ 1. texts
insert into hub.setting (key, value) values ('comms.notice_hours', '{"from": "08:00", "to": "22:00", "tz": "America/Toronto"}');
-- p.auto: a business's own notice (nobody typed it). p.asked: the person asked for it now (a sign-in code). p.can_wait: not urgent.
-- p.written_at: when the business wrote it. Why such a notice does not go now; null when it may.
create function app._notice_no(p_thread hub.phone_thread, p jsonb) returns text language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_h jsonb := coalesce(app._setting('comms.notice_hours'), '{}'); v_now time := (now() at time zone coalesce(v_h ->> 'tz', 'America/Toronto'))::time; v_reason text;
begin
  if not coalesce((p ->> 'auto')::boolean, false) then return null; end if;
  if (p ->> 'written_at')::timestamptz < now() - interval '30 minutes' then return 'This text waited too long and is not sent late.'; end if;
  -- the same words to the same number that failed over 30 minutes ago, asked for again under a new key
  if exists (select 1 from hub.comms_text_out o where o.thread_id = p_thread.id and o.status = 'failed' and o.staff_id is null and o.body = p ->> 'body'
               and o.created_at between now() - interval '1 day' and now() - interval '30 minutes') then return 'This text waited too long and is not sent late.'; end if;
  if coalesce((p ->> 'asked')::boolean, false) then return null; end if;
  select n.reason into v_reason from hub.phone_no_auto n where n.e164 = p_thread.e164;
  if v_reason is not null then return 'This number is on the never-text list (' || v_reason || '), so no automatic text goes to it.'; end if;
  if coalesce((p ->> 'can_wait')::boolean, false) and (v_now < coalesce((v_h ->> 'from')::time, '08:00') or v_now >= coalesce((v_h ->> 'to')::time, '22:00'))
     and not exists (select 1 from hub.comms_event e where e.thread_id = p_thread.id and e.direction = 'in' and e.at > now() - interval '30 minutes') then
    return 'A text that can wait does not go at night (quiet hours).';
  end if;
  return null;
end $$;
select pg_temp.patch_fn('app.comms_text_request(text,text,jsonb)'::regprocedure, $o$  if v_kind = 'marketing' then$o$,
  $n$  if app._notice_no(v_thread, p) is not null then raise exception '%', app._notice_no(v_thread, p) using errcode = '23P01'; end if;
  if v_kind = 'marketing' then$n$);
select pg_temp.patch_fn('app.comms_text_request(text,text,jsonb)'::regprocedure, $o$out of credits|slow down|key is not set$o$, $n$out of credits|slow down|key is not set|refused our key$n$);
-- the provider refuses for a reason that stops every text: one alert with the cause; the next text that goes clears it
select pg_temp.patch_fn('app.comms_text_done(uuid,text,text)'::regprocedure, $o$  if o.id is null or p_error is not null then return; end if;$o$,
  $n$  if o.id is not null and p_error ~* 'slow down|key is not set|refused our key|did not answer' then
    perform app._hub_alert('hub:quo-refused', case when p_error ~* 'key' then 'urgent' else 'warn' end,
      case when p_error ~* 'key is not set' then 'Texts are not going out: the phone provider key is missing'
           when p_error ~* 'refused our key' then 'Texts are not going out: Quo refused our key'
           when p_error ~* 'slow down' then 'Quo is refusing texts: too many at once'
           else 'Quo is not answering, so texts may not be going out' end,
      case when p_error ~* 'key' then 'Every text fails until a working Quo key is on the server (Quo, Settings, API).'
           when p_error ~* 'slow down' then 'Quo limits how many texts go in a short time. A refused text is tried again for 30 minutes, never later.'
           else 'A text Quo did not answer for is not sent twice. Look at the thread in Quo before you send it again.' end
        || ' The email of each notice still goes. This clears with the next text that goes.', '/phone');
  end if;
  if o.id is null or p_error is not null then return; end if;
  perform app._hub_alert_clear('hub:quo-refused');$n$);

-- ------------------------------------------------------------------------------------------------ 2. the minute job
create table hub.tick_step (name text primary key check (name ~ '^[a-z][a-z0-9_]{1,40}$'), last_run_at timestamptz not null, last_ok_at timestamptz,
  fails int not null default 0, ms int, error text check (length(error) <= 300));
insert into app.audit_exempt values ('tick_step', 'the last run of each step of the minute job, written every minute');
-- p: [{name, ok, ms, error}], one row a step, after each run.
create function app.tick_ran(p jsonb) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r jsonb; s hub.tick_step;
begin
  for r in select * from jsonb_array_elements(p) loop
    insert into hub.tick_step as t (name, last_run_at, last_ok_at, fails, ms, error)
    values (r ->> 'name', now(), case when (r ->> 'ok')::boolean then now() end, case when (r ->> 'ok')::boolean then 0 else 1 end, (r ->> 'ms')::int, left(r ->> 'error', 300))
    on conflict (name) do update set last_run_at = now(), last_ok_at = coalesce(excluded.last_ok_at, t.last_ok_at), ms = excluded.ms, error = excluded.error,
       fails = case when excluded.fails = 0 then 0 else t.fails + 1 end returning * into s;
    if s.fails >= 3 then
      -- the alert is written once, not every minute
      if s.fails = 3 then perform app._hub_alert('hub:step:' || s.name, 'urgent', 'A part of the hub''s minute job keeps failing: ' || replace(s.name, '_', ' '),
        'It failed 3 times in a row; everything else still runs. Last good run: ' || coalesce(to_char(s.last_ok_at at time zone 'America/Toronto', 'Mon DD, HH24:MI'), 'none recorded') || '. Cause: ' || coalesce(s.error, 'not given'), '/businesses'); end if;
    elsif s.fails = 0 then perform app._hub_alert_clear('hub:step:' || s.name); end if;
  end loop;
end $$;
-- When the minute job last finished (the health answer and the server's own check read it).
create function app.tick_last() returns timestamptz language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$ select max(last_run_at) from hub.tick_step $$;

-- ------------------------------------------------------------------------------------------------ 3. hub email
alter table hub.email_outbox drop constraint email_outbox_status_check, add constraint email_outbox_status_check check (status in ('queued', 'sent', 'failed', 'suppressed', 'expired'));
-- Every minute after the send: old mail expires (a digest after 12 hours, the rest after 48), and mail that waits over 20 minutes is one
-- alert with its cause. p_ready: the server has its Amazon SES settings.
create function app.mail_watch(p_ready boolean) returns int language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_n int; v_waiting int; v_error text; v_tried boolean; v_cap int := coalesce((app._setting('email.ses_daily_cap') #>> '{}')::int, 200);
begin
  update hub.email_outbox set status = 'expired', error = left('Not sent in time, so it was not sent late. ' || coalesce(error, ''), 300)
   where status = 'queued' and category <> 'customer' and created_at < now() - case when dedupe_key like 'digest:%' then interval '12 hours' else interval '48 hours' end;
  get diagnostics v_n = row_count;
  select count(*), (array_agg(error order by next_at desc) filter (where error is not null))[1], coalesce(bool_or(attempts > 0), false) into v_waiting, v_error, v_tried
    from hub.email_outbox where status = 'queued' and category <> 'customer' and created_at < now() - interval '20 minutes';
  if v_waiting = 0 then perform app._hub_alert_clear('hub:mail'); return v_n; end if;
  perform app._hub_alert('hub:mail', 'urgent', 'Hub email is not going out',
    case when not p_ready then 'The server has no working Amazon SES settings for the hub.'
         when v_error is not null then 'Amazon SES says: ' || left(regexp_replace(v_error, '[^\s<>,;:]+@[^\s<>,;:]+', '(address)', 'g'), 200)
         when (select count(*) from hub.email_outbox where provider = 'ses' and category <> 'customer' and sent_at >= date_trunc('day', now())) >= v_cap then 'Today''s limit of ' || v_cap || ' hub emails is used. The rest go tomorrow.'
         else 'The emails wait and no try was recorded: the sending step is not running.' end
    || ' Email waits at most 48 hours, then it is dropped, never sent late.', '/businesses');
  return v_n;
end $$;

-- ------------------------------------------------------------------------------------------------ 4. the newest holder of a number
-- A number moves to another person. The hub kept the first customer it ever saw with it. held_at: the holder's newest booking or job
-- (last_order_at, optional in customers/changes) or the day the business first had them. A number its holder proved is taken over only by one who proved it too.
alter table hub.person_key add column held_at timestamptz not null default now();
update hub.person_key k set held_at = coalesce((select max(l.first_seen) from hub.person_link l where l.person_id = k.person_id), k.held_at) where k.kind = 'phone';
create function app._phone_moves(p_phone text, p_business text, p_customer text, p_at timestamptz, p_verified boolean) returns boolean language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
declare k hub.person_key; v_to uuid; v_old uuid;
begin
  select person_id into v_to from hub.person_link where business = p_business and customer_id = p_customer;
  select * into k from hub.person_key where kind = 'phone' and value_norm = p_phone for update;
  if v_to is null or k.person_id is null or k.person_id = v_to or p_at is null or p_at <= k.held_at or (k.verified and not p_verified) then return false; end if;
  v_old := k.person_id;
  update hub.person_key set person_id = v_to, verified = p_verified, held_at = p_at where kind = 'phone' and value_norm = p_phone;
  -- the earlier holders stay known for the number: staff still see them beside the newest one
  insert into hub.person_link_suggestion (person_id, business, customer_id, reason)
  select v_to, l.business, l.customer_id, 'same phone number' from hub.person_link l where l.person_id = v_old
     and not exists (select 1 from hub.person_link_suggestion g where g.person_id = v_old and g.business = p_business and g.customer_id = p_customer and g.decided = 'rejected')
  on conflict do nothing;
  insert into hub.person_link_suggestion (person_id, business, customer_id, reason, decided, decided_by, decided_at)
  select v_to, g.business, g.customer_id, g.reason, g.decided, g.decided_by, g.decided_at from hub.person_link_suggestion g
   where g.person_id = v_old and g.reason = 'same phone number' and (g.business, g.customer_id) <> (p_business, p_customer) on conflict do nothing;
  delete from hub.person_link_suggestion g where g.person_id = v_old and g.reason = 'same phone number' and g.decided is null;
  update hub.phone_thread set person_id = v_to where e164 = p_phone;
  return true;
end $$;
select pg_temp.patch_fn('app._directory_apply(text,jsonb)'::regprocedure, $o$v_person uuid; v_match uuid; v_old uuid;$o$, $n$v_person uuid; v_match uuid; v_old uuid; v_at timestamptz;$n$);
select pg_temp.patch_fn('app._directory_apply(text,jsonb)'::regprocedure, $o$  if v_person is null then
    if v_email$o$, $n$  v_at := case when r ->> 'last_order_at' ~ '^\d{4}-\d\d-\d\dT' then (r ->> 'last_order_at')::timestamptz
               when v_person is null and r ->> 'updated_at' ~ '^\d{4}-\d\d-\d\d' then (r ->> 'updated_at')::timestamptz end;
  if v_person is null then
    if v_email$n$);
select pg_temp.patch_fn('app._directory_apply(text,jsonb)'::regprocedure, $o$      insert into hub.person_key values (v_person, 'phone', v_phone, v_pv);$o$,
  $n$      insert into hub.person_key values (v_person, 'phone', v_phone, v_pv, coalesce(v_at, now()));$n$);
select pg_temp.patch_fn('app._directory_apply(text,jsonb)'::regprocedure, $o$      update hub.person_key set verified = verified or v_pv where kind = 'phone' and value_norm = v_phone;$o$,
  $n$      update hub.person_key set verified = verified or v_pv, held_at = greatest(held_at, v_at) where kind = 'phone' and value_norm = v_phone;
    elsif app._phone_moves(v_phone, p_business, v_id, v_at, v_pv) then null;$n$);
-- the numbers that moved before today: the newest holder is one a business first had more than a day after the present one
do $$
declare x record;
begin
  for x in select k.value_norm, l.business, l.customer_id, l.first_seen from hub.person_link_suggestion s
             join hub.person_link l on l.business = s.business and l.customer_id = s.customer_id
             join hub.person_key k on k.person_id = s.person_id and k.kind = 'phone'
            where s.reason = 'same phone number' and s.decided is null and l.first_seen > k.held_at + interval '1 day'
              and (select count(*) from hub.person_key k2 where k2.person_id = s.person_id and k2.kind = 'phone') = 1
            order by l.first_seen loop
    perform app._phone_moves(x.value_norm, x.business, x.customer_id, x.first_seen, false);
  end loop;
end $$;

-- ------------------------------------------------------------------------------------------------ 5. the server's jobs and alerts
-- A job of the whole server names no business (or one the hub does not know): it is kept without one, and a failure is the hub's alert.
select pg_temp.patch_fn('app.job_run_record(text,text,timestamptz,timestamptz,boolean,text)'::regprocedure, $o$begin
  insert into hub.job_runs$o$, $n$begin
  p_business := (select b.slug from hub.business b where b.slug = p_business);
  if p_business is null and p_ok then perform app._hub_alert_clear('hub:job:' || p_job);
  elsif p_business is null and p_ok is false then perform app._hub_alert('hub:job:' || p_job, 'urgent', 'Job failed: ' || p_job, coalesce(p_note, ''), '/businesses'); end if;
  insert into hub.job_runs$n$);
create function app.server_alert(p_key text, p_fault boolean, p_message text) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if p_key is null or p_key !~ '^[a-z0-9][a-z0-9_.-]{1,60}$' or p_fault is null then raise exception 'The alert has no usable name.' using errcode = '22023'; end if;
  if p_fault then perform app._hub_alert('hub:server:' || p_key, 'urgent', 'The server reports a fault: ' || p_key, coalesce(p_message, ''), '/businesses');
  else perform app._hub_alert_clear('hub:server:' || p_key); end if;
end $$;

-- ------------------------------------------------------------------------------------------------ 6. a reply that is very late
-- The reply watch (0028) opens a To do after 10 minutes and says it once. Over two hours, by day, the whole line gets one urgent alert.
create function app.reply_late_watch() returns int language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_n int; v_old timestamptz;
begin
  select count(*), min(opened_at) into v_n, v_old from hub.todo where ext_id like 'hub:reply:%' and status = 'open' and opened_at < now() - interval '2 hours' and opened_at > now() - interval '7 days';
  if v_n = 0 then perform app._hub_alert_clear('hub:reply-late');
  elsif app._text_hours_next(now()) is null then
    perform app._hub_alert('hub:reply-late', 'urgent', case when v_n = 1 then 'A text has waited over two hours for a reply' else v_n || ' texts have waited over two hours for a reply' end,
      'The oldest came in on ' || to_char(v_old at time zone 'America/Toronto', 'Mon DD, HH24:MI') || '. Reply or call back from the Phone page; the reply closes it.', '/phone');
  end if;
  return v_n;
end $$;

insert into hub.tech_update (title, summary) values ('Nothing waits without a reason',
  'Texts from our businesses that can wait no longer go out at night, never go out late, and never go to a number on the never-text list. When texts or hub emails stop, one alert says why. A phone number that moved to another customer now shows the newest one.');

select app._lock_tables();
select app.attach_audit();
revoke all on function app._hub_alert(text,text,text,text,text), app._hub_alert_clear(text), app._notice_no(hub.phone_thread,jsonb), app.tick_ran(jsonb), app.tick_last(), app.mail_watch(boolean),
  app._phone_moves(text,text,text,timestamptz,boolean), app.reply_late_watch(), app.server_alert(text,boolean,text) from public;
grant execute on function app.tick_ran(jsonb), app.tick_last(), app.mail_watch(boolean), app.reply_late_watch(), app.server_alert(text,boolean,text) to hub_app;
