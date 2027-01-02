-- 0069_staff_told: staff access follows the hub's list (REQ-150). Every change to a person's access waits here until the business it is
-- for has confirmed it, and a phone alert goes to active staff only. See docs/changes/hub-0069.md. Tests: hub/db/tests/59_staff_told.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare
  d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then
    raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120);
  end if;
  execute replace(d, p_old, p_new);
end $$;

-- One row: one thing one business has still to hear about one person. Gone when the business confirmed it.
create table hub.staff_push (
  business  text not null references hub.business on delete cascade,
  staff_id  uuid not null references hub.staff on delete cascade,
  sid       text not null default '',               -- one hub session to end; empty: the person's place on the list
  ends_at   timestamptz,                            -- a new authenticator: sessions from before this moment end, though they stay staff
  made_at   timestamptz not null default clock_timestamp(),
  next_at   timestamptz not null default now(),
  tries     int not null default 0,
  error     text check (length(error) <= 200),
  primary key (business, staff_id, sid)
);
create index on hub.staff_push (staff_id);
create index on hub.staff_push (next_at);
insert into app.audit_exempt (table_name, why) values ('staff_push', 'what each business has still to hear about staff; the change itself is audited where it is made');

-- The change and the row are one transaction. The action that made it sends at once; the minute job takes what is left.
create function app._staff_push_add(p_business text, p_staff uuid, p_sid text default '', p_ends_at timestamptz default null) returns void
language sql security definer set search_path = pg_catalog, public, pg_temp as $$
  insert into hub.staff_push as p (business, staff_id, sid, ends_at, next_at) values (p_business, p_staff, p_sid, p_ends_at, now() + interval '20 seconds')
  on conflict (business, staff_id, sid) do update set ends_at = greatest(p.ends_at, excluded.ends_at), made_at = excluded.made_at, next_at = excluded.next_at, tries = 0, error = null;
$$;
-- The owner is Admin in every business, with a place on its list or without one.
select pg_temp.patch_fn('app._push_payload(uuid)'::regprocedure, $o$join hub.staff s on s.id = m.staff_id where$o$,
  $n$join hub.staff s on s.id = m.staff_id left join lateral (select app._role_in(s.id, m.business) x where s.is_owner) r on true where$n$);
select pg_temp.patch_fn('app._push_payload(uuid)'::regprocedure, $o$'role', m.role, 'functions', m.functions,$o$,
  $n$'role', coalesce(r.x ->> 'role', m.role), 'functions', coalesce(r.x -> 'functions', to_jsonb(m.functions)),$n$);
select pg_temp.patch_fn('app._push_payload(uuid)'::regprocedure, $o$case when m.status = 'active' and s.status$o$, $n$case when (m.status = 'active' or s.is_owner) and s.status$n$);
create function app._membership_told() returns trigger language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  perform app._staff_push_add(new.business, new.staff_id);
  return null;
end $$;
create trigger staff_push_new after insert on hub.membership for each row execute function app._membership_told();
create trigger staff_push_changed after update of version, status on hub.membership for each row
  when (old.version is distinct from new.version or old.status is distinct from new.status) execute function app._membership_told();
-- A session somebody ended, for every business that person can open. A new authenticator ends all from before it. One that ran out
-- needs no message, and for a person who is suspended or ended their place on the list says it.
create function app._session_told() returns trigger language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  perform app._staff_push_add(b.slug, new.staff_id, x.sid, x.ends_at)
     from hub.business b, lateral (select new.id::text, null::timestamptz union all select '', new.revoked_at where new.revoke_reason = 'second_factor_reset') x (sid, ends_at)
    where exists (select 1 from hub.membership m where m.business = b.slug and m.staff_id = new.staff_id and m.status = 'active')
       or b.status <> 'paused' and exists (select 1 from hub.staff s where s.id = new.staff_id and s.is_owner)
          and exists (select 1 from hub.service_key k where k.business = b.slug and k.direction = 'hub_to_biz' and k.retired_at is null);
  return null;
end $$;
create trigger staff_push_session after update of revoked_at on hub.session for each row
  when (old.revoked_at is null and new.revoked_at is not null and coalesce(new.revoke_reason, '') not in ('idle', 'expired', 'staff_suspended', 'staff_ended')) execute function app._session_told();

-- What to send now, claimed so two runs never send the same: everything that is due, or (after an action) all of one person's. The next
-- try comes after 1, 2, 4, 8, 16 minutes, then every half hour. A single session is over by itself within a day.
create function app.staff_push_take(p_staff uuid default null) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v jsonb;
begin
  delete from hub.staff_push where sid <> '' and made_at < now() - interval '1 day';
  with due as (
    select p.business, p.staff_id, p.sid from hub.staff_push p join hub.business b on b.slug = p.business
     where b.status <> 'paused' and case when p_staff is null then p.next_at <= now() else p.staff_id = p_staff end
       and exists (select 1 from hub.service_key k where k.business = p.business and k.direction = 'hub_to_biz' and k.retired_at is null)
     order by p.next_at limit 200 for update of p skip locked),
  took as (
    update hub.staff_push p set tries = p.tries + 1, next_at = now() + least(interval '1 minute' * power(2, least(p.tries, 5)), interval '30 minutes')
      from due d where p.business = d.business and p.staff_id = d.staff_id and p.sid = d.sid
    returning p.*)
  select jsonb_agg(jsonb_build_object('business', t.business, 'staff_id', t.staff_id, 'sid', nullif(t.sid, ''), 'before', t.ends_at, 'mark', t.made_at::text,
           'person', case when t.sid = '' then (select x from jsonb_array_elements(app._push_payload(t.staff_id)) x where x ->> 'business' = t.business) end) order by t.made_at)
    into v from took t;
  return coalesce(v, '[]');
end $$;

-- The answer. Confirmed: the row goes, unless the person changed again meanwhile (another mark). Not confirmed for an hour: an alert, and
-- it clears when that business has taken everything that old.
create function app.staff_push_done(p_business text, p_staff uuid, p_sid text, p_mark text, p_error text default null) returns void language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if p_error is null then
    delete from hub.staff_push where business = p_business and staff_id = p_staff and sid = coalesce(p_sid, '') and made_at = p_mark::timestamptz;
  else
    update hub.staff_push set error = left(p_error, 200) where business = p_business and staff_id = p_staff and sid = coalesce(p_sid, '') and made_at = p_mark::timestamptz;
  end if;
  if exists (select 1 from hub.staff_push where business = p_business and sid = '' and error is not null and made_at <= now() - interval '1 hour') then
    insert into hub.alert (business, ext_id, severity, title, detail, url, raised_at)
    select b.slug, 'hub:staff-told', 'urgent', b.name || ' has not taken a change to staff access',
           'The hub has tried for an hour and keeps trying. Look whether its website answers.', b.public_url || '/', now() from hub.business b where b.slug = p_business
    on conflict (business, ext_id) do update set cleared_at = null, raised_at = excluded.raised_at where hub.alert.cleared_at is not null;
  else
    update hub.alert set cleared_at = now() where business = p_business and ext_id = 'hub:staff-told' and cleared_at is null;
  end if;
end $$;

-- the first fill: who is not active
insert into hub.staff_push (business, staff_id)
select m.business, m.staff_id from hub.membership m join hub.staff s on s.id = m.staff_id where m.status <> 'active' or s.status not in ('active', 'invited');

-- the action that ends one session sends at once, so it has to know whose it was
select pg_temp.patch_fn('app.session_revoke(uuid,uuid)'::regprocedure, $o$return jsonb_build_object('businesses'$o$, $n$return jsonb_build_object('staff_id', v_staff, 'businesses'$n$);

-- a phone alert that waits is for active staff
select pg_temp.patch_fn('app.push_due(integer)'::regprocedure, $o$where status = 'queued' and created_at$o$,
  $n$where status = 'queued' and exists (select 1 from hub.staff s where s.id = push_outbox.staff_id and s.status in ('active', 'invited')) and created_at$n$);

select app._lock_tables();
select app.attach_audit();
revoke all on function app._staff_push_add(text, uuid, text, timestamptz), app._membership_told(), app._session_told(), app.staff_push_take(uuid), app.staff_push_done(text, uuid, text, text, text) from public;
grant execute on function app.staff_push_take(uuid), app.staff_push_done(text, uuid, text, text, text) to hub_app;
