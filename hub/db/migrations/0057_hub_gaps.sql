-- 0057 (REQ-150): five gaps of the hub against the reference platform. docs/changes/hub-0057.md. Tests: hub/db/tests/47_hub_gaps.sql.
--  1. The owner corrects a staff member's phone number; three texts in a row that did not arrive there make one alert.
--  2. A text the phone company could not deliver raises one alert that opens the thread, never one per text.
--  3. A call to one person: the portal, then the phone on their account (press 1), each call logged, one alert when nothing rang.
--     The check of the phone webhook keeps its result here.
--  4. The call pop-up: a result, a next step and a call-back date make one To do; a person's own outgoing call opens it.
--  5. Interviews: reminders, and what to do with somebody who did not come.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ------------------------------------------------------------------------------------------------ alerts only the owner can act on
-- Everybody who gets an alert can open its page (REQ-156). The Staff page and the card of the line are the owner's, so an alert that
-- opens them has the role hub_owner, which no business has: admins do not get it.
create function app._row_visible(p_role text, v_role text, v_admin boolean, p_staff uuid) returns boolean language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select case when p_role = 'hub_owner' then exists (select 1 from hub.staff s where s.id = p_staff and s.is_owner and s.status = 'active') else app._row_visible(p_role, v_role, v_admin) end;
$$;
do $$
declare r record; n int := 0;
begin
  for r in select p.oid, pg_get_functiondef(p.oid) as d from pg_proc p join pg_namespace x on x.oid = p.pronamespace
            where x.nspname = 'app' and p.prokind = 'f' and p.prosrc like '%app.\_row\_visible(a.role, v.role, v.is\_admin)%' loop
    execute replace(r.d, 'app._row_visible(a.role, v.role, v.is_admin)', 'app._row_visible(a.role, v.role, v.is_admin, p_staff)');
    n := n + 1;
  end loop;
  if n < 5 then raise exception 'only % lists of alerts were found', n; end if;
end $$;
create function app._owner_alert(p_ext_id text, p_severity text, p_title text, p_detail text, p_url text) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  perform app._hub_alert(p_ext_id, p_severity, p_title, p_detail, p_url);
  update hub.alert set role = 'hub_owner' where ext_id = p_ext_id and role is distinct from 'hub_owner';
end $$;

-- ------------------------------------------------------------------------------------------------ 1. a staff member's number
create function app.staff_phone_set(p_actor uuid, p_staff uuid, p_phone text, p_reason text) returns void language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
declare s hub.staff; v_phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g'); v_why text := btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g')); v_audit bigint;
begin
  perform app._require_owner(p_actor);
  if v_phone ~ '^1?[2-9][0-9]{9}$' then v_phone := '+1' || right(v_phone, 10); end if;
  if v_phone !~ '^\+[1-9][0-9]{6,14}$' then raise exception 'Write the mobile number with its area code, and + and the country code outside Canada.' using errcode = '22023'; end if;
  if length(v_why) not between 5 and 200 then raise exception 'Say why the number changes, in a few words.' using errcode = '22023'; end if;
  select * into s from hub.staff where id = p_staff and status in ('active', 'invited') for update;
  if not found then raise exception 'That person does not work here now.' using errcode = 'P0002'; end if;
  if s.phone_e164 = v_phone then raise exception 'That is already their number.' using errcode = '22023'; end if;
  if exists (select 1 from hub.comms_line where e164 = v_phone) then raise exception 'That is our own line, not a mobile number.' using errcode = '22023'; end if;
  perform app._act(p_actor);
  update hub.staff set phone_e164 = v_phone where id = s.id;
  v_audit := app._audit_write('staff_phone_corrected', null, 'staff', s.id::text, jsonb_build_object('reason', v_why, 'ends_in', right(v_phone, 4)));
  perform app._mail(s.id, 'staff_phone_corrected', 'Your mobile number at Almash was changed', 'Your mobile number was changed',
    array['Hi ' || split_part(s.name, ' ', 1) || ', the owner changed the mobile number on your account. It now ends in ' || right(v_phone, 4) || '.', 'Why: ' || v_why, 'Is it wrong? Change it yourself in your settings.'],
    'Check my number', app._hub_url() || '/preferences#details', 'staff-phone:' || v_audit);
end $$;

-- The last three texts to their number whose fate is known did not arrive, and a text did arrive somewhere else since then (when none
-- arrives anywhere the number is not at fault). One alert; it stays one while it is open.
create function app._staff_phone_check(p_staff uuid) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare s hub.staff; v_n int; v_lost int; v_since timestamptz;
begin
  select * into s from hub.staff where id = p_staff and status = 'active' and not is_demo and phone_e164 is not null;
  if not found then return; end if;
  select count(*), count(*) filter (where x.status = 'failed'), min(x.at) into v_n, v_lost, v_since from (
    select e.status, e.at from hub.comms_event e join hub.phone_thread t on t.id = e.thread_id
     where t.e164 = s.phone_e164 and e.channel = 'text' and e.direction = 'out' and e.status in ('delivered', 'failed') order by e.at desc, e.created_at desc limit 3) x;
  if v_n < 3 or v_lost < 3 or not exists (select 1 from hub.comms_event e where e.channel = 'text' and e.direction = 'out' and e.status = 'delivered' and e.at >= v_since) then return; end if;
  perform app._owner_alert('hub:staff-phone:' || s.id, 'warn', 'Texts to ' || s.name || ' do not arrive: the number needs fixing',
    'The last three texts to the number ending ' || right(s.phone_e164, 4) || ' were not delivered. Ask for the new number and change it here. This clears when a text arrives or the number changes.', '/staff?who=' || s.id || '#who');
end $$;
create function app._staff_phone_moved() returns trigger language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  perform app._hub_alert_clear('hub:staff-phone:' || new.id);
  perform app._hub_alert_clear('hub:ring:' || new.id);
  return null;
end $$;
create trigger staff_phone_moved after update of phone_e164, status on hub.staff for each row
  when (new.phone_e164 is distinct from old.phone_e164 or (new.status <> old.status and new.status <> 'active')) execute function app._staff_phone_moved();

-- ------------------------------------------------------------------------------------------------ 2. a text that did not arrive
-- One alert a number, opening its thread, under the business that sent the text. Five numbers in an hour and nothing delivered since:
-- the line is at fault, so one alert for all. It clears when a text arrives there, they write or call, or we call them.
create function app._text_fate() returns trigger language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare t hub.phone_thread; v_staff uuid[]; v uuid; v_biz text; v_from text; v_many int; v_ext text := 'hub:text-failed:' || new.thread_id;
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status and new.answered_at is not distinct from old.answered_at then return null; end if;
  if new.at < now() - interval '1 day' then return null; end if;      -- an old record read again tells nobody anything
  select * into t from hub.phone_thread where id = new.thread_id;
  if new.channel = 'call' or new.direction = 'in' then
    if new.direction = 'in' and new.channel = 'text' or new.answered_at is not null or new.direction = 'out' then perform app._hub_alert_clear(v_ext); end if;
    return null;
  end if;
  v_staff := array(select s.id from hub.staff s where s.phone_e164 = t.e164 and s.status = 'active' order by s.id);
  if new.status = 'delivered' then
    perform app._hub_alert_clear('hub:texts-failing');
    if not exists (select 1 from hub.comms_event e where e.thread_id = t.id and e.channel = 'text' and e.direction = 'out' and e.status = 'failed' and e.at > new.at) then
      perform app._hub_alert_clear(v_ext);
      foreach v in array v_staff loop perform app._hub_alert_clear('hub:staff-phone:' || v); end loop;
    end if;
    return null;
  end if;
  if cardinality(v_staff) > 0 then       -- a staff number: only three in a row are worth a person's time
    foreach v in array v_staff loop perform app._staff_phone_check(v); end loop;
    return null;
  end if;
  select count(distinct e.thread_id) into v_many from hub.comms_event e where e.channel = 'text' and e.direction = 'out' and e.status = 'failed' and e.at > now() - interval '1 hour';
  if v_many >= 5 and not exists (select 1 from hub.comms_event e where e.channel = 'text' and e.direction = 'out' and e.status = 'delivered' and e.at > now() - interval '1 hour') then
    perform app._hub_alert('hub:texts-failing', 'urgent', 'Texts are not arriving', 'In the last hour texts to ' || v_many || ' numbers were not delivered and none was. Look at Quo (Settings, Messaging). This clears with the next text that arrives.', '/phone?channel=text');
    return null;
  end if;
  if exists (select 1 from hub.alert a where a.ext_id = v_ext and a.cleared_at is null) then return null; end if;
  select o.business into v_from from hub.comms_text_out o where o.thread_id = t.id and (o.ext_id = new.ext_id or 'out:' || o.id = new.ext_id) limit 1;
  v_biz := coalesce(v_from, app._caller_biz(t.id), (select b.slug from hub.business b where app._line_biz(b.slug) order by (b.slug = 'almash') desc, b.sort, b.slug limit 1));
  if v_biz is null then return null; end if;
  delete from hub.alert_seen s where s.ext_id = v_ext;
  insert into hub.alert (business, ext_id, severity, title, detail, url, raised_at)
  values (v_biz, v_ext, 'warn', left('A text to ' || coalesce(t.contact_name, app._line_name(t.person_id), t.e164) || ' did not arrive', 200),
    'The phone company did not deliver it. ' || coalesce((select b.name from hub.business b where b.slug = v_from) || ' sent it and still counts it as sent. ', '')
      || 'Open the thread, read what they missed, and call or email them. This clears when a text arrives, they answer, or somebody calls them.', '/phone?thread=' || t.id, now())
  on conflict (business, ext_id) do update set title = excluded.title, detail = excluded.detail, raised_at = now(), cleared_at = null, synced_at = now();
  return null;
exception when others then
  raise warning 'text fate of % not read: %', new.id, sqlerrm;      -- the event itself is always kept
  return null;
end $$;
create trigger comms_event_fate after insert or update of status, answered_at on hub.comms_event for each row
  when (new.channel = 'call' or new.direction = 'in' or new.status in ('delivered', 'failed')) execute function app._text_fate();

-- ------------------------------------------------------------------------------------------------ 3. a call to one person
-- No caller number is kept here: the call itself is on the number's thread (hub.comms_event, ext_id twilio:<call_sid>).
create table hub.person_call (
  call_sid     text primary key check (call_sid ~ '^CA[0-9a-fA-F]{32}$'),
  staff_id     uuid not null references hub.staff on delete cascade,
  started_at   timestamptz not null default now(),
  leg          text check (leg in ('portal', 'phone')),
  leg_at       timestamptz,
  rang_seconds int not null default 0 check (rang_seconds >= 0),
  accepted_at  timestamptz,
  answered_on  text check (answered_on in ('portal', 'phone')),
  outcome      text not null default 'ringing' check (outcome in ('ringing', 'answered', 'missed', 'hung_up')),
  ended_at     timestamptz
);
create index on hub.person_call (staff_id, started_at desc);
create index person_call_open on hub.person_call (started_at) where outcome = 'ringing';
insert into app.audit_exempt values ('person_call', 'a log of calls to one person; the call is on the number''s thread');

-- The phone on their account: Canada or the United States only (other +1 countries cost more), never our own line, never the caller's.
create function app._ring_phone(p_staff uuid, p_from text) returns text language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select s.phone_e164 from hub.staff s where s.id = p_staff and s.phone_e164 ~ '^\+1[2-9][0-9]{9}$' and s.phone_e164 is distinct from p_from
     and substr(s.phone_e164, 3, 3) not in ('242','246','264','268','284','345','441','473','649','658','664','721','758','767','784','809','829','849','868','869','876','900')
     and not exists (select 1 from hub.comms_line l where l.e164 = s.phone_e164);
$$;

-- What the phone service reports about one such call. kind: start, ringing (a leg rings), ring_end, accepted (they pressed 1), end.
create function app.person_call(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare c hub.person_call; s hub.staff; v_sid text := coalesce(p ->> 'call_sid', ''); v_leg text := p ->> 'leg'; v_from text := p ->> 'from'; v_secs int; v_set jsonb := app.voice_settings();
begin
  if v_sid !~ '^CA[0-9a-fA-F]{32}$' then return jsonb_build_object('ok', false); end if;
  if p ->> 'kind' = 'start' then
    select * into s from hub.staff where id::text = lower(p ->> 'staff') and status = 'active' and not is_demo;
    if s.id is null or not (v_set ->> 'calls')::boolean or not app._on_line(s.id) then return jsonb_build_object('ok', false); end if;
    delete from hub.person_call where started_at < now() - interval '90 days';
    insert into hub.person_call (call_sid, staff_id, leg, leg_at) values (v_sid, s.id, 'portal', clock_timestamp()) on conflict (call_sid) do nothing;
  end if;
  select * into c from hub.person_call where call_sid = v_sid for update;
  if c.call_sid is null then return jsonb_build_object('ok', false); end if;
  select * into s from hub.staff where id = c.staff_id;
  if c.outcome = 'ringing' then
    if p ->> 'kind' = 'ringing' and v_leg in ('portal', 'phone') then
      update hub.person_call set leg = v_leg, leg_at = clock_timestamp() where call_sid = v_sid;
    elsif p ->> 'kind' in ('ring_end', 'accepted') then
      -- a portal nobody has open, or a phone that is off, ends at once: only a ring of some length was heard. Declined was seen too
      v_secs := greatest(case when c.leg = v_leg then extract(epoch from clock_timestamp() - c.leg_at)::int else 0 end, case when (p ->> 'declined')::boolean then 5 else 0 end);
      update hub.person_call set rang_seconds = greatest(rang_seconds, v_secs), leg = null, leg_at = null, accepted_at = case when p ->> 'kind' = 'accepted' then now() else accepted_at end where call_sid = v_sid;
    elsif p ->> 'kind' = 'end' and p ->> 'outcome' in ('answered', 'missed', 'hung_up') then
      update hub.person_call set outcome = p ->> 'outcome', answered_on = case when p ->> 'outcome' = 'answered' then v_leg end, ended_at = now() where call_sid = v_sid returning * into c;
      if c.outcome = 'missed' and c.rang_seconds < 5 then
        perform app._owner_alert('hub:ring:' || s.id, 'warn', 'A call to ' || s.name || ' rang nowhere', case when app._ring_phone(s.id, null) is null
            then 'The caller heard the no-answer message. The portal was closed and no Canada or US mobile number is on the account: add one here.'
            else 'The caller heard the no-answer message. The portal was closed and the phone on the account did not ring: check the number here, and that the phone is on.' end
          || ' The caller is under Phone, missed calls. This clears with their next call that rings.', '/staff?who=' || s.id || '#who');
      elsif c.outcome = 'answered' or c.rang_seconds >= 5 then perform app._hub_alert_clear('hub:ring:' || s.id);
      end if;
    end if;
    select * into c from hub.person_call where call_sid = v_sid;
  end if;
  return v_set || jsonb_build_object('ok', true, 'staff_id', s.id, 'outcome', c.outcome, 'accepted', c.accepted_at is not null, 'phone', case when c.outcome = 'ringing' then app._ring_phone(s.id, v_from) end,
    'who', coalesce((select d.display_name from hub.person_key k join hub.person d on d.id = k.person_id where k.kind = 'phone' and k.value_norm = v_from limit 1), v_from, 'A caller'));
end $$;
-- A call whose end was never reported is missed, not ringing for ever.
create function app.person_calls_close() returns int language sql security definer set search_path = pg_catalog, public, pg_temp as $$
  with x as (update hub.person_call set outcome = case when accepted_at is not null then 'answered' else 'missed' end, answered_on = case when accepted_at is not null then 'phone' end, ended_at = now()
              where outcome = 'ringing' and started_at < now() - interval '4 hours' returning 1) select count(*)::int from x;
$$;
-- The Staff page's card of one person: their number, where a call to them rings, and the last calls.
create function app.staff_calls(p_actor uuid, p_staff uuid) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  perform app._require_owner(p_actor);
  return jsonb_build_object('rings_phone', app._ring_phone(p_staff, null) is not null, 'on_line', app._on_line(p_staff),
    'calls', (select coalesce(jsonb_agg(x order by x.started_at desc), '[]') from (select c.started_at, c.outcome, c.answered_on, c.rang_seconds from hub.person_call c where c.staff_id = p_staff order by c.started_at desc limit 10) x));
end $$;

-- The phone webhook: on, put on again by the hub, or off. Off is one urgent alert; put on again stays visible for a day, because
-- calls and texts of the time in between may be missing here.
alter table hub.comms_quo_state add column webhook_checked_at timestamptz;
create function app.quo_webhook_checked(p_state text, p_note text default null) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if p_state not in ('on', 'fixed', 'off') then raise exception 'Not a webhook state.' using errcode = '22023'; end if;
  update hub.comms_quo_state set webhook_checked_at = now() where id;
  if p_state = 'on' then
    update hub.alert set cleared_at = now() where ext_id = 'hub:quo-webhook' and cleared_at is null and (severity = 'urgent' or raised_at < now() - interval '1 day');
  elsif p_state = 'fixed' then
    perform app._owner_alert('hub:quo-webhook', 'warn', 'The phone link had stopped, and is on again', 'Quo had switched off the link that brings calls and texts here. The hub put it on again. Look in Quo for calls and texts of the last hours that are not here.', '/phone#line');
  else
    perform app._owner_alert('hub:quo-webhook', 'urgent', 'Calls and texts do not reach the hub', 'The link with Quo is off and could not be put on again: ' || coalesce(nullif(left(p_note, 200), ''), 'no reason given') || ' Press Connect Quo again on the Phone page. Until then answer in the Quo app.', '/phone#line');
  end if;
end $$;
select pg_temp.patch_fn('app.quo_status(uuid)'::regprocedure, $o$'webhook_at', s.webhook_at,$o$, $n$'webhook_at', s.webhook_at, 'checked_at', s.webhook_checked_at,$n$);

-- ------------------------------------------------------------------------------------------------ 4. the call pop-up
-- It opens for everyone on a call that comes in, for one person on a call to them, and for the caller on a call they placed.
select pg_temp.patch_fn('app.comms_ringing(uuid)'::regprocedure, $o$((e.status = 'ringing' and e.at > now() - interval '3 minutes')$o$,
  $n$((e.direction = 'in' and e.status = 'ringing' and e.at > now() - interval '3 minutes'
           and not exists (select 1 from hub.person_call c where 'twilio:' || c.call_sid = e.ext_id and c.staff_id <> p_staff))
      or (e.direction = 'out' and e.ended_at is null and e.at > now() - interval '2 hours'
           and exists (select 1 from hub.voice_call v where 'voice:' || v.id = e.ext_id and v.staff_id = p_staff and v.status = 'connected'))$n$);

-- p: {thread, event, business, text, result, next_step, callback_at}. The note says it all; a next step or a date is one To do a caller,
-- with the person who wrote it. Having spoken to them, or a wrong number, closes the one that was open.
create function app.call_follow_up(p_staff uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_thread uuid := (p ->> 'thread')::uuid; v_text text := nullif(btrim(p ->> 'text'), ''); v_next text := nullif(btrim(regexp_replace(coalesce(p ->> 'next_step', ''), '\s+', ' ', 'g')), '');
  v_result text := nullif(p ->> 'result', ''); v_at timestamptz := (p ->> 'callback_at')::timestamptz; v_biz text := nullif(p ->> 'business', ''); v_who text; v_ext text := 'hub:callback:' || (p ->> 'thread'); v_note bigint;
  v_words constant jsonb := '{"spoke": "Spoke with them", "no_answer": "No answer", "left_message": "Left a message", "call_back": "They asked us to call back", "wrong_number": "Wrong number"}';
begin
  if coalesce(v_text, v_result, v_next) is null and v_at is null then raise exception 'Write a note, or pick a result.' using errcode = '22023'; end if;
  if v_result is not null and not v_words ? v_result then raise exception 'Pick a result from the list.' using errcode = '22023'; end if;
  if length(v_next) > 200 then raise exception 'Keep the next step under 200 characters.' using errcode = '22023'; end if;
  if v_at <= now() then raise exception 'The call-back time has passed. Pick a later one.' using errcode = '22023'; end if;
  if v_at > now() + interval '1 year' then raise exception 'Pick a call-back time within a year.' using errcode = '22023'; end if;
  if v_result = 'call_back' and v_at is null then raise exception 'Pick when to call them back.' using errcode = '22023'; end if;
  -- checks the person, the thread, the call and the business, and takes the call off the Unanswered desk
  v_note := app.comms_note_add(p_staff, v_thread, (p ->> 'event')::uuid, v_biz, left(concat_ws(E'\n', v_text, v_words ->> v_result || '.', 'Next: ' || v_next,
    'Call back ' || to_char(v_at at time zone 'America/Toronto', 'FMDay, FMMonth FMDD "at" FMHH12:MI am') || ' Toronto time.'), 4000));
  if v_next is not null or v_at is not null then
    v_biz := coalesce(v_biz, (select m.business from hub.phone_thread_match m join app._vis(p_staff) v on v.business = m.business where m.thread_id = v_thread and app._line_biz(m.business) order by m.filed_at desc, m.business limit 1),
      (select v.business from app._vis(p_staff) v join hub.business b on b.slug = v.business where app._line_biz(v.business) order by (b.slug = 'almash') desc, b.sort, b.slug limit 1));
    select coalesce(t.contact_name, app._line_name(t.person_id), t.e164) into v_who from hub.phone_thread t where t.id = v_thread;
    update hub.todo set status = 'done', closed_at = now(), snoozed_until = null where ext_id = v_ext and business <> v_biz and status <> 'done';
    insert into hub.todo (business, ext_id, kind, title, detail, priority, due_at, assignee, status, url, opened_at)
    values (v_biz, v_ext, 'callback', left(case when v_at is null then 'Follow up with ' else 'Call back ' end || v_who, 200), v_next, 2, v_at, p_staff, 'open', '/phone?thread=' || v_thread, now())
    on conflict (business, ext_id) do update set title = excluded.title, detail = excluded.detail, due_at = excluded.due_at, assignee = excluded.assignee, status = 'open', opened_at = now(), closed_at = null, snoozed_until = null, synced_at = now();
  elsif v_result in ('spoke', 'wrong_number') then
    update hub.todo set status = 'done', closed_at = now(), snoozed_until = null where ext_id = v_ext and status <> 'done';
  end if;
  return jsonb_build_object('note', v_note, 'todo', v_next is not null or v_at is not null);
end $$;
create index todo_ext_id_callback on hub.todo (ext_id) where ext_id like 'hub:callback:%';
select pg_temp.patch_fn('app.call_popup(uuid,uuid)'::regprocedure, $o$    'line_businesses', ($o$, $n$    'follow_up', (select jsonb_build_object('title', d.title, 'next_step', d.detail, 'at', d.due_at, 'who', s.name) from hub.todo d left join hub.staff s on s.id = d.assignee
                   where d.ext_id like 'hub:callback:%' and d.ext_id = 'hub:callback:' || (select thread_id from ev) and d.status <> 'done' and d.business in (select business from app._vis(p_staff)) limit 1),
    'line_businesses', ($n$);

-- ------------------------------------------------------------------------------------------------ 5. interviews
-- A reminder carries its own link, because only the invite's email holds the first one: both open the same call.
alter table hub.call_guest add column more_hashes text[] not null default '{}';
select pg_temp.patch_fn('app.meet_guest(text)'::regprocedure, $o$where token_hash = encode(digest(p_token, 'sha256'), 'hex');$o$,
  $n$where token_hash = encode(digest(p_token, 'sha256'), 'hex') or more_hashes @> array[encode(digest(p_token, 'sha256'), 'hex')];$n$);
select pg_temp.patch_fn('app._interview_invites()'::regprocedure, $o$set token_hash = excluded.token_hash, starts_at$o$, $n$set token_hash = excluded.token_hash, more_hashes = '{}', starts_at$n$);

-- Who came is known only when the call runs in the hub: the server has the calls provider, and calls are not set to the outside link.
create function app.interview_in_site(p_provider boolean) returns boolean language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(p_provider, false) and app._meeting_cfg() ->> 'calls' = 'in_site';
$$;
-- A new time is always ahead: a past one would cancel the invite the candidate holds.
select pg_temp.patch_fn('app.hire_move(uuid,uuid,text,text,integer,text,timestamptz)'::regprocedure, $o$  perform app._act(p_staff);$o$,
  $n$  if p_next_at <= now() then raise exception 'That time has passed. Pick a later one.' using errcode = '22023'; end if;
  perform app._act(p_staff);$n$);
create function app._interview_joined(c hub.hire_candidate) returns boolean language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select exists (select 1 from hub.meet_attendance a where a.candidate_id = c.id and a.last_seen >= c.next_at - interval '20 minutes');
$$;
-- Every minute: the reminder at 6 pm the evening before and the one an hour before (never for a time booked after that moment, never
-- late), and one To do for the business's admins when the candidate is not in the call 15 minutes after the start (calls in the hub only).
create function app.interview_watch(p_provider boolean default false, p_now timestamptz default now()) returns int language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r record; c hub.hire_candidate; v_eve timestamptz; v_kind text; v_key text; v_tok text; v_role text; n int := 0; v_in boolean := app.interview_in_site(p_provider);
begin
  update hub.email_outbox set status = 'expired', error = 'Not sent in time, so it was not sent late.' where template = 'applicant_interview_reminder' and status = 'queued'
     and created_at < p_now - case when dedupe_key like '%:hour' then interval '40 minutes' else interval '5 hours' end;
  for r in select k as cand, i.created_at as told_at from hub.hire_candidate k
             join lateral (select x.* from hub.calendar_invite x where x.kind = 'interview' and x.candidate_id = k.id and x.staff_id is null order by x.created_at desc, x.seq desc limit 1) i on i.method = 'REQUEST' and i.starts_at = k.next_at
            where k.stage = 'interview' and k.next_at > p_now + interval '20 minutes' and k.next_at < p_now + interval '31 hours' order by k.next_at loop
    begin
      c := r.cand;
      v_eve := ((c.next_at at time zone 'America/Toronto')::date - 1 + time '18:00') at time zone 'America/Toronto';
      v_kind := case when p_now >= c.next_at - interval '60 minutes' then case when r.told_at < c.next_at - interval '60 minutes' then 'hour' end
                     when p_now >= v_eve and p_now < v_eve + interval '3 hours' and r.told_at < v_eve then 'day' end;
      v_key := 'interview-remind:' || c.id || ':' || extract(epoch from c.next_at)::bigint || ':' || v_kind;
      continue when v_kind is null or exists (select 1 from hub.email_outbox o where o.dedupe_key = v_key);
      v_tok := encode(gen_random_bytes(24), 'hex');
      update hub.call_guest set more_hashes = more_hashes || encode(digest(v_tok, 'sha256'), 'hex') where candidate_id = c.id and starts_at = c.next_at;
      continue when not found;
      v_role := coalesce((select h.title from hub.hire_role h where h.id = c.hire_role_id), initcap(c.role));
      if app._mail_addr(c.email::text, null, 'applicant_interview_reminder', 'Reminder: your Almash interview is ' || case v_kind when 'hour' then 'in about an hour' else 'tomorrow' end,
           'See you ' || case v_kind when 'hour' then 'soon' else 'tomorrow' end, array['Hi ' || c.name || ', your short interview for ' || v_role || ' is on ' || to_char(c.next_at at time zone 'America/Toronto', 'FMDay, FMMonth FMDD "at" FMHH12:MI am') || ' Toronto time.',
             'Join from the button below. It opens in your browser 15 minutes before the call, no app needed.', 'You cannot make it? Reply to this email and we find another time.'],
           'Join the interview', app._hub_url() || '/meet/i/' || v_tok, v_key) is not null then n := n + 1; end if;
    exception when others then raise warning 'interview reminder %: %', (r.cand).id, sqlerrm;
    end;
  end loop;
  insert into hub.todo (business, ext_id, kind, title, detail, priority, role, status, url, opened_at)
  select k.business, 'hub:interview:' || k.id || ':' || extract(epoch from k.next_at)::bigint, 'interview', left(k.name || ' is not in the interview', 200),
         'It started 15 minutes ago. Press Did not come to close it with a kind email, or set a new time. You spoke another way? Close this.', 1, 'admin', 'open', '/hiring#cand-' || k.id, p_now
    from hub.hire_candidate k where v_in and k.stage = 'interview' and k.next_at between p_now - interval '2 hours' and p_now - interval '15 minutes' and not app._interview_joined(k)
     and exists (select 1 from hub.calendar_invite i where i.kind = 'interview' and i.candidate_id = k.id and i.staff_id is null and i.method = 'REQUEST' and i.starts_at = k.next_at)
  on conflict (business, ext_id) do nothing;
  update hub.todo t set status = 'done', closed_at = p_now, snoozed_until = null where t.ext_id like 'hub:interview:%' and t.status <> 'done'
     and not exists (select 1 from hub.hire_candidate k where v_in and t.ext_id = 'hub:interview:' || k.id || ':' || extract(epoch from k.next_at)::bigint and k.stage = 'interview' and not app._interview_joined(k));
  return n;
end $$;
create index todo_ext_id_interview on hub.todo (ext_id) where ext_id like 'hub:interview:%';

-- They did not come: the application closes, and they get one email that says so and that they may apply again.
create function app.hire_no_show(p_staff uuid, p_id uuid, p_provider boolean default false) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare c hub.hire_candidate; v_role text; v_site text := coalesce((select b.public_url from hub.business b where b.slug = 'almash'), 'https://almash.ca');
begin
  select * into c from hub.hire_candidate where id = p_id for update;
  if not found or not app._hire_ok(p_staff, c.business) then raise exception 'No such candidate.' using errcode = 'P0002'; end if;
  if c.stage <> 'interview' or c.next_at is null then raise exception 'No interview is booked with them.' using errcode = '22023'; end if;
  if c.next_at > now() - interval '10 minutes' then raise exception 'Give them 10 minutes after the start first.' using errcode = '22023'; end if;
  if not app.interview_in_site(p_provider) then raise exception 'Calls do not run in the hub now, so it does not know who came. Decline them if you decided that.' using errcode = '22023'; end if;
  if app._interview_joined(c) then raise exception 'They were in the call, so it is not a no-show. Decline them if you decided that.' using errcode = '22023'; end if;
  perform app._act(p_staff);
  v_role := coalesce((select h.title from hub.hire_role h where h.id = c.hire_role_id), initcap(c.role));
  update hub.hire_candidate set stage = 'declined', next_step = 'Did not come to the interview', updated_at = now() where id = c.id;
  insert into hub.hire_note (candidate_id, staff_id, text) values (c.id, p_staff, 'Did not come to the interview of ' || to_char(c.next_at at time zone 'America/Toronto', 'FMMonth FMDD "at" FMHH12:MI am') || '.');
  perform app._mail_addr(c.email::text, null, 'applicant_interview_no_show', 'We missed you at your Almash interview', 'We missed you',
    array['Hi ' || c.name || ', we were ready for your interview for ' || v_role || ', and you were not in the call.', 'Things come up, and we understand. We have closed this application for now. You are welcome to apply again for any open role.'],
    'See our open roles', v_site || '/careers', 'interview-no-show:' || c.id || ':' || extract(epoch from c.next_at)::bigint);
  update hub.todo set status = 'done', closed_at = now(), snoozed_until = null where ext_id = 'hub:interview:' || c.id || ':' || extract(epoch from c.next_at)::bigint and status <> 'done';
end $$;

insert into hub.tech_update (title, summary) values ('Calls and texts that go wrong say so',
  'A text that was not delivered now raises one alert that opens the conversation. The call pop-up keeps a result, a next step and a call-back date, and opens on calls you place too. Candidates get reminders before their interview.');

select app._lock_tables();
select app.attach_audit();
revoke all on function app._row_visible(text,text,boolean,uuid), app._owner_alert(text,text,text,text,text), app.staff_phone_set(uuid,uuid,text,text), app._staff_phone_check(uuid), app._staff_phone_moved(), app._text_fate(), app._ring_phone(uuid,text), app.person_call(jsonb), app.person_calls_close(),
  app.staff_calls(uuid,uuid), app.quo_webhook_checked(text,text), app.call_follow_up(uuid,jsonb), app._interview_joined(hub.hire_candidate), app.interview_in_site(boolean), app.interview_watch(boolean,timestamptz), app.hire_no_show(uuid,uuid,boolean) from public;
grant execute on function app.staff_phone_set(uuid,uuid,text,text), app.person_call(jsonb), app.person_calls_close(), app.staff_calls(uuid,uuid), app.quo_webhook_checked(text,text), app.call_follow_up(uuid,jsonb),
  app.interview_in_site(boolean), app.interview_watch(boolean,timestamptz), app.hire_no_show(uuid,uuid,boolean) to hub_app;
