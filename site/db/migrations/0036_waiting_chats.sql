-- 0036 Waiting chats, stuck email, quiet blog tries.
-- 1. A chat that waits for a person is never closed by the clock. It opens a To do, and the visitor is told what happens.
-- 2. A waiting chat still answers what the site knows (kit sql/chat-waiting.sql.tmpl, the same behaviour as the brands).
-- 3. A stuck email alert names the cause. An email that waited more than 48 hours is marked expired and never sent late.
-- 4. The quiet blog writes at most twice a day, counted here so a restart does not reset it.
-- docs/changes/site-0036.md.

-- ---------------------------------------------------------------- kit chat-waiting.sql.tmpl, as it is
create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create function app.message_is_closing(p_body text) returns boolean
language sql immutable set search_path = pg_catalog as $$
  select lower(regexp_replace(coalesce(p_body, ''), '[^[:alnum:]]+', ' ', 'g')) ~
    '^ *((ok|okay|k|kk|alright|all right|great|perfect|cool|awesome|got it|sounds good|no problem|thanks|thank you|thank u|thx|ty|so much|a lot|very much|will do|bye|have a (good|great|nice) (day|night|one)) *)+$'
$$;
revoke all on function app.message_is_closing(text) from public, anon, authenticated;
grant execute on function app.message_is_closing(text) to service_role;

select pg_temp.patch_fn('app.chat_visitor_message(text, text)'::regprocedure,
  $old$    'name', c.name, 'email', c.email,$old$,
  $new$    'facts_only', c.status = 'waiting' and not exists (select 1 from app.chat_message m where m.conversation_id = c.id and m.sender = 'staff' and m.at > now() - interval '30 minutes'),
    'name', c.name, 'email', c.email,$new$);

select pg_temp.patch_fn('app.chat_ai_reply(text, jsonb)'::regprocedure,
  $old$  if c.status <> 'ai' or$old$,
  $new$  if (c.status <> 'ai' and not (c.status = 'waiting' and coalesce((p ->> 'facts_only')::boolean, false))) or$new$);
select pg_temp.patch_fn('app.chat_ai_reply(text, jsonb)'::regprocedure,
  $old$coalesce(p -> 'meta', '{}'::jsonb)) returning$old$,
  $new$coalesce(p -> 'meta', '{}'::jsonb) || case when c.status = 'waiting' then '{"waiting": true}'::jsonb else '{}'::jsonb end) returning$new$);

-- the newest message that asks something, after the last word of a person
select pg_temp.patch_fn('app.chat_inbox(uuid, jsonb)'::regprocedure,
  $old$c.last_visitor_at is not null and c.last_visitor_at >= coalesce((select max(m.at) from app.chat_message m where m.conversation_id = c.id and m.sender = 'staff'), '-infinity')$old$,
  $new$c.last_visitor_at is not null and exists (select 1 from app.chat_message v where v.conversation_id = c.id and v.sender = 'visitor' and not app.message_is_closing(v.body)
          and v.at >= coalesce((select max(m.at) from app.chat_message m where m.conversation_id = c.id and m.sender = 'staff'), '-infinity'))$new$);

do $$ begin
  if to_regprocedure('app.reply_watch_row()') is not null then
    perform pg_temp.patch_fn('app.reply_watch_row()'::regprocedure,
      $old$or coalesce((r -> 'meta' ->> 'handoff')::boolean, false) then$old$,
      $new$or coalesce((r -> 'meta' ->> 'handoff')::boolean, false) or coalesce((r -> 'meta' ->> 'waiting')::boolean, false) then$new$);
    perform pg_temp.patch_fn('app.reply_watch_row()'::regprocedure,
      $old$  if v_who = any (string_to_array(tg_argv[3], ',')) then$old$,
      $new$  if v_who = any (string_to_array(tg_argv[3], ',')) then
    if app.message_is_closing(r ->> 'body') then return new; end if;$new$);
  end if;
end $$;

-- ---------------------------------------------------------------- this site: a waiting chat stays open
-- only a chat the assistant still has may close by itself
select pg_temp.patch_fn('app.job_chat_auto_close(timestamptz)'::regprocedure, $old$c.status in ('ai', 'waiting')$old$, $new$c.status = 'ai'$new$);
select pg_temp.patch_fn('app.chat_handoff(text, text, text)'::regprocedure,
  $old$'I am getting a team member for you. Please leave your phone number or email in case we get cut off.'$old$,
  $new$'I have asked a person on our team to answer you here. It may take a while, and this chat stays open. If you leave an email address or a phone number, we can reach you after you leave this page.'$new$);

-- one open To do per chat that needs a person: opened when it starts to wait, done when a person answers or closes it
create function app.chat_todo_sync() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
declare v_source text := 'chat:' || new.id::text;
begin
  if new.status = 'waiting' then
    update app.todo set assignee = null where source = v_source and done_at is null;
    if not found then
      insert into app.todo (title, priority, source, kind) values ('Answer the live chat LC-' || new.number, 1, v_source, 'chat_reply');
    end if;
  elsif new.status = 'human' then
    update app.todo set assignee = new.assigned_to where source = v_source and done_at is null;
  elsif new.status = 'closed' then
    update app.todo set done_at = now() where source = v_source and done_at is null;
  end if;
  perform app.live_bump(array['todos']);
  return null;
end $$;
create trigger chat_conversation_todo after update of status on app.chat_conversation for each row
  when (old.status is distinct from new.status) execute function app.chat_todo_sync();
create function app.chat_todo_answered() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.todo set done_at = now() where source = 'chat:' || new.conversation_id::text and done_at is null;
  if found then perform app.live_bump(array['todos']); end if;
  return null;
end $$;
create trigger chat_message_todo after insert on app.chat_message for each row when (new.sender = 'staff') execute function app.chat_todo_answered();
revoke all on function app.chat_todo_sync(), app.chat_todo_answered() from public, anon, authenticated;

-- such a To do closes by the answer, not by hand
select pg_temp.patch_fn('app.todo_close(uuid, uuid)'::regprocedure,
  $old$  update app.todo set done_at = coalesce(done_at, now()) where id = p_id;$old$,
  $new$  if t.kind = 'chat_reply' and t.done_at is null and exists (select 1 from app.chat_conversation c where 'chat:' || c.id::text = t.source
       and (c.status = 'waiting' or (c.status = 'human' and not exists (select 1 from app.chat_message m where m.conversation_id = c.id and m.sender = 'staff'
            and m.at >= coalesce(c.human_requested_at, c.created_at))))) then
    raise exception 'This to-do closes by itself when the chat is answered or closed. Open Live chat first.' using errcode = '23P01';
  end if;
  update app.todo set done_at = coalesce(done_at, now()) where id = p_id;$new$);

-- the To do leads to its chat, on the Today page and in the hub
select pg_temp.patch_fn('app.door_route(text, uuid, text, boolean, jsonb)'::regprocedure,
  $old$'lead_id', t.lead_id) order by t.priority$old$,
  $new$'lead_id', t.lead_id, 'chat_id', case when t.kind = 'chat_reply' then substr(t.source, 6) end) order by t.priority$new$);
create or replace view internal_api.todos as
  select t.id::text as id, t.kind, t.title, null::text as detail, t.priority::text as priority, t.due::timestamptz as due_at, null::text as role,
         t.assignee::text as assignee_staff_id,
         case when t.done_at is not null then 'done' when t.snoozed_until > now() then 'snoozed' else 'open' end as status,
         case when t.lead_id is not null then '/staff/enquiries/' || t.lead_id when t.kind = 'chat_reply' then '/staff/chat?c=' || substr(t.source, 6) else '/staff' end as url,
         t.created_at as opened_at, t.done_at as closed_at
    from app.todo t;

-- chats that wait today get their To do
insert into app.todo (title, priority, source, kind)
select 'Answer the live chat LC-' || c.number, 1, 'chat:' || c.id::text, 'chat_reply' from app.chat_conversation c where c.status = 'waiting';

-- ---------------------------------------------------------------- stuck email
alter table app.notification_outbox drop constraint notification_outbox_status_check;
alter table app.notification_outbox add constraint notification_outbox_status_check check (status in ('queued', 'sent', 'failed', 'suppressed', 'expired'));
alter table app.notification_outbox add column expired_at timestamptz;

-- Older than 48 hours and still waiting: never sent. A scheduled email counts from the time it was due.
create function app.outbox_expire(p_now timestamptz default now()) returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare n integer;
begin
  update app.notification_outbox set status = 'expired', expired_at = p_now,
         last_error = left('Not sent: it waited more than 48 hours.' || coalesce(' ' || last_error, ''), 500)
   where status = 'queued' and case when attempts = 0 then greatest(created_at, send_after) else created_at end < p_now - interval '48 hours';
  get diagnostics n = row_count;
  return n;
end $$;

-- Why mail is not leaving, in plain words: the newest error on the rows concerned (no addresses), or what the settings say.
create function app.outbox_cause() returns text language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v text; v_cap integer := app.setting_int('ses_daily_cap', 200);
begin
  select e.err into v from (
    select o.created_at, nullif(btrim(replace(o.last_error, 'Not sent: it waited more than 48 hours.', '')), '') as err
      from app.notification_outbox o
     where o.status = 'queued' or (o.status = 'expired' and o.expired_at > now() - interval '24 hours')) e
   where e.err is not null order by e.created_at desc limit 1;
  if v is not null then
    return case
      when v ~* 'SendingPaused|AccountSuspend' then 'Amazon SES has paused sending for this account.'
      when v ~* 'not verified' then 'Amazon SES says the sender or a receiving address is not verified.'
      when v ~* 'SES 429|Throttl|TooManyRequests|sending rate|quota|LimitExceeded' then 'Amazon SES says the sending limit is reached.'
      when v ~* 'SES (401|403)|UnrecognizedClient|SignatureDoesNotMatch|InvalidClientTokenId|AccessDenied' then 'Amazon SES refused the keys on the server.'
      when v ~ '^SES: ' then 'The server could not reach Amazon SES.'
      else 'The last error was: ' || left(regexp_replace(v, '[^[:space:]<>,;:"'']+@[^[:space:]<>,;:"'']+', 'an address', 'g'), 200)
    end;
  end if;
  if not app.setting_on('ses_enabled') then return 'Sending through Amazon SES is switched off in Settings.'; end if;
  if (select count(*) from app.notification_outbox where provider = 'ses' and sent_at >= date_trunc('day', now())) >= v_cap then
    return 'Today''s sending limit in Settings (' || v_cap || ') is used up.';
  end if;
  select regexp_replace(last_error, '[^[:space:]<>,;:"'']+@[^[:space:]<>,;:"'']+', 'an address', 'g') into v from app.job_state where name = 'outbox' and fails > 0;
  if v is not null then return 'The sending job fails: ' || left(v, 200); end if;
  return 'The server has no working Amazon SES keys, or the sending job is not running.';
end $$;
revoke all on function app.outbox_expire(timestamptz), app.outbox_cause() from public, anon, authenticated;

select pg_temp.patch_fn('app.outbox_due(integer)'::regprocedure, 'select jsonb_build_object(', 'select app.outbox_expire();
  select jsonb_build_object(');

-- The watchdog's stuck-mail alert: a row that waits or keeps retrying for 30 minutes, or one that expired in the last day.
create function app.outbox_watch() returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare v_stuck integer; v_old integer; v_title text; v_detail text;
begin
  perform app.outbox_expire();
  select count(*) into v_stuck from app.notification_outbox where status = 'queued' and category <> 'marketing'
     and (send_after < now() - interval '30 minutes' or (attempts > 0 and created_at < now() - interval '30 minutes'));
  select count(*) into v_old from app.notification_outbox where status = 'expired' and expired_at > now() - interval '24 hours';
  v_title := case when v_stuck > 0 then 'Emails are waiting to send' else 'Emails were not sent' end;
  if v_stuck + v_old > 0 then
    v_detail := concat_ws(' ',
      case when v_stuck > 0 then 'Waiting more than 30 minutes: ' || v_stuck || '.' end,
      case when v_old > 0 then 'Waited more than 48 hours and not sent (last 24 hours): ' || v_old || '.' end,
      app.outbox_cause());
  end if;
  perform app.site_alert_set('outbox_stuck', v_stuck + v_old > 0, 'urgent', v_title, v_detail, '/staff/outbox');
  -- the cause and the counts move while the alert stays open
  update app.site_alert set title = v_title, detail = v_detail
   where code = 'outbox_stuck' and cleared_at is null and v_detail is not null and (title, detail) is distinct from (v_title, v_detail);
end $$;
revoke all on function app.outbox_watch() from public, anon, authenticated;
do $$
declare d text := pg_get_functiondef('app.watchdog()'::regprocedure); a integer; b integer;
begin
  a := position('perform app.site_alert_set(''outbox_stuck''' in d);
  b := position('perform app.site_alert_set(''email_failed''' in d);
  if a = 0 or b <= a then raise exception 'the stuck email check was not found in app.watchdog'; end if;
  execute left(d, a - 1) || 'perform app.outbox_watch();' || chr(10) || '  ' || substr(d, b);
end $$;

-- ---------------------------------------------------------------- the quiet blog: at most two write tries a day (Toronto)
alter table app.job_state add column tries integer not null default 0, add column tries_day date;
create function app.notes_write_claim() returns boolean language plpgsql security definer set search_path = app, pg_temp as $$
declare v_day date := (now() at time zone 'America/Toronto')::date;
begin
  insert into app.job_state as j (name, tries, tries_day) values ('notes_write', 1, v_day)
  on conflict (name) do update set tries = case when j.tries_day = v_day then j.tries + 1 else 1 end, tries_day = v_day
    where j.tries_day is distinct from v_day or j.tries < 2;
  return found;
end $$;
revoke all on function app.notes_write_claim() from public, anon, authenticated;
grant execute on function app.notes_write_claim() to service_role;

update app.schema_marker set version = 36, applied_at = now();
