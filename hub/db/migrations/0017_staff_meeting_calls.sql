-- 0017: the weekly Almash staff meeting across every business, with its deck, calendar invites by email and in-site
-- calls; interview invites and interview calls (R4).
-- From CarmaCars: 5000_r50_calendar_invites (invites, updates, cancels: one UID a person and event, SEQUENCE up each
-- change), 5010_r50_in_site_calls (rooms decided by the database, attendance by itself, guest links for candidates,
-- the outside link as the fallback), 4600_r50_townhall_deck_more and 4620_r50_townhall_dev_bugs (the deck slides).
-- Changed for the hub: one meeting for all Almash staff (the owner's wish: no business ran its own townhall), so the deck is
-- built from the hub's own copies (visitors from count_now snapshots, the week's most serious alert, disputes, staff
-- birthdays, a line per staff member from activity and To dos, bug reports fixed, tech updates an Admin adds). The .ics
-- is built by the kit (packages/kit/src/calendar/ics.ts) at send time from the invite stored on the outbox row. The
-- calls run on the shared Almash LiveKit through the kit's provider seam, off until the server env has its keys.
set local check_function_bodies = off;

-- ---------------------------------------------------------------------------------------------------- settings
insert into hub.setting (key, value) values
  ('meeting.weekly', '{"on": true, "dow": 1, "at": "10:00", "minutes": 30, "title": "Almash weekly staff meeting", "calls": "in_site", "fallback_url": null}'),
  ('hiring.interview_minutes', '20')
on conflict (key) do nothing;

alter table hub.staff
  add column birthday_month smallint check (birthday_month between 1 and 12),
  add column birthday_day smallint check (birthday_day between 1 and 31),
  add constraint staff_birthday_pair check ((birthday_month is null) = (birthday_day is null));

-- ---------------------------------------------------------------------------------------------------- tables
create table hub.meeting_cancel (
  meeting_at timestamptz primary key,
  reason     text not null check (length(btrim(reason)) between 3 and 200),
  by_staff   uuid references hub.staff,
  at         timestamptz not null default now()
);
create index on hub.meeting_cancel (by_staff);

create table hub.meeting_deck (
  week_of       date primary key,
  meeting_at    timestamptz not null,
  slides        jsonb not null default '[]' check (jsonb_typeof(slides) = 'array'),
  incident_pick text check (length(incident_pick) <= 120),
  incident_note text check (length(incident_note) <= 300),
  built_at      timestamptz not null default now()
);

create table hub.tech_update (
  id       bigserial primary key,
  at       timestamptz not null default now(),
  business text references hub.business,
  title    text not null check (length(btrim(title)) between 3 and 120),
  summary  text not null check (length(btrim(summary)) between 3 and 400),
  by_staff uuid references hub.staff
);
create index on hub.tech_update (at desc);
create index on hub.tech_update (business);
create index on hub.tech_update (by_staff);

-- A day's value of a visitors metric a business sends in its counts (the highest seen that Toronto day).
create table hub.count_day (
  business text not null references hub.business, day date not null, metric text not null, value bigint not null,
  primary key (business, day, metric)
);
insert into app.audit_exempt values ('count_day', 'a daily copy of the businesses'' counts');

-- Every invite and cancellation sent (5000): one UID a person and event, SEQUENCE up with each change.
create table hub.calendar_invite (
  id             uuid primary key default gen_random_uuid(),
  kind           text not null check (kind in ('meeting', 'interview')),
  staff_id       uuid references hub.staff on delete cascade,
  candidate_id   uuid references hub.hire_candidate on delete cascade,
  uid            text not null check (uid ~ '^[A-Za-z0-9@._-]{5,200}$'),
  seq            int not null check (seq >= 0),
  method         text not null check (method in ('REQUEST', 'CANCEL')),
  starts_at      timestamptz not null,
  ends_at        timestamptz not null check (ends_at > starts_at),
  weekly         text check (weekly in ('MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU')),
  exdates        timestamptz[] not null default '{}',
  sig            text not null,
  attendee_email citext not null,
  created_at     timestamptz not null default now(),
  check (staff_id is not null or candidate_id is not null)
);
create index on hub.calendar_invite (staff_id, kind, created_at desc);
create index on hub.calendar_invite (candidate_id, kind, created_at desc);
insert into app.audit_exempt values ('calendar_invite', 'a log of invites sent');

-- The candidate's single link into their interview call (only its hash is kept; a new invite makes a new link).
create table hub.call_guest (
  candidate_id uuid primary key references hub.hire_candidate on delete cascade,
  token_hash   text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  starts_at    timestamptz not null,
  created_at   timestamptz not null default now()
);

-- Attendance by itself (5010): the page's heartbeat and the media server's webhook, whichever comes first.
create table hub.meet_attendance (
  room         text not null check (room ~ '^[a-z0-9-]{6,80}$'),
  identity     text not null check (identity ~ '^(u|g)-[0-9a-f-]{36}$'),
  staff_id     uuid references hub.staff on delete cascade,
  candidate_id uuid references hub.hire_candidate on delete cascade,
  first_at     timestamptz not null default now(),
  last_seen    timestamptz not null default now(),
  left_at      timestamptz,
  primary key (room, identity)
);
create index on hub.meet_attendance (staff_id);
create index on hub.meet_attendance (candidate_id);
insert into app.audit_exempt values ('meet_attendance', 'presence heartbeats');

-- The outbox carries the invite; the sender builds the .ics from it (kit calendar/ics.ts).
alter table hub.email_outbox add column invite jsonb check (invite is null or jsonb_typeof(invite) = 'object');

-- ---------------------------------------------------------------------------------------------------- mail
-- One account email in the Almash look to an address (a candidate has no staff account). _mail (0014) now uses it.
create function app._mail_addr(p_to text, p_staff uuid, p_template text, p_subject text, p_heading text, p_paras text[], p_button_text text, p_button_url text, p_dedupe text, p_invite jsonb default null)
returns uuid language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_html text; v_text text; v_body text := ''; x text; v_id uuid;
begin
  if nullif(trim(p_to), '') is null then return null; end if;
  foreach x in array p_paras loop
    v_body := v_body || '<p style="margin:0 0 16px;font:15px/24px Arial,Helvetica,sans-serif;color:#111111;">' || app._esc(x) || '</p>';
  end loop;
  v_html := '<!doctype html><html><body style="margin:0;background:#F5F0EB;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:24px 12px;">'
    || '<table role="presentation" width="600" style="max-width:600px;width:100%;background:#ffffff;" cellspacing="0" cellpadding="0">'
    || '<tr><td style="background:#000000;padding:22px 28px;font:700 26px/32px Arial,Helvetica,sans-serif;color:#C0392B;">Almash</td></tr>'
    || '<tr><td style="padding:28px;"><h1 style="margin:0 0 16px;font:700 22px/28px Arial,Helvetica,sans-serif;color:#111111;">' || app._esc(p_heading) || '</h1>' || v_body
    || case when p_button_url is not null then '<p style="margin:8px 0 0;"><a href="' || app._esc(p_button_url) || '" style="display:inline-block;padding:13px 26px;background:#C0392B;color:#ffffff;font:700 15px/20px Arial,Helvetica,sans-serif;border-radius:999px;text-decoration:none;">' || app._esc(p_button_text) || '</a></p>' else '' end
    || '</td></tr><tr><td style="background:#F5F0EB;padding:18px 28px;font:12px/19px Arial,Helvetica,sans-serif;color:#5E5A55;">Almash Corp. Questions: info@almash.ca</td></tr></table></td></tr></table></body></html>';
  v_text := p_heading || E'\n\n' || array_to_string(p_paras, E'\n\n') || case when p_button_url is not null then E'\n\n' || p_button_text || ': ' || p_button_url else '' end || E'\n\nAlmash Corp. Questions: info@almash.ca';
  v_id := app.outbox_queue(jsonb_build_object('staff_id', p_staff, 'to', trim(p_to), 'template', p_template, 'category', 'account', 'subject', p_subject, 'html', v_html, 'text', v_text, 'dedupe_key', p_dedupe));
  if v_id is not null and p_invite is not null then update hub.email_outbox set invite = p_invite where id = v_id; end if;
  return v_id;
end $$;

create or replace function app._mail(p_staff uuid, p_template text, p_subject text, p_heading text, p_paras text[], p_button_text text, p_button_url text, p_dedupe text) returns uuid
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare s hub.staff;
begin
  select * into s from hub.staff where id = p_staff;
  if not found then return null; end if;
  return app._mail_addr(s.email::text, p_staff, p_template, p_subject, p_heading, p_paras, p_button_text, p_button_url, p_dedupe);
end $$;

-- Due rows with their invite (the sender attaches the .ics).
create or replace function app.outbox_due(p_limit int default 25) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select jsonb_build_object(
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'to', o.to_email, 'subject', o.subject, 'html', o.html, 'text', o.text, 'category', o.category, 'attempts', o.attempts, 'invite', o.invite) order by o.created_at)
                        from (select * from hub.email_outbox where status = 'queued' and next_at <= now() order by created_at limit least(greatest(p_limit, 1), 100)) o), '[]'),
    'suppressed', coalesce((select jsonb_agg(x.address) from hub.email_suppression x
                             where x.address in (select to_email from hub.email_outbox where status = 'queued' and next_at <= now())), '[]'),
    'ses_today', (select count(*) from hub.email_outbox where provider = 'ses' and sent_at >= date_trunc('day', now())),
    'ses_cap', coalesce((select (value #>> '{}')::int from hub.setting where key = 'email.ses_daily_cap'), 200),
    'from', coalesce((select value #>> '{}' from hub.setting where key = 'email.from'), 'Almash <team@almash.ca>'));
$$;

-- ---------------------------------------------------------------------------------------------------- the schedule
create function app._meeting_cfg() returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select '{"on": true, "dow": 1, "at": "10:00", "minutes": 30, "title": "Almash weekly staff meeting", "calls": "in_site", "fallback_url": null}'::jsonb
         || coalesce((select value from hub.setting where key = 'meeting.weekly'), '{}') $$;

-- The meeting of the series whose end is at or after p_from (cancelled ones included).
create function app._meeting_at(p_from timestamptz, p_cfg jsonb) returns timestamptz language plpgsql stable set search_path = pg_catalog, public, pg_temp as $$
declare d date := (p_from at time zone 'America/Toronto')::date; i int; t timestamptz;
begin
  for i in -1..8 loop
    if extract(isodow from d + i)::int = (p_cfg ->> 'dow')::int then
      t := ((d + i) + (p_cfg ->> 'at')::time) at time zone 'America/Toronto';
      if t + make_interval(mins => (p_cfg ->> 'minutes')::int) >= p_from then return t; end if;
    end if;
  end loop;
  return null;
end $$;

-- The next meeting that is held (cancelled ones skipped), at or after p_from.
create function app._meeting_next(p_from timestamptz default now()) returns timestamptz language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare c jsonb := app._meeting_cfg(); t timestamptz := p_from; i int;
begin
  for i in 1..10 loop
    t := app._meeting_at(t, c);
    if t is null or not exists (select 1 from hub.meeting_cancel x where x.meeting_at = t) then return t; end if;
    t := t + make_interval(mins => (c ->> 'minutes')::int + 1);
  end loop;
  return null;
end $$;

create function app._meeting_room(p_at timestamptz) returns text language sql immutable set search_path = pg_catalog as $$
  select 'hub-meeting-' || to_char(p_at at time zone 'America/Toronto', 'YYYYMMDD-HH24MI') $$;

create function app._hub_url() returns text language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce((select value #>> '{}' from hub.setting where key = 'onboarding.hub_url'), 'https://hub.almash.ca') $$;

create function app._is_admin(p_staff uuid) returns boolean language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select exists (select 1 from hub.staff s where s.id = p_staff and s.status = 'active' and (s.is_owner or exists (select 1 from app._vis(s.id) v where v.is_admin))) $$;

create function app._is_team(p_staff uuid) returns boolean language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select exists (select 1 from hub.staff s where s.id = p_staff and s.status = 'active' and (s.is_owner or exists (select 1 from hub.membership m where m.staff_id = s.id and m.status = 'active'))) $$;

-- ---------------------------------------------------------------------------------------------------- invites
-- Every team member gets the weekly series (REQUEST) when they join and an update when the day, time, length, title or
-- the cancelled dates change; a person who leaves (or the meeting turned off) gets the CANCEL. Returns the emails queued.
create function app._meeting_invites() returns int language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare c jsonb := app._meeting_cfg(); r record; v_first timestamptz; v_ex timestamptz[]; v_sig text; v_seq int; v_uid text; n int := 0;
  v_day text; v_loc text := app._hub_url() || '/meeting/live'; v_inv jsonb; v_on boolean := coalesce((c ->> 'on')::boolean, false);
  v_min int := (c ->> 'minutes')::int;
begin
  v_first := app._meeting_at(now(), c);
  v_day := (array['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'])[(c ->> 'dow')::int];
  select coalesce(array_agg(meeting_at order by meeting_at), '{}') into v_ex from hub.meeting_cancel where meeting_at >= now() - interval '1 day';
  v_sig := md5(concat_ws('|', c ->> 'dow', c ->> 'at', c ->> 'minutes', c ->> 'title', v_loc, array_to_string(v_ex, ',')));
  for r in
    select s.id, s.email, s.name, app._is_team(s.id) as team,
           (select i from hub.calendar_invite i where i.kind = 'meeting' and i.staff_id = s.id order by i.created_at desc, i.seq desc limit 1) as last
      from hub.staff s
     where s.status in ('active', 'suspended', 'ended')
  loop
    if v_on and r.team and v_first is not null then
      if (r.last).id is not null and (r.last).method = 'REQUEST' and (r.last).sig = v_sig then continue; end if;
      v_seq := coalesce((r.last).seq + 1, 0);
      v_uid := coalesce((r.last).uid, 'meeting-' || r.id || '@almash.ca');
      insert into hub.calendar_invite (kind, staff_id, uid, seq, method, starts_at, ends_at, weekly, exdates, sig, attendee_email)
      values ('meeting', r.id, v_uid, v_seq, 'REQUEST', v_first, v_first + make_interval(mins => v_min), v_day, v_ex, v_sig, r.email);
      v_inv := jsonb_build_object('method', 'REQUEST', 'uid', v_uid, 'sequence', v_seq, 'start', v_first, 'end', v_first + make_interval(mins => v_min), 'weekly', v_day,
        'exdates', to_jsonb(v_ex), 'summary', c ->> 'title', 'location', v_loc,
        'description', 'The weekly Almash staff meeting for every business: news, numbers and shout-outs. Join from the hub: ' || v_loc,
        'attendee', jsonb_build_object('email', r.email, 'name', r.name));
      if app._mail_addr(r.email::text, r.id, case when v_seq = 0 then 'staff_meeting_invite' else 'staff_meeting_updated' end,
           case when v_seq = 0 then 'Weekly staff meeting: added to your calendar' else 'Weekly staff meeting: the invite is updated' end,
           c ->> 'title',
           array['Hi ' || r.name || ', the Almash staff meeting is every ' || to_char(v_first at time zone 'America/Toronto', 'FMDay') || ' at ' || to_char(v_first at time zone 'America/Toronto', 'FMHH12:MI am') || ' Toronto time, for ' || v_min || ' minutes.',
                 case when v_seq = 0 then 'The calendar invite is attached: accept it once and every week is in your calendar.' else 'Your calendar updates by itself when you open the attached invite.' end,
                 'Join from the hub on the day. Your camera and microphone open only when you press Join.'],
           'Open the meeting page', app._hub_url() || '/meeting', 'meeting-invite:' || r.id || ':' || v_seq, v_inv) is not null then n := n + 1; end if;
    elsif (r.last).id is not null and (r.last).method = 'REQUEST' then
      v_seq := (r.last).seq + 1;
      insert into hub.calendar_invite (kind, staff_id, uid, seq, method, starts_at, ends_at, weekly, exdates, sig, attendee_email)
      values ('meeting', r.id, (r.last).uid, v_seq, 'CANCEL', (r.last).starts_at, (r.last).ends_at, (r.last).weekly, '{}', 'cancel', r.email);
      v_inv := jsonb_build_object('method', 'CANCEL', 'uid', (r.last).uid, 'sequence', v_seq, 'start', (r.last).starts_at, 'end', (r.last).ends_at, 'weekly', (r.last).weekly,
        'summary', c ->> 'title', 'attendee', jsonb_build_object('email', r.email, 'name', r.name));
      if app._mail_addr(r.email::text, r.id, 'staff_meeting_cancelled', 'Weekly staff meeting: removed from your calendar', 'The weekly meeting is off your calendar',
           array['Hi ' || r.name || ', the weekly Almash staff meeting is no longer on your calendar.', 'Open the attached file and your calendar removes it by itself.'],
           null, null, 'meeting-cancel:' || r.id || ':' || v_seq, v_inv) is not null then n := n + 1; end if;
    end if;
  end loop;
  return n;
end $$;

-- Interviews (stage interview with a time): the candidate gets a REQUEST with their own call link, a moved time an
-- update of the same event, and the CANCEL once the interview is off. The owner, who runs the short interview, gets the same.
create function app._interview_invites() returns int language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r record; v_min int := coalesce((select (value #>> '{}')::int from hub.setting where key = 'hiring.interview_minutes'), 20);
  v_seq int; v_uid text; v_tok text; v_inv jsonb; v_link text; v_role text; n int := 0; o hub.staff; v_live boolean;
begin
  select * into o from hub.staff where is_owner and status = 'active' limit 1;
  for r in
    select c.*, (select i from hub.calendar_invite i where i.kind = 'interview' and i.candidate_id = c.id and i.staff_id is null order by i.created_at desc, i.seq desc limit 1) as last
      from hub.hire_candidate c
     where (c.stage = 'interview' and c.next_at > now())
        or exists (select 1 from hub.calendar_invite i where i.kind = 'interview' and i.candidate_id = c.id and i.created_at > now() - interval '60 days')
  loop
    v_live := r.stage = 'interview' and r.next_at is not null and r.next_at > now() - interval '1 hour';
    v_role := coalesce((select h.title from hub.hire_role h where h.id = r.hire_role_id), initcap(r.role));
    if v_live and r.next_at > now() and ((r.last).id is null or (r.last).method = 'CANCEL' or (r.last).starts_at <> r.next_at) then
      v_seq := coalesce((r.last).seq + 1, 0);
      v_uid := coalesce((r.last).uid, 'interview-' || r.id || '@almash.ca');
      v_tok := encode(gen_random_bytes(24), 'hex');
      insert into hub.call_guest (candidate_id, token_hash, starts_at) values (r.id, encode(digest(v_tok, 'sha256'), 'hex'), r.next_at)
      on conflict (candidate_id) do update set token_hash = excluded.token_hash, starts_at = excluded.starts_at, created_at = now();
      v_link := app._hub_url() || '/meet/i/' || v_tok;
      insert into hub.calendar_invite (kind, candidate_id, uid, seq, method, starts_at, ends_at, sig, attendee_email)
      values ('interview', r.id, v_uid, v_seq, 'REQUEST', r.next_at, r.next_at + make_interval(mins => v_min), r.next_at::text, r.email);
      v_inv := jsonb_build_object('method', 'REQUEST', 'uid', v_uid, 'sequence', v_seq, 'start', r.next_at, 'end', r.next_at + make_interval(mins => v_min),
        'summary', 'Almash interview: ' || v_role, 'location', v_link, 'description', 'Your short interview with Almash. Join from this link at the time: ' || v_link,
        'attendee', jsonb_build_object('email', r.email, 'name', r.name));
      if app._mail_addr(r.email::text, null, case when v_seq = 0 then 'applicant_interview_invite' else 'applicant_interview_moved' end,
           case when v_seq = 0 then 'Your Almash interview is booked' else 'Your Almash interview has a new time' end,
           case when v_seq = 0 then 'Your interview is booked' else 'Your interview moved' end,
           array['Hi ' || r.name || ', your short interview for ' || v_role || ' is on ' || to_char(r.next_at at time zone 'America/Toronto', 'FMDay, FMMonth FMDD "at" FMHH12:MI am') || ' Toronto time, for about ' || v_min || ' minutes.',
                 'The calendar invite is attached. Join from the button below at the time: it opens the call in your browser, no app needed.',
                 'The link is yours alone. It opens 15 minutes before the call.'],
           'Join the interview', v_link, 'interview-invite:' || r.id || ':' || v_seq, v_inv) is not null then n := n + 1; end if;
      if o.id is not null then
        perform app._mail_addr(o.email::text, o.id, 'staff_interview_invite', 'Interview: ' || r.name || ' (' || v_role || ')', 'Interview booked',
          array[r.name || ' for ' || v_role || ', ' || to_char(r.next_at at time zone 'America/Toronto', 'FMDay, FMMonth FMDD "at" FMHH12:MI am') || ' Toronto time.'],
          'Open the interview call', app._hub_url() || '/hiring/interview/' || r.id, 'interview-host:' || r.id || ':' || v_seq,
          v_inv || jsonb_build_object('uid', 'host-' || v_uid, 'location', app._hub_url() || '/hiring/interview/' || r.id, 'attendee', jsonb_build_object('email', o.email, 'name', o.name)));
      end if;
    elsif not v_live and (r.last).id is not null and (r.last).method = 'REQUEST' and (r.last).starts_at > now() then
      v_seq := (r.last).seq + 1;
      delete from hub.call_guest where candidate_id = r.id;
      insert into hub.calendar_invite (kind, candidate_id, uid, seq, method, starts_at, ends_at, sig, attendee_email)
      values ('interview', r.id, (r.last).uid, v_seq, 'CANCEL', (r.last).starts_at, (r.last).ends_at, 'cancel', r.email);
      v_inv := jsonb_build_object('method', 'CANCEL', 'uid', (r.last).uid, 'sequence', v_seq, 'start', (r.last).starts_at, 'end', (r.last).ends_at,
        'summary', 'Almash interview: ' || v_role, 'attendee', jsonb_build_object('email', r.email, 'name', r.name));
      if app._mail_addr(r.email::text, null, 'applicant_interview_cancelled', 'Your Almash interview is off the calendar', 'The interview is cancelled',
           array['Hi ' || r.name || ', the interview booked for ' || to_char((r.last).starts_at at time zone 'America/Toronto', 'FMDay, FMMonth FMDD') || ' is cancelled.', 'Open the attached file and your calendar removes it by itself. We write again if a new time is set.'],
           null, null, 'interview-cancel:' || r.id || ':' || v_seq, v_inv) is not null then n := n + 1; end if;
    end if;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------------------------------------------- the deck
create function app._week_of(p_at timestamptz) returns date language sql immutable set search_path = pg_catalog as $$
  select ((p_at at time zone 'America/Toronto')::date - (extract(isodow from (p_at at time zone 'America/Toronto'))::int - 1)) $$;

-- The slides of the meeting at p_at, from the hub's own copies. No customer names, no amounts, no contact details.
create function app._meeting_slides(p_at timestamptz) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  v_end timestamptz := least(p_at, now()); v_from timestamptz := least(p_at, now()) - interval '7 days'; v_day date := (least(p_at, now()) at time zone 'America/Toronto')::date;
  d hub.meeting_deck; s jsonb := '[]'; v_this numeric; v_last numeric; v_4 numeric; v_4b numeric; v jsonb; v_inc jsonb; v_cands jsonb; v_lines jsonb;
  v_disp_w int; v_disp_m int; v_fixed int; v_open int;
begin
  select * into d from hub.meeting_deck where week_of = app._week_of(p_at);
  s := s || jsonb_build_object('key', 'opener', 'title', 'This week at Almash', 'points', jsonb_build_array(
      jsonb_build_object('label', 'People on the team', 'value', (select count(*) from hub.staff x where app._is_team(x.id))::text),
      jsonb_build_object('label', 'Businesses', 'value', (select count(*) from hub.business where status = 'live')::text),
      jsonb_build_object('label', 'Meeting', 'value', to_char(p_at at time zone 'America/Toronto', 'FMDay FMMonth FMDD, FMHH12:MI am'))), 'lines', '[]'::jsonb);

  -- visitors: the average a day this week against last week, and the 4 weeks against the 4 before (every business)
  select avg(t) into v_this from (select day, sum(value) t from hub.count_day where day > v_day - 7 and day <= v_day group by day) a;
  select avg(t) into v_last from (select day, sum(value) t from hub.count_day where day > v_day - 14 and day <= v_day - 7 group by day) a;
  select avg(t) into v_4 from (select day, sum(value) t from hub.count_day where day > v_day - 28 and day <= v_day group by day) a;
  select avg(t) into v_4b from (select day, sum(value) t from hub.count_day where day > v_day - 56 and day <= v_day - 28 group by day) a;
  select coalesce(jsonb_agg(b.name || ': ' || round(x.a)::text || ' a day' order by x.a desc), '[]') into v_lines
    from (select business, avg(value) a from hub.count_day where day > v_day - 7 and day <= v_day group by business) x join hub.business b on b.slug = x.business;
  s := s || jsonb_build_object('key', 'visitors', 'title', 'Website visitors', 'points', jsonb_build_array(
      jsonb_build_object('label', 'A day this week', 'value', coalesce(round(v_this)::text, 'No figures yet')),
      jsonb_build_object('label', 'A day last week', 'value', coalesce(round(v_last)::text, 'No figures yet')),
      jsonb_build_object('label', '4-week trend', 'value', case when v_4 is null or v_4b is null or v_4b = 0 then 'Not enough weeks yet'
        else (case when v_4 >= v_4b then 'Up ' else 'Down ' end) || abs(round((v_4 - v_4b) * 100 / v_4b))::text || '%' end)), 'lines', v_lines);

  -- the top incident: an Admin's pick or description, else the most serious alert of the week
  select coalesce(jsonb_agg(jsonb_build_object('ref', a.business || ':' || a.ext_id, 'label', b.name || ': ' || a.title || ' (' || to_char(a.raised_at at time zone 'America/Toronto', 'FMDy FMMon FMDD') || ')')
           order by case a.severity when 'urgent' then 0 when 'warn' then 1 else 2 end, a.raised_at desc), '[]') into v_cands
    from (select * from hub.alert where raised_at >= v_from and raised_at < v_end order by case severity when 'urgent' then 0 when 'warn' then 1 else 2 end, raised_at desc limit 5) a
    join hub.business b on b.slug = a.business;
  v_inc := case when nullif(d.incident_note, '') is not null then to_jsonb(d.incident_note)
                when d.incident_pick is not null then (select c -> 'label' from jsonb_array_elements(v_cands) c where c ->> 'ref' = d.incident_pick)
                else v_cands -> 0 -> 'label' end;
  s := s || jsonb_build_object('key', 'incident', 'title', 'Top incident of the week', 'points', '[]'::jsonb,
      'lines', jsonb_build_array(coalesce(v_inc #>> '{}', 'No incident this week. Keep it up.')), 'candidates', v_cands,
      'picked', case when d.incident_note is not null or d.incident_pick is not null then 'admin' else 'automatic' end, 'pick_ref', d.incident_pick);

  -- disputes and chargebacks (approvals and alerts the businesses send; no names, no amounts)
  select count(*) into v_disp_w from (select raised_at, title, kind from hub.approval union all select raised_at, title, '' from hub.alert) x
   where (x.kind ~* 'dispute|chargeback' or x.title ~* 'dispute|chargeback') and x.raised_at >= v_from and x.raised_at < v_end;
  select count(*) into v_disp_m from (select raised_at, title, kind from hub.approval union all select raised_at, title, '' from hub.alert) x
   where (x.kind ~* 'dispute|chargeback' or x.title ~* 'dispute|chargeback') and x.raised_at >= date_trunc('month', p_at at time zone 'America/Toronto') at time zone 'America/Toronto' and x.raised_at < v_end;
  s := s || jsonb_build_object('key', 'disputes', 'title', 'Disputes and chargebacks', 'points', jsonb_build_array(
      jsonb_build_object('label', 'This week', 'value', v_disp_w::text), jsonb_build_object('label', 'Month to date', 'value', v_disp_m::text)), 'lines', '[]'::jsonb);

  -- birthdays this week and next (month and day only; the slide only when there are any)
  select coalesce(jsonb_agg(x.name || ': ' || to_char(x.d, 'FMDay FMMonth FMDD') order by x.d), '[]') into v_lines
    from (select st.name, make_date(extract(year from g)::int, st.birthday_month, st.birthday_day) d
            from hub.staff st cross join generate_series(v_day - (extract(isodow from v_day)::int - 1), v_day - (extract(isodow from v_day)::int - 1) + 13, interval '1 day') g
           where app._is_team(st.id) and st.birthday_month = extract(month from g)::int and st.birthday_day = extract(day from g)::int) x;
  if jsonb_array_length(v_lines) > 0 then
    s := s || jsonb_build_object('key', 'birthdays', 'title', 'Birthdays', 'points', '[]'::jsonb, 'lines', v_lines);
  end if;

  -- a line for every team member: what they did this week (actions recorded, To dos done)
  select coalesce(jsonb_agg(x.line order by x.name), '[]') into v_lines from (
    select st.name, st.name || ': ' || (select count(*) from hub.activity a where a.actor_staff = st.id and a.at >= v_from and a.at < v_end) || ' actions, '
           || (select count(*) from hub.todo t where t.assignee = st.id and t.status = 'done' and t.closed_at >= v_from and t.closed_at < v_end) || ' To dos done' as line
      from hub.staff st where app._is_team(st.id)) x;
  s := s || jsonb_build_object('key', 'kpis', 'title', 'Our week, person by person', 'points', '[]'::jsonb, 'lines', v_lines);

  -- bugs fixed this week, with a shout-out to who reported them; the open count
  select count(*) into v_fixed from hub.bug_report where status = 'fixed' and status_changed_at >= v_from and status_changed_at < v_end;
  select count(*) into v_open from hub.bug_report where status in ('new', 'triaged');
  select coalesce(jsonb_agg('BR-' || b.number || ': ' || left(b.happened, 90) || ' (thanks, ' || split_part(st.name, ' ', 1) || ')' order by b.status_changed_at desc), '[]') into v_lines
    from hub.bug_report b join hub.staff st on st.id = b.reporter_id where b.status = 'fixed' and b.status_changed_at >= v_from and b.status_changed_at <= v_end;
  s := s || jsonb_build_object('key', 'bugs', 'title', 'Bugs fixed', 'points', jsonb_build_array(
      jsonb_build_object('label', 'Bugs fixed this week', 'value', v_fixed::text), jsonb_build_object('label', 'Bugs still open', 'value', v_open::text)),
      'lines', case when jsonb_array_length(v_lines) = 0 then '["No staff bug report was fixed this week."]'::jsonb else v_lines end);

  -- tech updates
  select coalesce(jsonb_agg(coalesce(b.name || ': ', '') || u.title || '. ' || u.summary order by u.at desc), '[]') into v_lines
    from hub.tech_update u left join hub.business b on b.slug = u.business where u.at >= v_from and u.at <= v_end;
  s := s || jsonb_build_object('key', 'tech', 'title', 'Tech updates', 'points', '[]'::jsonb,
      'lines', case when jsonb_array_length(v_lines) = 0 then '["No tech update this week."]'::jsonb else v_lines end);
  return s;
end $$;

create function app._meeting_deck_build(p_at timestamptz) returns hub.meeting_deck language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare d hub.meeting_deck;
begin
  insert into hub.meeting_deck (week_of, meeting_at, slides, built_at) values (app._week_of(p_at), p_at, app._meeting_slides(p_at), now())
  on conflict (week_of) do update set meeting_at = excluded.meeting_at, slides = app._meeting_slides(excluded.meeting_at), built_at = now()
  returning * into d;
  return d;
end $$;

-- ---------------------------------------------------------------------------------------------------- server calls
-- The minute tick: today's visitors copy, the invites, the deck (rebuilt hourly and on any change by an Admin).
create function app.meeting_sweep() returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_next timestamptz := app._meeting_next(now()); n1 int; n2 int;
begin
  insert into hub.count_day (business, day, metric, value)
  select business, (now() at time zone 'America/Toronto')::date, metric, value from hub.count_now where metric ~ '^visitors'
  on conflict (business, day, metric) do update set value = greatest(hub.count_day.value, excluded.value);
  n1 := app._meeting_invites();
  n2 := app._interview_invites();
  if v_next is not null and not exists (select 1 from hub.meeting_deck where week_of = app._week_of(v_next) and built_at > now() - interval '1 hour') then
    perform app._meeting_deck_build(v_next);
  end if;
  return jsonb_build_object('invites', n1, 'interviews', n2);
end $$;

-- What the meeting page shows this person.
create function app.meeting_state(p_staff uuid) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare c jsonb := app._meeting_cfg(); v_next timestamptz := app._meeting_next(now()); v_admin boolean := app._is_admin(p_staff); d hub.meeting_deck; st hub.staff;
  v_min int := (c ->> 'minutes')::int;
begin
  if not app._is_team(p_staff) then raise exception 'Only the Almash team has the staff meeting.' using errcode = '42501'; end if;
  select * into st from hub.staff where id = p_staff;
  select * into d from hub.meeting_deck where week_of = app._week_of(coalesce(v_next, now()));
  return jsonb_build_object('admin', v_admin, 'on', coalesce((c ->> 'on')::boolean, false), 'dow', (c ->> 'dow')::int, 'at', c ->> 'at', 'minutes', v_min, 'title', c ->> 'title',
    'calls', c ->> 'calls', 'fallback_url', c ->> 'fallback_url', 'next_at', v_next, 'room', case when v_next is not null then app._meeting_room(v_next) end,
    'open', v_next is not null and now() >= v_next - interval '15 minutes' and now() <= v_next + make_interval(mins => v_min + 30),
    'skipped', coalesce((select jsonb_agg(jsonb_build_object('meeting_at', x.meeting_at, 'reason', x.reason) order by x.meeting_at) from hub.meeting_cancel x where x.meeting_at >= now()), '[]'),
    'deck', case when d.week_of is not null then jsonb_build_object('week_of', d.week_of, 'built_at', d.built_at, 'slides', d.slides) end,
    'birthday', case when st.birthday_month is not null then jsonb_build_object('month', st.birthday_month, 'day', st.birthday_day) end,
    'updates', case when v_admin then coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'at', u.at, 'business', u.business, 'title', u.title, 'summary', u.summary) order by u.at desc)
                 from (select * from hub.tech_update order by at desc limit 10) u), '[]') end,
    'past', case when v_admin then coalesce((select jsonb_agg(jsonb_build_object('room', x.room, 'people', x.n) order by x.room desc)
                 from (select room, count(*) n from hub.meet_attendance where room like 'hub-meeting-%' group by room order by room desc limit 8) x), '[]') end);
end $$;

-- An Admin changes the schedule (day, time, length, title, on, in-site or the outside link). The invites follow at once.
create function app.meeting_save(p_actor uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare c jsonb := app._meeting_cfg(); v jsonb;
begin
  if not app._is_admin(p_actor) then raise exception 'Only an Admin changes the staff meeting.' using errcode = '42501'; end if;
  perform app._act(p_actor);
  v := c || jsonb_strip_nulls(jsonb_build_object('on', p -> 'on', 'dow', p -> 'dow', 'at', p -> 'at', 'minutes', p -> 'minutes', 'title', p -> 'title', 'calls', p -> 'calls'))
         || case when p ? 'fallback_url' then jsonb_build_object('fallback_url', nullif(p ->> 'fallback_url', '')) else '{}' end;
  if (v ->> 'dow') !~ '^[1-7]$' then raise exception 'Pick a weekday.' using errcode = '22023'; end if;
  if (v ->> 'at') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'The time is HH:MM, Toronto time.' using errcode = '22023'; end if;
  if (v ->> 'minutes') !~ '^[0-9]+$' or (v ->> 'minutes')::int not between 15 and 120 then raise exception 'A meeting is 15 to 120 minutes.' using errcode = '22023'; end if;
  if length(btrim(coalesce(v ->> 'title', ''))) not between 3 and 80 then raise exception 'The title is 3 to 80 characters.' using errcode = '22023'; end if;
  if v ->> 'calls' not in ('in_site', 'link') then raise exception 'Calls are in the hub or by the outside link.' using errcode = '22023'; end if;
  if v ->> 'fallback_url' is not null and v ->> 'fallback_url' !~ '^https://[^[:space:]]{4,300}$' then raise exception 'The outside call link starts with https://.' using errcode = '22023'; end if;
  if v ->> 'calls' = 'link' and v ->> 'fallback_url' is null then raise exception 'Add the outside call link first.' using errcode = '22023'; end if;
  insert into hub.setting (key, value) values ('meeting.weekly', v) on conflict (key) do update set value = excluded.value;
  perform app._audit_write('meeting_save', null, 'setting', 'meeting.weekly', v);
  perform app._meeting_invites();
  perform app._meeting_deck_build(app._meeting_next(now()));
  return v;
end $$;

-- Skip one meeting (or put it back): everyone's invite is updated with it struck out.
create function app.meeting_cancel(p_actor uuid, p_at timestamptz, p_reason text) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare c jsonb := app._meeting_cfg();
begin
  if not app._is_admin(p_actor) then raise exception 'Only an Admin skips a staff meeting.' using errcode = '42501'; end if;
  perform app._act(p_actor);
  if p_reason is null then
    delete from hub.meeting_cancel where meeting_at = p_at;
  else
    if app._meeting_at(p_at, c) is distinct from p_at or p_at < now() then raise exception 'That is not an upcoming meeting.' using errcode = '22023'; end if;
    insert into hub.meeting_cancel (meeting_at, reason, by_staff) values (p_at, btrim(p_reason), p_actor) on conflict (meeting_at) do update set reason = excluded.reason;
  end if;
  perform app._meeting_invites();
end $$;

-- Admin: a tech update for the deck, the top incident (pick a candidate or describe it), a rebuild.
create function app.meeting_deck_edit(p_actor uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_next timestamptz := app._meeting_next(now()); d hub.meeting_deck;
begin
  if not app._is_admin(p_actor) then raise exception 'Only an Admin edits the meeting deck.' using errcode = '42501'; end if;
  if v_next is null then raise exception 'The staff meeting is off.' using errcode = '22023'; end if;
  perform app._act(p_actor);
  d := app._meeting_deck_build(v_next);
  case p ->> 'op'
    when 'update' then
      insert into hub.tech_update (business, title, summary, by_staff) values (nullif(p ->> 'business', ''), btrim(p ->> 'title'), btrim(p ->> 'summary'), p_actor);
    when 'incident' then
      update hub.meeting_deck set incident_pick = nullif(p ->> 'pick', ''), incident_note = nullif(btrim(coalesce(p ->> 'note', '')), '') where week_of = d.week_of;
    when 'rebuild' then null;
    else raise exception 'That change is not known.' using errcode = '22023';
  end case;
  d := app._meeting_deck_build(v_next);
  return to_jsonb(d);
end $$;

-- A person's own birthday for the deck (month and day only; both empty removes it).
create function app.staff_birthday_set(p_staff uuid, p_month int, p_day int) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if (p_month is null) <> (p_day is null) then raise exception 'Give the month and the day, or neither.' using errcode = '22023'; end if;
  if p_month is not null and (p_month not between 1 and 12 or p_day < 1 or p_day > extract(day from (make_date(2024, p_month, 1) + interval '1 month - 1 day'))::int) then
    raise exception 'That date does not exist.' using errcode = '22023';
  end if;
  perform app._act(p_staff);
  update hub.staff set birthday_month = p_month, birthday_day = p_day where id = p_staff and status = 'active';
end $$;

-- Who may join which room as what (5010). Staff: the meeting (presenter for an Admin) from 15 minutes before to 30
-- after; an interview call (host) for whoever may hire for that business.
create function app.meet_join(p_staff uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare c jsonb := app._meeting_cfg(); v_next timestamptz; st hub.staff; k hub.hire_candidate; v_min int;
begin
  select * into st from hub.staff where id = p_staff and status = 'active';
  if not found then raise exception 'Sign in again.' using errcode = '42501'; end if;
  if p ->> 'room' = 'meeting' then
    if not app._is_team(p_staff) then raise exception 'Only the Almash team joins the staff meeting.' using errcode = '42501'; end if;
    v_next := app._meeting_next(now()); v_min := (c ->> 'minutes')::int;
    if v_next is null or now() < v_next - interval '15 minutes' or now() > v_next + make_interval(mins => v_min + 30) then
      raise exception 'The meeting room opens 15 minutes before the meeting.' using errcode = '22023';
    end if;
    return jsonb_build_object('room', app._meeting_room(v_next), 'kind', 'meeting', 'title', c ->> 'title', 'meeting_at', v_next, 'minutes', v_min,
      'identity', 'u-' || st.id, 'name', st.name, 'role', case when app._is_admin(p_staff) then 'presenter' else 'member' end,
      'in_site', c ->> 'calls' = 'in_site', 'fallback_url', c ->> 'fallback_url');
  elsif p ->> 'room' = 'interview' then
    select * into k from hub.hire_candidate where id = (p ->> 'candidate_id')::uuid;
    if not found or not app._hire_ok(p_staff, k.business) then raise exception 'No such interview.' using errcode = 'P0002'; end if;
    return jsonb_build_object('room', 'hub-interview-' || k.id, 'kind', 'interview', 'title', 'Interview: ' || k.name, 'meeting_at', k.next_at,
      'minutes', coalesce((select (value #>> '{}')::int from hub.setting where key = 'hiring.interview_minutes'), 20),
      'identity', 'u-' || st.id, 'name', st.name, 'role', 'host', 'in_site', true, 'fallback_url', null);
  end if;
  raise exception 'That room is not known.' using errcode = '22023';
end $$;

-- The candidate's link: their interview room as a guest, from 15 minutes before to 60 after, while it is booked.
create function app.meet_guest(p_token text) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare g hub.call_guest; k hub.hire_candidate;
begin
  if p_token !~ '^[0-9a-f]{48}$' then return jsonb_build_object('ok', false, 'error', 'This link is not valid.'); end if;
  select * into g from hub.call_guest where token_hash = encode(digest(p_token, 'sha256'), 'hex');
  if not found then return jsonb_build_object('ok', false, 'error', 'This link is no longer valid. Check your newest email from Almash.'); end if;
  select * into k from hub.hire_candidate where id = g.candidate_id;
  if k.stage <> 'interview' or k.next_at is distinct from g.starts_at then return jsonb_build_object('ok', false, 'error', 'This interview is no longer booked.'); end if;
  return jsonb_build_object('ok', true, 'room', 'hub-interview-' || k.id, 'identity', 'g-' || k.id, 'name', k.name, 'role', 'guest', 'first_name', split_part(k.name, ' ', 1),
    'starts_at', k.next_at, 'open', now() >= k.next_at - interval '15 minutes' and now() <= k.next_at + interval '60 minutes',
    'role_title', coalesce((select h.title from hub.hire_role h where h.id = k.hire_role_id), initcap(k.role)));
end $$;

-- A join, a heartbeat or a leave (the page or the media server's webhook).
create function app.meet_event(p jsonb) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_room text := p ->> 'room'; v_id text := p ->> 'identity'; v_at timestamptz := coalesce((p ->> 'at')::timestamptz, now()); v_uuid uuid;
begin
  if v_room !~ '^hub-(meeting|interview)-[a-z0-9-]{4,60}$' or v_id !~ '^(u|g)-[0-9a-f-]{36}$' or p ->> 'event' not in ('joined', 'seen', 'left') then
    raise exception 'Not a call event.' using errcode = '22023';
  end if;
  v_uuid := substr(v_id, 3)::uuid;
  if v_id like 'u-%' and not exists (select 1 from hub.staff where id = v_uuid) then return; end if;
  if v_id like 'g-%' and not exists (select 1 from hub.hire_candidate where id = v_uuid) then return; end if;
  insert into hub.meet_attendance (room, identity, staff_id, candidate_id, first_at, last_seen, left_at)
  values (v_room, v_id, case when v_id like 'u-%' then v_uuid end, case when v_id like 'g-%' then v_uuid end, v_at, v_at, case when p ->> 'event' = 'left' then v_at end)
  on conflict (room, identity) do update set last_seen = greatest(hub.meet_attendance.last_seen, excluded.last_seen),
    first_at = least(hub.meet_attendance.first_at, excluded.first_at),
    left_at = case when p ->> 'event' = 'left' then v_at when excluded.last_seen > coalesce(hub.meet_attendance.left_at, '-infinity') then null else hub.meet_attendance.left_at end;
end $$;

-- An Admin's live list: who is in now, who left (minutes), who has not joined (the meeting only).
create function app.meet_live(p_staff uuid, p_room text) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if not app._is_admin(p_staff) then raise exception 'Only an Admin sees who is in the call.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'in', coalesce((select jsonb_agg(jsonb_build_object('identity', a.identity, 'name', coalesce(s.name, k.name), 'since', a.first_at) order by a.first_at)
        from hub.meet_attendance a left join hub.staff s on s.id = a.staff_id left join hub.hire_candidate k on k.id = a.candidate_id
       where a.room = p_room and a.left_at is null and a.last_seen > now() - interval '90 seconds'), '[]'),
    'left', coalesce((select jsonb_agg(jsonb_build_object('identity', a.identity, 'name', coalesce(s.name, k.name), 'minutes', greatest(1, round(extract(epoch from (coalesce(a.left_at, a.last_seen) - a.first_at)) / 60))))
        from hub.meet_attendance a left join hub.staff s on s.id = a.staff_id left join hub.hire_candidate k on k.id = a.candidate_id
       where a.room = p_room and (a.left_at is not null or a.last_seen <= now() - interval '90 seconds')), '[]'),
    'not_joined', case when p_room like 'hub-meeting-%' then coalesce((select jsonb_agg(jsonb_build_object('user_id', s.id, 'name', s.name) order by s.name)
        from hub.staff s where app._is_team(s.id) and not exists (select 1 from hub.meet_attendance a where a.room = p_room and a.staff_id = s.id)), '[]') else '[]' end);
end $$;

select app._lock_tables();
select app.attach_audit();
select app._grant_server();
