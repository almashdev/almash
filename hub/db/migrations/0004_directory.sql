-- 0004 customer directory (spec 6.7). The hub holds match keys and links only; everything else about a customer is
-- read live from each business. No consent here: consent lives in each business (CASL), and a link is not consent.

create table hub.person (
  id uuid primary key default gen_random_uuid(),
  display_name text, created_at timestamptz not null default now(),
  merged_into uuid references hub.person
);
create index on hub.person (merged_into);
create table hub.person_key (
  person_id uuid not null references hub.person, kind text not null check (kind in ('email','phone')),
  value_norm text not null check ((kind = 'email' and value_norm ~ '^[^@\sA-Z]+@[^@\sA-Z]+$') or (kind = 'phone' and value_norm ~ '^\+[1-9][0-9]{6,14}$')),
  verified boolean not null default false,
  primary key (kind, value_norm)
);
create index on hub.person_key (person_id);
create table hub.person_link (
  person_id uuid not null references hub.person,
  business text not null references hub.business,
  customer_id text not null check (length(customer_id) between 1 and 128),
  kind text not null default 'customer' check (kind in ('customer','supplier','lead')),
  linked_by text not null check (linked_by in ('auto_email','staff','new')),
  linked_staff uuid references hub.staff,
  first_seen timestamptz not null default now(), last_seen timestamptz not null default now(),
  primary key (business, customer_id)
);
create index on hub.person_link (person_id);
create index on hub.person_link (linked_staff);
create table hub.person_link_suggestion (
  id bigserial primary key, person_id uuid not null references hub.person,
  business text not null references hub.business, customer_id text not null, reason text not null,
  decided text check (decided in ('linked','rejected')), decided_by uuid references hub.staff, decided_at timestamptz,
  unique (person_id, business, customer_id)
);
create index on hub.person_link_suggestion (business, customer_id);
create index on hub.person_link_suggestion (decided_by);

-- The businesses a staff member sees, with their role there. The owner sees every business as an admin.
create function app._vis(p_staff uuid) returns table (business text, role text, is_admin boolean, functions text[])
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select b.slug, coalesce(rc_admin.role, 'owner'), true, '{}'::text[]
    from hub.business b join hub.staff s on s.id = p_staff and s.is_owner and s.status = 'active'
    left join lateral (select r.role from hub.role_catalog r where r.business = b.slug and r.is_admin order by r.role limit 1) rc_admin on true
  union all
  select m.business, m.role, rc.is_admin, m.functions
    from hub.membership m join hub.role_catalog rc on rc.business = m.business and rc.role = m.role
    join hub.staff s on s.id = m.staff_id and s.status = 'active' and not s.is_owner
   where m.staff_id = p_staff and m.status = 'active';
$$;

-- Removes a person who has no link left (and their keys and open suggestions).
create function app._person_gc(p_person uuid) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if p_person is null or exists (select 1 from hub.person_link where person_id = p_person) then return; end if;
  delete from hub.person_link_suggestion where person_id = p_person;
  delete from hub.person_key where person_id = p_person;
  update hub.person set merged_into = null where merged_into = p_person;
  delete from hub.person where id = p_person;
end $$;

-- One customer row from a business's customers/changes (7.3). Rules (6.7):
--   automatic link only on an exact email that this business marks verified and that is already verified in the hub;
--   phone-only or unverified email matches become suggestions for a person to confirm;
--   a deleted or anonymised customer loses its link, and a person with no link left is removed.
create function app._directory_apply(p_business text, r jsonb) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  v_id text := r ->> 'id';
  v_email text := nullif(lower(trim(r ->> 'email')), '');
  v_phone text := nullif(trim(r ->> 'phone'), '');
  v_ev boolean := coalesce((r ->> 'email_verified')::boolean, false);
  v_pv boolean := coalesce((r ->> 'phone_verified')::boolean, false);
  v_kind text := coalesce(nullif(r ->> 'kind', ''), 'customer');
  v_person uuid; v_match uuid; v_old uuid;
begin
  if v_id is null then return; end if;
  if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+$' then v_email := null; end if;
  if v_phone is not null and v_phone !~ '^\+[1-9][0-9]{6,14}$' then v_phone := null; end if;
  if v_kind not in ('customer','supplier','lead') then v_kind := 'customer'; end if;

  if coalesce((r ->> 'deleted')::boolean, false) then
    delete from hub.person_link where business = p_business and customer_id = v_id returning person_id into v_old;
    delete from hub.person_link_suggestion where business = p_business and customer_id = v_id and decided is null;
    perform app._person_gc(v_old);
    return;
  end if;

  select person_id into v_person from hub.person_link where business = p_business and customer_id = v_id;
  if v_person is null then
    if v_email is not null and v_ev then
      select k.person_id into v_match from hub.person_key k where k.kind = 'email' and k.value_norm = v_email and k.verified;
    end if;
    if v_match is not null then
      v_person := v_match;
      insert into hub.person_link (person_id, business, customer_id, kind, linked_by) values (v_person, p_business, v_id, v_kind, 'auto_email');
      perform app._audit_write('person_link', p_business, 'person', v_person::text, jsonb_build_object('customer_id', v_id, 'by', 'auto_email'));
    else
      insert into hub.person (display_name) values (left(r ->> 'name', 120)) returning id into v_person;
      insert into hub.person_link (person_id, business, customer_id, kind, linked_by) values (v_person, p_business, v_id, v_kind, 'new');
    end if;
  else
    update hub.person_link set last_seen = now(), kind = v_kind where business = p_business and customer_id = v_id;
    update hub.person set display_name = coalesce(left(r ->> 'name', 120), display_name) where id = v_person;
  end if;

  -- keys: add to this person when free; a key held by someone else becomes a suggestion, never a link
  if v_email is not null then
    select person_id into v_match from hub.person_key where kind = 'email' and value_norm = v_email;
    if v_match is null then
      insert into hub.person_key values (v_person, 'email', v_email, v_ev);
    elsif v_match = v_person then
      update hub.person_key set verified = verified or v_ev where kind = 'email' and value_norm = v_email;
    else
      insert into hub.person_link_suggestion (person_id, business, customer_id, reason)
      values (v_match, p_business, v_id, case when v_ev then 'same email, not verified at the other business' else 'same email, not verified here' end)
      on conflict do nothing;
    end if;
  end if;
  if v_phone is not null then
    select person_id into v_match from hub.person_key where kind = 'phone' and value_norm = v_phone;
    if v_match is null then
      insert into hub.person_key values (v_person, 'phone', v_phone, v_pv);
    elsif v_match = v_person then
      update hub.person_key set verified = verified or v_pv where kind = 'phone' and value_norm = v_phone;
    else
      insert into hub.person_link_suggestion (person_id, business, customer_id, reason)
      values (v_match, p_business, v_id, 'same phone number') on conflict do nothing;
    end if;
  end if;
end $$;

-- People search for the People page: at most 25 people and 50 keys in one call (rule 3: no bulk contact details).
create function app.people_search(p_staff uuid, p_q text) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  with vis as (select business from app._vis(p_staff)),
  q as (select lower(trim(coalesce(p_q, ''))) as q),
  hits as (
    select distinct p.id, p.display_name, p.created_at
      from hub.person p, q
     where length(q.q) >= 3 and p.merged_into is null
       and exists (select 1 from hub.person_link l where l.person_id = p.id and l.business in (select business from vis))
       and (p.display_name ilike '%' || q.q || '%'
            or exists (select 1 from hub.person_key k where k.person_id = p.id and k.value_norm like '%' || replace(q.q, ' ', '') || '%'))
     order by p.created_at desc limit 25),
  keys as (select k.person_id, k.kind, k.value_norm, k.verified from hub.person_key k join hits h on h.id = k.person_id order by k.person_id, k.kind limit 50)
  select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'name', h.display_name, 'created_at', h.created_at,
           'keys', (select coalesce(jsonb_agg(jsonb_build_object('kind', k.kind, 'value', k.value_norm, 'verified', k.verified)), '[]') from keys k where k.person_id = h.id),
           'links', (select coalesce(jsonb_agg(jsonb_build_object('business', l.business, 'customer_id', l.customer_id, 'kind', l.kind)), '[]')
                       from hub.person_link l where l.person_id = h.id and l.business in (select business from vis)))
         order by h.created_at desc), '[]')
    from hits h;
$$;

create function app.person_get(p_staff uuid, p_id uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  with vis as (select business from app._vis(p_staff))
  select jsonb_build_object('id', p.id, 'name', p.display_name, 'created_at', p.created_at,
    'keys', (select coalesce(jsonb_agg(jsonb_build_object('kind', k.kind, 'value', k.value_norm, 'verified', k.verified)), '[]') from (select * from hub.person_key where person_id = p.id limit 50) k),
    'links', (select coalesce(jsonb_agg(jsonb_build_object('business', l.business, 'customer_id', l.customer_id, 'kind', l.kind, 'linked_by', l.linked_by,
                                                           'first_seen', l.first_seen, 'last_seen', l.last_seen) order by l.business), '[]')
                from hub.person_link l where l.person_id = p.id and l.business in (select business from vis)),
    'suggestions', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'business', s.business, 'customer_id', s.customer_id, 'reason', s.reason)), '[]')
                      from hub.person_link_suggestion s where s.person_id = p.id and s.decided is null and s.business in (select business from vis)))
    from hub.person p
   where p.id = p_id and exists (select 1 from hub.person_link l where l.person_id = p.id and l.business in (select business from vis));
$$;

create function app.suggestions_open(p_staff uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'person_id', s.person_id, 'person_name', p.display_name, 'business', s.business,
           'customer_id', s.customer_id, 'reason', s.reason) order by s.id desc), '[]')
    from (select * from hub.person_link_suggestion x where x.decided is null and x.business in (select business from app._vis(p_staff)) order by x.id desc limit 100) s
    join hub.person p on p.id = s.person_id;
$$;

-- Confirm or reject a suggestion. Confirming moves the customer's link to the suggested person.
create function app.suggestion_decide(p_staff uuid, p_id bigint, p_decision text) returns void language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
declare s hub.person_link_suggestion; v_old uuid;
begin
  select * into s from hub.person_link_suggestion where id = p_id and decided is null for update;
  if not found or s.business not in (select business from app._vis(p_staff)) then raise exception 'No such suggestion.' using errcode = 'P0002'; end if;
  if p_decision not in ('linked','rejected') then raise exception 'Link or reject.' using errcode = '22023'; end if;
  perform app._act(p_staff);
  update hub.person_link_suggestion set decided = p_decision, decided_by = p_staff, decided_at = now() where id = p_id;
  if p_decision = 'linked' then
    select person_id into v_old from hub.person_link where business = s.business and customer_id = s.customer_id;
    insert into hub.person_link (person_id, business, customer_id, linked_by, linked_staff) values (s.person_id, s.business, s.customer_id, 'staff', p_staff)
    on conflict (business, customer_id) do update set person_id = excluded.person_id, linked_by = 'staff', linked_staff = p_staff;
    if v_old is not null and v_old <> s.person_id then
      update hub.person_key set person_id = s.person_id where person_id = v_old and not exists (select 1 from hub.person_link where person_id = v_old);
      perform app._person_gc(v_old);
    end if;
    perform app._audit_write('person_link', s.business, 'person', s.person_id::text, jsonb_build_object('customer_id', s.customer_id, 'by', 'staff', 'suggestion', p_id));
  end if;
end $$;

-- Unlink a customer: they become their own person again (with no keys; the next sync from that business adds them).
create function app.person_unlink(p_staff uuid, p_business text, p_customer_id text) returns void language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_old uuid; v_new uuid;
begin
  if p_business not in (select business from app._vis(p_staff)) then raise exception 'No such link.' using errcode = 'P0002'; end if;
  perform app._act(p_staff);
  select person_id into v_old from hub.person_link where business = p_business and customer_id = p_customer_id for update;
  if v_old is null then raise exception 'No such link.' using errcode = 'P0002'; end if;
  if (select count(*) from hub.person_link where person_id = v_old) = 1 then return; end if;
  insert into hub.person (display_name) select display_name from hub.person where id = v_old returning id into v_new;
  update hub.person_link set person_id = v_new, linked_by = 'staff', linked_staff = p_staff where business = p_business and customer_id = p_customer_id;
  perform app._audit_write('person_unlink', p_business, 'person', v_old::text, jsonb_build_object('customer_id', p_customer_id, 'new_person', v_new));
end $$;

-- Merge two people (admin of a business both are linked in, or the owner): links, keys and suggestions move.
create function app.person_merge(p_staff uuid, p_from uuid, p_into uuid) returns void language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if p_from = p_into then raise exception 'Choose two different people.' using errcode = '22023'; end if;
  if not exists (select 1 from app._vis(p_staff) v where v.is_admin
                  and exists (select 1 from hub.person_link l where l.person_id = p_from and l.business = v.business))
     or not exists (select 1 from app._vis(p_staff) v where v.is_admin
                  and exists (select 1 from hub.person_link l where l.person_id = p_into and l.business = v.business)) then
    raise exception 'Only an admin who sees both people can merge them.' using errcode = '42501';
  end if;
  perform app._act(p_staff);
  update hub.person_link set person_id = p_into where person_id = p_from;
  update hub.person_key set person_id = p_into where person_id = p_from;
  delete from hub.person_link_suggestion where person_id = p_from;
  delete from hub.person_link_suggestion s where s.person_id = p_into and exists (select 1 from hub.person_link l where l.person_id = p_into and l.business = s.business and l.customer_id = s.customer_id);
  update hub.person set merged_into = p_into where id = p_from;
  perform app._audit_write('person_merge', null, 'person', p_into::text, jsonb_build_object('from', p_from));
end $$;

select app._lock_tables();
select app.attach_audit();
select app._grant_server();
