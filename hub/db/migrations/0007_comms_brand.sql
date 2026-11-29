-- 0007 the one shared phone number (spec: docs/spec/carmacars-inventory.md 10b; kit: packages/kit/src/comms).
-- The line does not guess the business. Every call rings everyone and staff greet with their own name. There is ONE thread
-- per phone number and the caller is one person across the businesses. The caller is matched by which business databases
-- know the number (the hub asks each business live and keeps the result in hub.phone_thread_match): one match tags that
-- business, several show each record, none is a new caller. The business is a TAG on notes (and on leads and jobs, which
-- live in each business), never on a call or a thread; untagged is allowed. No message bodies are stored (7.2): a text
-- keeps its length only. STOP from the number opts it out of marketing texts from every business on the line.

create table hub.comms_line (
  id          text primary key check (id ~ '^[a-z0-9-]{3,40}$'),
  e164        text not null unique check (e164 ~ '^\+[1-9][0-9]{6,14}$'),
  label       text not null,
  created_at  timestamptz not null default now()
);

-- One thread per phone number on the line.
create table hub.phone_thread (
  id          uuid primary key default gen_random_uuid(),
  line_id     text not null references hub.comms_line,
  e164        text not null check (e164 ~ '^\+[1-9][0-9]{6,14}$'),
  person_id   uuid references hub.person,                          -- the directory's person with this phone key, if any
  last_at     timestamptz not null default now(),
  marketing_opt_out_at timestamptz,                                -- STOP; START clears it
  created_at  timestamptz not null default now(),
  unique (line_id, e164)
);
create index on hub.phone_thread (last_at desc);
create index on hub.phone_thread (person_id);

-- Which businesses know this number, from the last live lookup (kit lookupAll). The pop-up's default is decided by the
-- kit (routeCaller); this copy serves the Phone page's business filter.
create table hub.phone_thread_match (
  thread_id   uuid not null references hub.phone_thread on delete cascade,
  business    text not null references hub.business,
  customer_id text not null check (length(customer_id) between 1 and 128),
  matched_at  timestamptz not null default now(),
  primary key (thread_id, business)
);
create index on hub.phone_thread_match (business, thread_id);

-- Per-business scripts for the pop-up's tabs (kit BrandScripts: situations and FAQ). The greeting is never stored: it is
-- the staff member's own name (kit greetingFor).
create table hub.business_script (
  business    text primary key references hub.business,
  scripts     jsonb not null default '{"situations": [], "faq": []}'
              check (jsonb_typeof(scripts -> 'situations') = 'array' and jsonb_typeof(scripts -> 'faq') = 'array'
                     and jsonb_array_length(scripts -> 'situations') <= 40 and jsonb_array_length(scripts -> 'faq') <= 200),
  updated_by  uuid references hub.staff,
  updated_at  timestamptz not null default now()
);
create index on hub.business_script (updated_by);

create table hub.comms_event (
  id            uuid primary key default gen_random_uuid(),
  thread_id     uuid not null references hub.phone_thread,
  ext_id        text not null unique check (length(ext_id) between 1 and 128),
  channel       text not null check (channel in ('call','text')),
  direction     text not null check (direction in ('in','out')),
  at            timestamptz not null,
  answered_at   timestamptz,
  ended_at      timestamptz,
  status        text not null check (status in ('ringing','answered','ended','missed','sent','received')),
  text_length   int check (text_length >= 0),
  answered_by   uuid references hub.staff,
  handled_at    timestamptz, handled_by uuid references hub.staff,
  created_at    timestamptz not null default now()
);
create index on hub.comms_event (thread_id, at desc);
create index on hub.comms_event (at desc) where status = 'ringing';
create index on hub.comms_event (answered_by);
create index on hub.comms_event (handled_by);

create table hub.comms_note (
  id          bigserial primary key,
  thread_id   uuid not null references hub.phone_thread,
  event_id    uuid references hub.comms_event on delete set null,
  business    text references hub.business,                        -- the tag; null = not tagged
  staff_id    uuid not null references hub.staff,
  at          timestamptz not null default now(),
  text        text not null check (length(text) between 1 and 4000)
);
create index on hub.comms_note (thread_id, at desc);
create index on hub.comms_note (business, at desc);
create index on hub.comms_note (event_id);
create index on hub.comms_note (staff_id);

-- Who works the line: every active staff member with a role in any business (the owner always). Calls ring everyone.
create function app._on_line(p_staff uuid) returns boolean language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select exists (select 1 from app._vis(p_staff));
$$;
-- A note is visible when it is untagged or tagged with a business the person works.
create function app._note_ok(p_staff uuid, p_business text) returns boolean language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select p_business is null or p_business in (select business from app._vis(p_staff));
$$;

-- From the phone webhook (verified in Node): a call or text started or changed. One thread per number; idempotent by ext_id.
-- p.keyword 'stop' or 'start' (worked out from the text in Node; the body itself never reaches the database).
create function app.comms_record(p_line_e164 text, p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_line text; v_e164 text := p ->> 'number'; v_thread uuid; v_person uuid; e hub.comms_event; v_at timestamptz := coalesce((p ->> 'at')::timestamptz, now());
begin
  if jsonb_typeof(p) <> 'object' then raise exception 'event must be a JSON object' using errcode = '22023'; end if;
  select id into v_line from hub.comms_line where e164 = p_line_e164;
  if v_line is null then raise exception 'Unknown line.' using errcode = 'P0002'; end if;
  select k.person_id into v_person from hub.person_key k where k.kind = 'phone' and k.value_norm = v_e164;
  insert into hub.phone_thread as t (line_id, e164, person_id, last_at) values (v_line, v_e164, v_person, v_at)
  on conflict (line_id, e164) do update set last_at = greatest(t.last_at, excluded.last_at), person_id = coalesce(excluded.person_id, t.person_id)
  returning id into v_thread;
  if p ->> 'keyword' = 'stop' then update hub.phone_thread set marketing_opt_out_at = now() where id = v_thread;
  elsif p ->> 'keyword' = 'start' then update hub.phone_thread set marketing_opt_out_at = null where id = v_thread;
  end if;
  select * into e from hub.comms_event where ext_id = p ->> 'ext_id' for update;
  if found then
    update hub.comms_event set status = coalesce(p ->> 'status', status), answered_at = coalesce((p ->> 'answered_at')::timestamptz, answered_at),
           ended_at = coalesce((p ->> 'ended_at')::timestamptz, ended_at), answered_by = coalesce(app._staff_ref(p ->> 'answered_by'), answered_by)
     where id = e.id;
    return jsonb_build_object('id', e.id, 'thread_id', v_thread, 'new', false);
  end if;
  insert into hub.comms_event (thread_id, ext_id, channel, direction, at, answered_at, ended_at, status, text_length, answered_by)
  values (v_thread, p ->> 'ext_id', p ->> 'channel', p ->> 'direction', v_at, (p ->> 'answered_at')::timestamptz, (p ->> 'ended_at')::timestamptz,
          p ->> 'status', (p ->> 'text_length')::int, app._staff_ref(p ->> 'answered_by'))
  returning * into e;
  return jsonb_build_object('id', e.id, 'thread_id', v_thread, 'new', true);
end $$;

-- The live lookup's result for a thread: p_checked lists the businesses that answered (a business that did not answer
-- keeps its last match), p_records the ones that know the number ({business, customer_id}).
create function app.comms_match_save(p_staff uuid, p_thread uuid, p_checked text[], p_records jsonb) returns void language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if not app._on_line(p_staff) then raise exception 'No access.' using errcode = '42501'; end if;
  delete from hub.phone_thread_match m where m.thread_id = p_thread and m.business = any (p_checked)
     and m.business not in (select r ->> 'business' from jsonb_array_elements(coalesce(p_records, '[]')) r);
  insert into hub.phone_thread_match (thread_id, business, customer_id)
  select p_thread, r ->> 'business', r ->> 'customer_id' from jsonb_array_elements(coalesce(p_records, '[]')) r
   where r ->> 'business' = any (p_checked) and exists (select 1 from hub.business b where b.slug = r ->> 'business')
  on conflict (thread_id, business) do update set customer_id = excluded.customer_id, matched_at = now();
end $$;

-- Calls ringing now: every call rings everyone who works the line.
create function app.comms_ringing(p_staff uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'thread_id', e.thread_id, 'number', t.e164, 'at', e.at) order by e.at desc), '[]')
    from hub.comms_event e join hub.phone_thread t on t.id = e.thread_id
   where app._on_line(p_staff) and e.status = 'ringing' and e.channel = 'call' and e.at > now() - interval '3 minutes';
$$;

-- What the pop-up needs from the hub's own data (the records and open items come live from each business): the call, the
-- thread, the directory's name, past counts, the last matches and the notes this person may see.
create function app.call_popup(p_staff uuid, p_event uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  with ev as (select e.* from hub.comms_event e where e.id = p_event and app._on_line(p_staff)),
  th as (select t.* from hub.phone_thread t join ev on ev.thread_id = t.id)
  select jsonb_build_object(
    'event', (select jsonb_build_object('id', id, 'thread_id', thread_id, 'channel', channel, 'direction', direction, 'at', at, 'answered_at', answered_at,
                                        'ended_at', ended_at, 'status', status) from ev),
    'thread', (select jsonb_build_object('id', th.id, 'number', th.e164, 'marketing_opt_out', th.marketing_opt_out_at is not null,
                                         'name', (select p.display_name from hub.person p where p.id = th.person_id)) from th),
    'past', (select jsonb_build_object('calls', count(*) filter (where e.channel = 'call'), 'texts', count(*) filter (where e.channel = 'text'), 'last_at', max(e.at))
               from hub.comms_event e, ev where e.thread_id = ev.thread_id and e.id <> ev.id),
    'matches', (select coalesce(jsonb_agg(jsonb_build_object('business', m.business, 'customer_id', m.customer_id)), '[]')
                  from hub.phone_thread_match m join ev on ev.thread_id = m.thread_id where m.business in (select business from app._vis(p_staff))),
    'notes', (select coalesce(jsonb_agg(x order by x.at desc, x.id desc), '[]') from (
                select n.id, n.business, n.at, n.text, s.name as author, n.event_id is not null as from_call
                  from hub.comms_note n join hub.staff s on s.id = n.staff_id join ev on ev.thread_id = n.thread_id
                 where app._note_ok(p_staff, n.business) order by n.at desc, n.id desc limit 50) x))
  where exists (select 1 from ev);
$$;

-- A note on the thread (optionally from a call), tagged with a business the person works, or untagged.
create function app.comms_note_add(p_staff uuid, p_thread uuid, p_event uuid, p_business text, p_text text) returns bigint language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
declare v bigint;
begin
  if not app._on_line(p_staff) or not exists (select 1 from hub.phone_thread where id = p_thread) then raise exception 'No such caller.' using errcode = 'P0002'; end if;
  if p_event is not null and not exists (select 1 from hub.comms_event where id = p_event and thread_id = p_thread) then raise exception 'No such call.' using errcode = 'P0002'; end if;
  if not app._note_ok(p_staff, p_business) then raise exception 'You do not work that business.' using errcode = '42501'; end if;
  perform app._act(p_staff);
  insert into hub.comms_note (thread_id, event_id, business, staff_id, text) values (p_thread, p_event, p_business, p_staff, trim(p_text)) returning id into v;
  update hub.comms_event set handled_at = coalesce(handled_at, now()), handled_by = coalesce(handled_by, p_staff) where id = p_event;
  return v;
end $$;

-- The one-tap tag (or untag) of a note.
create function app.comms_note_tag(p_staff uuid, p_note bigint, p_business text) returns void language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if not exists (select 1 from hub.comms_note n where n.id = p_note and app._note_ok(p_staff, n.business)) or not app._on_line(p_staff) then
    raise exception 'No such note.' using errcode = 'P0002';
  end if;
  if not app._note_ok(p_staff, p_business) then raise exception 'You do not work that business.' using errcode = '42501'; end if;
  perform app._act(p_staff);
  update hub.comms_note set business = p_business where id = p_note;
end $$;

-- The Phone page: one list of threads (one per number), newest first, with each thread's matched businesses and note tags.
-- p_business filters to threads known to that business or with a note tagged with it; 'none' to threads with neither.
create function app.comms_inbox(p_staff uuid, p_business text default null, p_channel text default null, p_before timestamptz default null)
returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  with vis as (select business from app._vis(p_staff)),
  t as (
    select t.*, (select coalesce(array_agg(distinct x.b order by x.b), '{}') from (
                   select m.business as b from hub.phone_thread_match m where m.thread_id = t.id and m.business in (select business from vis)
                   union select n.business from hub.comms_note n where n.thread_id = t.id and n.business in (select business from vis)) x) as businesses
      from hub.phone_thread t where app._on_line(p_staff) and (p_before is null or t.last_at < p_before))
  select coalesce(jsonb_agg(x order by x.last_at desc), '[]') from (
    select t.id, t.e164 as number, t.last_at, t.businesses, t.marketing_opt_out_at is not null as marketing_opt_out,
           (select p.display_name from hub.person p where p.id = t.person_id) as name,
           (select jsonb_build_object('id', e.id, 'channel', e.channel, 'direction', e.direction, 'status', e.status, 'at', e.at, 'text_length', e.text_length)
              from hub.comms_event e where e.thread_id = t.id and (p_channel is null or e.channel = p_channel) order by e.at desc limit 1) as last,
           (select count(*) from hub.comms_event e where e.thread_id = t.id and e.handled_at is null and e.status in ('missed','received') and e.at > now() - interval '7 days') as waiting,
           (select count(*) from hub.comms_note n where n.thread_id = t.id and app._note_ok(p_staff, n.business)) as notes
      from t
     where (p_business is null or (p_business = 'none' and cardinality(t.businesses) = 0) or p_business = any (t.businesses))
       and (p_channel is null or exists (select 1 from hub.comms_event e where e.thread_id = t.id and e.channel = p_channel))
     order by t.last_at desc limit 100) x;
$$;

-- One thread for the Phone page: its calls and texts and the notes this person may see.
create function app.comms_thread(p_staff uuid, p_thread uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select jsonb_build_object('id', t.id, 'number', t.e164, 'marketing_opt_out', t.marketing_opt_out_at is not null,
    'name', (select p.display_name from hub.person p where p.id = t.person_id),
    'events', (select coalesce(jsonb_agg(x order by x.at desc), '[]') from (select e.id, e.channel, e.direction, e.status, e.at, e.ended_at, e.text_length, e.handled_at
                 from hub.comms_event e where e.thread_id = t.id order by e.at desc limit 100) x),
    'notes', (select coalesce(jsonb_agg(x order by x.at desc, x.id desc), '[]') from (select n.id, n.business, n.at, n.text, s.name as author, n.event_id is not null as from_call
                 from hub.comms_note n join hub.staff s on s.id = n.staff_id where n.thread_id = t.id and app._note_ok(p_staff, n.business) order by n.at desc, n.id desc limit 100) x))
    from hub.phone_thread t where t.id = p_thread and app._on_line(p_staff);
$$;

-- Threads waiting (missed calls and texts not handled in 7 days), in total and per business the thread is known to.
create function app.comms_counts(p_staff uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  with w as (select distinct e.thread_id from hub.comms_event e where app._on_line(p_staff) and e.handled_at is null and e.status in ('missed','received') and e.at > now() - interval '7 days')
  select jsonb_build_object('all', (select count(*) from w)) || coalesce((select jsonb_object_agg(m.business, m.n) from (
           select m.business, count(*) as n from hub.phone_thread_match m join w on w.thread_id = m.thread_id
            where m.business in (select business from app._vis(p_staff)) group by m.business) m), '{}');
$$;

-- Per-business scripts: the owner or an admin of that business edits them; everyone on the line reads the ones they work.
create function app.business_script_save(p_staff uuid, p_business text, p_scripts jsonb) returns void language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if not exists (select 1 from app._vis(p_staff) v where v.business = p_business and v.is_admin) then
    raise exception 'Only the owner or an admin of that business can change its scripts.' using errcode = '42501';
  end if;
  perform app._act(p_staff);
  insert into hub.business_script (business, scripts, updated_by) values (p_business, p_scripts, p_staff)
  on conflict (business) do update set scripts = excluded.scripts, updated_by = excluded.updated_by, updated_at = now();
end $$;

create function app.comms_scripts(p_staff uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_object_agg(s.business, s.scripts), '{}') from hub.business_script s where s.business in (select business from app._vis(p_staff));
$$;

-- Owner: the shared line.
create function app.comms_line_save(p_actor uuid, p_id text, p_e164 text, p_label text) returns void language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  perform app._require_owner(p_actor); perform app._act(p_actor);
  insert into hub.comms_line (id, e164, label) values (p_id, p_e164, p_label) on conflict (id) do update set e164 = excluded.e164, label = excluded.label;
end $$;

create function app.comms_lines(p_staff uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'e164', l.e164, 'label', l.label) order by l.id), '[]') from hub.comms_line l where app._on_line(p_staff);
$$;

-- calls and texts are a log of the provider's events, and the match copy is refreshed on every call: no row trigger
insert into app.audit_exempt values ('comms_event', 'a log of the phone provider''s calls and texts'), ('phone_thread_match', 'copy refreshed on every call');

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'app' and p.prosecdef and (p.proname like 'comms\_%' or p.proname in ('call_popup', 'business_script_save', '_on_line', '_note_ok')) loop
    execute format('alter function %s set jit = off', f.sig);
  end loop;
end $$;

select app._lock_tables();
select app.attach_audit();
select app._grant_server();
