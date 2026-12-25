-- 0037 (REQ-112, reference platform REQ-1357 and REQ-1358): a missed call or a voicemail on the shared line gets one fitting
-- text, and a caller who needs somebody now reaches a person at once. docs/changes/hub-0037.md. Tests: hub/db/tests/37_missed_calls.sql.
-- Ported from the reference platform's 7573. What changed for the shared line:
--   * no booking facts, no assistant and no email instead of the text: the hub holds none of a business's records, and the
--     words are fixed ones picked by plain code in Node (hub/src/lib/phone/missed-reply.ts);
--   * the text names no business and is signed with the first name of the person on shift, when somebody is;
--   * one automatic text a number a day, the staff text hours, STOP and the never-text list are all checked here, at the
--     moment the text is approved, so no caller of this function can go round them;
--   * two switches: alerts to staff are ON, texts to callers are OFF until the owner turns them on.
-- Also: a text sent by code no longer takes a missed call or a text off the Unanswered desk; only a person's answer does.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into hub.setting (key, value) values
  ('comms.missed_alerts', 'true'),       -- tell staff at once when a missed caller needs somebody now
  ('comms.missed_texts', 'false');       -- text missed callers; the owner turns it on (Phone, Missed calls)
-- PiggyBank has no phone line either; it is not a hub business today, and would never be matched if it became one
update hub.setting set value = value || '["piggybank"]' where key = 'comms.off_line' and not value ? 'piggybank';

-- One row a missed call, made by the trigger below: when it is due, what it was about, who was told, which text went or why none did.
create table hub.missed_call (
  event_id    uuid primary key references hub.comms_event on delete cascade,
  thread_id   uuid not null references hub.phone_thread on delete cascade,
  status      text not null default 'waiting' check (status in ('waiting', 'working', 'held', 'done')),
  due_at      timestamptz not null,
  attempts    int not null default 0,
  claimed_at  timestamptz,
  topic       text check (topic ~ '^[a-z_]{2,30}$'),
  urgent      boolean not null default false,
  alerted_at  timestamptz,
  alerted_to  uuid[] not null default '{}',
  text_out_id uuid references hub.comms_text_out,
  no_text     text check (length(no_text) <= 200),
  created_at  timestamptz not null default now(),
  done_at     timestamptz
);
create index missed_call_due on hub.missed_call (due_at) where status <> 'done';
create index on hub.missed_call (thread_id, created_at desc);
create index on hub.missed_call (text_out_id);

-- Numbers that never get an automatic text. Staff numbers and the businesses' suppliers are read from the records and need no row.
create table hub.phone_no_auto (
  id       uuid primary key default gen_random_uuid(),
  e164     text not null unique check (e164 ~ '^\+[1-9][0-9]{6,14}$'),
  reason   text not null check (reason in ('supplier', 'staff', 'blocked', 'other')),
  added_by uuid references hub.staff,
  added_at timestamptz not null default now()
);
create index on hub.phone_no_auto (added_by);
insert into app.audit_exempt values ('missed_call', 'a log of missed calls and what was done; the call and the text are on the thread'),
  ('phone_no_auto', 'each change is audited as phone_no_auto, by its id and without the number');

-- an automatic text is signed only when somebody is on shift
alter table hub.comms_text_out alter column signed_by drop not null;

-- ------------------------------------------------------------------------------------------------ who answered, who is on shift
-- A person dealt with the caller: a call answered or placed, or a text a person wrote. A text sent by code is not that, nor is
-- the phone app's own "Sorry we missed your call".
create function app._by_person(e hub.comms_event) returns boolean language sql immutable set search_path = pg_catalog, public, pg_temp as $$
  select case when e.channel = 'call' then e.answered_at is not null or e.direction = 'out'
              else e.direction = 'out' and not e.by_code and coalesce(e.body, '') !~* '^\s*sorry,? we missed your call' end;
$$;

-- On shift: the hub is open in their browser (the calls heartbeat, or a signed-in session used in the last 10 minutes) and they
-- work the line. First the people of the caller's business, then whoever was seen last. Never a demo account.
create function app._on_shift(p_business text) returns table (staff_id uuid, first_name text) language sql stable security definer
set search_path = pg_catalog, public, pg_temp as $$
  select s.id, left(split_part(btrim(s.name), ' ', 1), 40) from hub.staff s
    cross join lateral (select greatest((select v.seen_at from hub.voice_presence v where v.staff_id = s.id and v.seen_at > now() - interval '3 minutes'),
      (select max(x.last_seen_at) from hub.session x where x.staff_id = s.id and x.aal = 'aal2' and x.revoked_at is null and x.expires_at > now()
          and x.last_seen_at > now() - interval '10 minutes')) as seen) l
   where s.status = 'active' and not s.is_demo and l.seen is not null and app._on_line(s.id)
   order by exists (select 1 from app._vis(s.id) v where v.business = p_business) desc, l.seen desc, s.id;
$$;

-- The line business a caller was filed under last; null when none knows them (TokenRocket and PiggyBank never count).
create function app._caller_biz(p_thread uuid) returns text language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select m.business from hub.phone_thread_match m where m.thread_id = p_thread and app._line_biz(m.business) order by m.filed_at desc, m.business limit 1;
$$;

-- ------------------------------------------------------------------------------------------------ a missed call waits for its turn
create function app._missed_queue() returns trigger language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_vm boolean := nullif(btrim(new.voicemail_text), '') is not null; v_calls int;
begin
  if app._by_person(new) then
    update hub.alert set cleared_at = now() where ext_id = 'hub:missed:' || new.thread_id and cleared_at is null and raised_at <= coalesce(new.answered_at, new.at);
    return null;
  end if;
  if new.channel <> 'call' or new.direction <> 'in' or not (new.status = 'missed' or v_vm)
     or new.at < now() - (case when v_vm then interval '24 hours' else interval '2 hours' end) then return null; end if;
  select count(*) into v_calls from hub.comms_event x where x.thread_id = new.thread_id and x.channel = 'call' and x.direction = 'in' and x.status = 'missed' and x.at > now() - interval '2 hours';
  -- three minutes for the voicemail's words to come; no wait once they are here, or on a third call in two hours
  insert into hub.missed_call (event_id, thread_id, due_at) values (new.id, new.thread_id, case when v_vm or v_calls >= 3 then now() else now() + interval '3 minutes' end)
  on conflict (event_id) do update set status = 'waiting', due_at = now(), attempts = 0, claimed_at = null
   where v_vm and (tg_op = 'INSERT' or new.voicemail_text is distinct from old.voicemail_text);
  return null;
exception when others then
  -- the call itself is never lost to this
  raise warning 'missed call % not queued: %', new.id, sqlerrm;
  return null;
end $$;
create trigger comms_event_missed after insert or update of status, answered_at, voicemail_text on hub.comms_event for each row execute function app._missed_queue();

-- ------------------------------------------------------------------------------------------------ what is due
-- Claims what is due: the voicemail's words and how often they called, never the number. A call a person dealt with is left alone.
create function app.missed_call_due(p_limit int default 10) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare m hub.missed_call; e hub.comms_event; v_vm text; v_skip text; v_out jsonb := '[]';
begin
  for m in select * from hub.missed_call q where q.due_at <= now() and (q.status in ('waiting', 'held') or (q.status = 'working' and q.claimed_at < now() - interval '10 minutes'))
            order by q.due_at limit greatest(1, least(p_limit, 50)) for update skip locked loop
    select * into e from hub.comms_event where id = m.event_id;
    v_vm := nullif(btrim(e.voicemail_text), '');
    v_skip := case
      when e.answered_at is not null or e.handled_at is not null or exists (select 1 from hub.comms_event x where x.thread_id = m.thread_id and x.at > e.at and app._by_person(x)) then 'a person dealt with it'
      when exists (select 1 from hub.phone_no_auto n join hub.phone_thread t on t.e164 = n.e164 where t.id = m.thread_id and n.reason = 'blocked') then 'a blocked number'
      -- the last call is the one answered
      when v_vm is null and exists (select 1 from hub.comms_event x where x.thread_id = m.thread_id and x.channel = 'call' and x.direction = 'in' and x.at > e.at) then 'they called again'
      when m.attempts >= 3 then 'it could not be handled automatically' end;
    if v_skip is not null then
      update hub.missed_call set status = 'done', done_at = now(), no_text = v_skip where event_id = m.event_id;
      if m.attempts >= 3 and v_skip like 'it could not%' then perform app._missed_alert(m.event_id, 'unread', 'A missed call the hub could not handle'); end if;
      continue;
    end if;
    update hub.missed_call set status = 'working', attempts = attempts + 1, claimed_at = clock_timestamp() where event_id = m.event_id returning * into m;
    v_out := v_out || jsonb_build_object('id', m.event_id, 'claim', extract(epoch from m.claimed_at)::text, 'voicemail', left(v_vm, 4000),
      'calls', (select count(*) from hub.comms_event x where x.thread_id = m.thread_id and x.channel = 'call' and x.direction = 'in' and x.status = 'missed' and x.at > now() - interval '2 hours'));
  end loop;
  return v_out;
end $$;

-- ------------------------------------------------------------------------------------------------ a person, at once
-- One urgent hub alert on the caller, and an email and a phone alert to each person on shift; nobody on shift: the owner. The
-- same caller and subject is told once in two hours. The email and the phone alert carry no number and no voicemail words.
create function app._missed_alert(p_event uuid, p_topic text, p_what text) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare m hub.missed_call; t hub.phone_thread; v_biz text; v_to uuid[]; v uuid; v_url text; v_hub text := app._welcome_url();
begin
  select * into m from hub.missed_call where event_id = p_event;
  if not coalesce((app._setting('comms.missed_alerts') #>> '{}')::boolean, false)
     or exists (select 1 from hub.missed_call x where x.thread_id = m.thread_id and x.topic = p_topic and x.alerted_at > now() - interval '2 hours') then return; end if;
  select * into t from hub.phone_thread where id = m.thread_id;
  v_biz := app._caller_biz(t.id); v_url := '/phone?thread=' || t.id;
  v_to := array(select o.staff_id from app._on_shift(v_biz) o);
  if cardinality(v_to) = 0 then v_to := array(select s.id from hub.staff s where s.is_owner and s.status = 'active'); end if;
  v_biz := coalesce(v_biz, (select x.slug from hub.business x where x.slug = 'almash'), (select x.slug from hub.business x where app._line_biz(x.slug) order by x.sort, x.slug limit 1));
  if v_biz is not null then
    delete from hub.alert_seen s where s.ext_id = 'hub:missed:' || t.id;
    insert into hub.alert (business, ext_id, severity, title, detail, url, raised_at)
    values (v_biz, 'hub:missed:' || t.id, 'urgent', 'A caller needs a person now: ' || p_what,
            'From ' || coalesce(t.contact_name, app._line_name(t.person_id), t.e164) || '. Open the thread and call back. This clears when somebody calls or texts them.', v_url, now())
    on conflict (business, ext_id) do update set title = excluded.title, detail = excluded.detail, raised_at = now(), cleared_at = null, synced_at = now();
  end if;
  foreach v in array v_to loop
    perform app._mail(v, 'staff_missed_call_urgent', 'A caller needs a person now', 'A caller needs a person now',
      array[p_what || '.', 'Nobody answered their call. Open the thread, read the voicemail if there is one, and call back.'],
      'Open the caller', left(v_hub, length(v_hub) - length('/welcome')) || v_url, 'missed:' || p_event || ':' || p_topic || ':' || v);
    insert into hub.push_outbox (staff_id, title, body, url, dedupe_key)
    values (v, 'A caller needs a person now', p_what || '. Open the thread and call back.', v_url, 'missed:' || p_event || ':' || p_topic || ':' || v) on conflict (dedupe_key) do nothing;
  end loop;
  update hub.missed_call set alerted_at = now(), alerted_to = v_to, topic = p_topic, urgent = true where event_id = p_event;
end $$;

-- ------------------------------------------------------------------------------------------------ the text, or why not
-- Null inside the hours automatic texts may go (alerts.text_hours, Toronto time), else when they next may.
create function app._text_hours_next(p_now timestamptz) returns timestamptz language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select case when l.t::time >= h.f and l.t::time < h.u then null
              else ((l.t::date + case when l.t::time < h.f then 0 else 1 end) + h.f) at time zone h.tz end
    from (select coalesce((v ->> 'from')::time, '09:00') as f, coalesce((v ->> 'to')::time, '21:00') as u, coalesce(v ->> 'tz', 'America/Toronto') as tz
            from (select app._setting('alerts.text_hours') as v) s) h, lateral (select p_now at time zone h.tz as t) l;
$$;
-- Why a missed caller gets no automatic text; null when one may go.
create function app._missed_no_text(p_event uuid, p_body text) returns text language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select case
    when p_body is null then 'this call needs a person, not a text'
    when t.marketing_opt_out_at is not null then 'they texted STOP'
    when n.reason is not null then 'the number is on the never-text list (' || n.reason || ')'
    when exists (select 1 from hub.staff s where s.phone_e164 = t.e164) then 'a staff number'
    when exists (select 1 from hub.person_key k join hub.person_link l on l.person_id = k.person_id where k.kind = 'phone' and k.value_norm = t.e164 and l.kind = 'supplier')
      or exists (select 1 from hub.person_key k join hub.person_link_suggestion g on g.person_id = k.person_id and g.decided is distinct from 'rejected'
                   join hub.person_link l on l.business = g.business and l.customer_id = g.customer_id where k.kind = 'phone' and k.value_norm = t.e164 and l.kind = 'supplier') then 'a supplier'
    when t.e164 !~ '^\+1[2-9][0-9]{9}$' or t.e164 ~ '^\+1(800|833|844|855|866|877|888)' then 'automatic texts do not go to this kind of number'
    when e.at < now() - interval '16 hours' then 'the call was too long ago'
    when exists (select 1 from hub.business b where p_body ~* ('\m' || regexp_replace(b.name, '([^[:alnum:] ])', '\\\1', 'g') || '\M')) then 'the words name a business'
    when exists (select 1 from hub.comms_text_out o where o.thread_id = t.id and o.staff_id is null and o.status <> 'failed' and o.created_at >= d.today)
      or exists (select 1 from hub.comms_event x where x.thread_id = t.id and x.channel = 'text' and x.direction = 'out' and not app._by_person(x) and x.at >= d.today)
      then 'they already had an automatic text today'
    when not coalesce((app._setting('comms.missed_texts') #>> '{}')::boolean, false) then 'automatic texts are off' end
    from hub.comms_event e join hub.phone_thread t on t.id = e.thread_id left join hub.phone_no_auto n on n.e164 = t.e164,
         lateral (select date_trunc('day', now() at time zone 'America/Toronto') at time zone 'America/Toronto' as today) d
   where e.id = p_event;
$$;

-- What the code decided. p: id, claim (from missed_call_due: an older run that lost the call changes nothing), topic, what (the
-- alert's words), urgent, text (null: none may be written). Answers {send: {id, from, to, body}} for the one text to send, or {send: null}.
create function app.missed_call_done(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare m hub.missed_call; t hub.phone_thread; o hub.comms_text_out; v_no text; v_open timestamptz; v_signer text; v_body text := nullif(btrim(p ->> 'text'), '');
begin
  select * into m from hub.missed_call where event_id = (p ->> 'id')::uuid and status = 'working' and extract(epoch from claimed_at)::text = p ->> 'claim' for update;
  if m.event_id is null then return jsonb_build_object('send', null); end if;
  -- two calls of one number are decided one after the other
  select * into t from hub.phone_thread where id = m.thread_id for update;
  if coalesce((p ->> 'urgent')::boolean, false) then perform app._missed_alert(m.event_id, p ->> 'topic', left(p ->> 'what', 100)); end if;
  v_no := app._missed_no_text(m.event_id, v_body);
  if v_no is null then
    v_open := app._text_hours_next(now());
    if v_open is null then
      select x.first_name into v_signer from app._on_shift(app._caller_biz(t.id)) x where x.first_name <> '' limit 1;
      v_body := v_body || case when v_signer is not null then E'\n- ' || v_signer else '' end;
      insert into hub.comms_text_out (business, idem_key, thread_id, line_id, kind, text_length, signed_by, about_kind, about_id, body)
      values (null, 'missed:' || m.event_id, t.id, t.line_id, 'transactional', length(v_body), v_signer, 'missed_call', m.event_id::text, v_body) returning * into o;
    end if;
  end if;
  update hub.missed_call set topic = p ->> 'topic', urgent = urgent or coalesce((p ->> 'urgent')::boolean, false), no_text = v_no, text_out_id = coalesce(o.id, text_out_id), attempts = 0,
         status = case when v_open is not null then 'held' else 'done' end, due_at = coalesce(v_open, due_at), done_at = case when v_open is null then now() end
   where event_id = m.event_id;
  return jsonb_build_object('send', case when o.id is not null then jsonb_build_object('id', o.id, 'from', (select l.e164 from hub.comms_line l where l.id = t.line_id), 'to', t.e164, 'body', o.body) end);
end $$;

-- ------------------------------------------------------------------------------------------------ the Phone page
create function app.missed_call_settings(p_staff uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select jsonb_build_object('alerts', coalesce((app._setting('comms.missed_alerts') #>> '{}')::boolean, false), 'texts', coalesce((app._setting('comms.missed_texts') #>> '{}')::boolean, false),
    'hours', app._setting('alerts.text_hours'), 'on_shift', (select coalesce(jsonb_agg(o.first_name), '[]') from app._on_shift(null) o),
    'never', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'number', n.e164, 'reason', n.reason) order by n.added_at desc), '[]') from hub.phone_no_auto n))
   where app._on_line(p_staff);
$$;
create function app.missed_call_set(p_actor uuid, p_what text, p_on boolean) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if p_what is null or p_what not in ('alerts', 'texts') or p_on is null then raise exception 'That switch is not known.' using errcode = '22023'; end if;
  perform app.setting_save(p_actor, 'comms.missed_' || p_what, to_jsonb(p_on));
end $$;
-- Anyone on the line may put a number on the never-text list or take it off (p_thread: that caller; else p_number).
create function app.phone_no_auto_set(p_staff uuid, p_thread uuid, p_number text, p_reason text, p_on boolean) returns void language plpgsql security definer
set search_path = pg_catalog, public, pg_temp as $$
declare v_e164 text := coalesce((select t.e164 from hub.phone_thread t where t.id = p_thread), p_number); v_id uuid;
begin
  if not app._on_line(p_staff) then raise exception 'You do not work the shared line.' using errcode = '42501'; end if;
  if v_e164 is null or v_e164 !~ '^\+[1-9][0-9]{6,14}$' then raise exception 'That phone number is not valid.' using errcode = '22023'; end if;
  if p_on and coalesce(p_reason, '') not in ('supplier', 'staff', 'blocked', 'other') then raise exception 'Choose why this number gets no automatic text.' using errcode = '22023'; end if;
  perform app._act(p_staff);
  if p_on then
    insert into hub.phone_no_auto (e164, reason, added_by) values (v_e164, p_reason, p_staff) on conflict (e164) do update set reason = excluded.reason, added_by = excluded.added_by returning id into v_id;
  else
    delete from hub.phone_no_auto where e164 = v_e164 returning id into v_id;
  end if;
  if v_id is not null then perform app._audit_write('phone_no_auto', null, 'phone_no_auto', v_id::text, jsonb_build_object('on', p_on, 'reason', p_reason)); end if;
end $$;

-- the thread shows what was done about a missed call, and whether the number is on the never-text list
select pg_temp.patch_fn('app.comms_thread(uuid,uuid)'::regprocedure, $o$e.voicemail_text, e.voicemail_url
                 from hub.comms_event e$o$, $n$e.voicemail_text, e.voicemail_url,
                 (select jsonb_build_object('status', m.status, 'urgent', m.urgent, 'no_text', m.no_text, 'text', (select o.status from hub.comms_text_out o where o.id = m.text_out_id),
                    'told', (select coalesce(jsonb_agg(split_part(btrim(s.name), ' ', 1) order by s.name), '[]') from hub.staff s where s.id = any (m.alerted_to)))
                    from hub.missed_call m where m.event_id = e.id) as missed
                 from hub.comms_event e$n$);
select pg_temp.patch_fn('app.comms_thread(uuid,uuid)'::regprocedure, $o$'contact_name', t.contact_name,$o$,
  $n$'contact_name', t.contact_name, 'no_auto', (select n.reason from hub.phone_no_auto n where n.e164 = t.e164),$n$);

-- ------------------------------------------------------------------------------------------------ a text sent by code answers nobody
select pg_temp.patch_fn('app.portal_unanswered(uuid)'::regprocedure,
  $o$where o.thread_id = t.id and o.direction = 'out' and o.at > e.at)$o$, $n$where o.thread_id = t.id and o.direction = 'out' and app._by_person(o) and o.at > e.at)$n$);
-- the delivery report may land before the sender's own answer: the text is still one sent by code
select pg_temp.patch_fn('app.comms_text_done(uuid,text,text)'::regprocedure,
  $o$do update set body = coalesce(hub.comms_event.body, excluded.body);$o$, $n$do update set body = coalesce(hub.comms_event.body, excluded.body), by_code = o.staff_id is null;$n$);

insert into hub.tech_update (title, summary) values ('Missed calls that cannot wait reach a person at once',
  'A voicemail that says somebody is locked out, hurt, stranded or left waiting, or a third call in two hours, alerts everyone on shift at once; with nobody on shift it goes to the owner. Automatic texts to missed callers are ready and off: the owner turns them on under Phone, Missed calls.');

select app._lock_tables();
select app.attach_audit();
revoke all on function app._by_person(hub.comms_event), app._on_shift(text), app._caller_biz(uuid), app._missed_queue(), app._missed_alert(uuid,text,text), app._text_hours_next(timestamptz),
  app._missed_no_text(uuid,text), app.missed_call_due(int), app.missed_call_done(jsonb), app.missed_call_settings(uuid), app.missed_call_set(uuid,text,boolean),
  app.phone_no_auto_set(uuid,uuid,text,text,boolean) from public;
-- by name, not app._grant_server() (0028)
grant execute on function app.missed_call_due(int), app.missed_call_done(jsonb), app.missed_call_settings(uuid), app.missed_call_set(uuid,text,boolean),
  app.phone_no_auto_set(uuid,uuid,text,text,boolean) to hub_app;
