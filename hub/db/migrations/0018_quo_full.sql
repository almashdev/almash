-- 0018 Quo in full on the shared line. From CarmaCars 0085_quo_phone (webhook events, texts kept, staff replies),
-- 0190_quo_contacts_visitor_names (Quo contacts sync) and release 48 (2995: recordings, transcripts, summaries), plus the
-- caller pop-up of 0800 and 2720 (live calls). Owner brief 2026-11-25. What changed for Almash:
--   * one line for every Almash business except the ones in the setting comms.off_line (TokenRocket): those are never
--     matched, filed, tagged or allowed to text through the line, and a person who works only them hears no calls;
--   * routing by which business's customer records hold the number: the hub's directory copy of every business's
--     customers (synced every 30 seconds) files each call and text at once; the pop-up's live lookup refines it. In
--     several: filed under each. In none: an unassigned lead that staff file under a business with one tap;
--   * the hub keeps what a text says, its pictures, and a call's recordings, transcript, summary and voicemail (0007 kept
--     only a text's length; the owner wants the texts and calls to show in the hub);
--   * staff reply from the thread, signed with their first name and the business they pick (its own branding);
--   * every caller is a hub contact (the thread, with a name staff may set) and a Quo contact whose company is the
--     businesses that know them (CarmaCars named every contact as CarmaCars);
--   * a business reads its customer's calls and texts through GET /internal/v1/comms/history (its own key).
-- No call-recording notice and no business name in the greeting (unchanged from 0007).

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into hub.setting (key, value) values
  ('comms.off_line', '["tokenrocket"]'),          -- businesses NOT on the shared line
  ('comms.quo_contacts', 'true'),                  -- keep a Quo contact for every caller
  ('comms.replies_per_10_minutes', '30');          -- staff replies per person

-- ------------------------------------------------------------------------------------------------ which businesses
create function app._line_biz(p_business text) returns boolean language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select exists (select 1 from hub.business b where b.slug = p_business)
     and not coalesce((select s.value ? p_business from hub.setting s where s.key = 'comms.off_line'), false);
$$;
select pg_temp.patch_fn('app._on_line(uuid)'::regprocedure,
  'select exists (select 1 from app._vis(p_staff));',
  'select exists (select 1 from app._vis(p_staff) v where app._line_biz(v.business));');
select pg_temp.patch_fn('app._note_ok(uuid,text)'::regprocedure,
  'select p_business is null or p_business in (select business from app._vis(p_staff));',
  'select p_business is null or (app._line_biz(p_business) and p_business in (select business from app._vis(p_staff)));');

-- The directory's name for a caller, only when one of the line's businesses knows them (a name that only an off-line
-- business holds is not shown on the line or sent to Quo).
create function app._line_name(p_person uuid) returns text language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select p.display_name from hub.person p where p.id = p_person
     and exists (select 1 from hub.person_link l where l.person_id = p.id and app._line_biz(l.business));
$$;

-- ------------------------------------------------------------------------------------------------ what is kept
alter table hub.comms_event
  add column body           text check (length(body) <= 1600),
  add column media          jsonb not null default '[]' check (jsonb_typeof(media) = 'array'),
  add column error_code     text check (length(error_code) <= 40),
  add column duration       int check (duration >= 0),
  add column recordings     jsonb not null default '[]' check (jsonb_typeof(recordings) = 'array'),
  add column transcript     jsonb not null default '[]' check (jsonb_typeof(transcript) = 'array'),
  add column summary        jsonb not null default '[]' check (jsonb_typeof(summary) = 'array'),
  add column next_steps     jsonb not null default '[]' check (jsonb_typeof(next_steps) = 'array'),
  add column voicemail_text text check (length(voicemail_text) <= 4000),
  add column voicemail_url  text check (voicemail_url ~ '^https://');
alter table hub.comms_event drop constraint comms_event_status_check;
alter table hub.comms_event add constraint comms_event_status_check
  check (status in ('ringing','answered','ended','missed','sent','received','delivered','failed'));

-- the hub's contact for a number is its thread; staff may name it
alter table hub.phone_thread add column contact_name text check (length(btrim(contact_name)) between 1 and 120);

-- a match is from the directory, from the pop-up's live lookup, or a staff member's filing of an unknown caller
alter table hub.phone_thread_match
  add column source text not null default 'lookup' check (source in ('directory','lookup','staff')),
  add column assigned_by uuid references hub.staff,
  add column filed_at timestamptz not null default now(),        -- since when this business holds the thread (its history starts here)
  alter column customer_id drop not null,
  add constraint phone_thread_match_customer check (source = 'staff' or customer_id is not null);
create index on hub.phone_thread_match (assigned_by);
update hub.phone_thread_match m set filed_at = t.created_at from hub.phone_thread t where t.id = m.thread_id;

-- staff replies (business optional: an unassigned lead's reply is signed with the name only) and what a text said
alter table hub.comms_text_out
  alter column business drop not null,
  add column body text check (length(body) <= 1600),
  add column staff_id uuid references hub.staff;
create index on hub.comms_text_out (staff_id);
create unique index comms_text_out_staff_key on hub.comms_text_out (staff_id, idem_key) where staff_id is not null;

-- Quo contacts (from CarmaCars 0190 quo_contacts): one row per number pushed to Quo
create table hub.comms_quo_contact (
  thread_id   uuid primary key references hub.phone_thread on delete cascade,
  quo_id      text check (length(quo_id) between 1 and 64),
  hash        text check (length(hash) <= 64),
  synced_at   timestamptz,
  lease_until timestamptz,
  error       text check (length(error) <= 300),
  dirty       boolean not null default true          -- set by triggers when what Quo should hold may have changed
);
create index comms_quo_contact_dirty on hub.comms_quo_contact (thread_id) where dirty;
-- the sync's cursor and last run, and the Quo webhook this hub registered (its signing key sealed with HUB_KEY_ENC)
create table hub.comms_quo_state (
  id              boolean primary key default true check (id),
  scan_done       boolean not null default false,
  scan_cursor     text check (length(scan_cursor) <= 500),
  last_run_at     timestamptz,
  last_run        jsonb,
  webhook_id      text check (length(webhook_id) <= 64),
  webhook_key_enc bytea,
  webhook_at      timestamptz
);
insert into hub.comms_quo_state default values;
insert into app.audit_exempt values ('comms_quo_contact', 'copy of what Quo holds, refreshed every minute'),
  ('comms_quo_state', 'the Quo sync''s cursor and last run; a webhook change is audited as quo_webhook');

-- ------------------------------------------------------------------------------------------------ routing
-- The businesses whose customer records hold the number, from the hub's directory copy (0004): the person who holds the
-- phone key (every business they are linked to) and the "same phone number" suggestions not rejected. Rows from an
-- earlier directory read that no longer hold are dropped; live lookups and staff filings are left alone.
create function app._dir_matches(p_e164 text) returns table (business text, customer_id text) language sql stable security definer
set search_path = pg_catalog, public, pg_temp as $$
  select distinct on (x.business) x.business, x.customer_id from (
    select l.business, l.customer_id, l.last_seen as at from hub.person_key k join hub.person_link l on l.person_id = k.person_id
     where k.kind = 'phone' and k.value_norm = p_e164
    union all
    select s.business, s.customer_id, '-infinity'::timestamptz from hub.person_key k join hub.person_link_suggestion s on s.person_id = k.person_id
     where k.kind = 'phone' and k.value_norm = p_e164 and s.reason = 'same phone number' and s.decided is distinct from 'rejected') x
   where app._line_biz(x.business)
   order by x.business, x.at desc;
$$;
create function app._route_directory(p_thread uuid) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_e164 text := (select e164 from hub.phone_thread where id = p_thread);
begin
  delete from hub.phone_thread_match m where m.thread_id = p_thread and m.source = 'directory'
     and m.business not in (select d.business from app._dir_matches(v_e164) d);
  insert into hub.phone_thread_match (thread_id, business, customer_id, source)
  select p_thread, d.business, d.customer_id, 'directory' from app._dir_matches(v_e164) d
  on conflict (thread_id, business) do update set customer_id = excluded.customer_id, source = 'directory', assigned_by = null, matched_at = now()
   where hub.phone_thread_match.source in ('directory', 'staff');
end $$;

-- From the phone webhook (verified in Node) and the browser phone: a call or text started or changed. One thread per
-- number; idempotent by ext_id (a call's recording, transcript, summary and voicemail name the call, so they land on its
-- row). A late delivery never moves an answered or ended call back to ringing or a delivered text back to sent. STOP and
-- START count only from a text recorded for the first time. Every event files the
-- number under the businesses whose records hold it.
create or replace function app.comms_record(p_line_e164 text, p jsonb) returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp set jit = off as $$
declare v_line text; v_e164 text := p ->> 'number'; v_thread uuid; v_new_thread boolean; v_person uuid; e hub.comms_event;
  v_at timestamptz := coalesce((p ->> 'at')::timestamptz, now()); v_status text := p ->> 'status';
  v_vm text := case when p ->> 'voicemail_url' ~ '^https://' then left(p ->> 'voicemail_url', 2000) end;
begin
  if jsonb_typeof(p) <> 'object' then raise exception 'event must be a JSON object' using errcode = '22023'; end if;
  select id into v_line from hub.comms_line where e164 = p_line_e164;
  if v_line is null then raise exception 'Unknown line.' using errcode = 'P0002'; end if;
  select k.person_id into v_person from hub.person_key k where k.kind = 'phone' and k.value_norm = v_e164;
  insert into hub.phone_thread as t (line_id, e164, person_id, last_at) values (v_line, v_e164, v_person, v_at)
  on conflict (line_id, e164) do update set last_at = greatest(t.last_at, excluded.last_at), person_id = coalesce(excluded.person_id, t.person_id)
  returning id, (xmax = 0) into v_thread, v_new_thread;
  perform app._route_directory(v_thread);
  select * into e from hub.comms_event where ext_id = p ->> 'ext_id' for update;
  if found then
    update hub.comms_event set
      status = case when v_status is null then status
                    when status in ('ended','missed') and v_status in ('ringing','answered') then status
                    when status = 'answered' and v_status = 'ringing' then status
                    when status in ('delivered','failed') and v_status = 'sent' then status
                    else v_status end,
      answered_at = coalesce((p ->> 'answered_at')::timestamptz, answered_at),
      ended_at = coalesce((p ->> 'ended_at')::timestamptz, ended_at),
      answered_by = coalesce(app._staff_ref(p ->> 'answered_by'), answered_by),
      text_length = coalesce((p ->> 'text_length')::int, text_length),
      body = coalesce(left(p ->> 'body', 1600), body),
      media = case when jsonb_array_length(coalesce(p -> 'media', '[]')) > 0 then p -> 'media' else media end,
      error_code = coalesce(left(p ->> 'error_code', 40), error_code),
      duration = coalesce((p ->> 'duration')::int, duration),
      recordings = case when jsonb_array_length(coalesce(p -> 'recordings', '[]')) > 0 then p -> 'recordings' else recordings end,
      transcript = case when jsonb_array_length(coalesce(p -> 'transcript', '[]')) > 0 then p -> 'transcript' else transcript end,
      summary = case when jsonb_array_length(coalesce(p -> 'summary', '[]')) > 0 then p -> 'summary' else summary end,
      next_steps = case when jsonb_array_length(coalesce(p -> 'next_steps', '[]')) > 0 then p -> 'next_steps' else next_steps end,
      voicemail_text = coalesce(left(p ->> 'voicemail_text', 4000), voicemail_text),
      voicemail_url = coalesce(v_vm, voicemail_url)
     where id = e.id;
    return jsonb_build_object('id', e.id, 'thread_id', v_thread, 'new', false, 'new_thread', v_new_thread);
  end if;
  -- STOP and START only from a new text: a replayed old STOP never undoes a newer START
  if p ->> 'keyword' = 'stop' then update hub.phone_thread set marketing_opt_out_at = now() where id = v_thread;
  elsif p ->> 'keyword' = 'start' then update hub.phone_thread set marketing_opt_out_at = null where id = v_thread;
  end if;
  insert into hub.comms_event (thread_id, ext_id, channel, direction, at, answered_at, ended_at, status, text_length, answered_by,
                               body, media, error_code, duration, recordings, transcript, summary, next_steps, voicemail_text, voicemail_url)
  values (v_thread, p ->> 'ext_id', p ->> 'channel', p ->> 'direction', v_at, (p ->> 'answered_at')::timestamptz, (p ->> 'ended_at')::timestamptz,
          coalesce(v_status, case when p ->> 'channel' = 'call' then 'ended' when p ->> 'direction' = 'out' then 'sent' else 'received' end),
          (p ->> 'text_length')::int, app._staff_ref(p ->> 'answered_by'),
          left(p ->> 'body', 1600), coalesce(p -> 'media', '[]'), left(p ->> 'error_code', 40), (p ->> 'duration')::int,
          coalesce(p -> 'recordings', '[]'), coalesce(p -> 'transcript', '[]'), coalesce(p -> 'summary', '[]'), coalesce(p -> 'next_steps', '[]'),
          left(p ->> 'voicemail_text', 4000), v_vm)
  returning * into e;
  return jsonb_build_object('id', e.id, 'thread_id', v_thread, 'new', true, 'new_thread', v_new_thread);
end $$;

-- The pop-up's live lookup for a thread: p_checked lists the businesses that answered (a business that did not answer
-- keeps its last match), p_records the ones that know the number ({business, customer_id}). A staff filing stays until a
-- business's own record replaces it.
create or replace function app.comms_match_save(p_staff uuid, p_thread uuid, p_checked text[], p_records jsonb) returns void language plpgsql
security definer set search_path = pg_catalog, public, pg_temp set jit = off as $$
begin
  if not app._on_line(p_staff) then raise exception 'No access.' using errcode = '42501'; end if;
  delete from hub.phone_thread_match m where m.thread_id = p_thread and m.business = any (p_checked) and m.source <> 'staff'
     and m.business not in (select r ->> 'business' from jsonb_array_elements(coalesce(p_records, '[]')) r);
  insert into hub.phone_thread_match (thread_id, business, customer_id, source)
  select p_thread, r ->> 'business', r ->> 'customer_id', 'lookup' from jsonb_array_elements(coalesce(p_records, '[]')) r
   where r ->> 'business' = any (p_checked) and app._line_biz(r ->> 'business') and nullif(r ->> 'customer_id', '') is not null
  on conflict (thread_id, business) do update set customer_id = excluded.customer_id, source = 'lookup', assigned_by = null, matched_at = now();
end $$;

-- An unassigned lead filed (or unfiled) under a business by a staff member who works it.
create function app.comms_assign(p_staff uuid, p_thread uuid, p_business text, p_on boolean) returns void language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if not app._on_line(p_staff) or not exists (select 1 from hub.phone_thread where id = p_thread) then raise exception 'No such caller.' using errcode = 'P0002'; end if;
  if p_business is null or not app._note_ok(p_staff, p_business) then raise exception 'You do not work that business.' using errcode = '42501'; end if;
  perform app._act(p_staff);
  if p_on then
    insert into hub.phone_thread_match (thread_id, business, customer_id, source, assigned_by) values (p_thread, p_business, null, 'staff', p_staff)
    on conflict (thread_id, business) do nothing;
  else
    delete from hub.phone_thread_match where thread_id = p_thread and business = p_business and source = 'staff';
  end if;
  perform app._audit_write(case when p_on then 'phone_file' else 'phone_unfile' end, p_business, 'phone_thread', p_thread::text, '{}');
end $$;

-- The hub contact's name (null clears it: the directory's name shows again).
create function app.comms_contact_name(p_staff uuid, p_thread uuid, p_name text) returns void language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if not app._on_line(p_staff) or not exists (select 1 from hub.phone_thread where id = p_thread) then raise exception 'No such caller.' using errcode = 'P0002'; end if;
  if p_name is not null and length(btrim(p_name)) not between 1 and 120 then raise exception 'A name is 1 to 120 characters.' using errcode = '22023'; end if;
  perform app._act(p_staff);
  update hub.phone_thread set contact_name = nullif(btrim(p_name), '') where id = p_thread;
end $$;

-- ------------------------------------------------------------------------------------------------ texts out
select pg_temp.patch_fn('app.comms_text_request(text,text,jsonb)'::regprocedure,
  'if not exists (select 1 from hub.business where slug = p_business and status <> ''paused'') then',
  'if not app._line_biz(p_business) or not exists (select 1 from hub.business where slug = p_business and status <> ''paused'') then');
select pg_temp.patch_fn('app.comms_text_request(text,text,jsonb)'::regprocedure,
  'insert into hub.comms_text_out (business, idem_key, thread_id, line_id, kind, text_length, signed_by, about_kind, about_id)',
  'insert into hub.comms_text_out (business, idem_key, thread_id, line_id, kind, text_length, signed_by, about_kind, about_id, body)');
select pg_temp.patch_fn('app.comms_text_request(text,text,jsonb)'::regprocedure,
  'left(trim(p ->> ''signed_by''), 40), p -> ''about'' ->> ''kind'', p -> ''about'' ->> ''id'')',
  'left(trim(p ->> ''signed_by''), 40), p -> ''about'' ->> ''kind'', p -> ''about'' ->> ''id'', left(p ->> ''body'', 1600))');
select pg_temp.patch_fn('app.comms_text_done(uuid,text,text)'::regprocedure,
  'insert into hub.comms_event (thread_id, ext_id, channel, direction, at, status, text_length)
  values (o.thread_id, coalesce(p_ext_id, ''out:'' || o.id), ''text'', ''out'', now(), ''sent'', o.text_length) on conflict (ext_id) do nothing;',
  'insert into hub.comms_event (thread_id, ext_id, channel, direction, at, status, text_length, body)
  values (o.thread_id, coalesce(p_ext_id, ''out:'' || o.id), ''text'', ''out'', now(), ''sent'', o.text_length, o.body)
  on conflict (ext_id) do update set body = coalesce(hub.comms_event.body, excluded.body);');

-- The name a business's texts are signed with (its own branding); null for a business not on the line.
create function app.comms_brand(p_business text) returns text language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select b.name from hub.business b where b.slug = p_business and app._line_biz(b.slug);
$$;

-- A staff reply from a thread (from CarmaCars 0085 phone_reply). p: body (the whole text as it is sent), signed_by (the
-- staff member's first name), business (optional; must be one they work on the line). Once per key; limited per person.
create function app.comms_reply_request(p_staff uuid, p_thread uuid, p_key text, p jsonb) returns jsonb language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
declare t hub.phone_thread; v_line hub.comms_line; o hub.comms_text_out; v_biz text := nullif(p ->> 'business', ''); v_body text := btrim(coalesce(p ->> 'body', ''));
  v_limit int := coalesce((app._setting('comms.replies_per_10_minutes') #>> '{}')::int, 30);
begin
  select * into t from hub.phone_thread where id = p_thread;
  if not found or not app._on_line(p_staff) then raise exception 'No such caller.' using errcode = 'P0002'; end if;
  if v_biz is not null and not app._note_ok(p_staff, v_biz) then raise exception 'You do not work that business.' using errcode = '42501'; end if;
  if p_key is null or length(p_key) not between 8 and 128 then raise exception 'A reply needs its key.' using errcode = '22023'; end if;
  select * into o from hub.comms_text_out where staff_id = p_staff and idem_key = p_key;
  if found then return jsonb_build_object('send', false, 'id', o.id, 'status', o.status, 'replayed', true); end if;
  if length(v_body) not between 1 and 1600 then raise exception 'Write the text (1600 characters at most).' using errcode = '22023'; end if;
  if length(btrim(coalesce(p ->> 'signed_by', ''))) = 0 then raise exception 'A text is signed with a person''s first name.' using errcode = '22023'; end if;
  if not app.rate_check('reply:' || p_staff, v_limit, interval '10 minutes') then raise exception 'That is a lot of texts. Wait a few minutes and send again.' using errcode = '54000'; end if;
  select * into v_line from hub.comms_line where id = t.line_id;
  perform app._act(p_staff);
  insert into hub.comms_text_out (business, idem_key, thread_id, line_id, kind, text_length, signed_by, about_kind, about_id, body, staff_id)
  values (v_biz, p_key, t.id, v_line.id, 'transactional', length(v_body), left(btrim(p ->> 'signed_by'), 40), 'thread', t.id::text, v_body, p_staff)
  returning * into o;
  return jsonb_build_object('send', true, 'id', o.id, 'from', v_line.e164, 'to', t.e164, 'status', o.status, 'replayed', false);
end $$;

-- ------------------------------------------------------------------------------------------------ reads
-- A call rings everyone on the line for 3 minutes; a call answered in the browser phone stays live for the person on it.
select pg_temp.patch_fn('app.comms_ringing(uuid)'::regprocedure,
  'where app._on_line(p_staff) and e.status = ''ringing'' and e.channel = ''call'' and e.at > now() - interval ''3 minutes'';',
  'where app._on_line(p_staff) and e.channel = ''call'' and ((e.status = ''ringing'' and e.at > now() - interval ''3 minutes'')
      or (e.status = ''answered'' and e.answered_by = p_staff and e.ended_at is null and e.at > now() - interval ''2 hours''));');

-- The pop-up: as 0007, plus the contact's name, how each match was made, the businesses on the line this person works
-- (the only ones looked up live) and the recent calls and texts with what was said.
create or replace function app.call_popup(p_staff uuid, p_event uuid) returns jsonb language sql stable security definer
set search_path = pg_catalog, public, pg_temp set jit = off as $$
  with ev as (select e.* from hub.comms_event e where e.id = p_event and app._on_line(p_staff)),
  th as (select t.* from hub.phone_thread t join ev on ev.thread_id = t.id)
  select jsonb_build_object(
    'event', (select jsonb_build_object('id', id, 'thread_id', thread_id, 'channel', channel, 'direction', direction, 'at', at, 'answered_at', answered_at,
                                        'ended_at', ended_at, 'status', status) from ev),
    'thread', (select jsonb_build_object('id', th.id, 'number', th.e164, 'marketing_opt_out', th.marketing_opt_out_at is not null,
                                         'name', coalesce(th.contact_name, app._line_name(th.person_id))) from th),
    'past', (select jsonb_build_object('calls', count(*) filter (where e.channel = 'call'), 'texts', count(*) filter (where e.channel = 'text'), 'last_at', max(e.at))
               from hub.comms_event e, ev where e.thread_id = ev.thread_id and e.id <> ev.id),
    'line_businesses', (select coalesce(jsonb_agg(v.business order by v.business), '[]') from app._vis(p_staff) v where app._line_biz(v.business)),
    'recent', (select coalesce(jsonb_agg(x order by x.at desc), '[]') from (
                 select e.id, e.channel, e.direction, e.status, e.at, e.duration, left(e.body, 200) as body, e.summary, left(e.voicemail_text, 200) as voicemail_text
                   from hub.comms_event e, ev where e.thread_id = ev.thread_id and e.id <> ev.id order by e.at desc limit 8) x),
    'matches', (select coalesce(jsonb_agg(jsonb_build_object('business', m.business, 'customer_id', m.customer_id, 'source', m.source)), '[]')
                  from hub.phone_thread_match m join ev on ev.thread_id = m.thread_id
                 where m.business in (select business from app._vis(p_staff)) and app._line_biz(m.business)),
    'notes', (select coalesce(jsonb_agg(x order by x.at desc, x.id desc), '[]') from (
                select n.id, n.business, n.at, n.text, s.name as author, n.event_id is not null as from_call
                  from hub.comms_note n join hub.staff s on s.id = n.staff_id join ev on ev.thread_id = n.thread_id
                 where app._note_ok(p_staff, n.business) order by n.at desc, n.id desc limit 50) x))
  where exists (select 1 from ev);
$$;

-- The businesses on the line this person works (the Phone page's filters, filing and reply choices).
create function app.comms_line_businesses(p_staff uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_agg(v.business order by v.business), '[]') from app._vis(p_staff) v where app._line_biz(v.business);
$$;

-- The Phone page's list: as 0007, with the contact's name, what the last text said (80 characters) and matches on the line only.
create or replace function app.comms_inbox(p_staff uuid, p_business text default null, p_channel text default null, p_before timestamptz default null)
returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp set jit = off as $$
  with vis as (select business from app._vis(p_staff) where app._line_biz(business)),
  t as (
    select t.*, (select coalesce(array_agg(distinct x.b order by x.b), '{}') from (
                   select m.business as b from hub.phone_thread_match m where m.thread_id = t.id and m.business in (select business from vis)
                   union select n.business from hub.comms_note n where n.thread_id = t.id and n.business in (select business from vis)) x) as businesses
      from hub.phone_thread t where app._on_line(p_staff) and (p_before is null or t.last_at < p_before))
  select coalesce(jsonb_agg(x order by x.last_at desc), '[]') from (
    select t.id, t.e164 as number, t.last_at, t.businesses, t.marketing_opt_out_at is not null as marketing_opt_out,
           coalesce(t.contact_name, app._line_name(t.person_id)) as name,
           (select jsonb_build_object('id', e.id, 'channel', e.channel, 'direction', e.direction, 'status', e.status, 'at', e.at, 'text_length', e.text_length,
                                      'body', left(coalesce(e.body, e.voicemail_text, e.summary ->> 0), 80))
              from hub.comms_event e where e.thread_id = t.id and (p_channel is null or e.channel = p_channel) order by e.at desc limit 1) as last,
           (select count(*) from hub.comms_event e where e.thread_id = t.id and e.handled_at is null and e.status in ('missed','received') and e.at > now() - interval '7 days') as waiting,
           (select count(*) from hub.comms_note n where n.thread_id = t.id and app._note_ok(p_staff, n.business)) as notes
      from t
     where (p_business is null or (p_business = 'none' and cardinality(t.businesses) = 0) or p_business = any (t.businesses))
       and (p_channel is null or exists (select 1 from hub.comms_event e where e.thread_id = t.id and e.channel = p_channel))
     order by t.last_at desc limit 100) x;
$$;

-- One thread: its calls and texts with what was said and heard, the businesses it is filed under, and the notes.
create or replace function app.comms_thread(p_staff uuid, p_thread uuid) returns jsonb language sql stable security definer
set search_path = pg_catalog, public, pg_temp set jit = off as $$
  select jsonb_build_object('id', t.id, 'number', t.e164, 'marketing_opt_out', t.marketing_opt_out_at is not null,
    'name', coalesce(t.contact_name, app._line_name(t.person_id)), 'contact_name', t.contact_name,
    'quo_contact', exists (select 1 from hub.comms_quo_contact q where q.thread_id = t.id and q.quo_id is not null),
    'matches', (select coalesce(jsonb_agg(jsonb_build_object('business', m.business, 'customer_id', m.customer_id, 'source', m.source) order by m.business), '[]')
                  from hub.phone_thread_match m where m.thread_id = t.id and m.business in (select business from app._vis(p_staff)) and app._line_biz(m.business)),
    'events', (select coalesce(jsonb_agg(x order by x.at desc), '[]') from (select e.id, e.channel, e.direction, e.status, e.at, e.ended_at, e.text_length, e.handled_at,
                 e.body, e.media, e.error_code, e.duration, e.recordings, e.transcript, e.summary, e.next_steps, e.voicemail_text, e.voicemail_url
                 from hub.comms_event e where e.thread_id = t.id order by e.at desc limit 100) x),
    'notes', (select coalesce(jsonb_agg(x order by x.at desc, x.id desc), '[]') from (select n.id, n.business, n.at, n.text, s.name as author, n.event_id is not null as from_call
                 from hub.comms_note n join hub.staff s on s.id = n.staff_id where n.thread_id = t.id and app._note_ok(p_staff, n.business) order by n.at desc, n.id desc limit 100) x))
    from hub.phone_thread t where t.id = p_thread and app._on_line(p_staff);
$$;

-- A business's own customer (GET /internal/v1/comms/history, the business's key). A number may be filed under several
-- businesses; each sees only its own part of the thread: calls and texts that came in while the thread was filed under it,
-- calls placed while it was, the texts it sent (or staff sent for it), and the notes tagged with it.
create function app.comms_history(p_business text, p_customer_id text, p_phone text) returns jsonb language sql stable security definer
set search_path = pg_catalog, public, pg_temp as $$
  with th as (select m.thread_id, min(m.filed_at) as since from hub.phone_thread_match m join hub.phone_thread t on t.id = m.thread_id
               where app._line_biz(p_business) and m.business = p_business
                 and ((p_customer_id is not null and m.customer_id = p_customer_id) or (p_phone is not null and t.e164 = p_phone))
               group by m.thread_id),
  ev as (select e.* , th.since from hub.comms_event e join th on th.thread_id = e.thread_id
          where (e.channel = 'text' and e.direction = 'out'
                 and exists (select 1 from hub.comms_text_out o where o.business = p_business and o.thread_id = e.thread_id and (o.ext_id = e.ext_id or 'out:' || o.id = e.ext_id)))
             or ((e.channel = 'call' or e.direction = 'in') and e.at >= th.since))
  select jsonb_build_object(
    'events', (select coalesce(jsonb_agg(x order by x.at desc), '[]') from (
                 select e.id, t.e164 as number, e.channel, e.direction, e.status, e.at, e.duration, e.body, e.media, e.summary, e.next_steps,
                        e.voicemail_text, e.voicemail_url, e.recordings, e.transcript
                   from ev e join hub.phone_thread t on t.id = e.thread_id order by e.at desc limit 200) x),
    'notes', (select coalesce(jsonb_agg(x order by x.at desc), '[]') from (
                 select n.id, n.at, n.text, s.name as author from hub.comms_note n join th on th.thread_id = n.thread_id join hub.staff s on s.id = n.staff_id
                  where n.business = p_business order by n.at desc limit 100) x));
$$;

-- ------------------------------------------------------------------------------------------------ Quo contacts
-- What Quo should hold for a number: the name (staff's, else the directory's, else "Caller" and the last four digits),
-- the businesses it is filed under as the company, and whether it is a customer or a lead. Never one business's name for all.
create function app._quo_person(p_thread uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  with t as (select t.id, t.e164, nullif(btrim(coalesce(t.contact_name, app._line_name(t.person_id))), '') as nm
               from hub.phone_thread t where t.id = p_thread),
  b as (select string_agg(distinct bz.name, ', ' order by bz.name) as names, bool_or(m.source <> 'staff') as known
          from hub.phone_thread_match m join hub.business bz on bz.slug = m.business where m.thread_id = p_thread and app._line_biz(m.business))
  select jsonb_build_object('number', t.e164,
    'first_name', left(coalesce(split_part(t.nm, ' ', 1), 'Caller'), 80),
    'last_name', case when t.nm is null then right(t.e164, 4) else nullif(btrim(substr(t.nm, length(split_part(t.nm, ' ', 1)) + 1)), '') end,
    'email', null, 'company', left(b.names, 120),
    'role', case when b.known then 'Customer' when b.names is not null then 'Lead' else 'Unassigned lead' end)
    from t, b;
$$;

-- What Quo should hold may have changed: a new number, a new name, a new filing. Only these rows are looked at by the sync.
create function app._quo_dirty(p_thread uuid) returns void language sql security definer set search_path = pg_catalog, public, pg_temp as $$
  insert into hub.comms_quo_contact as q (thread_id, dirty) values (p_thread, true) on conflict (thread_id) do update set dirty = true where not q.dirty;
$$;
create function app._quo_dirty_thread() returns trigger language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin perform app._quo_dirty(new.id); return null; end $$;
create function app._quo_dirty_match() returns trigger language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin perform app._quo_dirty(coalesce(new.thread_id, old.thread_id)); return null; end $$;
create function app._quo_dirty_person() returns trigger language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  insert into hub.comms_quo_contact as q (thread_id, dirty) select t.id, true from hub.phone_thread t where t.person_id = new.id
  on conflict (thread_id) do update set dirty = true where not q.dirty;
  return null;
end $$;
create trigger quo_dirty_new after insert on hub.phone_thread for each row execute function app._quo_dirty_thread();
create trigger quo_dirty_name after update of contact_name, person_id on hub.phone_thread for each row
  when (old.contact_name is distinct from new.contact_name or old.person_id is distinct from new.person_id) execute function app._quo_dirty_thread();
create trigger quo_dirty_filed after insert or delete on hub.phone_thread_match for each row execute function app._quo_dirty_match();
create trigger quo_dirty_source after update of source on hub.phone_thread_match for each row when (old.source is distinct from new.source) execute function app._quo_dirty_match();
create trigger quo_dirty_person after update of display_name on hub.person for each row when (old.display_name is distinct from new.display_name)
  execute function app._quo_dirty_person();
insert into hub.comms_quo_contact (thread_id) select id from hub.phone_thread on conflict do nothing;

-- The sync's work (from CarmaCars server_quo_contacts_due): first one read of Quo's list (to take over contacts it already
-- has), then the changed numbers (dirty), newest first, each leased for 10 minutes. A change that leaves what Quo holds
-- the same is cleared without a call to Quo.
create function app.comms_contacts_due(p_limit int) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare st hub.comms_quo_state; v_rows jsonb;
begin
  if not coalesce((app._setting('comms.quo_contacts') #>> '{}')::boolean, false) then
    return jsonb_build_object('enabled', false, 'rows', '[]'::jsonb, 'scan', jsonb_build_object('needed', false));
  end if;
  select * into st from hub.comms_quo_state;
  if not st.scan_done then return jsonb_build_object('enabled', true, 'rows', '[]'::jsonb, 'scan', jsonb_build_object('needed', true, 'cursor', st.scan_cursor)); end if;
  with d as (
    select q.thread_id as id, t.e164, q.quo_id, q.hash as old_hash, t.last_at, app._quo_person(q.thread_id) as person
      from hub.comms_quo_contact q join hub.phone_thread t on t.id = q.thread_id
     where q.dirty and (q.lease_until is null or q.lease_until < now())
     order by t.last_at desc limit greatest(0, least(coalesce(p_limit, 40), 100) * 4)),
  h as (select d.*, md5(d.person::text) as hash from d),
  same as (update hub.comms_quo_contact q set dirty = false from h where q.thread_id = h.id and h.quo_id is not null and h.hash is not distinct from h.old_hash returning q.thread_id),
  due as (select h.* from h where not (h.quo_id is not null and h.hash is not distinct from h.old_hash) order by h.last_at desc limit greatest(0, least(coalesce(p_limit, 40), 100))),
  leased as (update hub.comms_quo_contact q set lease_until = now() + interval '10 minutes' from due where q.thread_id = due.id returning q.thread_id)
  select coalesce(jsonb_agg(jsonb_build_object('number', due.e164, 'quo_id', due.quo_id, 'hash', due.hash, 'dirty_at', null,
                                               'external_id', 'alm-' || due.id, 'person', due.person)), '[]')
    into v_rows from due join leased on leased.thread_id = due.id;
  return jsonb_build_object('enabled', true, 'rows', v_rows, 'scan', jsonb_build_object('needed', false));
end $$;

-- One page of Quo's contact list: a number we have takes over the contact Quo already holds (numbers in E.164).
create function app.comms_contacts_found(p jsonb) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  insert into hub.comms_quo_contact as q (thread_id, quo_id)
  select distinct on (t.id) t.id, c ->> 'id' from jsonb_array_elements(coalesce(p -> 'contacts', '[]')) c
    cross join lateral jsonb_array_elements_text(coalesce(c -> 'phones', '[]')) ph
    join hub.phone_thread t on t.e164 = ph
   where length(c ->> 'id') between 1 and 64
  on conflict (thread_id) do update set quo_id = excluded.quo_id where q.quo_id is null;
  update hub.comms_quo_state set scan_cursor = left(p ->> 'cursor', 500), scan_done = coalesce((p ->> 'done')::boolean, false) where id;
end $$;

-- One number's result: its contact id and what was sent, or why not (a permanent refusal waits a day, others 10 minutes).
create function app.comms_contact_done(p jsonb) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_thread uuid := (select t.id from hub.phone_thread t where t.e164 = p ->> 'number' order by t.created_at limit 1);
begin
  if v_thread is null then return; end if;
  if coalesce((p ->> 'ok')::boolean, false) then
    -- still dirty when the contact changed again while it was being sent
    update hub.comms_quo_contact set quo_id = left(p ->> 'quo_id', 64), hash = left(p ->> 'hash', 64), synced_at = now(), lease_until = null, error = null,
           dirty = md5(app._quo_person(v_thread)::text) is distinct from p ->> 'hash' where thread_id = v_thread;
  else
    update hub.comms_quo_contact set error = left(p ->> 'error', 300),
           lease_until = now() + case when coalesce((p ->> 'permanent')::boolean, false) then interval '1 day' else interval '10 minutes' end where thread_id = v_thread;
  end if;
end $$;

create function app.comms_contacts_run(p jsonb) returns void language sql security definer set search_path = pg_catalog, public, pg_temp as $$
  update hub.comms_quo_state set last_run_at = now(), last_run = p where id;
$$;

-- ------------------------------------------------------------------------------------------------ the Quo connection
-- The webhook's sealed key and the line's numbers, for the webhook route and the setup (server only).
create function app.quo_state() returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select jsonb_build_object('webhook_id', s.webhook_id, 'webhook_key_enc', encode(s.webhook_key_enc, 'base64'), 'webhook_at', s.webhook_at,
    'lines', (select coalesce(jsonb_agg(l.e164 order by l.created_at), '[]') from hub.comms_line l))
    from hub.comms_quo_state s;
$$;
-- The setup's result: the webhook's id and, when Quo issued one, its new signing key (sealed). p_actor is the owner who
-- pressed Connect, or null for the hub's own first connection once QUO_API_KEY is set.
create function app.quo_webhook_save(p_actor uuid, p_webhook_id text, p_key_enc bytea) returns void language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if p_actor is not null then perform app._require_owner(p_actor); perform app._act(p_actor); end if;
  update hub.comms_quo_state set webhook_id = left(p_webhook_id, 64), webhook_key_enc = coalesce(p_key_enc, webhook_key_enc), webhook_at = now() where id;
  perform app._audit_write('quo_webhook', null, 'quo_webhook', left(p_webhook_id, 64), jsonb_build_object('new_key', p_key_enc is not null));
end $$;
-- The owner's view of the connection and the contacts sync.
create function app.quo_status(p_staff uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select jsonb_build_object('webhook', s.webhook_id is not null, 'webhook_at', s.webhook_at, 'scan_done', s.scan_done, 'last_run_at', s.last_run_at, 'last_run', s.last_run,
    'contacts', (select count(*) from hub.comms_quo_contact q where q.quo_id is not null),
    'waiting', (select count(*) from hub.phone_thread t where not exists (select 1 from hub.comms_quo_contact q where q.thread_id = t.id and q.quo_id is not null)),
    'failing', (select count(*) from hub.comms_quo_contact q where q.error is not null))
    from hub.comms_quo_state s where exists (select 1 from hub.staff x where x.id = p_staff and x.is_owner and x.status = 'active');
$$;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'app' and p.prosecdef and (p.proname like 'comms\_%' or p.proname like 'quo\_%' or p.proname in ('_line_biz', '_line_name', '_dir_matches', '_route_directory', '_quo_person', '_quo_dirty')) loop
    execute format('alter function %s set jit = off', f.sig);
  end loop;
end $$;

select app._lock_tables();
select app.attach_audit();
select app._grant_server();
