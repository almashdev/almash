-- 0014 staff onboarding gate (CarmaCars R48 port, PORT_BRIEF item 6). One person's order is fixed:
--   1. the staff agreement (NDA + non-solicit; the non-compete only for a contractor), signed BEFORE the academy;
--   2. the academy, which stays closed until the agreement is signed, with nudges until it is done;
--   3. the team's WhatsApp group links, locked until steps 1 and 2 are done, then a member-tag step (the person says they
--      joined; an admin of one of their businesses or the owner tags them a member);
-- and a plain email to the person when the owner suspends, ends or reactivates their access. Hiring (0002/0008) is reused:
-- Hire creates the onboarding row; nothing about candidates changes.
-- Existing staff have no row, so they are never gated or nudged. Mail goes through the hub's own outbox (0010), category
-- account (never turned off). No reason for a suspension is ever put in the email.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create table hub.staff_onboarding (
  staff_id            uuid primary key references hub.staff on delete cascade,
  kind                text not null default 'contractor' check (kind in ('employee', 'contractor')),
  agreement_version   text,
  agreement_name      text check (length(agreement_name) <= 120),
  agreement_signed_at timestamptz,
  academy_started_at  timestamptz,
  academy_done_at     timestamptz,
  whatsapp_joined_at  timestamptz,
  whatsapp_tagged_at  timestamptz,
  whatsapp_tagged_by  uuid references hub.staff,
  nudge_count         int not null default 0,
  last_nudge_at       timestamptz,
  created_at          timestamptz not null default now(),
  check (academy_done_at is null or agreement_signed_at is not null),          -- signed BEFORE the academy
  check (whatsapp_joined_at is null or academy_done_at is not null),
  check (whatsapp_tagged_at is null or whatsapp_joined_at is not null)
);
create index on hub.staff_onboarding (whatsapp_tagged_by);

insert into hub.setting (key, value) values
  ('onboarding.agreement_version', '"2026-11"'),
  ('onboarding.nudge_hours', '24'),
  ('onboarding.nudge_max', '4'),
  ('onboarding.whatsapp_team_url', '""'),
  ('onboarding.whatsapp_sales_url', '""'),
  ('onboarding.hub_url', '"https://hub.almash.ca"')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------------------------------- mail
create function app._esc(p text) returns text language sql immutable set search_path = pg_catalog as $$
  select replace(replace(replace(replace(coalesce(p, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;') $$;

-- One account email in the Almash look into the outbox. p_dedupe makes a repeat queue nothing.
create function app._mail(p_staff uuid, p_template text, p_subject text, p_heading text, p_paras text[], p_button_text text, p_button_url text, p_dedupe text) returns uuid
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare s hub.staff; v_html text; v_text text; v_body text := ''; x text;
begin
  select * into s from hub.staff where id = p_staff;
  if not found then return null; end if;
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
  return app.outbox_queue(jsonb_build_object('staff_id', p_staff, 'to', s.email::text, 'template', p_template, 'category', 'account', 'subject', p_subject, 'html', v_html, 'text', v_text, 'dedupe_key', p_dedupe));
end $$;

create function app._welcome_url() returns text language sql stable set search_path = pg_catalog, public, pg_temp as $$
  select coalesce((select value #>> '{}' from hub.setting where key = 'onboarding.hub_url'), 'https://hub.almash.ca') || '/welcome' $$;

-- ---------------------------------------------------------------------------------------------------- the gate
-- The agreement the person reads and signs. The non-compete is only in a contractor's.
create function app.agreement_terms(p_kind text) returns jsonb language sql immutable set search_path = pg_catalog as $$
  select jsonb_build_object('kind', p_kind, 'clauses', case when p_kind = 'contractor'
    then jsonb_build_array('Confidentiality (NDA): you keep every Almash business, customer, price and plan private, during the work and after it.',
      'Non-solicitation: you do not take or approach Almash customers, partners or staff for yourself or anyone else while you work with us and for twelve months after.',
      'Non-compete: while you work with us as a contractor, you do not do the same work for a competing business.')
    else jsonb_build_array('Confidentiality (NDA): you keep every Almash business, customer, price and plan private, during the work and after it.',
      'Non-solicitation: you do not take or approach Almash customers, partners or staff for yourself or anyone else while you work with us and for twelve months after.') end) $$;

create function app._onb(p_staff uuid) returns hub.staff_onboarding language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r hub.staff_onboarding;
begin
  select * into r from hub.staff_onboarding where staff_id = p_staff;
  return r;
end $$;

-- Where one person stands. A staff member with no row is not gated (null back). The WhatsApp links are in the answer only
-- when the agreement is signed and the academy is done.
create function app.onboarding_state(p_staff uuid) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare o hub.staff_onboarding; v_ver text; v_open boolean;
begin
  select * into o from hub.staff_onboarding where staff_id = p_staff;
  if not found then return null; end if;
  select value #>> '{}' into v_ver from hub.setting where key = 'onboarding.agreement_version';
  v_open := o.agreement_signed_at is not null and o.academy_done_at is not null;
  return jsonb_build_object(
    'kind', o.kind, 'agreement_version', v_ver,
    'steps', jsonb_build_array(
      jsonb_build_object('key', 'agreement', 'label', 'Sign the staff agreement', 'done', o.agreement_signed_at is not null, 'locked', false, 'at', o.agreement_signed_at),
      jsonb_build_object('key', 'academy', 'label', 'Finish the academy', 'done', o.academy_done_at is not null, 'locked', o.agreement_signed_at is null, 'at', o.academy_done_at,
        'why_locked', case when o.agreement_signed_at is null then 'The academy opens after you sign the staff agreement.' end),
      jsonb_build_object('key', 'whatsapp', 'label', 'Join the team WhatsApp group', 'done', o.whatsapp_tagged_at is not null, 'locked', not v_open, 'joined', o.whatsapp_joined_at is not null,
        'why_locked', case when not v_open then 'The group links open after the agreement and the academy.' end)),
    'current', case when o.agreement_signed_at is null then 'agreement' when o.academy_done_at is null then 'academy' when o.whatsapp_tagged_at is null then 'whatsapp' else 'done' end,
    'terms', case when o.agreement_signed_at is null then app.agreement_terms(o.kind) end,
    'links', case when v_open then jsonb_build_object(
        'team', nullif((select value #>> '{}' from hub.setting where key = 'onboarding.whatsapp_team_url'), ''),
        'sales', nullif((select value #>> '{}' from hub.setting where key = 'onboarding.whatsapp_sales_url'), '')) end);
end $$;

-- The person signs by typing their own name; it must match the name on their account. Once, for the current version.
create function app.agreement_sign(p_staff uuid, p_name text, p_version text) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare o hub.staff_onboarding; s hub.staff; v_ver text;
begin
  select * into o from hub.staff_onboarding where staff_id = p_staff for update;
  if not found then raise exception 'You have no onboarding to complete.' using errcode = 'P0002'; end if;
  select * into s from hub.staff where id = p_staff;
  select value #>> '{}' into v_ver from hub.setting where key = 'onboarding.agreement_version';
  if o.agreement_signed_at is not null then raise exception 'You have already signed the staff agreement.' using errcode = '22023'; end if;
  if p_version is distinct from v_ver then raise exception 'The agreement was updated. Reload this page and read it again.' using errcode = '22023'; end if;
  if lower(regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g')) <> lower(regexp_replace(trim(s.name), '\s+', ' ', 'g')) then
    raise exception 'Type your full name exactly as it appears on your account to sign.' using errcode = '22023';
  end if;
  update hub.staff_onboarding set agreement_version = v_ver, agreement_name = trim(p_name), agreement_signed_at = now() where staff_id = p_staff;
  perform app._audit_write('agreement_sign', null, 'staff', p_staff::text, jsonb_build_object('version', v_ver, 'kind', o.kind));
  perform app._mail(p_staff, 'staff_agreement_signed', 'Your Almash staff agreement is signed', 'Agreement signed',
    array['Thank you, ' || s.name || '. We recorded your signature on the staff agreement (version ' || v_ver || ').', 'Next is the academy. It is open to you now.'],
    'Open the academy steps', app._welcome_url(), 'agreement_signed:' || p_staff || ':' || v_ver);
  return app.onboarding_state(p_staff);
end $$;

-- The academy opens only after the agreement. Done is recorded once the person finishes.
create function app.academy_progress(p_staff uuid, p_done boolean) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare o hub.staff_onboarding;
begin
  select * into o from hub.staff_onboarding where staff_id = p_staff for update;
  if not found then raise exception 'You have no onboarding to complete.' using errcode = 'P0002'; end if;
  if o.agreement_signed_at is null then raise exception 'Sign the staff agreement before the academy.' using errcode = '22023'; end if;
  if p_done then
    update hub.staff_onboarding set academy_started_at = coalesce(academy_started_at, now()), academy_done_at = coalesce(academy_done_at, now()) where staff_id = p_staff;
    perform app._audit_write('academy_done', null, 'staff', p_staff::text, '{}');
  else
    update hub.staff_onboarding set academy_started_at = coalesce(academy_started_at, now()) where staff_id = p_staff;
  end if;
  return app.onboarding_state(p_staff);
end $$;

-- "I joined the group": only once the links are open.
create function app.whatsapp_joined(p_staff uuid) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare o hub.staff_onboarding;
begin
  select * into o from hub.staff_onboarding where staff_id = p_staff for update;
  if not found then raise exception 'You have no onboarding to complete.' using errcode = 'P0002'; end if;
  if o.agreement_signed_at is null or o.academy_done_at is null then raise exception 'The group links open after the agreement and the academy.' using errcode = '22023'; end if;
  update hub.staff_onboarding set whatsapp_joined_at = coalesce(whatsapp_joined_at, now()) where staff_id = p_staff;
  return app.onboarding_state(p_staff);
end $$;

-- The member tag: the owner, or an admin of a business the person belongs to, confirms they are in the group.
create function app.whatsapp_tag(p_actor uuid, p_staff uuid) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare o hub.staff_onboarding;
begin
  if not (exists (select 1 from hub.membership m where m.staff_id = p_staff and m.status = 'active' and app._hire_ok(p_actor, m.business))
          or exists (select 1 from hub.staff a where a.id = p_actor and a.is_owner and a.status = 'active')) then
    raise exception 'You cannot tag that person.' using errcode = '42501';
  end if;
  perform app._act(p_actor);
  select * into o from hub.staff_onboarding where staff_id = p_staff for update;
  if not found then raise exception 'That person has no onboarding.' using errcode = 'P0002'; end if;
  if o.whatsapp_joined_at is null then raise exception 'They have not said they joined the group yet.' using errcode = '22023'; end if;
  update hub.staff_onboarding set whatsapp_tagged_at = coalesce(whatsapp_tagged_at, now()), whatsapp_tagged_by = p_actor where staff_id = p_staff;
  perform app._audit_write('whatsapp_member_tag', null, 'staff', p_staff::text, '{}');
end $$;

-- Owner: contractor or employee (before they sign), and the two group links (WhatsApp invite links only).
create function app.onboarding_kind_set(p_actor uuid, p_staff uuid, p_kind text) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  perform app._require_owner(p_actor); perform app._act(p_actor);
  if p_kind not in ('employee', 'contractor') then raise exception 'Choose employee or contractor.' using errcode = '22023'; end if;
  update hub.staff_onboarding set kind = p_kind where staff_id = p_staff and agreement_signed_at is null;
  if not found then raise exception 'Not found, or the agreement is already signed.' using errcode = 'P0002'; end if;
end $$;
create function app.onboarding_links_save(p_actor uuid, p_team text, p_sales text) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare re constant text := '^https://chat\.whatsapp\.com/[A-Za-z0-9]{10,40}$';
begin
  perform app._require_owner(p_actor); perform app._act(p_actor);
  if coalesce(trim(p_team), '') <> '' and trim(p_team) !~ re or coalesce(trim(p_sales), '') <> '' and trim(p_sales) !~ re then
    raise exception 'A group link looks like https://chat.whatsapp.com/ followed by the invite code.' using errcode = '22023';
  end if;
  update hub.setting set value = to_jsonb(coalesce(trim(p_team), '')), updated_at = now() where key = 'onboarding.whatsapp_team_url';
  update hub.setting set value = to_jsonb(coalesce(trim(p_sales), '')), updated_at = now() where key = 'onboarding.whatsapp_sales_url';
end $$;

-- Who the viewer may tag or follow: the owner sees everyone in onboarding; an admin, people in their businesses.
create function app.onboarding_roster(p_actor uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('staff_id', s.id, 'name', s.name, 'status', s.status, 'kind', o.kind,
      'agreement', o.agreement_signed_at is not null, 'academy', o.academy_done_at is not null, 'joined', o.whatsapp_joined_at is not null, 'tagged', o.whatsapp_tagged_at is not null,
      'nudges', o.nudge_count) order by s.name), '[]')
    from hub.staff_onboarding o join hub.staff s on s.id = o.staff_id
   where exists (select 1 from hub.staff a where a.id = p_actor and a.is_owner and a.status = 'active')
      or exists (select 1 from hub.membership m where m.staff_id = o.staff_id and m.status = 'active' and app._hire_ok(p_actor, m.business)) $$;

-- Hire (0002) creates the row.
select pg_temp.patch_fn('app.hire_make_staff(uuid, uuid, text)'::regprocedure,
  $o$  update hub.hire_candidate set stage = 'hired', staff_id = v, updated_at = now() where id = p_id;$o$,
  $n$  insert into hub.staff_onboarding (staff_id) values (v) on conflict (staff_id) do nothing;
  update hub.hire_candidate set stage = 'hired', staff_id = v, updated_at = now() where id = p_id;$n$);

-- ---------------------------------------------------------------------------------------------------- nudges
-- The minute tick calls this. Agreement nudge: hired people who have not signed. Academy nudge: signed, not done. Each
-- waits nudge_hours since the person's last nudge (or since they were added), at most nudge_max times each, never to a
-- suspended or ended person. A dedupe key per person, kind and number keeps a repeat call from sending twice.
create function app.onboarding_nudges() returns int language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r record; n int := 0; v_hours int; v_max int; v_kind text; v_id uuid;
begin
  select coalesce((select (value #>> '{}')::int from hub.setting where key = 'onboarding.nudge_hours'), 24),
         coalesce((select (value #>> '{}')::int from hub.setting where key = 'onboarding.nudge_max'), 4) into v_hours, v_max;
  for r in
    select o.*, s.name from hub.staff_onboarding o join hub.staff s on s.id = o.staff_id
     where s.status in ('invited', 'active') and o.academy_done_at is null and o.nudge_count < v_max
       and coalesce(o.last_nudge_at, o.created_at) <= now() - make_interval(hours => v_hours)
     for update of o skip locked
  loop
    v_kind := case when r.agreement_signed_at is null then 'agreement' else 'academy' end;
    v_id := case v_kind
      when 'agreement' then app._mail(r.staff_id, 'staff_agreement_reminder', 'Please sign your Almash staff agreement', 'Your staff agreement is waiting',
        array['Hi ' || r.name || ', your staff agreement is the first step. It takes about two minutes to read and sign.', 'The academy and the team groups open once it is signed.'],
        'Read and sign', app._welcome_url(), 'nudge:agreement:' || r.staff_id || ':' || (r.nudge_count + 1))
      else app._mail(r.staff_id, 'staff_academy_reminder', 'Your Almash academy is waiting', 'Finish the academy',
        array['Hi ' || r.name || ', you signed the agreement, so the academy is open. Finishing it is the last step before the team groups.'],
        'Open the academy steps', app._welcome_url(), 'nudge:academy:' || r.staff_id || ':' || (r.nudge_count + 1)) end;
    update hub.staff_onboarding set nudge_count = nudge_count + 1, last_nudge_at = now() where staff_id = r.staff_id;
    if v_id is not null then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------------------------------------------- suspension emails
-- staff_set_status (0002) now also writes to the person: suspended, ended or active again. No reason is given in the mail.
select pg_temp.patch_fn('app.staff_set_status(uuid, uuid, text)'::regprocedure,
  $o$  perform app._audit_write(case p_status when 'suspended' then 'staff_suspend'$o$,
  $n$  perform app._mail(p_staff, 'staff_access_' || p_status,
    case p_status when 'suspended' then 'Your Almash access is paused' when 'ended' then 'Your Almash access has ended' else 'Your Almash access is back' end,
    case p_status when 'suspended' then 'Access paused' when 'ended' then 'Access ended' else 'Access restored' end,
    case p_status
      when 'suspended' then array['Your access to Almash and its business portals is paused. You are signed out everywhere, and sign-in is off until it is restored.', 'If you think this is a mistake, write to info@almash.ca.']
      when 'ended' then array['Your access to Almash and its business portals has ended. Thank you for your work with us.', 'Questions about final details: info@almash.ca.']
      else array['Your access to Almash and its business portals is back. Sign in with your password and authenticator as usual.'] end,
    case when p_status = 'active' then 'Sign in' end, case when p_status = 'active' then replace(app._welcome_url(), '/welcome', '/sign-in') end,
    'status:' || p_status || ':' || p_staff || ':' || gen_random_uuid());
  perform app._audit_write(case p_status when 'suspended' then 'staff_suspend'$n$);

select app._lock_tables();
select app.attach_audit();
select app._grant_server();
