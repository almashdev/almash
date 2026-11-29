-- 0016 Report a bug and Guide me in the hub portal (kit bug-report.sql.tmpl and guide-me.sql.tmpl, adapted; reference
-- platform release 37 (2340), release 50 (3900, 3950, 4100)). docs/changes/0016_bug_reports_guide_me.md.
-- Report a bug: any active staff member reports from any hub page (what happened, expected, steps, how bad, the page,
-- the browser's facts and its last errors, up to six pictures). Pictures live in hub.bug_report_shot (the hub has no
-- file store; at most six of 5 MB each, read only through app.bug_report_shot_get by the reporter or an Admin). Staff
-- read their own; the owner and business Admins triage at /bug-reports. "Blocks my work" sends a push to the owner.
-- The businesses' own bug reports reach the Admin inbox as approvals of kind bug_report (their bridge).
-- Guide me: one preference and the runs per person (staff), and the Admin report.
-- Changed for the hub: tables in schema hub, functions in app (server role hub_app), staff from hub.staff.

create table hub.bug_report (
  id                uuid primary key default gen_random_uuid(),
  number            bigint generated always as identity unique,
  reporter_id       uuid not null references hub.staff (id) on delete cascade,
  portal            text not null default 'staff' check (portal ~ '^[a-z][a-z_-]{1,19}$'),
  happened          text not null check (char_length(btrim(happened)) between 30 and 4000),
  expected          text check (char_length(expected) <= 2000),
  steps             text check (char_length(steps) <= 4000),
  severity          text not null check (severity in ('blocks_work', 'annoying', 'cosmetic')),
  page_path         text not null check (char_length(page_path) between 1 and 500 and page_path !~ '[?#]'),
  context           jsonb not null default '{}'::jsonb check (jsonb_typeof(context) = 'object' and pg_column_size(context) <= 16384),
  client_logs       jsonb not null default '[]'::jsonb check (jsonb_typeof(client_logs) = 'array' and jsonb_array_length(client_logs) <= 50 and pg_column_size(client_logs) <= 65536),
  screenshots       jsonb not null default '[]'::jsonb check (jsonb_typeof(screenshots) = 'array' and jsonb_array_length(screenshots) <= 6),
  status            text not null default 'new' check (status in ('new', 'triaged', 'fixed', 'wont_fix')),
  admin_notes       text check (char_length(admin_notes) <= 8000),
  fixed_in          text check (char_length(fixed_in) <= 40),
  status_changed_at timestamptz,
  status_changed_by uuid references hub.staff (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index bug_report_status_idx on hub.bug_report (status, created_at desc);
create index bug_report_reporter_idx on hub.bug_report (reporter_id, created_at desc);
create index bug_report_changed_by_idx on hub.bug_report (status_changed_by);

create function app._bug_report_staff(p_by uuid) returns table (ok boolean, admin boolean, name text)
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select true, coalesce((s.is_owner or exists (select 1 from app._vis(s.id) v where v.is_admin)), false), s.name::text from hub.staff s where s.id = p_by and s.status = 'active'
$$;

create function app._bug_report_row(b hub.bug_report, p_full boolean) returns jsonb
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select jsonb_build_object('id', b.id, 'number', 'BR-' || b.number, 'status', b.status, 'severity', b.severity, 'portal', b.portal, 'page_path', b.page_path,
      'happened', case when p_full then b.happened else left(b.happened, 200) end, 'created_at', b.created_at, 'updated_at', b.updated_at,
      'fixed_in', b.fixed_in, 'status_changed_at', b.status_changed_at, 'screenshot_count', jsonb_array_length(b.screenshots),
      'reporter', (select jsonb_build_object('id', s.id, 'name', s.name) from hub.staff s where s.id = b.reporter_id))
    || case when p_full then jsonb_build_object('expected', b.expected, 'steps', b.steps, 'context', b.context, 'client_logs', b.client_logs,
           'screenshots', b.screenshots, 'admin_notes', b.admin_notes) else '{}'::jsonb end
$$;

-- p: id (one report: its reporter or an Admin), or a list: an Admin sees every report (status, since, mine), anyone else their own
create function app.bug_reports_read(p_by uuid, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  b hub.bug_report; w record;
  v_status text := nullif(p ->> 'status', '');
  v_since timestamptz := nullif(p ->> 'since', '')::timestamptz;
  v_mine boolean;
begin
  select * into w from app._bug_report_staff(p_by);
  if not coalesce(w.ok, false) then raise exception 'Bug reports are for staff' using errcode = '42501'; end if;
  v_mine := coalesce((p ->> 'mine')::boolean, false) or not w.admin;
  if v_status is not null and v_status not in ('new', 'triaged', 'fixed', 'wont_fix', 'open') then raise exception 'status: new, triaged, fixed, wont_fix or open' using errcode = '22023'; end if;
  if nullif(p ->> 'id', '') is not null then
    select * into b from hub.bug_report where id::text = p ->> 'id' or 'BR-' || number = upper(btrim(p ->> 'id'));
    if b.id is null or (not w.admin and b.reporter_id <> p_by) then raise exception 'No such bug report' using errcode = 'P0002'; end if;
    return app._bug_report_row(b, true);
  end if;
  return jsonb_build_object('reports', coalesce((select jsonb_agg(app._bug_report_row(q.r, false) order by (q.r).created_at desc)
      from (select x as r from hub.bug_report x
             where (not v_mine or x.reporter_id = p_by)
               and (v_status is null or (v_status = 'open' and x.status in ('new', 'triaged')) or x.status = v_status)
               and (v_since is null or x.created_at >= v_since)
             order by x.created_at desc limit least(greatest(coalesce((p ->> 'limit')::int, 100), 1), 200)) q), '[]'::jsonb),
    'counts', (select jsonb_build_object('new', count(*) filter (where status = 'new'), 'triaged', count(*) filter (where status = 'triaged'),
                 'fixed', count(*) filter (where status = 'fixed'), 'wont_fix', count(*) filter (where status = 'wont_fix'))
                 from hub.bug_report x where not v_mine or x.reporter_id = p_by));
end $$;

-- p: id (made by the server, which stored the pictures under bug-reports/<id>/), happened, expected, steps, severity,
-- page_path, portal, context, client_logs, screenshots [{path, mime, bytes, kind}]
create function app.bug_report_create(p_by uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  b hub.bug_report; w record;
  v_id uuid := coalesce(nullif(p ->> 'id', '')::uuid, gen_random_uuid());
  v_logs jsonb := coalesce(p -> 'client_logs', '[]'::jsonb);
  v_sev text := coalesce(p ->> 'severity', '');
begin
  select * into w from app._bug_report_staff(p_by);
  if not coalesce(w.ok, false) then raise exception 'Bug reports are for staff' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p ->> 'happened', ''))) < 30 then raise exception 'Describe what happened in at least 30 characters' using errcode = '22023'; end if;
  if v_sev not in ('blocks_work', 'annoying', 'cosmetic') then raise exception 'Choose how bad it is: blocks work, annoying or cosmetic' using errcode = '22023'; end if;
  if jsonb_typeof(v_logs) <> 'array' then raise exception 'client_logs is a list' using errcode = '22023'; end if;
  -- at most 20 a day each: a loop in a browser cannot flood the Admins
  if (select count(*) from hub.bug_report where reporter_id = p_by and created_at > now() - interval '1 day') >= 20 then
    raise exception 'That is 20 bug reports today: an Admin will look at them first' using errcode = '54000';
  end if;
  insert into hub.bug_report (id, reporter_id, portal, happened, expected, steps, severity, page_path, context, client_logs, screenshots)
  values (v_id, p_by, case when coalesce(p ->> 'portal', '') ~ '^[a-z][a-z_-]{1,19}$' then p ->> 'portal' else 'staff' end,
          btrim(p ->> 'happened'), nullif(left(btrim(coalesce(p ->> 'expected', '')), 2000), ''), nullif(left(btrim(coalesce(p ->> 'steps', '')), 4000), ''), v_sev,
          coalesce(nullif(left(split_part(split_part(coalesce(p ->> 'page_path', ''), '?', 1), '#', 1), 500), ''), '/'),
          (case when jsonb_typeof(p -> 'context') = 'object' then p -> 'context' else '{}'::jsonb end) || jsonb_build_object('owner', (select s2.is_owner from hub.staff s2 where s2.id = p_by)),
          (select coalesce(jsonb_agg(x), '[]'::jsonb) from (select x from jsonb_array_elements(v_logs) x limit 50) q), '[]'::jsonb)
  returning * into b;
  if b.severity = 'blocks_work' then
    insert into hub.push_outbox (staff_id, title, body, url, dedupe_key)
    select o.id, left(format('Bug BR-%s blocks work', b.number), 120), left(format('%s: %s', coalesce(w.name, 'A staff member'), b.happened), 300), '/bug-reports/' || b.id, 'bug:' || b.id::text
      from hub.staff o where o.is_owner and o.status = 'active';
  end if;
  return jsonb_build_object('id', b.id, 'number', 'BR-' || b.number);
end $$;

-- An Admin triages: p {id, status?, note?, fixed_in?}
create function app.bug_report_update(p_by uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare b hub.bug_report; w record; v_status text := nullif(p ->> 'status', '');
begin
  select * into w from app._bug_report_staff(p_by);
  if not coalesce(w.admin, false) then raise exception 'Only an Admin triages bug reports' using errcode = '42501'; end if;
  if v_status is not null and v_status not in ('new', 'triaged', 'fixed', 'wont_fix') then raise exception 'status: new, triaged, fixed or wont_fix' using errcode = '22023'; end if;
  select * into b from hub.bug_report where id::text = p ->> 'id' or 'BR-' || number = upper(btrim(coalesce(p ->> 'id', ''))) for update;
  if b.id is null then raise exception 'No such bug report' using errcode = 'P0002'; end if;
  update hub.bug_report set
    status = coalesce(v_status, status),
    admin_notes = case when p ? 'note' then nullif(left(btrim(coalesce(p ->> 'note', '')), 8000), '') else admin_notes end,
    fixed_in = case when p ? 'fixed_in' then nullif(left(btrim(coalesce(p ->> 'fixed_in', '')), 40), '') else fixed_in end,
    status_changed_at = case when v_status is distinct from null and v_status <> b.status then now() else status_changed_at end,
    status_changed_by = case when v_status is distinct from null and v_status <> b.status then p_by else status_changed_by end,
    updated_at = now()
  where id = b.id returning * into b;
  return app._bug_report_row(b, true);
end $$;


create table hub.bug_report_shot (
  report_id  uuid not null references hub.bug_report (id) on delete cascade,
  n          smallint not null check (n between 0 and 5),
  mime       text not null check (mime in ('image/png', 'image/jpeg', 'image/webp')),
  bytes      bytea not null check (octet_length(bytes) between 1 and 5242880),
  created_at timestamptz not null default now(),
  primary key (report_id, n)
);
insert into app.audit_exempt values ('bug_report_shot', 'pictures attached to a bug report (the report itself is audited)');

-- The pictures: added by the server right after the report (its reporter, within ten minutes), read by the reporter or an Admin.
create function app.bug_report_shot_add(p_by uuid, p_report uuid, p_n integer, p_mime text, p_bytes bytea) returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare b hub.bug_report;
begin
  select * into b from hub.bug_report where id = p_report;
  if b.id is null or b.reporter_id <> p_by or b.created_at < now() - interval '10 minutes' then raise exception 'No such bug report' using errcode = 'P0002'; end if;
  insert into hub.bug_report_shot (report_id, n, mime, bytes) values (p_report, p_n, p_mime, p_bytes);
  update hub.bug_report set screenshots = screenshots || jsonb_build_object('n', p_n, 'mime', p_mime, 'bytes', octet_length(p_bytes)) where id = p_report;
end $$;
create function app.bug_report_shot_get(p_by uuid, p_report uuid, p_n integer) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare w record;
begin
  select * into w from app._bug_report_staff(p_by);
  if not coalesce(w.ok, false) or not exists (select 1 from hub.bug_report b where b.id = p_report and (w.admin or b.reporter_id = p_by)) then
    raise exception 'No such picture' using errcode = 'P0002';
  end if;
  return (select jsonb_build_object('mime', s.mime, 'b64', encode(s.bytes, 'base64')) from hub.bug_report_shot s where s.report_id = p_report and s.n = p_n);
end $$;

create table hub.guide_me_pref (
  person_kind text not null check (person_kind ~ '^[a-z][a-z_]{1,19}$'),
  person_id   uuid not null,
  keep_on     boolean not null default false,
  updated_at  timestamptz not null default now(),
  primary key (person_kind, person_id)
);
create table hub.guide_me_run (
  id           uuid primary key default gen_random_uuid(),
  person_kind  text not null check (person_kind ~ '^[a-z][a-z_]{1,19}$'),
  person_id    uuid not null,
  flow         text not null check (flow ~ '^[a-z0-9-]{2,60}$'),
  portal       text not null check (portal ~ '^[a-z][a-z_-]{1,19}$'),
  steps_total  int not null check (steps_total between 1 and 60),
  step_index   int not null default 0 check (step_index >= 0 and step_index <= steps_total),
  step_id      text check (step_id is null or step_id ~ '^[a-z0-9-]{1,60}$'),
  skipped      text[] not null default '{}' check (cardinality(skipped) <= 60),
  status       text not null default 'active' check (status in ('active', 'completed', 'exited')),
  started_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  finished_at  timestamptz,
  check ((status = 'active') = (finished_at is null))
);
create index guide_me_run_person_idx on hub.guide_me_run (person_kind, person_id, updated_at desc);
create index guide_me_run_started_idx on hub.guide_me_run (started_at desc);

create function app.guide_me_state(p_kind text, p_id uuid) returns jsonb
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select jsonb_build_object(
    'on', coalesce((select keep_on from hub.guide_me_pref where person_kind = p_kind and person_id = p_id), false),
    'run', (select jsonb_build_object('id', r.id, 'flow', r.flow, 'portal', r.portal, 'index', r.step_index, 'step', r.step_id, 'skipped', to_jsonb(r.skipped), 'started_at', r.started_at)
              from hub.guide_me_run r where r.person_kind = p_kind and r.person_id = p_id and r.status = 'active' and r.updated_at > now() - interval '7 days'
             order by r.updated_at desc limit 1))
$$;

create function app.guide_me_do(p_kind text, p_id uuid, p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  v_op text := coalesce(p ->> 'op', '');
  v_run hub.guide_me_run;
  v_index int := nullif(p ->> 'index', '')::int;
  v_step text := nullif(left(coalesce(p ->> 'step', ''), 60), '');
  v_skipped text[] := coalesce((select array_agg(left(x, 60)) from jsonb_array_elements_text(case when jsonb_typeof(p -> 'skipped') = 'array' then p -> 'skipped' else '[]'::jsonb end) x), '{}');
begin
  if p_id is null or coalesce(p_kind, '') !~ '^[a-z][a-z_]{1,19}$' then raise exception 'Guide me needs the signed-in person' using errcode = '42501'; end if;
  if v_op not in ('pref', 'start', 'step', 'end') then raise exception 'Unknown Guide me operation' using errcode = '22023'; end if;
  if v_op = 'end' and coalesce(p ->> 'status', '') not in ('completed', 'exited') then raise exception 'Not a way to end a run' using errcode = '22023'; end if;
  if (select count(*) from hub.guide_me_run where person_kind = p_kind and person_id = p_id and updated_at > now() - interval '1 day') >= 400 then return jsonb_build_object('ok', false, 'reason', 'limit'); end if;
  if v_op = 'pref' then
    insert into hub.guide_me_pref (person_kind, person_id, keep_on) values (p_kind, p_id, coalesce((p ->> 'on')::boolean, false))
    on conflict (person_kind, person_id) do update set keep_on = excluded.keep_on, updated_at = now() where hub.guide_me_pref.keep_on is distinct from excluded.keep_on;
    return jsonb_build_object('ok', true, 'on', coalesce((p ->> 'on')::boolean, false));
  end if;
  if v_op = 'start' then
    update hub.guide_me_run set status = 'exited', finished_at = now(), updated_at = now() where person_kind = p_kind and person_id = p_id and status = 'active';
    insert into hub.guide_me_run (person_kind, person_id, flow, portal, steps_total, step_index, step_id)
    values (p_kind, p_id, p ->> 'flow', p ->> 'portal', (p ->> 'total')::int, 0, v_step) returning * into v_run;
    return jsonb_build_object('ok', true, 'id', v_run.id);
  end if;
  select * into v_run from hub.guide_me_run where id::text = coalesce(p ->> 'run', '') and person_kind = p_kind and person_id = p_id;
  if v_run.id is null then return jsonb_build_object('ok', false, 'reason', 'no_run'); end if;
  if v_run.status <> 'active' then return jsonb_build_object('ok', true, 'id', v_run.id, 'status', v_run.status); end if;
  if v_op = 'step' then
    update hub.guide_me_run set step_index = least(greatest(coalesce(v_index, step_index), 0), steps_total), step_id = coalesce(v_step, step_id), skipped = v_skipped, updated_at = now()
     where id = v_run.id;
    return jsonb_build_object('ok', true, 'id', v_run.id);
  end if;
  update hub.guide_me_run set status = p ->> 'status', finished_at = now(), skipped = v_skipped, updated_at = now(),
         step_index = case when p ->> 'status' = 'completed' then steps_total else least(greatest(coalesce(v_index, step_index), 0), steps_total) end,
         step_id = coalesce(v_step, step_id)
   where id = v_run.id;
  return jsonb_build_object('ok', true, 'id', v_run.id, 'status', p ->> 'status');
exception when check_violation or not_null_violation or invalid_text_representation then
  raise exception 'Not a Guide me event' using errcode = '22023';
end $$;

-- An Admin: the last 30 days, per staff member (started, completed, exited, open, last), per person kind, and per
-- workflow (started, completed, the step people stop at most)
create function app.guide_me_report(p_by uuid) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if not exists (select 1 from hub.staff s where s.id = p_by and s.status = 'active' and (s.is_owner or exists (select 1 from app._vis(s.id) v where v.is_admin))) then
    raise exception 'Only an Admin sees the Guide me report' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'staff', coalesce((select jsonb_agg(x order by x ->> 'name') from (
      select jsonb_build_object('id', s.id, 'name', s.name, 'on', coalesce(pf.keep_on, false),
        'started', count(r.id), 'completed', count(r.id) filter (where r.status = 'completed'), 'exited', count(r.id) filter (where r.status = 'exited'),
        'active', count(r.id) filter (where r.status = 'active'), 'last', max(r.started_at),
        'flows', coalesce(jsonb_agg(distinct r.flow) filter (where r.status = 'completed'), '[]'::jsonb)) x
        from hub.staff s join hub.guide_me_run r on r.person_kind = 'staff' and r.person_id = s.id and r.started_at > now() - interval '30 days'
        left join hub.guide_me_pref pf on pf.person_kind = 'staff' and pf.person_id = s.id
       group by s.id, s.name, pf.keep_on) q), '[]'::jsonb),
    'people', coalesce((select jsonb_agg(jsonb_build_object('kind', k.person_kind, 'people', k.people, 'started', k.started, 'completed', k.completed) order by k.person_kind)
        from (select person_kind, count(distinct person_id) people, count(*) started, count(*) filter (where status = 'completed') completed
                from hub.guide_me_run where person_kind <> 'staff' and started_at > now() - interval '30 days' group by person_kind) k), '[]'::jsonb),
    'flows', coalesce((select jsonb_agg(x order by x ->> 'flow') from (
      select jsonb_build_object('flow', r.flow, 'started', count(*), 'completed', count(*) filter (where r.status = 'completed'),
        'drop_off', (select jsonb_build_object('step', d.step_id, 'n', count(*)) from hub.guide_me_run d
                      where d.flow = r.flow and d.status <> 'completed' and d.started_at > now() - interval '30 days' and d.step_id is not null
                        and (d.status = 'exited' or d.updated_at < now() - interval '1 day')
                      group by d.step_id order by count(*) desc, d.step_id limit 1)) x
        from hub.guide_me_run r where r.started_at > now() - interval '30 days' group by r.flow) q), '[]'::jsonb));
end $$;


select app._lock_tables();
select app.attach_audit();
select app._grant_server();
