-- 0002 staff, memberships and hiring (spec 6.2, 6.6 Staff). Staff identity lives here; each business keeps its own
-- copy in app.staff, written by POST /internal/v1/staff/sync with the payloads these functions return.

create table hub.staff (
  id              uuid primary key default gen_random_uuid(),
  email           citext not null unique check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  name            text not null check (length(name) between 1 and 120),
  phone_e164      text check (phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
  password_hash   text not null,
  status          text not null default 'invited' check (status in ('invited','active','suspended','ended')),
  is_owner        boolean not null default false,
  totp_secret_enc bytea,
  totp_confirmed_at timestamptz,
  totp_last_step  bigint,                 -- the last accepted 30-second step: a used code cannot be reused (6.3)
  failed_count    int not null default 0,
  locked_until    timestamptz,
  password_set_at timestamptz,
  created_at      timestamptz not null default now(),
  ended_at        timestamptz
);
create unique index staff_one_owner on hub.staff (is_owner) where is_owner;
create table hub.staff_recovery_code (
  staff_id uuid not null references hub.staff on delete cascade,
  code_hash text not null, used_at timestamptz, primary key (staff_id, code_hash)
);
create table hub.role_catalog (
  business text not null references hub.business, role text not null check (role ~ '^[a-z][a-z0-9_]{1,30}$'),
  label text not null, description text not null default '', is_admin boolean not null default false,
  functions text[] not null default '{}',
  primary key (business, role)
);
create table hub.membership (
  staff_id   uuid not null references hub.staff,
  business   text not null references hub.business,
  role       text not null,
  functions  text[] not null default '{}',
  status     text not null default 'active' check (status in ('active','ended')),
  version    int  not null default 1,
  granted_by uuid references hub.staff, granted_at timestamptz not null default now(), ended_at timestamptz,
  primary key (staff_id, business),
  foreign key (business, role) references hub.role_catalog
);
create index on hub.membership (business, role);
create index on hub.membership (granted_by);

-- Hiring across the businesses (the shared hiring pipeline, adapted): one candidate, one business and role, one stage.
-- "Hire" turns the candidate into an invited staff member with that membership; onboarding ends when they have
-- signed in and enrolled their second factor.
create table hub.hire_candidate (
  id          uuid primary key default gen_random_uuid(),
  business    text not null references hub.business,
  role        text not null,
  name        text not null check (length(name) between 1 and 120),
  email       citext not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone_e164  text check (phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
  source      text not null default 'direct' check (length(source) <= 60),
  stage       text not null default 'applied'
              check (stage in ('applied','screen','interview','offer','hired','declined','withdrawn')),
  score       smallint check (score between 0 and 100),
  next_step   text check (length(next_step) <= 200),
  next_at     timestamptz,
  staff_id    uuid references hub.staff,
  created_by  uuid references hub.staff,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  foreign key (business, role) references hub.role_catalog
);
create index on hub.hire_candidate (business, role, stage, created_at desc);
create index on hub.hire_candidate (staff_id);
create index on hub.hire_candidate (created_by);
create table hub.hire_note (
  id bigserial primary key,
  candidate_id uuid not null references hub.hire_candidate on delete cascade,
  staff_id uuid references hub.staff,
  at timestamptz not null default now(),
  text text not null check (length(text) between 1 and 2000)
);
create index on hub.hire_note (candidate_id, at desc);
create index on hub.hire_note (staff_id);

-- ------------------------------------------------------------------------------------------------ helpers
create function app._require_owner(p_actor uuid) returns void language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if not exists (select 1 from hub.staff s where s.id = p_actor and s.is_owner and s.status = 'active') then
    raise exception 'Only the owner can do this.' using errcode = '42501';
  end if;
end $$;

-- What each business must hear about one person: one row per membership (active or just ended), with the address to call.
create function app._push_payload(p_staff uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'business', m.business, 'staff_id', s.id, 'email', s.email, 'name', s.name, 'role', m.role, 'functions', m.functions,
           'mv', m.version,
           'status', case when m.status = 'active' and s.status in ('active','invited') then 'active' else 'ended' end)
         order by m.business), '[]')
    from hub.membership m join hub.staff s on s.id = m.staff_id where m.staff_id = p_staff;
$$;

-- ------------------------------------------------------------------------------------------------ owner actions
-- The first account, once: only while no staff exists (scripts/bootstrap-owner.mjs).
create function app.bootstrap_owner(p_email citext, p_name text, p_password_hash text) returns uuid language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
declare v uuid;
begin
  if exists (select 1 from hub.staff) then raise exception 'Staff already exist; invite from the Staff page.' using errcode = '42501'; end if;
  insert into hub.staff (email, name, password_hash, status, is_owner, password_set_at)
  values (p_email, p_name, p_password_hash, 'invited', true, now()) returning id into v;
  perform app._audit_write('staff_invite', null, 'staff', v::text, jsonb_build_object('owner', true));
  return v;
end $$;

create function app.staff_invite(p_actor uuid, p_email citext, p_name text, p_phone text, p_password_hash text) returns uuid
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v uuid;
begin
  perform app._require_owner(p_actor); perform app._act(p_actor);
  insert into hub.staff (email, name, phone_e164, password_hash, password_set_at)
  values (p_email, p_name, nullif(p_phone, ''), p_password_hash, now()) returning id into v;
  perform app._audit_write('staff_invite', null, 'staff', v::text, '{}');
  return v;
end $$;

-- Grant or change a role in one business. Returns the push payload for that business (POST /staff/sync).
create function app.membership_grant(p_actor uuid, p_staff uuid, p_business text, p_role text, p_functions text[] default '{}')
returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  v_known text[];
begin
  perform app._require_owner(p_actor); perform app._act(p_actor);
  if not exists (select 1 from hub.staff where id = p_staff and status in ('invited','active')) then
    raise exception 'That person is not an active staff member.' using errcode = '22023';
  end if;
  select functions into v_known from hub.role_catalog where business = p_business and role = p_role;
  if not found then raise exception 'That business has no role %.', p_role using errcode = '22023'; end if;
  if exists (select unnest(coalesce(p_functions, '{}')) except select unnest(v_known)) then
    raise exception 'A function is not one this role offers.' using errcode = '22023';
  end if;
  insert into hub.membership as m (staff_id, business, role, functions, granted_by)
  values (p_staff, p_business, p_role, coalesce(p_functions, '{}'), p_actor)
  on conflict (staff_id, business) do update
     set role = excluded.role, functions = excluded.functions, status = 'active', ended_at = null,
         version = m.version + 1, granted_by = excluded.granted_by, granted_at = now();
  perform app._audit_write('membership_grant', p_business, 'staff', p_staff::text, jsonb_build_object('role', p_role, 'functions', p_functions));
  return (select x from jsonb_array_elements(app._push_payload(p_staff)) x where x ->> 'business' = p_business);
end $$;

create function app.membership_end(p_actor uuid, p_staff uuid, p_business text) returns jsonb language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  perform app._require_owner(p_actor); perform app._act(p_actor);
  update hub.membership set status = 'ended', ended_at = now(), version = version + 1
   where staff_id = p_staff and business = p_business and status = 'active';
  if not found then raise exception 'No active membership there.' using errcode = 'P0002'; end if;
  perform app._audit_write('membership_end', p_business, 'staff', p_staff::text, '{}');
  return (select x from jsonb_array_elements(app._push_payload(p_staff)) x where x ->> 'business' = p_business);
end $$;

-- Suspend, end or reactivate. Suspending or ending revokes every session in this transaction (6.3 step 4); the
-- returned payload is pushed to each business (staff/sync with status ended, then staff/revoke).
create function app.staff_set_status(p_actor uuid, p_staff uuid, p_status text) returns jsonb language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  perform app._require_owner(p_actor); perform app._act(p_actor);
  if p_status not in ('active','suspended','ended') then raise exception 'Unknown status.' using errcode = '22023'; end if;
  if p_staff = p_actor then raise exception 'You cannot change your own status.' using errcode = '42501'; end if;
  update hub.staff set status = case when p_status = 'active' and totp_confirmed_at is null then 'invited' else p_status end,
         ended_at = case when p_status = 'ended' then now() end
   where id = p_staff;
  if not found then raise exception 'No such staff member.' using errcode = 'P0002'; end if;
  if p_status in ('suspended','ended') then
    update hub.session set revoked_at = now(), revoke_reason = 'staff_' || p_status where staff_id = p_staff and revoked_at is null;
    update hub.membership set version = version + 1, status = case when p_status = 'ended' then 'ended' else status end,
           ended_at = case when p_status = 'ended' then coalesce(ended_at, now()) else ended_at end
     where staff_id = p_staff;
  else
    update hub.membership set version = version + 1 where staff_id = p_staff and status = 'active';
  end if;
  perform app._audit_write(case p_status when 'suspended' then 'staff_suspend' when 'ended' then 'staff_end' else 'staff_reactivate' end,
                           null, 'staff', p_staff::text, '{}');
  return app._push_payload(p_staff);
end $$;

-- A lost device: only the owner resets. Sessions end; the person enrols again at next sign-in. Returns the address to
-- email (the server sends the notice).
create function app.second_factor_reset(p_actor uuid, p_staff uuid) returns jsonb language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
declare v jsonb;
begin
  perform app._require_owner(p_actor); perform app._act(p_actor);
  update hub.staff set totp_secret_enc = null, totp_confirmed_at = null, totp_last_step = null where id = p_staff
  returning jsonb_build_object('email', email, 'name', name) into v;
  if v is null then raise exception 'No such staff member.' using errcode = 'P0002'; end if;
  delete from hub.staff_recovery_code where staff_id = p_staff;
  update hub.session set revoked_at = now(), revoke_reason = 'second_factor_reset' where staff_id = p_staff and revoked_at is null;
  perform app._audit_write('second_factor_reset', null, 'staff', p_staff::text, '{}');
  return v || jsonb_build_object('push', app._push_payload(p_staff));
end $$;

-- ------------------------------------------------------------------------------------------------ hiring
-- Who may see and work a business's hiring: the owner, or an admin role in that business.
create function app._hire_ok(p_staff uuid, p_business text) returns boolean language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select exists (select 1 from hub.staff s where s.id = p_staff and s.is_owner and s.status = 'active')
      or exists (select 1 from hub.membership m join hub.role_catalog r on r.business = m.business and r.role = m.role
                  join hub.staff s on s.id = m.staff_id
                 where m.staff_id = p_staff and m.business = p_business and m.status = 'active' and r.is_admin and s.status = 'active');
$$;

create function app.hire_list(p_staff uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', c.id, 'business', c.business, 'business_name', b.name, 'role', c.role, 'role_label', rc.label, 'name', c.name,
           'email', c.email, 'phone', c.phone_e164, 'source', c.source, 'stage', c.stage, 'score', c.score,
           'next_step', c.next_step, 'next_at', c.next_at, 'created_at', c.created_at, 'updated_at', c.updated_at,
           'staff_id', c.staff_id, 'staff_status', s.status, 'enrolled', s.totp_confirmed_at is not null,
           'notes', (select coalesce(jsonb_agg(jsonb_build_object('at', n.at, 'text', n.text, 'by', w.name) order by n.at desc), '[]')
                       from hub.hire_note n left join hub.staff w on w.id = n.staff_id where n.candidate_id = c.id))
         order by c.created_at desc), '[]')
    from hub.hire_candidate c join hub.business b on b.slug = c.business
    join hub.role_catalog rc on rc.business = c.business and rc.role = c.role
    left join hub.staff s on s.id = c.staff_id
   where app._hire_ok(p_staff, c.business);
$$;

create function app.hire_add(p_staff uuid, p_business text, p_role text, p_name text, p_email citext, p_phone text, p_source text)
returns uuid language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v uuid;
begin
  if not app._hire_ok(p_staff, p_business) then raise exception 'You cannot hire for that business.' using errcode = '42501'; end if;
  perform app._act(p_staff);
  insert into hub.hire_candidate (business, role, name, email, phone_e164, source, created_by)
  values (p_business, p_role, p_name, p_email, nullif(p_phone, ''), coalesce(nullif(p_source, ''), 'direct'), p_staff) returning id into v;
  return v;
end $$;

-- Move a candidate along (never to "hired": that is app.hire_make_staff) and/or add a note.
create function app.hire_move(p_staff uuid, p_id uuid, p_stage text, p_note text default null, p_score int default null,
                              p_next_step text default null, p_next_at timestamptz default null)
returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare c hub.hire_candidate;
begin
  select * into c from hub.hire_candidate where id = p_id for update;
  if not found or not app._hire_ok(p_staff, c.business) then raise exception 'No such candidate.' using errcode = 'P0002'; end if;
  perform app._act(p_staff);
  if p_stage is not null and p_stage <> c.stage then
    if p_stage = 'hired' then raise exception 'Use Hire to make them staff.' using errcode = '22023'; end if;
    if c.stage = 'hired' then raise exception 'Already hired; manage them on the Staff page.' using errcode = '22023'; end if;
  end if;
  update hub.hire_candidate set stage = coalesce(p_stage, stage), score = coalesce(p_score, score),
         next_step = coalesce(p_next_step, next_step), next_at = coalesce(p_next_at, next_at), updated_at = now()
   where id = p_id;
  if nullif(trim(p_note), '') is not null then insert into hub.hire_note (candidate_id, staff_id, text) values (p_id, p_staff, trim(p_note)); end if;
end $$;

-- Hire: owner only. Makes (or reuses) the staff account and grants the candidate's role in that business.
create function app.hire_make_staff(p_actor uuid, p_id uuid, p_password_hash text) returns jsonb language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
declare c hub.hire_candidate; v uuid; v_new boolean := false;
begin
  perform app._require_owner(p_actor); perform app._act(p_actor);
  select * into c from hub.hire_candidate where id = p_id for update;
  if not found then raise exception 'No such candidate.' using errcode = 'P0002'; end if;
  if c.stage = 'hired' then raise exception 'Already hired.' using errcode = '22023'; end if;
  select id into v from hub.staff where email = c.email;
  if v is null then
    insert into hub.staff (email, name, phone_e164, password_hash, password_set_at)
    values (c.email, c.name, c.phone_e164, p_password_hash, now()) returning id into v;
    v_new := true;
    perform app._audit_write('staff_invite', c.business, 'staff', v::text, jsonb_build_object('candidate', c.id));
  end if;
  update hub.hire_candidate set stage = 'hired', staff_id = v, updated_at = now() where id = p_id;
  return jsonb_build_object('staff_id', v, 'new_account', v_new, 'push', app.membership_grant(p_actor, v, c.business, c.role, '{}'));
end $$;

select app._lock_tables();
select app.attach_audit();
select app._grant_server();
