-- 0026: a one-time set-password link, emailed to the person (owner first sign-in, lost password).
-- The raw token only exists in the email and the URL; the database keeps its SHA-256. The link sets the password only:
-- the authenticator is still enrolled at the first sign-in (QR on screen), so no secret passes through anyone else.
create table hub.staff_setup_link (
  id         uuid primary key default gen_random_uuid(),
  staff_id   uuid not null references hub.staff on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  used_at    timestamptz,
  created_at timestamptz not null default now()
);
create index staff_setup_link_staff on hub.staff_setup_link (staff_id);

-- Issue a link for a live staff account and queue the email. Not callable by the web server (name starts with "_"): it
-- runs from the owner's server job (scripts/owner-link.mjs). Earlier open links for the person stop working.
create function app._setup_link_issue(p_email citext, p_token_hash text, p_url text, p_hours int default 24) returns uuid
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare s hub.staff;
begin
  select * into s from hub.staff where email = p_email and status in ('invited', 'active');
  if not found then raise exception 'No live staff account for that address.' using errcode = '22023'; end if;
  if p_hours not between 1 and 72 then raise exception 'A link lasts 1 to 72 hours.' using errcode = '22023'; end if;
  update hub.staff_setup_link set used_at = now() where staff_id = s.id and used_at is null;
  insert into hub.staff_setup_link (staff_id, token_hash, expires_at) values (s.id, p_token_hash, now() + make_interval(hours => p_hours));
  perform app._audit_write('setup_link_issue', null, 'staff', s.id::text, jsonb_build_object('hours', p_hours));
  perform app._mail(s.id, 'staff_setup_link', 'Set your Almash password', 'Set your password',
    array['Use the button below to choose your Almash staff password. The link works once and expires in ' || p_hours || ' hours.',
          'After that, sign in and scan the QR code with an authenticator app to finish. If you did not expect this email, ignore it.'],
    'Set my password', p_url, 'setup:' || p_token_hash);
  return s.id;
end $$;

-- Use a link: set the password, close the link, end open sessions, clear lockout. False for any bad, old or used link.
create function app.setup_link_use(p_token_hash text, p_password_hash text, p_ip text) returns boolean
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare l hub.staff_setup_link;
begin
  if not app.rate_check('setup_link:' || coalesce(p_ip, 'none'), 10, interval '1 hour') then return false; end if;
  select * into l from hub.staff_setup_link where token_hash = p_token_hash and used_at is null and expires_at > now() for update;
  if not found then return false; end if;
  update hub.staff_setup_link set used_at = now() where id = l.id;
  update hub.staff set password_hash = p_password_hash, password_set_at = now(), failed_count = 0, locked_until = null where id = l.staff_id;
  update hub.session set revoked_at = now(), revoke_reason = 'password_set' where staff_id = l.staff_id and revoked_at is null;
  perform app._audit_write('setup_link_use', null, 'staff', l.staff_id::text, '{}');
  return true;
end $$;

select app._lock_tables();
select app.attach_audit();
select app._grant_server();
