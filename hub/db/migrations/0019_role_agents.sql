-- 0019 (REQ-067; from CarmaCars 5995, REQ-781): role agents for the shared Almash line and the hub. Claude Code on the
-- office PC, on the owner's Claude subscription: no API key, no pay per use. The site's own model answers first; an agent
-- takes what it could not. The agent reads the thread through the hub's own line functions as its own staff account, so it
-- sees what that account sees and nothing else, writes a note and a draft reply on the thread, files a caller under a
-- business (leads agent only), and hands back to a person for anything that sends a text, moves money or changes a setting.
--   1. agent_role: one row per role (line, leads, admin): which staff account is the agent, its key (sha256 only), on or off.
--   2. agent_pack / agent_pass: the training gate. The runner builds a handbook per business on the office PC from the brand
--      repos (academy lessons and quiz, master spec, owner docs; never stored here) and registers what each role must pass.
--      An agent switches on only when every registered section of every business passed with the current content hash.
--      A business with no academy registers "handbook only" (quiz false): the handbook is loaded, nothing to pass.
--   3. agent_item: the queue and the log. Sources: the shared line (a missed call or text nobody handled for 10 minutes),
--      the hub ("Ask an agent"), or an undo is not offered: a note on a thread cannot hurt, a tag is removed by a person.
--   4. app.agent_op: the runner's steps behind the agent's own key. Pages: overview, ask, set_role, key_make, cancel, retry.
-- Admin (the owner or a business admin) only. No renter or customer reads any of it. Test: db/tests/21_role_agents.sql.

create sequence hub.agent_number_seq start 1001;

create table hub.agent_role (
  role         text primary key check (role in ('line', 'leads', 'admin')),
  label        text not null,
  staff_id     uuid unique references hub.staff on delete set null,
  key_hash     text check (key_hash ~ '^[0-9a-f]{64}$'),
  enabled      boolean not null default false,
  note         text check (length(note) <= 2000),
  max_per_hour integer not null default 12 check (max_per_hour between 1 and 120),
  updated_at   timestamptz not null default now(),
  updated_by   uuid references hub.staff
);
insert into hub.agent_role (role, label) values
  ('line', 'Shared line: answers for a known caller'), ('leads', 'Shared line: new callers and leads'), ('admin', 'General hub tasks');
create index on hub.agent_role (updated_by);

create table hub.agent_pack (
  role     text not null references hub.agent_role,
  business text not null references hub.business,
  section  text not null check (section ~ '^[a-z0-9-]{1,60}$'),
  hash     text not null check (hash ~ '^[0-9a-f]{16,64}$'),
  quiz     boolean not null default true,
  title    text not null check (length(title) <= 200),
  updated_at timestamptz not null default now(),
  primary key (role, business, section)
);
create index on hub.agent_pack (business);
create table hub.agent_pass (
  role      text not null references hub.agent_role,
  business  text not null references hub.business,
  section   text not null,
  hash      text not null,
  score_bps integer not null check (score_bps between 0 and 10000),
  passed_at timestamptz not null default now(),
  primary key (role, business, section)
);
create index on hub.agent_pass (business);

create table hub.agent_item (
  id          uuid primary key default gen_random_uuid(),
  number      text not null unique default ('HA-' || nextval('hub.agent_number_seq')),
  role        text not null references hub.agent_role,
  source      text not null check (source in ('line', 'staff')),
  source_ref  text,
  title       text not null check (length(title) between 1 and 200),
  detail      text check (length(detail) <= 4000),
  priority    integer not null default 3 check (priority between 1 and 5),
  status      text not null default 'queued' check (status in ('queued', 'running', 'done', 'handed_back', 'failed', 'cancelled')),
  attempts    integer not null default 0,
  asked_by    uuid references hub.staff,
  claimed_by  uuid references hub.staff,
  claimed_at  timestamptz,
  finished_at timestamptz,
  outcome     text check (length(outcome) <= 4000),
  business    text references hub.business,
  thread_id   uuid references hub.phone_thread on delete set null,
  created_at  timestamptz not null default now()
);
create unique index agent_item_one_open on hub.agent_item (role, source, source_ref) where source_ref is not null and status in ('queued', 'running');
create index agent_item_next on hub.agent_item (role, priority, created_at) where status = 'queued';
create index on hub.agent_item (created_at desc);
create index on hub.agent_item (asked_by);
create index on hub.agent_item (claimed_by);
create index on hub.agent_item (thread_id);
create index on hub.agent_item (business);

-- ================================================================ training gate
-- {required, passed, missing: [business slugs with no registered pack]}
create function app._agent_ready(p_role text) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select jsonb_build_object(
    'required', (select count(*) from hub.agent_pack k where k.role = p_role and k.quiz),
    'passed', (select count(*) from hub.agent_pack k join hub.agent_pass s on s.role = k.role and s.business = k.business and s.section = k.section and s.hash = k.hash where k.role = p_role and k.quiz),
    'businesses', (select count(distinct k.business) from hub.agent_pack k where k.role = p_role),
    'missing', (select coalesce(jsonb_agg(b.slug order by b.slug), '[]'::jsonb) from hub.business b
                 where b.status <> 'paused' and b.slug not in ('carmacars', 'piggybank')
                   and not exists (select 1 from hub.agent_pack k where k.role = p_role and k.business = b.slug))) $$;

create function app._agent_trained(p_role text) returns boolean language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select (r ->> 'required')::int = (r ->> 'passed')::int and jsonb_array_length(r -> 'missing') = 0 and (r ->> 'businesses')::int > 0 from (select app._agent_ready(p_role) r) x $$;

-- ================================================================ queue
create function app._agent_enqueue(p_role text, p_source text, p_ref text, p_title text, p_detail text, p_by uuid, p_priority integer, p_thread uuid default null)
returns uuid language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r hub.agent_role; v_id uuid;
begin
  select * into r from hub.agent_role where role = p_role;
  if r.role is null or not r.enabled or r.staff_id is null then return null; end if;
  insert into hub.agent_item (role, source, source_ref, title, detail, priority, asked_by, thread_id)
  values (p_role, p_source, nullif(p_ref, ''), left(btrim(p_title), 200), left(p_detail, 4000), p_priority, p_by, p_thread)
  on conflict (role, source, source_ref) where source_ref is not null and status in ('queued', 'running') do nothing
  returning id into v_id;
  return v_id;
end $$;

-- The shared line: a thread with a missed call or a text in that nobody handled for 10 minutes (and not older than 7 days),
-- no agent item for it in the last day. Known to a business: the line agent; unknown: the leads agent.
create function app._agent_scan() returns integer language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare t record; n integer := 0; v_role text;
begin
  for t in select distinct on (e.thread_id) e.thread_id, e.channel, e.at, p.e164
             from hub.comms_event e join hub.phone_thread p on p.id = e.thread_id
            where e.direction = 'in' and e.status in ('missed', 'received') and e.handled_at is null
              and e.at < now() - interval '10 minutes' and e.at > now() - interval '7 days'
              and not exists (select 1 from hub.agent_item i where i.thread_id = e.thread_id and i.source = 'line' and i.created_at > now() - interval '1 day')
            order by e.thread_id, e.at desc limit 20 loop
    v_role := case when exists (select 1 from hub.phone_thread_match m where m.thread_id = t.thread_id) then 'line' else 'leads' end;
    if app._agent_enqueue(v_role, 'line', t.thread_id::text,
         case t.channel when 'call' then 'Missed call on the shared line' else 'Text on the shared line, no answer yet' end,
         format('Thread %s. Read it with the thread step, then follow your role brief.', t.thread_id), null, 3, t.thread_id) is not null then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- ================================================================ the runner (the agent's own key)
create function app.agent_op(p_key text, p_op text, p_args jsonb) returns jsonb language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  a jsonb := case when jsonb_typeof(p_args) = 'object' then p_args else '{}'::jsonb end;
  r hub.agent_role; e hub.agent_item; x jsonb; v_n integer; v_out text; v_biz text; v_note text;
begin
  if p_op not in ('alive', 'pack', 'pass', 'next', 'thread', 'finish') then return jsonb_build_object('ok', false, 'status', 400, 'error', 'Unknown step'); end if;
  if coalesce(length(p_key), 0) < 32 then return jsonb_build_object('ok', false, 'status', 401, 'error', 'No key'); end if;
  if not app.rate_check('agent:' || left(encode(digest(p_key, 'sha256'), 'hex'), 16), 600, interval '1 minute') then return jsonb_build_object('ok', false, 'status', 429, 'error', 'Too many calls'); end if;
  select * into r from hub.agent_role where key_hash = encode(digest(p_key, 'sha256'), 'hex');
  if r.role is null or r.staff_id is null then return jsonb_build_object('ok', false, 'status', 401, 'error', 'Unknown key'); end if;

  if p_op = 'alive' then
    return jsonb_build_object('ok', true, 'role', r.role, 'label', r.label, 'note', r.note, 'enabled', r.enabled, 'ready', app._agent_ready(r.role),
      'businesses', (select coalesce(jsonb_agg(b.slug order by b.slug), '[]'::jsonb) from hub.business b where b.status <> 'paused' and b.slug not in ('carmacars', 'piggybank')));
  end if;

  -- the runner lists what this role must learn: [{business, section, hash, quiz, title}]. A changed hash voids the earlier pass.
  if p_op = 'pack' then
    if jsonb_typeof(a -> 'sections') <> 'array' or jsonb_array_length(a -> 'sections') > 400 then return jsonb_build_object('ok', false, 'status', 400, 'error', 'sections must be a list of at most 400'); end if;
    delete from hub.agent_pack k where k.role = r.role and k.business = any (select distinct s ->> 'business' from jsonb_array_elements(a -> 'sections') s);
    insert into hub.agent_pack (role, business, section, hash, quiz, title)
    select r.role, s ->> 'business', s ->> 'section', s ->> 'hash', coalesce((s ->> 'quiz')::boolean, true), left(coalesce(s ->> 'title', s ->> 'section'), 200)
      from jsonb_array_elements(a -> 'sections') s
     where s ->> 'business' in (select slug from hub.business where slug not in ('carmacars', 'piggybank'));
    get diagnostics v_n = row_count;
    delete from hub.agent_pass s where s.role = r.role and not exists (select 1 from hub.agent_pack k where k.role = s.role and k.business = s.business and k.section = s.section and k.hash = s.hash);
    return jsonb_build_object('ok', true, 'registered', v_n, 'ready', app._agent_ready(r.role));
  end if;
  -- the runner graded the quiz on the office PC (the answers stay in the brand repo); it reports the score
  if p_op = 'pass' then
    if not exists (select 1 from hub.agent_pack k where k.role = r.role and k.business = a ->> 'business' and k.section = a ->> 'section' and k.hash = a ->> 'hash') then
      return jsonb_build_object('ok', false, 'status', 404, 'error', 'That section is not on this role''s list, or its content changed: register the pack again.');
    end if;
    if coalesce((a ->> 'score_bps')::int, 0) < coalesce((select (value #>> '{}')::int from hub.setting where key = 'agents.pass_bps'), 8000) then
      return jsonb_build_object('ok', true, 'passed', false, 'ready', app._agent_ready(r.role));
    end if;
    insert into hub.agent_pass (role, business, section, hash, score_bps) values (r.role, a ->> 'business', a ->> 'section', a ->> 'hash', (a ->> 'score_bps')::int)
    on conflict (role, business, section) do update set hash = excluded.hash, score_bps = excluded.score_bps, passed_at = now();
    return jsonb_build_object('ok', true, 'passed', true, 'ready', app._agent_ready(r.role));
  end if;

  if not r.enabled then return jsonb_build_object('ok', false, 'status', 403, 'error', 'This agent is switched off (hub Agents page).'); end if;

  if p_op = 'next' then
    if not app._agent_trained(r.role) then return jsonb_build_object('ok', true, 'item', null, 'why', 'training out of date: run --academy'); end if;
    perform app._agent_scan();
    update hub.agent_item set status = case when attempts >= 3 then 'failed' else 'queued' end,
           outcome = case when attempts >= 3 then 'The agent stopped three times before it finished.' else outcome end,
           finished_at = case when attempts >= 3 then now() end
     where role = r.role and status = 'running' and claimed_at < now() - interval '30 minutes';
    select count(*) into v_n from hub.agent_item where role = r.role and claimed_at > now() - interval '1 hour';
    if v_n >= r.max_per_hour then return jsonb_build_object('ok', true, 'item', null, 'why', 'hourly cap reached'); end if;
    select * into e from hub.agent_item where role = r.role and status = 'queued' order by priority, created_at limit 1 for update skip locked;
    if e.id is null then return jsonb_build_object('ok', true, 'item', null); end if;
    update hub.agent_item set status = 'running', claimed_by = r.staff_id, claimed_at = now(), attempts = attempts + 1 where id = e.id returning * into e;
    return jsonb_build_object('ok', true, 'role', r.role, 'label', r.label, 'note', r.note,
      'item', jsonb_build_object('id', e.id, 'number', e.number, 'source', e.source, 'title', e.title, 'detail', e.detail, 'thread_id', e.thread_id, 'attempt', e.attempts));
  end if;

  -- thread: what the agent's own staff account may read of one caller (the hub's own line function, so the rules are the same)
  if p_op = 'thread' then
    select * into e from hub.agent_item where id = case when a ->> 'id' ~* '^[0-9a-f-]{36}$' then (a ->> 'id')::uuid end and role = r.role and status = 'running';
    if e.id is null or e.thread_id is null then return jsonb_build_object('ok', false, 'status', 404, 'error', 'That item has no thread, or is not running for this agent.'); end if;
    x := app.comms_thread(r.staff_id, e.thread_id);
    if x is null then return jsonb_build_object('ok', false, 'status', 403, 'error', 'This agent''s staff account cannot read the line: give it a role in a business.'); end if;
    return jsonb_build_object('ok', true, 'thread', x);
  end if;

  -- finish: done, hand_back (a person must), or failed. note = what to write on the thread; business = file the caller (leads only)
  select * into e from hub.agent_item where id = case when a ->> 'id' ~* '^[0-9a-f-]{36}$' then (a ->> 'id')::uuid end for update;
  if e.id is null or e.role <> r.role or e.claimed_by is distinct from r.staff_id or e.status <> 'running' then
    return jsonb_build_object('ok', false, 'status', 404, 'error', 'That item is not running for this agent.');
  end if;
  if a ->> 'result' not in ('done', 'hand_back', 'failed') then return jsonb_build_object('ok', false, 'status', 400, 'error', 'result must be done, hand_back or failed'); end if;
  v_out := left(coalesce(nullif(btrim(a ->> 'summary'), ''), 'No summary given.'), 4000);
  v_note := nullif(btrim(coalesce(a ->> 'note', '')), '');
  if e.thread_id is not null and (v_note is not null or a ->> 'result' <> 'done') then
    insert into hub.comms_note (thread_id, staff_id, text)
    values (e.thread_id, r.staff_id, left(case a ->> 'result' when 'done' then '[Agent ' || e.number || '] ' when 'hand_back' then '[Agent ' || e.number || ', needs a person] ' else '[Agent ' || e.number || ', could not finish] ' end || coalesce(v_note, v_out), 4000));
  end if;
  v_biz := nullif(btrim(coalesce(a ->> 'business', '')), '');
  if r.role = 'leads' and e.thread_id is not null and v_biz is not null and a ->> 'result' = 'done' and app._line_biz(v_biz)
     and v_biz not in ('carmacars', 'piggybank') and not exists (select 1 from hub.phone_thread_match m where m.thread_id = e.thread_id) then
    insert into hub.phone_thread_match (thread_id, business, customer_id, source, assigned_by) values (e.thread_id, v_biz, null, 'staff', r.staff_id) on conflict (thread_id, business) do nothing;
  else v_biz := null; end if;
  update hub.agent_item set status = case a ->> 'result' when 'done' then 'done' when 'hand_back' then 'handed_back' else 'failed' end,
         finished_at = now(), outcome = v_out, business = v_biz where id = e.id;
  if e.source = 'staff' and e.asked_by is not null then
    perform app._audit_write('agent_answer', null, 'agent_item', e.id::text, jsonb_build_object('to', e.asked_by, 'result', a ->> 'result'));
  end if;
  return jsonb_build_object('ok', true, 'number', e.number, 'status', a ->> 'result');
end $$;

-- ================================================================ the pages
create function app.agent_overview(p_staff uuid) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_admin boolean := app._is_admin(p_staff);
begin
  if not v_admin and not app._is_team(p_staff) then raise exception 'No access.' using errcode = '42501'; end if;
  return jsonb_build_object('admin', v_admin,
    'staff', case when v_admin then (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name) order by s.name), '[]'::jsonb) from hub.staff s where s.status = 'active') else '[]'::jsonb end,
    'roles', (select coalesce(jsonb_agg(jsonb_build_object('role', r.role, 'label', r.label, 'enabled', r.enabled and r.staff_id is not null, 'staff_id', r.staff_id,
        'agent', (select s.name from hub.staff s where s.id = r.staff_id), 'has_key', r.key_hash is not null,
        'note', case when v_admin then r.note end, 'max_per_hour', r.max_per_hour, 'ready', app._agent_ready(r.role),
        'handbook_only', (select coalesce(jsonb_agg(distinct k.business), '[]'::jsonb) from hub.agent_pack k where k.role = r.role and not k.quiz),
        'queued', (select count(*) from hub.agent_item i where i.role = r.role and i.status = 'queued'),
        'done_7d', (select count(*) from hub.agent_item i where i.role = r.role and i.status = 'done' and i.finished_at > now() - interval '7 days'),
        'handed_back_7d', (select count(*) from hub.agent_item i where i.role = r.role and i.status = 'handed_back' and i.finished_at > now() - interval '7 days'),
        'failed_7d', (select count(*) from hub.agent_item i where i.role = r.role and i.status = 'failed' and i.finished_at > now() - interval '7 days')) order by r.label), '[]'::jsonb) from hub.agent_role r),
    'items', (select coalesce(jsonb_agg(q.x order by q.x ->> 'created_at' desc), '[]'::jsonb) from (
        select jsonb_build_object('id', i.id, 'number', i.number, 'role', i.role, 'source', i.source, 'title', i.title, 'status', i.status, 'outcome', i.outcome,
            'business', i.business, 'thread_id', i.thread_id, 'created_at', i.created_at, 'finished_at', i.finished_at,
            'asked_by', (select s.name from hub.staff s where s.id = i.asked_by)) as x
          from hub.agent_item i where v_admin or i.asked_by = p_staff order by i.created_at desc limit 80) q));
end $$;

create function app.agent_ask(p_staff uuid, p_role text, p_title text, p_detail text) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r hub.agent_role; v_id uuid;
begin
  if not app._is_team(p_staff) then raise exception 'No access.' using errcode = '42501'; end if;
  select * into r from hub.agent_role where role = p_role;
  if r.role is null then raise exception 'Unknown agent' using errcode = '22023'; end if;
  if not r.enabled or r.staff_id is null then raise exception 'The % agent is switched off', r.label using errcode = '22023'; end if;
  if length(btrim(coalesce(p_title, ''))) < 3 then raise exception 'Say what the agent should do' using errcode = '22023'; end if;
  if (select count(*) from hub.agent_item where asked_by = p_staff and status in ('queued', 'running')) >= 10 then raise exception 'You already have 10 requests waiting' using errcode = '22023'; end if;
  v_id := app._agent_enqueue(p_role, 'staff', null, p_title, p_detail, p_staff, 2);
  perform app._audit_write('agent_ask', null, 'agent_item', v_id::text, '{}');
  return jsonb_build_object('id', v_id, 'number', (select number from hub.agent_item where id = v_id));
end $$;

create function app.agent_set_role(p_staff uuid, p_role text, p_agent uuid, p_enabled boolean, p_note text, p_max integer) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if not app._is_admin(p_staff) then raise exception 'Only an Admin may set up agents.' using errcode = '42501'; end if;
  if p_agent is not null and not exists (select 1 from hub.staff s where s.id = p_agent and s.status = 'active') then raise exception 'The agent''s staff account must be active' using errcode = '22023'; end if;
  if p_agent is not null and exists (select 1 from hub.agent_role where staff_id = p_agent and role <> p_role) then raise exception 'That account is already the agent of another role' using errcode = '22023'; end if;
  if p_enabled and p_agent is null then raise exception 'Choose the agent''s staff account before you switch it on' using errcode = '22023'; end if;
  if p_enabled and not app._agent_trained(p_role) then
    raise exception 'This agent has not passed the training for every business yet: run the runner with --academy on the office PC first' using errcode = '22023';
  end if;
  update hub.agent_role set staff_id = p_agent, enabled = coalesce(p_enabled, false), note = nullif(btrim(p_note), ''), max_per_hour = least(greatest(coalesce(p_max, 12), 1), 120),
         key_hash = case when p_agent is distinct from staff_id then null else key_hash end, updated_at = now(), updated_by = p_staff where role = p_role;
  if not found then raise exception 'Unknown agent' using errcode = 'P0002'; end if;
  return jsonb_build_object('ok', true);
end $$;

-- A new key, shown once (the Admin pastes it into agent.env on the office PC). Only its hash is kept.
create function app.agent_key_make(p_staff uuid, p_role text) returns text language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_key text := 'hag_' || encode(gen_random_bytes(32), 'hex');
begin
  if not app._is_admin(p_staff) then raise exception 'Only an Admin may make a key.' using errcode = '42501'; end if;
  if (select staff_id from hub.agent_role where role = p_role) is null then raise exception 'Choose the agent''s staff account first' using errcode = '22023'; end if;
  update hub.agent_role set key_hash = encode(digest(v_key, 'sha256'), 'hex'), updated_at = now(), updated_by = p_staff where role = p_role;
  perform app._audit_write('agent_key_make', null, 'agent_role', p_role, '{}');
  return v_key;
end $$;

create function app.agent_cancel(p_staff uuid, p_id uuid, p_retry boolean default false) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare e hub.agent_item; v_admin boolean := app._is_admin(p_staff);
begin
  select * into e from hub.agent_item where id = p_id;
  if e.id is null or not (v_admin or e.asked_by = p_staff) then raise exception 'Unknown item' using errcode = 'P0002'; end if;
  if p_retry then
    if not v_admin then raise exception 'Only an Admin may retry' using errcode = '42501'; end if;
    if e.status not in ('failed', 'cancelled', 'handed_back') then raise exception 'Only a failed, cancelled or handed-back item can be retried' using errcode = '22023'; end if;
    update hub.agent_item set status = 'queued', attempts = 0, claimed_by = null, claimed_at = null, finished_at = null where id = e.id;
  else
    if e.status not in ('queued', 'running') then raise exception 'It already finished' using errcode = '22023'; end if;
    update hub.agent_item set status = 'cancelled', finished_at = now(), outcome = 'Cancelled by a person.' where id = e.id;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ================================================================ rights
do $$ begin
  perform app._lock_tables();
end $$;
select app.attach_audit();
select app._grant_server();
