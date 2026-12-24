-- 0033 one customer login across the Almash brands (REQ-114, REQ-041).
-- A customer proves an email address once at the hub (a 6 digit code) and can then open their account on any brand that
-- has switched this on. Each brand keeps its own database and its own session: the hub only says "this browser belongs to
-- the person who owns this address". Nothing here touches the staff tables, functions or cookies (0002, 0003), and no
-- function below reads them: a customer session can never become a staff session, or the other way round.
-- The database never sees the HMAC key: the 6 digit code arrives as an HMAC made in Node, so a copy of this table does
-- not give the codes away. docs/changes/hub-0033.md. Test: hub/db/tests/33_customer_login.sql.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ------------------------------------------------------------------------------------------------ the brands
-- Where the hub sends a customer back to: always the business's own registered site, never a value from a request.
alter table hub.business add column customer_redirect text not null generated always as (public_url || '/account/almash/callback') stored;
alter table hub.business add column customer_login boolean not null default false;
insert into hub.setting (key, value) values ('customer.login', '{"on": true, "codes_per_hour": 300}') on conflict (key) do nothing;

-- ------------------------------------------------------------------------------------------------ the tables
-- Closing a login clears the address, so the same person can start again later with a new, empty login.
create table hub.customer_identity (
  id           uuid primary key default gen_random_uuid(),
  email        citext unique check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email::text) <= 200),
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  closed_at    timestamptz,
  check ((email is null) = (closed_at is not null))
);
-- One live code per browser: asking again replaces it. The browser is known by the hash of a random cookie.
create table hub.customer_code (
  browser_hash text primary key check (browser_hash ~ '^[0-9a-f]{64}$'),
  email        citext not null,
  code_hash    text not null check (code_hash ~ '^[0-9a-f]{64}$'),
  attempts     int not null default 0,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  used_at      timestamptz
);
create index on hub.customer_code (email);
create table hub.customer_session (
  id            uuid primary key default gen_random_uuid(),
  token_hash    text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  identity_id   uuid not null references hub.customer_identity,
  created_at    timestamptz not null default now(),
  last_seen_at  timestamptz not null default now(),
  expires_at    timestamptz not null,
  user_agent    text check (length(user_agent) <= 300),
  revoked_at    timestamptz,
  revoke_reason text
);
create index on hub.customer_session (identity_id);
create table hub.customer_sso_code (
  code_hash  text primary key check (code_hash ~ '^[0-9a-f]{64}$'),
  session_id uuid not null references hub.customer_session on delete cascade,
  business   text not null references hub.business,
  nonce      text not null check (length(nonce) between 16 and 128),
  challenge  text check (challenge ~ '^[A-Za-z0-9_-]{43}$'),
  expires_at timestamptz not null,
  used_at    timestamptz
);
create index on hub.customer_sso_code (session_id);
create index on hub.customer_sso_code (business);
-- The brands a person agreed to share the address with, once per brand.
create table hub.customer_brand (
  identity_id     uuid not null references hub.customer_identity on delete cascade,
  business        text not null references hub.business,
  first_shared_at timestamptz not null default now(),
  last_used_at    timestamptz not null default now(),
  primary key (identity_id, business)
);
create index on hub.customer_brand (business);

-- The audit log is append only and kept for years, so a customer's address never goes in it: these tables carry no row
-- trigger, and the functions below write the events themselves, by id only.
insert into app.audit_exempt values
  ('customer_identity', 'holds a customer email; sign-in and close are audited by id'),
  ('customer_code', '10 minute single-use codes'),
  ('customer_session', 'customer sign-ins and sign-outs are audited by id as events'),
  ('customer_sso_code', '60 second single-use codes; the issue is audited as customer_sso_issue'),
  ('customer_brand', 'the first share with a brand is audited as customer_share');

-- ------------------------------------------------------------------------------------------------ the switches
create function app._customer_cfg() returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select '{"on": false, "codes_per_hour": 300}'::jsonb || coalesce((select value from hub.setting where key = 'customer.login'), '{}');
$$;
-- On for one business: the hub switch, the business's own switch, and the business not paused.
create function app._customer_on(p_business text) returns boolean language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce((app._customer_cfg() ->> 'on')::boolean, false)
     and exists (select 1 from hub.business b where b.slug = p_business and b.customer_login and b.status <> 'paused');
$$;
-- The owner's switch: one business, or the whole thing (p_business null).
create function app.customer_switch(p_actor uuid, p_business text, p_on boolean) returns void language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  perform app._require_owner(p_actor); perform app._act(p_actor);
  if p_business is null then
    update hub.setting set value = value || jsonb_build_object('on', p_on), updated_by = p_actor, updated_at = now() where key = 'customer.login';
  else
    update hub.business set customer_login = p_on where slug = p_business;
  end if;
  if not found then raise exception 'That business is not known.' using errcode = 'P0002'; end if;
end $$;
-- What a page may show about a brand: its name, where it is, and whether the login is on there. Null for an unknown one.
create function app.customer_brand(p_business text) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select jsonb_build_object('slug', b.slug, 'name', b.name, 'redirect', b.customer_redirect, 'on', app._customer_on(b.slug)) from hub.business b where b.slug = p_business;
$$;

-- ------------------------------------------------------------------------------------------------ the emailed code
create function app._customer_mail(p_to text, p_code text) returns uuid language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_id uuid;
begin
  v_id := app._mail_addr(p_to, null, 'customer_sign_in_code', p_code || ' is your Almash sign-in code', 'Your sign-in code',
    array[p_code, 'Enter it in the browser where you asked for it. It works once, for 10 minutes.',
          'Did you not ask for this? You can ignore this email: nobody can sign in without the code. Never give the code to anyone, also not to us.'], null, null, null);
  -- the code in large type; everything else is the one Almash email layout (0017)
  update hub.email_outbox set category = 'customer',
         html = replace(html, 'font:15px/24px Arial,Helvetica,sans-serif;color:#111111;">' || p_code || '</p>', 'font:700 34px/44px Arial,Helvetica,sans-serif;letter-spacing:6px;color:#111111;">' || p_code || '</p>')
   where id = v_id;
  return v_id;
end $$;

-- A code for any address. The answer never says whether the address has a login (a first sign-in makes one), or that mail
-- to it bounces. Limits: 20 codes an hour per connection; per address 5 in 15 minutes and 20 a day from one connection (so nobody
-- uses up another person's codes from their own), 60 a day from all of them; and the hub-wide limit of the setting, which tells the
-- owner. With 5 tries per code that is at most 300 guesses a day at one address, of a million codes.
create function app.customer_code_request(p_email text, p_browser_hash text, p_code_hash text, p_code text, p_ip_hash text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_email citext := lower(trim(p_email)); v_wait int; v_key text := encode(public.digest(lower(trim(p_email)), 'sha256'), 'hex');
begin
  if not (app._customer_cfg() ->> 'on')::boolean or not exists (select 1 from hub.business b where app._customer_on(b.slug)) then return jsonb_build_object('ok', false, 'error', 'switched_off'); end if;
  -- plain ASCII only: brands fold look-alike letters when they match an address, so the hub never vouches for one that has them
  if v_email is null or v_email::text !~ '^[a-z0-9.!#$%&''*+/=?^_`{|}~-]+@[a-z0-9-]+([.][a-z0-9-]+)+$' or length(v_email::text) > 200 then return jsonb_build_object('ok', false, 'error', 'bad_email'); end if;
  if p_code !~ '^[0-9]{6}$' then raise exception 'A code has 6 digits.' using errcode = '22023'; end if;
  select ceil(extract(epoch from c.created_at + interval '30 seconds' - now()))::int into v_wait from hub.customer_code c
   where c.browser_hash = p_browser_hash and c.email = v_email and c.used_at is null and c.created_at > now() - interval '30 seconds';
  if v_wait > 0 then return jsonb_build_object('ok', false, 'error', 'wait', 'seconds', v_wait); end if;
  if not app.rate_check('customer-ip:' || coalesce(p_ip_hash, '-'), 20, interval '1 hour')
     or not app.rate_check('customer-email:' || v_key || ':' || coalesce(p_ip_hash, '-'), 5, interval '15 minutes')
     or not app.rate_check('customer-email-day:' || v_key || ':' || coalesce(p_ip_hash, '-'), 20, interval '1 day')
     or not app.rate_check('customer-email-all:' || v_key, 60, interval '1 day')
  then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;
  if not app.rate_check('customer-all', (app._customer_cfg() ->> 'codes_per_hour')::int, interval '1 hour') then
    insert into hub.alert (business, ext_id, severity, title, detail, url, raised_at)
    select b.slug, 'hub:customer-codes', 'urgent', 'Customer sign-in codes stopped: the hourly limit is used up',
           'More codes were asked for in one hour than the limit allows, so nobody gets a code until the next hour. Many at once can be somebody abusing the form.', '/businesses', now()
      from hub.business b order by (b.slug = 'almash') desc, b.sort, b.slug limit 1
    on conflict (business, ext_id) do update set cleared_at = null, raised_at = now();
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;
  insert into hub.customer_code (browser_hash, email, code_hash, expires_at) values (p_browser_hash, v_email, p_code_hash, now() + interval '10 minutes')
  on conflict (browser_hash) do update set email = excluded.email, code_hash = excluded.code_hash, attempts = 0, created_at = now(), expires_at = excluded.expires_at, used_at = null;
  return jsonb_build_object('ok', true, 'mail', app._customer_mail(v_email::text, p_code));
end $$;

-- The code this browser is waiting for, so a page opened again (the mail app took over the screen) goes on where it was.
create function app.customer_code_state(p_browser_hash text) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select jsonb_build_object('email', c.email, 'resend_in', greatest(0, ceil(extract(epoch from c.created_at + interval '30 seconds' - now())))::int)
    from hub.customer_code c where c.browser_hash = p_browser_hash and c.used_at is null and c.expires_at > now() and c.attempts < 5;
$$;

-- The typed code. Right: the login (made on the first sign-in) and a 30 day session. Wrong: 5 tries, then the code is dead.
-- p_old_session_hash is the session this browser had: it ends, so one browser holds one customer session.
create function app.customer_code_use(p_browser_hash text, p_code_hash text, p_session_hash text, p_old_session_hash text, p_user_agent text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare c hub.customer_code; v_identity uuid;
begin
  if not (app._customer_cfg() ->> 'on')::boolean then return jsonb_build_object('ok', false, 'error', 'switched_off'); end if;
  select * into c from hub.customer_code where browser_hash = p_browser_hash for update;
  if not found or c.used_at is not null or c.expires_at <= now() or c.attempts >= 5 then return jsonb_build_object('ok', false, 'error', 'expired'); end if;
  if c.code_hash <> p_code_hash then
    update hub.customer_code set attempts = attempts + 1 where browser_hash = p_browser_hash;
    return jsonb_build_object('ok', false, 'error', case when c.attempts >= 4 then 'too_many' else 'wrong' end, 'left', 4 - c.attempts);
  end if;
  update hub.customer_code set used_at = now() where browser_hash = p_browser_hash;
  insert into hub.customer_identity (email) values (c.email) on conflict (email) do update set last_seen_at = now() returning id into v_identity;
  update hub.customer_session set revoked_at = now(), revoke_reason = 'new_sign_in' where token_hash = p_old_session_hash and revoked_at is null;
  insert into hub.customer_session (token_hash, identity_id, expires_at, user_agent) values (p_session_hash, v_identity, now() + interval '30 days', left(p_user_agent, 300));
  perform app._audit_write('customer_sign_in', null, 'customer', v_identity::text, '{}');
  return jsonb_build_object('ok', true);
end $$;

-- ------------------------------------------------------------------------------------------------ the session
create function app._customer_live(p_token_hash text) returns hub.customer_session language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select s from hub.customer_session s join hub.customer_identity i on i.id = s.identity_id
   where s.token_hash = p_token_hash and s.revoked_at is null and s.expires_at > now() and i.closed_at is null;
$$;
create function app.customer_session_get(p_token_hash text) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare s hub.customer_session := app._customer_live(p_token_hash);
begin
  if s.id is null then return null; end if;
  if s.last_seen_at < now() - interval '5 minutes' then
    update hub.customer_session set last_seen_at = now() where id = s.id;
    update hub.customer_identity set last_seen_at = now() where id = s.identity_id;
  end if;
  return (select jsonb_build_object('id', i.id, 'email', i.email) from hub.customer_identity i where i.id = s.identity_id);
end $$;

-- The customer's own page: the brands they opened and where they are signed in.
create function app.customer_home(p_token_hash text) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare s hub.customer_session := app._customer_live(p_token_hash);
begin
  if s.id is null then return null; end if;
  return (select jsonb_build_object('email', i.email, 'created_at', i.created_at,
    'brands', coalesce((select jsonb_agg(jsonb_build_object('name', b.name, 'url', b.public_url, 'first_shared_at', x.first_shared_at, 'last_used_at', x.last_used_at, 'on', app._customer_on(b.slug)) order by x.last_used_at desc)
                          from hub.customer_brand x join hub.business b on b.slug = x.business where x.identity_id = i.id), '[]'),
    'sessions', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'current', o.id = s.id, 'created_at', o.created_at, 'last_seen_at', o.last_seen_at, 'user_agent', o.user_agent) order by (o.id = s.id) desc, o.last_seen_at desc)
                          from hub.customer_session o where o.identity_id = i.id and o.revoked_at is null and o.expires_at > now()), '[]'))
    from hub.customer_identity i where i.id = s.identity_id);
end $$;

-- Sign out: this browser ('here'), every browser ('everywhere'), or one other session by id. Only ever the person's own.
create function app.customer_signout(p_token_hash text, p_what text, p_session uuid default null) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare s hub.customer_session := app._customer_live(p_token_hash);
begin
  if s.id is null then return; end if;
  if p_what not in ('here', 'everywhere', 'one') then raise exception 'That sign-out is not known.' using errcode = '22023'; end if;
  update hub.customer_session set revoked_at = now(), revoke_reason = 'sign_out'
   where identity_id = s.identity_id and revoked_at is null and (p_what = 'everywhere' or id = case p_what when 'here' then s.id else p_session end);
  perform app._audit_write('customer_sign_out', null, 'customer', s.identity_id::text, jsonb_build_object('what', p_what));
end $$;

-- Close the login: every session and waiting code ends, and the address and the list of brands are removed.
create function app.customer_close(p_token_hash text) returns boolean language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare s hub.customer_session := app._customer_live(p_token_hash); v_email citext;
begin
  if s.id is null then return false; end if;
  select email into v_email from hub.customer_identity where id = s.identity_id for update;
  update hub.customer_session set revoked_at = now(), revoke_reason = 'closed', user_agent = null where identity_id = s.identity_id and revoked_at is null;
  delete from hub.customer_sso_code c using hub.customer_session x where x.id = c.session_id and x.identity_id = s.identity_id;
  delete from hub.customer_code where email = v_email;
  delete from hub.customer_brand where identity_id = s.identity_id;
  update hub.customer_identity set email = null, closed_at = now() where id = s.identity_id;
  perform app._audit_write('customer_close', null, 'customer', s.identity_id::text, '{}');
  return true;
end $$;

-- ------------------------------------------------------------------------------------------------ opening a brand
-- A 60 second single-use code for one brand. The first time per brand the person agrees first (p_agreed), because their
-- address is about to be shared. p_challenge is the native app's PKCE S256 challenge.
create function app.customer_authorize(p_token_hash text, p_business text, p_nonce text, p_code_hash text, p_challenge text default null, p_agreed boolean default false) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare s hub.customer_session;
begin
  if not app._customer_on(p_business) then return jsonb_build_object('ok', false, 'error', 'switched_off'); end if;
  s := app._customer_live(p_token_hash);
  if s.id is null then return jsonb_build_object('ok', false, 'error', 'sign_in'); end if;
  if not app.rate_check('customer-sso:' || s.id, 30, interval '1 minute') then return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;
  if p_agreed then
    insert into hub.customer_brand (identity_id, business) values (s.identity_id, p_business) on conflict do nothing;
    if found then perform app._audit_write('customer_share', p_business, 'customer', s.identity_id::text, '{}'); end if;
  end if;
  update hub.customer_brand set last_used_at = now() where identity_id = s.identity_id and business = p_business;
  if not found then return jsonb_build_object('ok', false, 'error', 'agree'); end if;
  insert into hub.customer_sso_code (code_hash, session_id, business, nonce, challenge, expires_at) values (p_code_hash, s.id, p_business, p_nonce, p_challenge, now() + interval '60 seconds');
  return jsonb_build_object('ok', true, 'redirect', (select customer_redirect from hub.business where slug = p_business));
end $$;

-- The brand's server trades the code, once, for its own slug only. An app code needs the matching PKCE challenge (made by
-- the caller from the verifier); a web code must come without one. Any wrong try spends the code. All is checked again.
create function app.customer_exchange(p_business text, p_code_hash text, p_challenge text default null) returns jsonb language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
declare c hub.customer_sso_code; i hub.customer_identity; v_live boolean;
begin
  select * into c from hub.customer_sso_code where code_hash = p_code_hash for update;
  if not found or c.used_at is not null then return jsonb_build_object('ok', false, 'error', 'invalid_code'); end if;
  update hub.customer_sso_code set used_at = now() where code_hash = p_code_hash;
  if c.expires_at <= now() or c.business <> p_business or c.challenge is distinct from p_challenge then return jsonb_build_object('ok', false, 'error', 'invalid_code'); end if;
  if not app._customer_on(p_business) then return jsonb_build_object('ok', false, 'error', 'switched_off'); end if;
  select x.revoked_at is null and x.expires_at > now() into v_live from hub.customer_session x where x.id = c.session_id;
  select y.* into i from hub.customer_identity y join hub.customer_session x on x.identity_id = y.id where x.id = c.session_id;
  if not v_live or i.closed_at is not null then return jsonb_build_object('ok', false, 'error', 'session_ended'); end if;
  perform app._audit_write('customer_sso_issue', p_business, 'customer', i.id::text, jsonb_build_object('app', c.challenge is not null));
  return jsonb_build_object('ok', true, 'claims', jsonb_build_object('aud', p_business, 'sub', i.id, 'email', i.email, 'nonce', c.nonce));
end $$;

-- ------------------------------------------------------------------------------------------------ the outbox
-- The outbox was for staff mail only (0010). Sign-in codes are a third category with their own sender: they go out the
-- moment they are asked for, the daily staff cap and the digests never hold them back, and they never use up that cap.
alter table hub.email_outbox drop constraint email_outbox_category_check, add constraint email_outbox_category_check check (category in ('staff', 'account', 'customer'));
comment on table hub.email_outbox is 'Mail the hub sends: staff and account mail (minute tick, daily cap) and customer sign-in codes (category customer, sent at once by app.customer_mail_take, kept one day).';
select pg_temp.patch_fn('app.outbox_due(int)'::regprocedure, $o$where status = 'queued' and next_at <= now()$o$, $n$where status = 'queued' and next_at <= now() and category <> 'customer'$n$);
select pg_temp.patch_fn('app.outbox_due(int)'::regprocedure, $o$where provider = 'ses' and sent_at$o$, $n$where provider = 'ses' and category <> 'customer' and sent_at$n$);

-- The codes to send now: one just queued (p_id), or every one still waiting (the tick's retry). Taking a row holds it for
-- a minute, so the request and the tick never send it twice. A code too old to use is not sent.
create function app.customer_mail_take(p_id uuid default null) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v jsonb;
begin
  update hub.email_outbox set status = 'failed', error = 'the code ran out before it could be sent' where category = 'customer' and status = 'queued' and created_at < now() - interval '9 minutes';
  with due as (select id from hub.email_outbox where category = 'customer' and status = 'queued' and next_at <= now() and (p_id is null or id = p_id) order by created_at limit 50 for update skip locked),
       t as (update hub.email_outbox o set next_at = now() + interval '1 minute' from due where o.id = due.id returning o.*)
  select jsonb_agg(jsonb_build_object('id', t.id, 'to', t.to_email, 'subject', t.subject, 'html', t.html, 'text', t.text)) into v from t;
  return jsonb_build_object('rows', coalesce(v, '[]'), 'from', coalesce((select value #>> '{}' from hub.setting where key = 'email.from'), 'Almash <team@almash.ca>'));
end $$;

-- ------------------------------------------------------------------------------------------------ housekeeping
create function app._customer_clean() returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  delete from hub.customer_code where expires_at < now() - interval '1 hour';
  delete from hub.customer_sso_code where expires_at < now() - interval '1 hour';
  delete from hub.customer_session where least(expires_at, coalesce(revoked_at, expires_at)) < now() - interval '7 days';
  delete from hub.customer_identity i where i.closed_at < now() - interval '30 days' and not exists (select 1 from hub.customer_session s where s.identity_id = i.id);
  delete from hub.email_outbox where category = 'customer' and created_at < now() - interval '1 day';
end $$;
select pg_temp.patch_fn('app.tick_clean()'::regprocedure, $o$delete from hub.sso_code where$o$, $n$perform app._customer_clean();
  delete from hub.sso_code where$n$);
select pg_temp.patch_fn('app.portal_businesses(uuid)'::regprocedure, $o$'sso_redirect', b.sso_redirect,$o$, $n$'sso_redirect', b.sso_redirect, 'customer_login', b.customer_login, 'customer_redirect', b.customer_redirect,$n$);

select app._lock_tables();
select app.attach_audit();
-- by name, not app._grant_server(): that one grants every function again, also those 0028 took away from the server role
grant execute on function app.customer_switch(uuid, text, boolean), app.customer_brand(text), app.customer_code_request(text, text, text, text, text), app.customer_code_state(text),
  app.customer_code_use(text, text, text, text, text), app.customer_session_get(text), app.customer_home(text), app.customer_signout(text, text, uuid), app.customer_close(text),
  app.customer_authorize(text, text, text, text, text, boolean), app.customer_exchange(text, text, text), app.customer_mail_take(uuid) to hub_app;
