-- 0042_staff_list: staff access follows the hub's list (REQ-150). See docs/changes/site-0042.md. Tests: db/tests/03_internal_api.sql.
-- The hub counts `mv` up with every change: a message with a lower one is old and is skipped. A new authenticator ends the sessions from
-- before it and leaves the person on the staff list. A role this site does not have opens nothing.
alter table app.staff add column hub_mv integer, add column sessions_from timestamptz;

create or replace function app.internal_staff_sync(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_id uuid := (p->>'staff_id')::uuid; v_mv integer := (p->>'mv')::integer; v_kept integer; v_email text := lower(nullif(btrim(p->>'email'), ''));
  v_name text := nullif(btrim(p->>'name'), '');
  v_role text := case when p->>'role' in ('admin', 'almash_admin', 'owner') then 'admin' when p->>'role' = 'staff' then 'staff' end;
  v_on boolean := p->>'status' = 'active' and v_role is not null;
begin
  perform pg_advisory_xact_lock(hashtextextended('staff ' || v_id, 0));   -- a sign-in and an end at the same moment take turns, also when there is no row yet
  select hub_mv into v_kept from app.staff where id = v_id for update;
  if v_mv < v_kept then return jsonb_build_object('ok', true, 'old', true); end if;
  if v_on and v_email is not null then
    insert into app.staff as s (id, email, name, role, active, hub_mv) values (v_id, v_email, coalesce(v_name, v_email), v_role, true, v_mv)
    on conflict (id) do update set email = excluded.email, name = coalesce(v_name, s.name), role = excluded.role, active = true, hub_mv = coalesce(excluded.hub_mv, s.hub_mv);
  else
    update app.staff set active = v_on, role = coalesce(v_role, role), hub_mv = coalesce(v_mv, hub_mv) where id = v_id;
    -- nobody yet: kept as ended, so a sign-in that was under way at that moment opens nothing
    if not found and v_email is not null then
      insert into app.staff (id, email, name, role, active, hub_mv) values (v_id, v_email, coalesce(v_name, v_email), coalesce(v_role, 'staff'), false, v_mv) on conflict do nothing;
    end if;
  end if;
  if not v_on then
    update app.todo set assignee = null where assignee = v_id and done_at is null;
    perform app.staff_sessions_end(v_id);
  end if;
  insert into app.audit_log (actor, action, subject, detail) values ('hub', 'staff_sync', v_id::text, jsonb_build_object('active', v_on, 'mv', v_mv));
  return jsonb_build_object('ok', true);
end $$;

-- A sign-in with an older membership than the one kept here is refused: the hub ended it while the person was signing in.
create or replace function app.staff_sign_in(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_owner boolean := coalesce((p->>'owner')::boolean, false); v_mv integer := (p->>'mv')::integer; k app.staff;
  v_role text := case when v_owner or p->>'role' in ('admin', 'almash_admin') then 'admin' else 'staff' end;
begin
  perform pg_advisory_xact_lock(hashtextextended('staff ' || (p->>'id')::uuid, 0));   -- a sign-in and an end at the same moment take turns, also when there is no row yet
  select * into k from app.staff where id = (p->>'id')::uuid for update;
  if not v_owner and (v_mv < k.hub_mv or (v_mv = k.hub_mv and not k.active)) then return jsonb_build_object('refused', true); end if;
  insert into app.staff as s (id, email, name, role, owner, active, last_sign_in_at)
  values ((p->>'id')::uuid, lower(p->>'email'), p->>'name', v_role, v_owner, true, now())
  on conflict (id) do update set email = excluded.email, name = excluded.name, role = excluded.role, owner = excluded.owner, active = true, last_sign_in_at = now();
  insert into app.audit_log (actor, action, subject) values (p->>'id', 'sign_in', 'hub');
  return jsonb_build_object('id', p->>'id', 'role', v_role);
end $$;

create function app.internal_staff_mv(p_staff uuid) returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select hub_mv from app.staff where id = p_staff $$;

-- Ends the sessions of one person: every one, or those from before a moment. Sent again later, it never touches a newer one.
create function app.staff_sessions_end(p_staff uuid, p_before timestamptz default null) returns void language sql security definer set search_path = app, pg_temp as $$
  update app.staff set sessions_from = greatest(sessions_from, least(coalesce(p_before, clock_timestamp()), clock_timestamp())) where id = p_staff $$;

-- Asked on every request: one session the hub ended, or one that began before the person's sessions were ended.
create function app.staff_session_ended(p_sid text, p_staff uuid, p_started timestamptz) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.revoked_sessions where sid = p_sid) or exists (select 1 from app.staff where id = p_staff and p_started < sessions_from) $$;

revoke all on function app.internal_staff_mv(uuid), app.staff_sessions_end(uuid, timestamptz), app.staff_session_ended(text, uuid, timestamptz) from public, anon, authenticated;
grant execute on function app.internal_staff_mv(uuid), app.staff_sessions_end(uuid, timestamptz), app.staff_session_ended(text, uuid, timestamptz) to service_role;

update app.schema_marker set version = 42, applied_at = now();
