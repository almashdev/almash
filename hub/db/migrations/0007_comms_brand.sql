-- 0007 one shared phone number for every Almash business (owner's decision, November 12, 2026). Calls and texts all
-- arrive on the same line, so the brand is a first-class field on every call, text and note: the hub guesses it
-- (the menu digit the caller pressed, the only business the caller is a customer of, or the brand of their last
-- contact), staff confirm or change it, and every list and the incoming-call pop-up split by brand. No message bodies
-- are stored (7.2): a text keeps its length only; call recordings and bodies stay with the phone provider.

create table hub.comms_line (
  id          text primary key check (id ~ '^[a-z0-9-]{3,40}$'),
  e164        text not null unique check (e164 ~ '^\+[1-9][0-9]{6,14}$'),
  label       text not null,
  created_at  timestamptz not null default now()
);
-- The brands answering on a line, with the menu digit that picks each (null: no menu entry).
create table hub.comms_line_brand (
  line_id     text not null references hub.comms_line,
  business    text not null references hub.business,
  menu_digit  smallint check (menu_digit between 0 and 9),
  primary key (line_id, business),
  unique (line_id, menu_digit)
);
create index on hub.comms_line_brand (business);

-- What staff say for each brand: the greeting, then short lines (offers, checks, what to ask). Shown in the pop-up.
create table hub.brand_script (
  business    text primary key references hub.business,
  greeting    text not null check (length(greeting) between 1 and 300),
  lines       jsonb not null default '[]' check (jsonb_typeof(lines) = 'array' and jsonb_array_length(lines) <= 20),
  updated_by  uuid references hub.staff,
  updated_at  timestamptz not null default now()
);
create index on hub.brand_script (updated_by);

create table hub.comms_event (
  id            uuid primary key default gen_random_uuid(),
  line_id       text not null references hub.comms_line,
  ext_id        text not null unique check (length(ext_id) between 1 and 128),    -- the provider's call or message id
  channel       text not null check (channel in ('call','text','voicemail')),
  direction     text not null check (direction in ('in','out')),
  other_e164    text not null check (other_e164 ~ '^\+[1-9][0-9]{6,14}$'),         -- the caller or the person texted
  at            timestamptz not null,
  ended_at      timestamptz,
  status        text not null check (status in ('ringing','answered','missed','voicemail','ended','sent','received','failed')),
  duration_s    int check (duration_s >= 0),
  text_length   int check (text_length >= 0),
  menu_digit    smallint check (menu_digit between 0 and 9),
  brand         text references hub.business,                                   -- null until known
  brand_source  text check (brand_source in ('menu','only_customer','last_contact','staff','outbound')),
  person_id     uuid references hub.person,
  answered_by   uuid references hub.staff,
  handled_at    timestamptz, handled_by uuid references hub.staff,
  created_at    timestamptz not null default now()
);
create index on hub.comms_event (other_e164, at desc);
create index on hub.comms_event (brand, at desc);
create index on hub.comms_event (line_id, at desc);
create index on hub.comms_event (at desc) where status = 'ringing';
create index on hub.comms_event (at desc) where brand is null;
create index on hub.comms_event (person_id);
create index on hub.comms_event (answered_by);
create index on hub.comms_event (handled_by);

create table hub.comms_note (
  id          bigserial primary key,
  event_id    uuid references hub.comms_event on delete set null,
  other_e164  text not null check (other_e164 ~ '^\+[1-9][0-9]{6,14}$'),
  business    text not null references hub.business,                          -- every note belongs to one brand
  staff_id    uuid not null references hub.staff,
  at          timestamptz not null default now(),
  text        text not null check (length(text) between 1 and 2000)
);
create index on hub.comms_note (other_e164, at desc);
create index on hub.comms_note (business, at desc);
create index on hub.comms_note (event_id);
create index on hub.comms_note (staff_id);

-- The staff who work a line: anyone with a membership in a brand on it (the owner always).
create function app._line_vis(p_staff uuid) returns table (line_id text, business text, role text, is_admin boolean)
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select lb.line_id, v.business, v.role, v.is_admin from app._vis(p_staff) v join hub.comms_line_brand lb on lb.business = v.business;
$$;

-- The brand of an event: the menu digit, else the only business the caller is a customer of, else their last contact's
-- brand in the last 90 days; else null and staff pick it.
create function app._brand_guess(p_line text, p_e164 text, p_digit smallint, p_person uuid) returns table (brand text, source text)
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select g.brand, g.source from (
    select lb.business, 'menu'::text, 1 from hub.comms_line_brand lb where lb.line_id = p_line and p_digit is not null and lb.menu_digit = p_digit
    union all
    select min(l.business), 'only_customer', 2 from hub.person_link l join hub.comms_line_brand lb on lb.business = l.business and lb.line_id = p_line
     where l.person_id = p_person having count(distinct l.business) = 1
    union all
    select x.brand, 'last_contact', 3 from (select e.brand from hub.comms_event e where e.other_e164 = p_e164 and e.brand is not null and e.at > now() - interval '90 days'
                                            order by e.at desc limit 1) x
  ) g(brand, source, rank) order by rank limit 1;
$$;

-- From the phone gateway (signed internal call): a call or text started or changed. Idempotent by ext_id.
create function app.comms_record(p_line_e164 text, p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  v_line text; v_e164 text := p ->> 'other_e164'; v_person uuid; v_brand text; v_source text; v_digit smallint := (p ->> 'menu_digit')::smallint; e hub.comms_event;
begin
  if jsonb_typeof(p) <> 'object' then raise exception 'event must be a JSON object' using errcode = '22023'; end if;
  select id into v_line from hub.comms_line where e164 = p_line_e164;
  if v_line is null then raise exception 'Unknown line.' using errcode = 'P0002'; end if;
  select k.person_id into v_person from hub.person_key k where k.kind = 'phone' and k.value_norm = v_e164;
  select * into e from hub.comms_event where ext_id = p ->> 'ext_id' for update;
  if found then
    update hub.comms_event set status = coalesce(p ->> 'status', status), ended_at = coalesce((p ->> 'ended_at')::timestamptz, ended_at),
           duration_s = coalesce((p ->> 'duration_s')::int, duration_s), menu_digit = coalesce(v_digit, menu_digit),
           answered_by = coalesce(app._staff_ref(p ->> 'answered_by'), answered_by)
     where id = e.id;
    if e.brand is null or e.brand_source in ('only_customer','last_contact') then
      select g.brand, g.source into v_brand, v_source from app._brand_guess(v_line, v_e164, coalesce(v_digit, e.menu_digit), v_person) g;
      if v_source = 'menu' then update hub.comms_event set brand = v_brand, brand_source = 'menu' where id = e.id; end if;
    end if;
    return jsonb_build_object('id', e.id, 'new', false);
  end if;
  if p ->> 'direction' = 'out' and p ? 'brand' then v_brand := p ->> 'brand'; v_source := 'outbound';
  else select g.brand, g.source into v_brand, v_source from app._brand_guess(v_line, v_e164, v_digit, v_person) g;
  end if;
  insert into hub.comms_event (line_id, ext_id, channel, direction, other_e164, at, ended_at, status, duration_s, text_length, menu_digit, brand, brand_source, person_id, answered_by)
  values (v_line, p ->> 'ext_id', p ->> 'channel', p ->> 'direction', v_e164, coalesce((p ->> 'at')::timestamptz, now()), (p ->> 'ended_at')::timestamptz,
          p ->> 'status', (p ->> 'duration_s')::int, (p ->> 'text_length')::int, v_digit, v_brand, v_source, v_person, app._staff_ref(p ->> 'answered_by'))
  returning * into e;
  return jsonb_build_object('id', e.id, 'new', true, 'brand', e.brand);
end $$;

-- Calls ringing now (the pop-up polls this every few seconds): those on a line the person works.
create function app.comms_ringing(p_staff uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'other_e164', e.other_e164, 'at', e.at, 'brand', e.brand) order by e.at desc), '[]')
    from hub.comms_event e
   where e.status = 'ringing' and e.channel = 'call' and e.at > now() - interval '3 minutes'
     and e.line_id in (select line_id from app._line_vis(p_staff))
     and (e.brand is null or e.brand in (select business from app._line_vis(p_staff)));
$$;

-- The incoming-call pop-up: who is calling (the directory, only the brands this person works), the brand guess and the
-- brands to choose from, each brand's script, the caller's recent calls and texts and notes split by brand.
create function app.call_popup(p_staff uuid, p_event uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  with ev as (select e.* from hub.comms_event e where e.id = p_event and e.line_id in (select line_id from app._line_vis(p_staff))
                and (e.brand is null or e.brand in (select business from app._line_vis(p_staff)))),
  lv as (select distinct l.business, l.role, l.is_admin from app._line_vis(p_staff) l join ev on ev.line_id = l.line_id),
  pp as (select p.* from hub.person p join ev on ev.person_id = p.id)
  select jsonb_build_object(
    'event', (select jsonb_build_object('id', id, 'channel', channel, 'direction', direction, 'other_e164', other_e164, 'at', at, 'status', status,
                                        'brand', brand, 'brand_source', brand_source, 'menu_digit', menu_digit) from ev),
    'person', (select jsonb_build_object('id', pp.id, 'name', pp.display_name,
                 'links', (select coalesce(jsonb_agg(jsonb_build_object('business', l.business, 'customer_id', l.customer_id, 'kind', l.kind) order by l.business), '[]')
                             from hub.person_link l where l.person_id = pp.id and l.business in (select business from lv))) from pp),
    'brands', (select coalesce(jsonb_agg(jsonb_build_object('business', b.slug, 'name', b.name, 'public_url', b.public_url, 'menu_digit', lb.menu_digit,
                 'greeting', s.greeting, 'lines', coalesce(s.lines, '[]')) order by lb.menu_digit nulls last, b.sort), '[]')
                 from lv join hub.business b on b.slug = lv.business join ev on true
                 join hub.comms_line_brand lb on lb.line_id = ev.line_id and lb.business = b.slug
                 left join hub.brand_script s on s.business = b.slug),
    'history', (select coalesce(jsonb_agg(x order by x.at desc), '[]') from (
                  select e.id, e.channel, e.direction, e.status, e.at, e.duration_s, e.brand from hub.comms_event e, ev
                   where e.other_e164 = ev.other_e164 and e.id <> ev.id and (e.brand is null or e.brand in (select business from lv))
                   order by e.at desc limit 10) x),
    'notes', (select coalesce(jsonb_agg(x order by x.at desc), '[]') from (
                select n.id, n.business, n.at, n.text, s.name as by from hub.comms_note n join hub.staff s on s.id = n.staff_id, ev
                 where n.other_e164 = ev.other_e164 and n.business in (select business from lv) order by n.at desc limit 20) x))
  where exists (select 1 from ev);
$$;

-- Staff set or change the brand of a call or text (any brand of that line they work).
create function app.comms_set_brand(p_staff uuid, p_event uuid, p_business text) returns void language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if not exists (select 1 from hub.comms_event e join app._line_vis(p_staff) l on l.line_id = e.line_id and l.business = p_business where e.id = p_event) then
    raise exception 'You do not work that brand on this line.' using errcode = '42501';
  end if;
  perform app._act(p_staff);
  update hub.comms_event set brand = p_business, brand_source = 'staff' where id = p_event;
end $$;

-- A note on a call or text, or on a caller (no event), always for one brand.
create function app.comms_note_add(p_staff uuid, p_event uuid, p_other_e164 text, p_business text, p_text text) returns bigint language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_e164 text := p_other_e164; v bigint;
begin
  if p_event is not null then
    select e.other_e164 into v_e164 from hub.comms_event e where e.id = p_event and e.line_id in (select line_id from app._line_vis(p_staff));
    if v_e164 is null then raise exception 'No such call.' using errcode = 'P0002'; end if;
  end if;
  if p_business not in (select business from app._line_vis(p_staff)) then raise exception 'You do not work that brand.' using errcode = '42501'; end if;
  perform app._act(p_staff);
  insert into hub.comms_note (event_id, other_e164, business, staff_id, text) values (p_event, v_e164, p_business, p_staff, trim(p_text)) returning id into v;
  update hub.comms_event set handled_at = coalesce(handled_at, now()), handled_by = coalesce(handled_by, p_staff) where id = p_event;
  return v;
end $$;

-- The phone inbox: calls, texts and voicemails, split by brand (p_brand 'none' lists those still without one).
create function app.comms_inbox(p_staff uuid, p_brand text default null, p_channel text default null, p_before timestamptz default null)
returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_agg(x order by x.at desc), '[]') from (
    select e.id, e.channel, e.direction, e.status, e.at, e.duration_s, e.text_length, e.other_e164, e.brand, b.name as brand_name, e.brand_source,
           p.display_name as caller_name, e.handled_at is not null as handled,
           (select count(*) from hub.comms_note n where n.event_id = e.id) as notes
      from hub.comms_event e left join hub.business b on b.slug = e.brand left join hub.person p on p.id = e.person_id
     where e.line_id in (select line_id from app._line_vis(p_staff))
       and (e.brand is null or e.brand in (select business from app._line_vis(p_staff)))
       and (p_brand is null or (p_brand = 'none' and e.brand is null) or e.brand = p_brand)
       and (p_channel is null or e.channel = p_channel) and (p_before is null or e.at < p_before)
     order by e.at desc limit 100) x;
$$;

-- Counts per brand for the inbox tabs (the last 7 days; unhandled missed calls and voicemails).
create function app.comms_counts(p_staff uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_object_agg(coalesce(brand, 'none'), n), '{}') from (
    select e.brand, count(*) as n from hub.comms_event e
     where e.line_id in (select line_id from app._line_vis(p_staff)) and (e.brand is null or e.brand in (select business from app._line_vis(p_staff)))
       and e.at > now() - interval '7 days' and e.handled_at is null and e.status in ('missed','voicemail','received')
     group by e.brand) x;
$$;

-- Owner or an admin of the brand edits its script.
create function app.brand_script_save(p_staff uuid, p_business text, p_greeting text, p_lines jsonb) returns void language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if not exists (select 1 from app._vis(p_staff) v where v.business = p_business and v.is_admin) then
    raise exception 'Only the owner or an admin of that business can change its script.' using errcode = '42501';
  end if;
  perform app._act(p_staff);
  insert into hub.brand_script (business, greeting, lines, updated_by) values (p_business, p_greeting, coalesce(p_lines, '[]'), p_staff)
  on conflict (business) do update set greeting = excluded.greeting, lines = excluded.lines, updated_by = excluded.updated_by, updated_at = now();
end $$;

-- Owner: the shared line and which brand each menu digit picks.
create function app.comms_line_save(p_actor uuid, p_id text, p_e164 text, p_label text, p_brands jsonb) returns void language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  perform app._require_owner(p_actor); perform app._act(p_actor);
  insert into hub.comms_line (id, e164, label) values (p_id, p_e164, p_label) on conflict (id) do update set e164 = excluded.e164, label = excluded.label;
  delete from hub.comms_line_brand where line_id = p_id;
  insert into hub.comms_line_brand (line_id, business, menu_digit)
  select p_id, b ->> 'business', (b ->> 'menu_digit')::smallint from jsonb_array_elements(coalesce(p_brands, '[]')) b;
end $$;

create function app.comms_lines(p_staff uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'e164', l.e164, 'label', l.label,
           'brands', (select coalesce(jsonb_agg(jsonb_build_object('business', lb.business, 'menu_digit', lb.menu_digit) order by lb.menu_digit nulls last), '[]')
                        from hub.comms_line_brand lb where lb.line_id = l.id))), '[]')
    from hub.comms_line l where l.id in (select line_id from app._line_vis(p_staff));
$$;

-- events are a log of the provider's calls and texts (high volume): no row trigger; notes and settings are audited
insert into app.audit_exempt values ('comms_event', 'a log of the phone provider''s calls and texts');

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'app' and p.prosecdef and (p.proname like 'comms\_%' or p.proname in ('call_popup', 'brand_script_save', '_line_vis', '_brand_guess')) loop
    execute format('alter function %s set jit = off', f.sig);
  end loop;
end $$;

select app._lock_tables();
select app.attach_audit();
select app._grant_server();
