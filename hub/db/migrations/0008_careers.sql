-- 0008 careers: one central careers hub (owner decision 2026-11-12). The hub owns every open role across the businesses
-- and every application. almash.ca/careers lists them all; each business site reads its own from the almash.ca feed.
-- New for Almash (roles and the public feed); the candidate pipeline is 0002's. Pay is typed here by the owner and is
-- never in a migration or the repository.
create table hub.hire_role (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,60}$' and slug not in ('apply', 'gone')),
  business    text not null references hub.business,
  grant_role  text not null,                                  -- the business role a hire gets (0002 role_catalog)
  title       text not null check (length(title) between 3 and 80),
  summary     text not null check (length(summary) between 20 and 300),
  duties      text[] not null default '{}',
  requirements text[] not null default '{}',
  work_mode   text not null default 'remote' check (work_mode in ('remote', 'in_person', 'hybrid', 'remote_or_in_person')),
  employment  text check (length(employment) <= 40),
  hours       text check (length(hours) <= 120),
  schedule    text check (length(schedule) <= 120),
  pay         text check (length(pay) <= 160),                -- shown on the role page only when set
  applicant_countries text[] not null default '{}',             -- ISO country codes, upper case (app.hire_role_save checks)
  brands      text[] not null default '{}',                   -- the businesses the role works for (slugs)
  status      text not null default 'open' check (status in ('open', 'paused', 'filled')),
  sort        int not null default 100,
  posted_at   timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  updated_by  uuid references hub.staff,
  foreign key (business, grant_role) references hub.role_catalog
);
create index on hub.hire_role (business, grant_role);
create index on hub.hire_role (updated_by);
create index on hub.hire_role (status, sort);

alter table hub.hire_candidate add column hire_role_id uuid references hub.hire_role, add column country text check (country ~ '^[A-Z]{2}$');
create index on hub.hire_candidate (hire_role_id);
create index on hub.hire_candidate (email);

-- The steps every role shares (owner decision): apply, AI video interview, short interview, hire. No tests of any kind.
insert into hub.setting (key, value) values ('careers.process', '["Apply", "AI video interview", "Short interview", "Hire"]'),
  ('careers.apply_per_email_day', '3');

-- The feed almash.ca reads every five minutes (public facts only: no candidate data). Open roles only: a paused or
-- filled role leaves the feed and its pages answer 410.
create function app.careers_feed() returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select jsonb_build_object('roles', coalesce(jsonb_agg(jsonb_build_object(
      'slug', r.slug, 'business', r.business, 'business_name', b.name, 'title', r.title, 'summary', r.summary, 'duties', to_jsonb(r.duties), 'requirements', to_jsonb(r.requirements),
      'work_mode', r.work_mode, 'employment', r.employment, 'hours', r.hours, 'schedule', r.schedule, 'pay', r.pay, 'applicant_countries', to_jsonb(r.applicant_countries),
      'brands', (select coalesce(jsonb_agg(x.name order by x.sort, x.name), '[]') from hub.business x where x.slug = any (r.brands)),
      'process', (select value from hub.setting where key = 'careers.process'), 'posted_at', r.posted_at, 'updated_at', r.updated_at, 'sort', r.sort)
    order by r.sort, r.title), '[]'))
    from hub.hire_role r join hub.business b on b.slug = r.business where r.status = 'open';
$$;

-- Roles for the Hiring page: the owner sees every role, a business admin their own.
create function app.hire_roles(p_staff uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'slug', r.slug, 'business', r.business, 'business_name', b.name, 'grant_role', r.grant_role, 'title', r.title, 'summary', r.summary,
      'duties', to_jsonb(r.duties), 'requirements', to_jsonb(r.requirements), 'work_mode', r.work_mode, 'employment', r.employment, 'hours', r.hours, 'schedule', r.schedule,
      'pay', r.pay, 'applicant_countries', to_jsonb(r.applicant_countries), 'brands', to_jsonb(r.brands), 'status', r.status, 'sort', r.sort, 'updated_at', r.updated_at,
      'candidates', (select count(*) from hub.hire_candidate c where c.hire_role_id = r.id and c.stage not in ('hired', 'declined', 'withdrawn')))
    order by r.status, r.sort, r.title), '[]')
    from hub.hire_role r join hub.business b on b.slug = r.business where app._hire_ok(p_staff, r.business);
$$;

-- Add or change a role. p: slug, business, grant_role, title, summary, duties[], requirements[], work_mode, employment,
-- hours, schedule, pay, applicant_countries[], brands[], sort. A new role is open at once.
create function app.hire_role_save(p_staff uuid, p jsonb) returns uuid language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v uuid; v_business text := p ->> 'business';
  arr_of constant text := 'select coalesce(array_agg(trim(x)), ''{}'') from jsonb_array_elements_text($1) x where trim(x) <> ''''';
  v_duties text[]; v_req text[]; v_countries text[]; v_brands text[];
begin
  if not app._hire_ok(p_staff, v_business) then raise exception 'You cannot hire for that business.' using errcode = '42501'; end if;
  perform app._act(p_staff);
  execute arr_of into v_duties using coalesce(p -> 'duties', '[]');
  execute arr_of into v_req using coalesce(p -> 'requirements', '[]');
  execute arr_of into v_brands using coalesce(p -> 'brands', '[]');
  select coalesce(array_agg(upper(trim(x))), '{}') into v_countries from jsonb_array_elements_text(coalesce(p -> 'applicant_countries', '[]')) x where trim(x) <> '';
  if exists (select 1 from unnest(v_countries) c where c !~ '^[A-Z]{2}$') then raise exception 'Countries are two-letter codes, for example CA or PH.' using errcode = '22023'; end if;
  if exists (select 1 from unnest(v_brands) s where not exists (select 1 from hub.business b where b.slug = s)) then raise exception 'A business in "works for" is not known.' using errcode = '22023'; end if;
  if not exists (select 1 from hub.role_catalog where business = v_business and role = p ->> 'grant_role') then raise exception 'Choose a role of that business for the hire to get.' using errcode = '22023'; end if;
  insert into hub.hire_role as r (slug, business, grant_role, title, summary, duties, requirements, work_mode, employment, hours, schedule, pay, applicant_countries, brands, sort, updated_by)
  values (p ->> 'slug', v_business, p ->> 'grant_role', trim(p ->> 'title'), trim(p ->> 'summary'), v_duties, v_req, coalesce(nullif(p ->> 'work_mode', ''), 'remote'), nullif(trim(p ->> 'employment'), ''),
          nullif(trim(p ->> 'hours'), ''), nullif(trim(p ->> 'schedule'), ''), nullif(trim(p ->> 'pay'), ''), v_countries, v_brands, coalesce((p ->> 'sort')::int, 100), p_staff)
  on conflict (slug) do update set grant_role = excluded.grant_role, title = excluded.title, summary = excluded.summary, duties = excluded.duties, requirements = excluded.requirements,
     work_mode = excluded.work_mode, employment = excluded.employment, hours = excluded.hours, schedule = excluded.schedule, pay = excluded.pay,
     applicant_countries = excluded.applicant_countries, brands = excluded.brands, sort = excluded.sort, updated_at = now(), updated_by = p_staff
   where r.business = excluded.business
  returning id into v;
  if v is null then raise exception 'That address is used by another business''s role.' using errcode = '23505'; end if;
  return v;
end $$;

create function app.hire_role_status(p_staff uuid, p_id uuid, p_status text) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r hub.hire_role;
begin
  select * into r from hub.hire_role where id = p_id for update;
  if not found or not app._hire_ok(p_staff, r.business) then raise exception 'No such role.' using errcode = 'P0002'; end if;
  if p_status not in ('open', 'paused', 'filled') then raise exception 'A role is open, paused or filled.' using errcode = '22023'; end if;
  perform app._act(p_staff);
  update hub.hire_role set status = p_status, updated_at = now(), updated_by = p_staff, posted_at = case when p_status = 'open' and status <> 'open' then now() else posted_at end where id = p_id;
end $$;

-- An application from almash.ca (signed by the site's key). One open application per email and role; three a day per
-- email. The candidate lands in the role's business, tagged with the role, the country and where they applied.
-- p: role (slug), name, email, phone, country, answers {experience, about}, source.
create function app.careers_apply(p_from_business text, p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r hub.hire_role; v uuid; v_email citext := lower(trim(p ->> 'email')); v_country text := upper(nullif(trim(p ->> 'country'), '')); v_note text;
begin
  select * into r from hub.hire_role where slug = p ->> 'role' and status = 'open';
  if not found then raise exception 'This role is no longer open.' using errcode = 'P0002'; end if;
  if v_email is null or v_email::text !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'An email address is required.' using errcode = '22023'; end if;
  if length(trim(coalesce(p ->> 'name', ''))) < 1 then raise exception 'A name is required.' using errcode = '22023'; end if;
  if cardinality(r.applicant_countries) > 0 and (v_country is null or not v_country = any (r.applicant_countries)) then
    raise exception 'This role is not open to applicants in that country.' using errcode = '22023';
  end if;
  select id into v from hub.hire_candidate where hire_role_id = r.id and email = v_email and stage not in ('declined', 'withdrawn') order by created_at desc limit 1;
  if v is not null then return jsonb_build_object('id', v, 'duplicate', true); end if;
  if not app.rate_check('apply:' || encode(digest(v_email::text, 'sha256'), 'hex'), (select (value #>> '{}')::int from hub.setting where key = 'careers.apply_per_email_day'), interval '1 day') then
    raise exception 'That is a lot of applications in one day. Try again tomorrow.' using errcode = '54000';
  end if;
  insert into hub.hire_candidate (business, role, name, email, phone_e164, source, hire_role_id, country)
  values (r.business, r.grant_role, left(trim(p ->> 'name'), 120), v_email, nullif(p ->> 'phone', ''), left('careers:' || coalesce(nullif(p ->> 'source', ''), p_from_business), 60), r.id, v_country)
  returning id into v;
  v_note := left(concat_ws(E'\n', 'Applied for ' || r.title || coalesce(' from ' || v_country, '') || '.',
    nullif('Experience: ' || coalesce(p -> 'answers' ->> 'experience', ''), 'Experience: '), nullif('More: ' || coalesce(p -> 'answers' ->> 'about', ''), 'More: ')), 2000);
  insert into hub.hire_note (candidate_id, text) values (v, v_note);
  return jsonb_build_object('id', v, 'duplicate', false);
end $$;

-- Almash itself is a business of the hub (the parent site), with the two roles Almash hires for across the businesses.
-- Addresses are the server's own; the owner changes them on the Businesses page. Hours and pay are typed in Hiring.
insert into hub.business (slug, name, internal_url, public_url, sso_redirect, status, sort)
values ('almash', 'Almash', 'http://almash-web:3000', 'https://almash.ca', 'https://almash.ca/sso/callback', 'setup', 1) on conflict (slug) do nothing;
insert into hub.role_catalog (business, role, label, description, is_admin) values
  ('almash', 'admin', 'Admin', 'Reads and changes everything on the site, settings included.', true),
  ('almash', 'staff', 'Staff', 'Answers enquiries and works the to-do list.', false) on conflict do nothing;
insert into hub.hire_role (slug, business, grant_role, title, summary, duties, requirements, work_mode, employment, applicant_countries, sort) values
  ('executive-assistant-customer-service-operations', 'almash', 'staff', 'Executive Assistant, Customer Service and Operations',
   'Supports the owner directly and answers customers for every Almash company on one shared line, keeping every booking, order and job moving.',
   array['Support the owner: inbox, calendar, follow-ups, research, supplier and applicant messages', 'Answer calls, texts and chats on the shared line for every business',
         'Handle bookings, orders and jobs', 'Dispatch field work', 'Keep records complete'],
   array['Prior experience in a similar role', 'Good spoken English'], 'remote', 'Full time', array['PH'], 10),
  ('sales', 'almash', 'staff', 'Sales',
   'Sells for every Almash company, with commission tiers set per company. Work remotely or in person in Toronto.',
   array['Find and contact prospects for each Almash company', 'Follow up every lead until it is won or closed', 'Hand each sale over cleanly to the team that delivers it'],
   array['Prior sales experience', 'Good spoken English'], 'remote_or_in_person', 'Commission only', array['CA', 'PH'], 20);

select app._lock_tables();
select app.attach_audit();
select app._grant_server();
