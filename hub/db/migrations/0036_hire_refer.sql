-- 0036: two hiring rules (REQ-013). "A referral becomes a one-click Yes, put me in Sales": an Admin refers a candidate to
-- the Sales role, the candidate gets one email, and one press puts them in the pipeline with the details we already hold.
-- And the reminders to a new hire go out on days 1, 2 and 4, first for the agreement, then again for the academy.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ------------------------------------------------------------------------------------------------------ referral
insert into hub.setting (key, value) values ('careers.refer_to', '"sales"') on conflict (key) do nothing;   -- the role's address on the careers page

-- The raw token is only in the email; the database keeps its SHA-256.
create table hub.hire_referral (
  id               uuid primary key default gen_random_uuid(),
  candidate_id     uuid not null unique references hub.hire_candidate on delete cascade,
  hire_role_id     uuid not null references hub.hire_role,
  token_hash       text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at       timestamptz not null,
  accepted_at      timestamptz,
  new_candidate_id uuid references hub.hire_candidate on delete set null,
  created_by       uuid references hub.staff,
  created_at       timestamptz not null default now()
);
create index hire_referral_role on hub.hire_referral (hire_role_id);
create index hire_referral_new on hub.hire_referral (new_candidate_id);
create index hire_referral_by on hub.hire_referral (created_by);

create function app._refer_role() returns hub.hire_role language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select r from hub.hire_role r where r.status = 'open' and r.slug = (select value #>> '{}' from hub.setting where key = 'careers.refer_to') $$;

create function app._applied_before(p_role uuid, p_email citext) returns boolean language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select exists (select 1 from hub.hire_candidate where hire_role_id = p_role and email = p_email) $$;

-- One person, one live email per role, also when they applied for several roles. An unanswered one can be sent again after it runs out.
create function app._referred(p_role uuid, p_email citext) returns text language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select case when f.accepted_at is null then 'sent' else 'yes' end from hub.hire_referral f join hub.hire_candidate c on c.id = f.candidate_id
   where f.hire_role_id = p_role and c.email = p_email and (f.accepted_at is not null or f.expires_at > now()) order by f.accepted_at nulls last limit 1 $$;

create function app.hire_refer(p_staff uuid, p_id uuid) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare c hub.hire_candidate; r hub.hire_role; v_tok text := encode(gen_random_bytes(24), 'hex');
begin
  select * into c from hub.hire_candidate where id = p_id for update;
  if not found or not app._hire_ok(p_staff, c.business) then raise exception 'No such candidate.' using errcode = 'P0002'; end if;
  r := app._refer_role();
  if r.id is null then raise exception 'The role to refer to is not open. Open it first.' using errcode = '22023'; end if;
  if c.stage = 'hired' then raise exception 'Already hired; manage them on the Staff page.' using errcode = '22023'; end if;
  if app._applied_before(r.id, c.email) then raise exception '% already applied for %.', c.name, r.title using errcode = '22023'; end if;
  if cardinality(r.applicant_countries) > 0 and c.country is not null and not c.country = any (r.applicant_countries) then
    raise exception '% is not open to applicants in that country.', r.title using errcode = '22023';
  end if;
  if app._referred(r.id, c.email) is not null then raise exception '% already has this email.', c.name using errcode = '22023'; end if;
  if exists (select 1 from hub.email_suppression where address = c.email) then raise exception 'Our emails to % do not arrive. Call them instead.', c.name using errcode = '22023'; end if;
  perform app._act(p_staff);
  delete from hub.hire_referral where candidate_id = c.id;   -- one that ran out
  insert into hub.hire_referral (candidate_id, hire_role_id, token_hash, expires_at, created_by)
  values (c.id, r.id, encode(digest(v_tok, 'sha256'), 'hex'), now() + interval '30 days', p_staff);
  insert into hub.hire_note (candidate_id, staff_id, text) values (c.id, p_staff, 'Referred to ' || r.title || '.');
  perform app._mail_addr(c.email::text, null, 'applicant_referred', 'Another Almash role that may suit you', 'We think you would do well in ' || r.title,
    array['Hi ' || c.name || ', thank you for applying to Almash. We have another open role that may suit you: ' || r.title || '. ' || r.summary,
          'One press puts you in, with the details you already sent us. There is no form. The button works for 30 days.'],
    'Yes, put me in ' || r.title, app._hub_url() || '/careers/yes/' || v_tok, 'hire-refer:' || c.id || ':' || left(encode(digest(v_tok, 'sha256'), 'hex'), 12));
end $$;

-- What the button's page shows. A country is asked only when the role needs one and we do not have it.
create function app.hire_referral_get(p_token text) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select jsonb_build_object('first_name', split_part(c.name, ' ', 1), 'role', r.title, 'summary', r.summary, 'accepted', f.accepted_at is not null,
      'open', r.status = 'open', 'expired', f.expires_at <= now(), 'countries', case when c.country = any (r.applicant_countries) then '[]'::jsonb else to_jsonb(r.applicant_countries) end)
    from hub.hire_referral f join hub.hire_candidate c on c.id = f.candidate_id join hub.hire_role r on r.id = f.hire_role_id
   where p_token ~ '^[0-9a-f]{48}$' and f.token_hash = encode(digest(p_token, 'sha256'), 'hex') $$;

create function app.hire_referral_accept(p_token text, p_country text) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare f hub.hire_referral; c hub.hire_candidate; r hub.hire_role; v uuid; v_country text;
begin
  select * into f from hub.hire_referral where p_token ~ '^[0-9a-f]{48}$' and token_hash = encode(digest(p_token, 'sha256'), 'hex') for update;
  if not found then raise exception 'This link is not valid.' using errcode = 'P0002'; end if;
  if f.accepted_at is not null then return; end if;
  select * into r from hub.hire_role where id = f.hire_role_id;
  if not app.rate_check('hire-yes:' || f.id, 20, interval '1 hour') then raise exception 'Too many tries. Wait an hour and press again.' using errcode = '22023'; end if;
  if r.status <> 'open' then raise exception 'This role is no longer open.' using errcode = 'P0002'; end if;
  if f.expires_at <= now() then raise exception 'This link has run out.' using errcode = 'P0002'; end if;
  select * into c from hub.hire_candidate where id = f.candidate_id;
  v_country := case when c.country = any (r.applicant_countries) or cardinality(r.applicant_countries) = 0 then c.country else upper(nullif(trim(p_country), '')) end;
  if cardinality(r.applicant_countries) > 0 and (v_country is null or not v_country = any (r.applicant_countries)) then
    raise exception 'Choose the country you live in.' using errcode = '22023';
  end if;
  select id into v from hub.hire_candidate where hire_role_id = r.id and email = c.email order by created_at desc limit 1;
  if v is null then
    insert into hub.hire_candidate (business, role, name, email, phone_e164, source, hire_role_id, country)
    values (r.business, r.grant_role, c.name, c.email, c.phone_e164, 'referral', r.id, v_country) returning id into v;
    insert into hub.hire_note (candidate_id, staff_id, text, at) select v, n.staff_id, n.text, n.at from hub.hire_note n where n.candidate_id = c.id and n.staff_id is null;
  end if;
  insert into hub.hire_note (candidate_id, text) values (v, 'Said yes to the referral to ' || r.title || '.');
  update hub.hire_referral set accepted_at = now(), new_candidate_id = v where id = f.id;
end $$;

-- the page shows the button only where it can work
select pg_temp.patch_fn('app.hire_list(uuid)'::regprocedure, $o$'staff_id', c.staff_id,$o$,
  $n$'staff_id', c.staff_id, 'referred', app._referred((app._refer_role()).id, c.email),
           'refer_to', (select t.title from app._refer_role() t where t.id is not null and c.stage <> 'hired' and c.role <> t.grant_role and not app._applied_before(t.id, c.email)
             and (c.country is null or cardinality(t.applicant_countries) = 0 or c.country = any (t.applicant_countries))),$n$);

-- ----------------------------------------------------------------------------------------------- reminders on days 1, 2 and 4
insert into hub.setting (key, value) values ('onboarding.nudge_days', '[1, 2, 4]') on conflict (key) do nothing;
delete from hub.setting where key in ('onboarding.nudge_hours', 'onboarding.nudge_max');
select pg_temp.patch_fn('app.onboarding_nudges()'::regprocedure, 'v_hours int; v_max int;', 'v_hours int; v_max int; v_days int[];');
select pg_temp.patch_fn('app.onboarding_nudges()'::regprocedure,
  $o$  select coalesce((select (value #>> '{}')::int from hub.setting where key = 'onboarding.nudge_hours'), 24),
         coalesce((select (value #>> '{}')::int from hub.setting where key = 'onboarding.nudge_max'), 4) into v_hours, v_max;$o$,
  $n$  v_days := array(select d::int from hub.setting s, jsonb_array_elements_text(s.value) with ordinality x(d, i) where s.key = 'onboarding.nudge_days' order by i);$n$);
select pg_temp.patch_fn('app.onboarding_nudges()'::regprocedure,
  $o$o.nudge_count < v_max
       and coalesce(o.last_nudge_at, o.created_at) <= now() - make_interval(hours => v_hours)$o$,
  $n$o.nudge_count < cardinality(v_days)
       and coalesce(o.agreement_signed_at, o.created_at) <= now() - make_interval(days => v_days[o.nudge_count + 1])
       and coalesce(o.last_nudge_at, '-infinity') <= now() - interval '20 hours'$n$);
select pg_temp.patch_fn('app.onboarding_nudges()'::regprocedure, 'v_hours int; v_max int; v_days int[];', 'v_days int[];');
-- signing starts the count again, for the academy
select pg_temp.patch_fn('app.agreement_sign(uuid, text, text)'::regprocedure, 'agreement_signed_at = now() where', 'agreement_signed_at = now(), nudge_count = 0, last_nudge_at = null where');

select app._lock_tables();
select app.attach_audit();
revoke all on function app.hire_refer(uuid,uuid), app.hire_referral_get(text), app.hire_referral_accept(text,text) from public;
grant execute on function app.hire_refer(uuid,uuid), app.hire_referral_get(text), app.hire_referral_accept(text,text) to hub_app;
