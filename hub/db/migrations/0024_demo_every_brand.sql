-- 0024 the App Review demo login for every brand (REQ-097 follow-up). Before: one demo account, boook only. Now each brand that
-- declares a non-admin demo_reviewer role in its /meta can have its own demo account. Rules the database holds:
--   * a demo account holds the demo_reviewer role in exactly one business (one membership, never another business or role);
--   * the role is for demo accounts only (unchanged); the one switch demo.enabled, expiry, fixed second step and the audit are unchanged;
--   * provisioning names the business: app._demo_provision(email, name, hash, days, business). The 4 argument form keeps working for boook.

create or replace function app._demo_guard_membership() returns trigger language plpgsql set search_path = pg_catalog, public, pg_temp as $$
declare v_demo boolean;
begin
  select is_demo into v_demo from hub.staff where id = new.staff_id;
  if v_demo and new.role <> 'demo_reviewer' then
    raise exception 'A demo account holds the demo_reviewer role only.' using errcode = '42501';
  end if;
  if v_demo and exists (select 1 from hub.membership where staff_id = new.staff_id and business <> new.business and ended_at is null) then
    raise exception 'A demo account belongs to one business only.' using errcode = '42501';
  end if;
  if new.role = 'demo_reviewer' and not coalesce(v_demo, false) then
    raise exception 'The demo_reviewer role is for demo accounts only.' using errcode = '42501';
  end if;
  return new;
end $$;

create function app._demo_provision(p_email citext, p_name text, p_password_hash text, p_days int, p_business text) returns uuid language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
declare v uuid; v_demo boolean;
begin
  if p_days is null or p_days < 1 or p_days > 30 then raise exception 'Days must be 1 to 30.' using errcode = '22023'; end if;
  if not exists (select 1 from hub.role_catalog where business = p_business and role = 'demo_reviewer' and not is_admin) then
    raise exception '% has not declared a non-admin demo_reviewer role in its /meta yet.', p_business using errcode = 'P0002';
  end if;
  select id, is_demo into v, v_demo from hub.staff where email = p_email;
  if v is not null and not v_demo then raise exception 'That email belongs to a real account.' using errcode = '42501'; end if;
  if v is null then
    insert into hub.staff (email, name, password_hash, status, is_demo, demo_expires_at, password_set_at)
    values (p_email, p_name, p_password_hash, 'invited', true, now() + make_interval(days => p_days), now()) returning id into v;
  else
    if exists (select 1 from hub.membership where staff_id = v and business <> p_business and ended_at is null) then
      raise exception 'That demo account belongs to another business.' using errcode = '42501';
    end if;
    update hub.staff set name = p_name, password_hash = p_password_hash, password_set_at = now(), failed_count = 0, locked_until = null,
           demo_expires_at = now() + make_interval(days => p_days) where id = v;
  end if;
  insert into hub.membership (staff_id, business, role) values (v, p_business, 'demo_reviewer')
  on conflict (staff_id, business) do update set role = 'demo_reviewer', status = 'active', ended_at = null, version = hub.membership.version + 1;
  perform app._audit_write('demo_provision', p_business, 'staff', v::text, jsonb_build_object('days', p_days));
  return v;
end $$;

create or replace function app._demo_provision(p_email citext, p_name text, p_password_hash text, p_days int default 14) returns uuid language sql
security definer set search_path = pg_catalog, public, pg_temp as $$ select app._demo_provision(p_email, p_name, p_password_hash, p_days, 'boook') $$;

select app._grant_server();
