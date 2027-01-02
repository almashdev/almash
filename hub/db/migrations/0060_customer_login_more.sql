-- 0060: the customer login is switched on for Zillions and CleanGuys too, a hub sign-in lasts 24 hours, and an admin can stop one
-- Almash login everywhere (REQ-114). docs/changes/hub-0060.md.
-- Test: hub/db/tests/60_customer_login_more.sql, 33_customer_login.sql, hub/scripts/e2e/login-brands.mjs.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ------------------------------------------------------------------------------------------------ the brands
-- It writes the same column as the switch under Businesses, once: the owner can switch it off there at any time and it stays off,
-- because a migration runs only once. Every other brand stays as it is; Boook follows when its site has the routes.
update hub.business set customer_login = true where slug in ('zillions', 'cleanguys') and not customer_login;

-- ------------------------------------------------------------------------------------------------ 24 hours
-- One press opens every brand, so a forgotten sign-in on a shared computer must not stay open for a month. The cookie has the same age
-- (SESSION_SECONDS in hub/src/lib/auth/customer.ts).
select pg_temp.patch_fn('app.customer_code_use(text,text,text,text,text)'::regprocedure, $o$now() + interval '30 days'$o$, $n$now() + interval '24 hours'$n$);
update hub.customer_session set expires_at = now() + interval '24 hours' where revoked_at is null and expires_at > now() + interval '24 hours';

-- ------------------------------------------------------------------------------------------------ a stopped login
-- Kept by the address, not on the login: closing the login and starting again does not lift it, and an address that never signed in
-- can be stopped too. Only the hash is kept, so closing still removes the address itself.
create table hub.customer_stop (
  email_hash text primary key check (email_hash ~ '^[0-9a-f]{64}$'),
  reason     text not null check (length(reason) between 3 and 500),
  stopped_by uuid not null references hub.staff,
  stopped_at timestamptz not null default now()
);
create index on hub.customer_stop (stopped_by);
insert into app.audit_exempt values ('customer_stop', 'names a customer by the hash of the address; stop and allow are audited by person id, with the reason');

create function app._customer_hash(p_email text) returns text language sql immutable set search_path = pg_catalog, public, pg_temp as $$
  select encode(public.digest(lower(trim(p_email)), 'sha256'), 'hex') $$;
create function app._customer_stopped(p_email text) returns boolean language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select exists (select 1 from hub.customer_stop s where s.email_hash = app._customer_hash(p_email)) $$;

-- No code goes out. The answer, the limits and the page stay exactly the same, as for an address whose mail bounces.
select pg_temp.patch_fn('app.customer_code_request(text,text,text,text,text)'::regprocedure, $o$declare v_email citext$o$, $n$declare v_mail uuid; v_email citext$n$);
select pg_temp.patch_fn('app.customer_code_request(text,text,text,text,text)'::regprocedure,
$o$  return jsonb_build_object('ok', true, 'mail', app._customer_mail(v_email::text, p_code));$o$,
$n$  v_mail := app._customer_mail(v_email::text, p_code);
  if app._customer_stopped(v_email::text) then update hub.email_outbox set status = 'suppressed' where id = v_mail; end if;
  return jsonb_build_object('ok', true, 'mail', v_mail);$n$);
-- The right code of a stopped address reads as one that ran out.
select pg_temp.patch_fn('app.customer_code_use(text,text,text,text,text)'::regprocedure,
$o$  update hub.customer_code set used_at = now() where browser_hash = p_browser_hash;$o$,
$n$  update hub.customer_code set used_at = now() where browser_hash = p_browser_hash;
  if app._customer_stopped(c.email::text) then return jsonb_build_object('ok', false, 'error', 'expired'); end if;$n$);
-- No session of it is live: the customer's page, opening a brand and closing the login all ask this.
select pg_temp.patch_fn('app._customer_live(text)'::regprocedure, $o$and i.closed_at is null$o$, $n$and i.closed_at is null and not app._customer_stopped(i.email::text)$n$);
-- A brand code made a moment before the stop.
select pg_temp.patch_fn('app.customer_exchange(text,text,text)'::regprocedure, $o$if not v_live or i.closed_at is not null then$o$, $n$if not v_live or i.closed_at is not null or app._customer_stopped(i.email::text) then$n$);

-- Stop or allow the Almash login of one address of one person. The rule of app.person_merge: the owner, or an admin of a business
-- that knows this person. It works for every brand at once. Allowing it starts clean: the person signs in with a new code.
create function app.person_login_set(p_staff uuid, p_person uuid, p_email text, p_stop boolean, p_reason text) returns void language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_hash text := app._customer_hash(p_email); v_reason text := trim(coalesce(p_reason, ''));
begin
  if not exists (select 1 from app._vis(p_staff) v join hub.person_link l on l.business = v.business where v.is_admin and l.person_id = p_person) then
    raise exception 'Only an admin of a business that knows this customer can stop or allow their Almash login.' using errcode = '42501';
  end if;
  if not exists (select 1 from hub.person_key k where k.person_id = p_person and k.kind = 'email' and k.value_norm = lower(trim(p_email))) then
    raise exception 'That address is not on this customer any more. Load the page again.' using errcode = 'P0002';
  end if;
  if length(v_reason) not between 3 and 500 then raise exception 'Give a reason of 3 to 500 characters.' using errcode = '22023'; end if;
  perform app._act(p_staff);
  if p_stop then
    insert into hub.customer_stop (email_hash, reason, stopped_by) values (v_hash, v_reason, p_staff) on conflict do nothing;
  else
    delete from hub.customer_stop where email_hash = v_hash;
  end if;
  if not found then return; end if;
  -- both ways: a code typed in the same moment as the stop must not leave a session that comes back to life when it is allowed again
  update hub.customer_session s set revoked_at = now(), revoke_reason = 'stopped' from hub.customer_identity i
   where i.id = s.identity_id and i.email = lower(trim(p_email))::citext and s.revoked_at is null;
  delete from hub.customer_code where email = lower(trim(p_email))::citext;
  update hub.email_outbox set status = 'suppressed' where category = 'customer' and status = 'queued' and to_email = lower(trim(p_email))::citext;
  perform app._audit_write(case when p_stop then 'customer_stop' else 'customer_allow' end, null, 'person', p_person::text, jsonb_build_object('reason', v_reason));
end $$;

-- The customer's page in the portal: each address, whether its login is stopped, why and by whom, and who may change it.
select pg_temp.patch_fn('app.person_get(uuid,uuid)'::regprocedure, $o$'suggestions', (select$o$,
$n$'login_admin', exists (select 1 from app._vis(p_staff) v join hub.person_link l on l.business = v.business where v.is_admin and l.person_id = p.id),
    'logins', (select coalesce(jsonb_agg(jsonb_build_object('email', k.value_norm, 'stopped_at', s.stopped_at, 'reason', s.reason, 'by', (select f.name from hub.staff f where f.id = s.stopped_by)) order by k.value_norm), '[]')
                 from (select value_norm from hub.person_key where person_id = p.id and kind = 'email' limit 50) k left join hub.customer_stop s on s.email_hash = app._customer_hash(k.value_norm)),
    'suggestions', (select$n$);

select app._lock_tables();
select app.attach_audit();
revoke all on function app._customer_hash(text), app._customer_stopped(text), app.person_login_set(uuid, uuid, text, boolean, text) from public;
grant execute on function app.person_login_set(uuid, uuid, text, boolean, text) to hub_app;
