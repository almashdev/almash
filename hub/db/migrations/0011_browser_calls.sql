-- 0011 calls in the browser on the shared line (from the reference platform's 2790_r44_browser_calls; kit voice 0.1.4).
-- Staff place and take calls in the hub portal's browser through Twilio Voice, with the shared line's number as caller ID.
-- Never a staff member's own number (owner rule): the reference platform's "ring my own mobile first" way is not ported.
-- Outgoing: a staff member on the line starts a call from the Phone page, or a business asks for a call intent
-- (POST /internal/v1/comms/call, signed with its key) and the staff member's browser places it from the hub page.
-- Incoming (optional): only when the shared number's voice is pointed at the hub's Twilio webhook; the browsers of the
-- staff online ring together, nobody online or nobody answered gives the no-answer message or the forward an Admin set.
-- Every call is on the number's one thread (0007 comms_event), whichever business it is for.
-- Changed from the reference: no roles that ring (the shared line rings everyone on it), no masked numbers (the hub shows
-- the number to everyone on the line already), the business is a tag on the call (from the intent), never a guess.

insert into hub.setting (key, value) values
  ('voice.calls', 'true'),                 -- calls in the browser
  ('voice.ring_seconds', '25'),            -- how long the browsers ring
  ('voice.forward_to', 'null'),            -- nobody answered: forward to this number (empty by default; never a staff member's own)
  ('voice.no_answer_message', '"Sorry, we could not take your call. We will call you back shortly."'),
  ('voice.calls_per_10_minutes', '20')     -- per staff member: a stuck button cannot dial in a loop
on conflict (key) do nothing;

-- Who has a portal page open (the browser says so every minute): incoming calls ring only them.
create table hub.voice_presence (
  staff_id uuid primary key references hub.staff on delete cascade,
  seen_at  timestamptz not null default now()
);

-- One call placed in the browser (or a business's intent for one, not yet placed).
create table hub.voice_call (
  id          uuid primary key default gen_random_uuid(),
  staff_id    uuid not null references hub.staff,
  thread_id   uuid references hub.phone_thread,
  to_e164     text not null check (to_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  business    text references hub.business,                        -- the tag, from the business that asked; null from the hub
  about_kind  text check (about_kind ~ '^[a-z_]{2,30}$'),
  about_id    text check (length(about_id) between 1 and 80),
  name        text check (length(name) between 1 and 80),
  status      text not null default 'placed' check (status in ('intent', 'placed', 'connected', 'ended', 'failed', 'expired')),
  intent_expires_at timestamptz,
  call_sid    text check (call_sid ~ '^CA[0-9a-fA-F]{32}$'),
  outcome     text check (length(outcome) <= 40),
  seconds     int check (seconds >= 0),
  error       text check (length(error) <= 200),
  created_at  timestamptz not null default now(),
  ended_at    timestamptz
);
create index on hub.voice_call (staff_id, created_at desc);
create index on hub.voice_call (thread_id);
create index on hub.voice_call (business);
insert into app.audit_exempt values ('voice_presence', 'a heartbeat of open portal pages'), ('voice_call', 'a log of calls placed in the browser');

create function app._setting(p_key text) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select value from hub.setting where key = p_key;
$$;

-- The Program settings of calls, for the server (the webhooks have no staff member).
create function app.voice_settings() returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select jsonb_build_object('calls', coalesce((app._setting('voice.calls') #>> '{}')::boolean, false),
    'seconds', coalesce((app._setting('voice.ring_seconds') #>> '{}')::int, 25),
    'forward_to', app._setting('voice.forward_to') #>> '{}', 'message', app._setting('voice.no_answer_message') #>> '{}',
    'caller_id', (select l.e164 from hub.comms_line l order by l.created_at limit 1));
$$;

-- The browser is online (or closed). Answers whether calls are on and whether incoming calls ring this person: everyone
-- who works the line (0007 app._on_line).
create function app.voice_presence(p_staff uuid, p_online boolean) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_calls boolean := coalesce((app._setting('voice.calls') #>> '{}')::boolean, false);
begin
  if not app._on_line(p_staff) then raise exception 'You do not work the shared line.' using errcode = '42501'; end if;
  if p_online and v_calls then
    insert into hub.voice_presence as v (staff_id) values (p_staff) on conflict (staff_id) do update set seen_at = now();
  else
    delete from hub.voice_presence where staff_id = p_staff;
  end if;
  return jsonb_build_object('ok', true, 'calls', v_calls, 'ring', v_calls,
    'message', case when not v_calls then 'Calls in the browser are off (Settings, voice.calls).' end);
end $$;

-- An incoming call: the browsers to ring (seen in the last 3 minutes, at most 10, newest first), each shown the caller's
-- name from the directory or the number.
create function app.voice_ring(p_from text) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select app.voice_settings() || jsonb_build_object('enabled', coalesce((app._setting('voice.calls') #>> '{}')::boolean, false),
    'ring', coalesce((select jsonb_agg(jsonb_build_object('identity', 'staff_' || replace(x.staff_id::text, '-', ''), 'who', x.who)) from (
        select v.staff_id, coalesce((select p.display_name from hub.person_key k join hub.person p on p.id = k.person_id
                                      where k.kind = 'phone' and k.value_norm = p_from limit 1), p_from, 'A caller') as who
          from hub.voice_presence v where v.seen_at > now() - interval '3 minutes' and app._on_line(v.staff_id)
         order by v.seen_at desc limit 10) x), '[]'));
$$;

-- A business asks for a call intent (signed; the route passes the business of the key). The staff member must work that
-- business on the line; the intent lives 10 minutes and is placed once.
create function app.voice_intent_create(p_business text, p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_staff uuid; v_to text := p ->> 'to'; v uuid;
begin
  if not exists (select 1 from hub.business where slug = p_business and status <> 'paused') then raise exception 'That business cannot place calls.' using errcode = '42501'; end if;
  begin v_staff := (p ->> 'staff_id')::uuid; exception when others then v_staff := null; end;
  if v_staff is null or not exists (select 1 from app._vis(v_staff) x where x.business = p_business) then
    raise exception 'That person does not work this business on the hub.' using errcode = '42501';
  end if;
  if v_to is null or v_to !~ '^\+[1-9][0-9]{7,14}$' then raise exception 'That phone number is not valid.' using errcode = '22023'; end if;
  insert into hub.voice_call (staff_id, to_e164, business, about_kind, about_id, name, status, intent_expires_at)
  values (v_staff, v_to, p_business, p -> 'about' ->> 'kind', p -> 'about' ->> 'id', nullif(left(trim(p ->> 'name'), 80), ''), 'intent', now() + interval '10 minutes')
  returning id into v;
  return jsonb_build_object('id', v);
end $$;

-- What the hub page of an intent shows (only to the person it is for).
create function app.voice_intent_get(p_staff uuid, p_id uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select jsonb_build_object('id', c.id, 'number', c.to_e164, 'name', c.name, 'business', c.business, 'about_kind', c.about_kind, 'about_id', c.about_id,
           'open', c.status = 'intent' and c.intent_expires_at > now())
    from hub.voice_call c where c.id = p_id and c.staff_id = p_staff and app._on_line(p_staff);
$$;

-- A call from the browser: a number typed or chosen on the hub, or a business's intent. Returns the call's id and who it
-- is to; the browser never needs the number again (the client webhook reads it here).
create function app.voice_call_start(p_staff uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare c hub.voice_call; v_to text := p ->> 'number'; v_intent uuid; v_line hub.comms_line; v_thread uuid; v_limit int := coalesce((app._setting('voice.calls_per_10_minutes') #>> '{}')::int, 20);
begin
  if not app._on_line(p_staff) then raise exception 'You do not work the shared line.' using errcode = '42501'; end if;
  if not coalesce((app._setting('voice.calls') #>> '{}')::boolean, false) then raise exception 'Calls in the browser are off.' using errcode = '42501'; end if;
  if (select count(*) from hub.voice_call x where x.staff_id = p_staff and x.status <> 'intent' and x.created_at > now() - interval '10 minutes') >= v_limit then
    raise exception 'Too many calls in a few minutes. Wait a moment and call again.' using errcode = '23P01';
  end if;
  select * into v_line from hub.comms_line order by created_at limit 1;
  if v_line.id is null then raise exception 'The shared line is not set up yet.' using errcode = '42501'; end if;
  if p ->> 'intent' is not null then
    begin v_intent := (p ->> 'intent')::uuid; exception when others then v_intent := null; end;
    select * into c from hub.voice_call where id = v_intent and staff_id = p_staff for update;
    if not found then raise exception 'That call is not yours or does not exist.' using errcode = 'P0002'; end if;
    if c.status <> 'intent' or c.intent_expires_at <= now() then raise exception 'That call was already placed or has expired. Press Call on the record again.' using errcode = '22023'; end if;
    v_to := c.to_e164;
  elsif v_to is null or v_to !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'That phone number is not valid.' using errcode = '22023';
  end if;
  insert into hub.phone_thread as t (line_id, e164, person_id, last_at)
  values (v_line.id, v_to, (select k.person_id from hub.person_key k where k.kind = 'phone' and k.value_norm = v_to limit 1), now())
  on conflict (line_id, e164) do update set last_at = now(), person_id = coalesce(t.person_id, excluded.person_id) returning id into v_thread;
  if c.id is not null then
    update hub.voice_call set status = 'placed', thread_id = v_thread, created_at = now() where id = c.id returning * into c;
  else
    insert into hub.voice_call (staff_id, thread_id, to_e164, name) values (p_staff, v_thread, v_to, nullif(left(trim(p ->> 'name'), 80), '')) returning * into c;
  end if;
  return jsonb_build_object('id', c.id, 'who', coalesce(c.name, (select p2.display_name from hub.phone_thread t join hub.person p2 on p2.id = t.person_id where t.id = v_thread), c.to_e164));
end $$;

-- The client webhook (after Twilio's signature and our token): the number to dial, only for the staff member who started
-- the call, only while it is fresh and not yet connected.
create function app.voice_call_get(p_id uuid, p_staff uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select jsonb_build_object('to', c.to_e164, 'caller_id', (select l.e164 from hub.comms_line l order by l.created_at limit 1))
    from hub.voice_call c where c.id = p_id and c.staff_id = p_staff and c.status = 'placed' and c.created_at > now() - interval '10 minutes';
$$;

-- What happened to a call placed in the browser: connected (the client webhook dialled), then the dial's end. Each call
-- is one event on the number's thread (ext_id voice:<id>), answered by the staff member who placed it.
create function app.voice_call_event(p_id uuid, p jsonb) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare c hub.voice_call; v_line text; v_status text := lower(coalesce(p ->> 'status', '')); v_secs int;
begin
  select * into c from hub.voice_call where id = p_id for update;
  if not found then return; end if;
  select l.e164 into v_line from hub.comms_line l join hub.phone_thread t on t.line_id = l.id where t.id = c.thread_id;
  if p ->> 'kind' = 'connected' and c.status = 'placed' then
    update hub.voice_call set status = 'connected', call_sid = coalesce(nullif(p ->> 'call_sid', ''), call_sid) where id = c.id;
    perform app.comms_record(v_line, jsonb_build_object('ext_id', 'voice:' || c.id, 'channel', 'call', 'direction', 'out', 'number', c.to_e164, 'status', 'ringing', 'at', now()));
  elsif p ->> 'kind' = 'dial' and c.status in ('placed', 'connected') then
    v_secs := greatest(0, coalesce((p ->> 'duration')::int, 0));
    update hub.voice_call set status = 'ended', outcome = left(p ->> 'outcome', 40), seconds = v_secs, ended_at = now() where id = c.id;
    perform app.comms_record(v_line, jsonb_build_object('ext_id', 'voice:' || c.id, 'channel', 'call', 'direction', 'out', 'number', c.to_e164,
      'status', 'ended', 'at', c.created_at, 'answered_at', case when v_status in ('completed', 'answered') then now() - make_interval(secs => v_secs) end,
      'ended_at', now(), 'answered_by', c.staff_id::text));
  elsif p ->> 'kind' = 'failed' then
    update hub.voice_call set status = 'failed', error = left(p ->> 'error', 200), ended_at = now() where id = c.id and status in ('placed', 'connected');
  end if;
end $$;

-- The tick: intents nobody placed expire; presence older than an hour is cleared.
create function app.voice_clean() returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare n1 int; n2 int;
begin
  update hub.voice_call set status = 'expired' where status = 'intent' and intent_expires_at <= now();
  get diagnostics n1 = row_count;
  delete from hub.voice_presence where seen_at < now() - interval '1 hour';
  get diagnostics n2 = row_count;
  return jsonb_build_object('expired', n1, 'offline', n2);
end $$;

select app._lock_tables();
select app.attach_audit();
select app._grant_server();
