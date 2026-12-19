-- 0028 (REQ-108): the reply watch on the shared line's texts. A text that came in and got no staff reply (a text back or an
-- answered call on the same thread) within the window (10 minutes, app.reply_channel.window_minutes) opens one hub To do;
-- the reply closes it. STOP, START, code texts and automatic replies need no reply (kit comms noReplyNeeded, set by the
-- webhook in Node). docs/changes/hub-0028.md. Tests: hub/db/tests/27_reply_watch.sql.
-- Part 1 is kit 0.39.0 sql/reply-watch.sql.tmpl as it is, without its grants: the hub has no browser roles and its server
-- role hub_app holds no table privilege. Part 2 is the hub's: its grants, the two To do hooks writing hub.todo, the channel,
-- and the kit trigger app.reply_watch_row() on hub.comms_event.

-- ------------------------------------------------------------------------------------------------ part 1: the kit template
-- Reply watch (Almash REQ-108): every inbound message on a channel (text, email, chat, WhatsApp, ...) is
-- recorded; the reply (a fixed code answer, the assistant or a person) closes it. A message nobody answered within the channel's
-- window (default 10 minutes) opens one To do. A brand adds its channels as rows of app.reply_channel and calls app.reply_in and
-- app.reply_out from the places where messages arrive and are answered. Apply after alerts.sql.tmpl (app.todo).
-- The To do is written and closed by two hooks, app.reply_todo_open and app.reply_todo_close (kit 0.39.0). Their default bodies use
-- app.todo; a database whose To dos live elsewhere (the hub: hub.todo) replaces only these two, with the same signatures.
create table app.reply_channel (
  channel        text primary key check (channel ~ '^[a-z][a-z0-9_]{1,19}$'),
  label          text not null,
  sort           integer not null default 0,
  enabled        boolean not null default true,
  connected      boolean not null default true,
  missing        text check (length(missing) <= 200),
  window_minutes integer not null default 10 check (window_minutes between 1 and 1440)
);
create table app.reply_event (
  id          bigint generated always as identity primary key,
  channel     text not null references app.reply_channel (channel),
  ref         text not null check (length(ref) between 1 and 120),
  received_at timestamptz not null default now(),
  replied_at  timestamptz,
  replied_by  text check (replied_by in ('code', 'assistant', 'person')),
  alerted     boolean not null default false,
  unique (channel, ref)
);
create index reply_event_open on app.reply_event (received_at) where replied_at is null;
create index reply_event_channel on app.reply_event (channel, received_at desc);
alter table app.reply_channel enable row level security;
alter table app.reply_event enable row level security;

-- a message came in (idempotent: the same channel and ref is one message). A ref may name a whole conversation: a new message
-- on one that was already answered opens it again from that message; on one still open it keeps the first unanswered time.
create function app.reply_in(p jsonb) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  insert into app.reply_event (channel, ref, received_at)
  values (p ->> 'channel', left(p ->> 'ref', 120), coalesce((p ->> 'at')::timestamptz, now()))
  on conflict (channel, ref) do update set received_at = excluded.received_at, replied_at = null, replied_by = null, alerted = false
   where app.reply_event.replied_at is not null and excluded.received_at > app.reply_event.replied_at;
exception when others then null;
end $$;

-- the To do hooks: open one for a message that waited too long ({channel, ref, label, window_minutes, title}); close it when the
-- message is answered ({channel, ref})
create function app.reply_todo_open(p jsonb) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  insert into app.todo (title, priority, source) values (p ->> 'title', 1, 'reply_unanswered:' || (p ->> 'channel') || ':' || (p ->> 'ref'));
end $$;
create function app.reply_todo_close(p jsonb) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.todo set done_at = now() where source = 'reply_unanswered:' || (p ->> 'channel') || ':' || (p ->> 'ref') and done_at is null;
end $$;

-- it was answered, by 'code', 'assistant' or 'person'; a To do the watch opened for it is closed. Only a message received at or
-- before the reply time is closed: a reply never closes a later message
create function app.reply_out(p jsonb) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_alerted boolean;
begin
  update app.reply_event set replied_at = coalesce((p ->> 'at')::timestamptz, now()), replied_by = p ->> 'by'
   where channel = p ->> 'channel' and ref = left(p ->> 'ref', 120) and replied_at is null
     and received_at <= coalesce((p ->> 'at')::timestamptz, now())
  returning alerted into v_alerted;
  -- a failed close never loses the reply
  if v_alerted then
    begin perform app.reply_todo_close(jsonb_build_object('channel', p ->> 'channel', 'ref', left(p ->> 'ref', 120))); exception when others then null; end;
  end if;
exception when others then null;
end $$;

-- the messages nobody answered inside their channel's window
create function app.reply_unanswered(p_now timestamptz default now()) returns table (channel text, ref text, received_at timestamptz)
language sql stable security definer set search_path = app, pg_temp as $$
  select e.channel, e.ref, e.received_at from app.reply_event e join app.reply_channel c using (channel)
   where e.replied_at is null and c.enabled and e.received_at < p_now - make_interval(mins => c.window_minutes) $$;

-- the job: one To do for each message that waited too long
create function app.reply_watch(p_now timestamptz default now()) returns integer
language plpgsql volatile security definer set search_path = app, pg_temp as $$
declare r record; n integer := 0;
begin
  for r in select u.channel, u.ref, c.label, c.window_minutes from app.reply_unanswered(p_now) u join app.reply_channel c using (channel)
            join app.reply_event e on e.channel = u.channel and e.ref = u.ref where not e.alerted loop
    perform app.reply_todo_open(jsonb_build_object('channel', r.channel, 'ref', r.ref, 'label', r.label, 'window_minutes', r.window_minutes,
      'title', format('%s message waited over %s minutes without a reply', r.label, r.window_minutes)));
    update app.reply_event set alerted = true where channel = r.channel and ref = r.ref;
    n := n + 1;
  end loop;
  return n;
end $$;

-- the Reply channels matrix: one row a channel
create function app.reply_channel_matrix(p_now timestamptz default now()) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'channel', c.channel, 'label', c.label, 'on', c.enabled, 'connected', c.connected, 'missing', c.missing, 'window_minutes', c.window_minutes,
    'last_in', (select max(received_at) from app.reply_event e where e.channel = c.channel),
    'last_reply', (select max(replied_at) from app.reply_event e where e.channel = c.channel),
    'code_7d', (select count(*) from app.reply_event e where e.channel = c.channel and e.replied_by = 'code' and e.received_at > p_now - interval '7 days'),
    'assistant_7d', (select count(*) from app.reply_event e where e.channel = c.channel and e.replied_by = 'assistant' and e.received_at > p_now - interval '7 days'),
    'person_7d', (select count(*) from app.reply_event e where e.channel = c.channel and e.replied_by = 'person' and e.received_at > p_now - interval '7 days'),
    'unanswered', (select count(*) from app.reply_unanswered(p_now) u where u.channel = c.channel)
  ) order by c.sort, c.channel), '[]'::jsonb) from app.reply_channel c $$;
-- One trigger a brand puts on any message table, configured by its arguments, so no brand writes its own in/out code:
--   0 channel, 1 the column that names the conversation (the ref), 2 the column that says who wrote it,
--   3 the values that mean "a customer wrote" (comma list), 4 "answered by code", 5 "answered by the assistant",
--   6 "answered by a person", 7 optional: a column that, when empty on a person's value, means code sent it (an automatic text),
--   8 optional: the time column (default now()), 9 optional: a column, 10 its values (comma list) that mark a row as no reply.
-- A row whose meta says staff_only (an internal note) or handoff (the assistant says a person will answer) is never a reply. Errors are swallowed: a message is never lost to the watch.
-- Not SECURITY DEFINER (kit rule for triggers): the brand's own definer functions write the message rows, so they call in and out.
create function app.reply_watch_row() returns trigger
language plpgsql set search_path = app, pg_temp as $$
declare
  r jsonb := to_jsonb(new);
  v_who text := r ->> tg_argv[2];
  v_ref text := r ->> tg_argv[1];
  v_at timestamptz := coalesce((r ->> nullif(coalesce(tg_argv[8], ''), ''))::timestamptz, now());
  v_by text;
begin
  if v_ref is null or v_who is null then return new; end if;
  if coalesce((r -> 'meta' ->> 'staff_only')::boolean, false) or coalesce((r -> 'meta' ->> 'handoff')::boolean, false) then return new; end if;
  if coalesce(tg_argv[9], '') <> '' and r ->> tg_argv[9] = any (string_to_array(tg_argv[10], ',')) then return new; end if;
  if v_who = any (string_to_array(tg_argv[3], ',')) then
    perform app.reply_in(jsonb_build_object('channel', tg_argv[0], 'ref', v_ref, 'at', v_at));
    return new;
  end if;
  v_by := case when v_who = any (string_to_array(tg_argv[4], ',')) then 'code'
               when v_who = any (string_to_array(tg_argv[5], ',')) then 'assistant'
               when v_who = any (string_to_array(tg_argv[6], ',')) then
                 case when coalesce(tg_argv[7], '') <> '' and r ->> tg_argv[7] is null then 'code' else 'person' end end;
  if v_by is not null then perform app.reply_out(jsonb_build_object('channel', tg_argv[0], 'ref', v_ref, 'by', v_by, 'at', v_at)); end if;
  return new;
exception when others then return new;
end $$;

-- ------------------------------------------------------------------------------------------------ part 2: the hub
revoke all on app.reply_channel, app.reply_event from public;
revoke all on sequence app.reply_event_id_seq from public;
revoke all on function app.reply_in(jsonb), app.reply_out(jsonb), app.reply_unanswered(timestamptz), app.reply_watch(timestamptz), app.reply_channel_matrix(timestamptz),
  app.reply_todo_open(jsonb), app.reply_todo_close(jsonb), app.reply_watch_row() from public;
-- the minute tick runs the watch; the owner's Reply channels page reads the matrix
grant execute on function app.reply_watch(timestamptz), app.reply_channel_matrix(timestamptz) to hub_app;

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- The To do hooks: the hub's To dos are hub.todo, one row per (business, ext_id). The To do goes to the line business the
-- thread was filed under last, else Almash. A new message after a reply opens the same row again.
select pg_temp.patch_fn('app.reply_todo_open(jsonb)'::regprocedure,
  $o$  insert into app.todo (title, priority, source) values (p ->> 'title', 1, 'reply_unanswered:' || (p ->> 'channel') || ':' || (p ->> 'ref'));$o$,
  $n$  insert into hub.todo as t (business, ext_id, kind, title, detail, priority, status, url, opened_at)
  select b.slug, 'hub:reply:' || (p ->> 'channel') || ':' || (p ->> 'ref'), 'reply_unanswered', p ->> 'title',
         'From ' || coalesce(th.contact_name, th.e164) || '. Reply by text or call back; the reply closes this To do.',
         1, 'open', '/phone?thread=' || th.id, now()
    from hub.phone_thread th
    join lateral (select coalesce(
           (select m.business from hub.phone_thread_match m where m.thread_id = th.id and app._line_biz(m.business) order by m.filed_at desc, m.business limit 1),
           (select x.slug from hub.business x where x.slug = 'almash'),
           (select x.slug from hub.business x order by x.sort, x.slug limit 1)) as slug) b on b.slug is not null
   where p ->> 'channel' = 'text' and th.id::text = p ->> 'ref'
  on conflict (business, ext_id) do update set status = 'open', closed_at = null, opened_at = now(), title = excluded.title,
     detail = excluded.detail, synced_at = now();$n$);
select pg_temp.patch_fn('app.reply_todo_close(jsonb)'::regprocedure,
  $o$  update app.todo set done_at = now() where source = 'reply_unanswered:' || (p ->> 'channel') || ':' || (p ->> 'ref') and done_at is null;$o$,
  $n$  update hub.todo set status = 'done', closed_at = now(), synced_at = now()
   where ext_id = 'hub:reply:' || (p ->> 'channel') || ':' || (p ->> 'ref') and status <> 'done';$n$);
create index todo_ext_id_reply on hub.todo (ext_id) where ext_id like 'hub:reply:%';

-- the one channel: texts on the shared line
insert into app.reply_channel (channel, label, sort) values ('text', 'Text', 1);

-- What the webhook read from a text that came in (STOP, START, a code, an automatic reply: no reply needed), who sent a
-- text out (by_code: the hub's own text/ route for a business: brand reminders, the missed-call text, marketing; a staff
-- text from the Phone page has a hub.comms_text_out.staff_id), and who an event stands for in the watch: the caller
-- texting, or staff answering (a text staff wrote, a call answered either way). A text sent by code is no reply (null).
alter table hub.comms_event
  add column no_reply text check (no_reply in ('stop', 'start', 'code', 'auto')),
  add column by_code boolean not null default false;
alter table hub.comms_event
  add column reply_who text generated always as (
    case when channel = 'text' and direction = 'in' then 'caller'
         when channel = 'text' and direction = 'out' and not by_code then 'staff'
         when channel = 'call' and answered_at is not null then 'staff' end) stored;
-- an outbound text is by code when the hub text it stands for (matched by the provider id, or out:<id> when the provider
-- gave none) was sent through a business (no staff_id). A text with no hub.comms_text_out row (typed in the phone app) is staff's.
create function app.comms_event_by_code() returns trigger language plpgsql set search_path = pg_catalog, public, pg_temp as $$
begin
  if new.channel = 'text' and new.direction = 'out' then
    new.by_code := exists (select 1 from hub.comms_text_out o
                            where o.thread_id = new.thread_id and o.staff_id is null and (o.ext_id = new.ext_id or 'out:' || o.id = new.ext_id));
  end if;
  return new;
end $$;
create trigger comms_event_by_code before insert on hub.comms_event for each row execute function app.comms_event_by_code();
revoke all on function app.comms_event_by_code() from public;
select pg_temp.patch_fn('app.comms_record(text,jsonb)'::regprocedure,
  $o$body, media, error_code, duration, recordings, transcript, summary, next_steps, voicemail_text, voicemail_url)
  values$o$,
  $n$body, media, error_code, duration, recordings, transcript, summary, next_steps, voicemail_text, voicemail_url, no_reply)
  values$n$);
select pg_temp.patch_fn('app.comms_record(text,jsonb)'::regprocedure,
  $o$left(p ->> 'voicemail_text', 4000), v_vm)
  returning * into e;$o$,
  $n$left(p ->> 'voicemail_text', 4000), v_vm,
          case when p ->> 'channel' = 'text' and p ->> 'direction' = 'in' and p ->> 'no_reply' in ('stop', 'start', 'code', 'auto') then p ->> 'no_reply' end)
  returning * into e;$n$);

-- The kit trigger: a new event, and a call answered later (its answered_at is set then). The conversation is the thread.
create trigger comms_event_reply_watch after insert on hub.comms_event for each row
  execute function app.reply_watch_row('text', 'thread_id', 'reply_who', 'caller', '', '', 'staff', '', 'at', 'no_reply', 'stop,start,code,auto');
create trigger comms_event_reply_answered after update of answered_at on hub.comms_event for each row
  when (old.answered_at is null and new.answered_at is not null)
  execute function app.reply_watch_row('text', 'thread_id', 'reply_who', 'caller', '', '', 'staff', '', 'answered_at', 'no_reply', 'stop,start,code,auto');

-- A business's feed never overwrites a hub: To do (this reply watch's rows are the hub's own; 0005 upserted any id).
select pg_temp.patch_fn('app.sync_changes(text,jsonb,text)'::regprocedure,
  $o$  for r in select * from jsonb_array_elements(coalesce(p -> 'todos', '[]')) loop
$o$,
  $n$  for r in select * from jsonb_array_elements(coalesce(p -> 'todos', '[]')) loop
    continue when (r ->> 'id') like 'hub:%';
$n$);
