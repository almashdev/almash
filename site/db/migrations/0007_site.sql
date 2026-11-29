-- 0007 site: settings, the brand list, enquiries (leads with consent recorded for Almash only), notes, staff sign-in
-- from the hub, and the email queue functions.
-- New for Almash unless noted. Enquiry flow follows CarmaCars 2411_r40_leads (lead, task, alert, activity in one call).

-- ---------------------------------------------------------------- settings (wording and limits an Admin may change)
create table app.setting (
  key        text primary key check (key ~ '^[a-z][a-z0-9_]{1,60}$'),
  value      jsonb not null,
  label      text not null,
  grp        text not null default 'general',
  is_public  boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references app.staff (id) on delete set null
);
create index setting_updated_by on app.setting (updated_by);
alter table app.setting enable row level security;
revoke all on app.setting from public, anon, authenticated;

insert into app.setting (key, value, label, grp, is_public) values
  ('company_name',        '"Almash"',            'Company name',                                   'company', true),
  ('company_location',    '"Toronto, Canada"',   'Location line',                                  'company', true),
  ('legal_entity',        '""',                  'Legal entity name (email footers, privacy text)', 'company', true),
  ('mailing_address',     '""',                  'Mailing address (needed before marketing email)', 'company', true),
  ('contact_phone',       '""',                  'Shared phone line shown on the site',            'company', true),
  ('contact_email',       '""',                  'Public contact email',                           'company', true),
  ('email_from',          '"Almash <no-reply@almash.ca>"', 'Sender of every email',               'email',   false),
  ('email_reply_to',      '""',                  'Reply-to address',                               'email',   false),
  ('enquiry_notify',      '[]',                  'Extra addresses told about a new enquiry',       'email',   false),
  ('ses_enabled',         'true',                'Send through Amazon SES',                        'email',   false),
  ('ses_daily_cap',       '200',                 'Amazon SES emails a day',                        'email',   false),
  ('resend_daily_cap',    '100',                 'Fallback emails a day',                          'email',   false),
  ('enquiry_rate_hour',   '5',                   'Enquiries one visitor may send in an hour',      'limits',  false),
  ('relay_rate_hour',     '30',                  'Relay calls one address may make in an hour',    'limits',  false),
  ('relay_origins',       '[]',                  'Brand sites allowed to call the old contact relay', 'limits', false),
  ('hub_public_url',      '"https://hub.almash.ca"', 'Hub address for staff links',                'hub',     false),
  ('careers_apply_open',  'true',                'Careers applications are open',                  'careers', true),
  ('place_quality_gate',  'true',                'Only pages that pass the quality gate are indexed', 'search', false),
  ('seo_min_facts',       '6',                   'Page facts needed to be indexed',                'search',  false),
  ('search_scope',        '"core"',              'Search scope: core or full',                     'search',  false),
  ('seo_index_careers',   'true',                'Careers role pages may be indexed',              'search',  false);

create function app.setting_text(p_key text) returns text language sql stable security definer set search_path = app as $$
  select value #>> '{}' from app.setting where key = p_key $$;
create function app.setting_int(p_key text, p_default integer) returns integer language sql stable security definer set search_path = app as $$
  select coalesce((select (value #>> '{}')::integer from app.setting where key = p_key and jsonb_typeof(value) = 'number'), p_default) $$;
create function app.setting_on(p_key text) returns boolean language sql stable security definer set search_path = app as $$
  select coalesce((select value = 'true'::jsonb from app.setting where key = p_key), false) $$;
create function app.public_settings() returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from app.setting where is_public $$;

-- ---------------------------------------------------------------- brands (the public list; the existing site kept it in code)
alter table app.brand
  add column url         text check (url is null or url ~ '^https://[a-z0-9.-]+(/.*)?$'),
  add column summary     text,
  add column description text,
  add column what        text[] not null default '{}',
  add column since_year  integer check (since_year between 2000 and 2100),
  add column sort        integer not null default 100,
  add column listed      boolean not null default true,
  add column is_parent   boolean not null default false;

insert into app.brand (id, name, url, summary, description, what, since_year, sort, is_parent) values
  ('almash', 'Almash', 'https://almash.ca', 'The parent company.', 'Almash is a portfolio of companies built around real demand, scalable systems and long-term brand value.', '{}', 2016, 0, true),
  ('cleanguys', 'CleanGuys', 'https://cleanguys.ca', 'Exterior property services for residential and commercial clients.',
     'CleanGuys looks after the outside of homes and commercial buildings. It began in 2018, when a repeat customer who ran a window cleaning operation mentored and trained the team.',
     array['Window cleaning', 'Gutter cleaning', 'Pressure washing', 'Driveways', 'Landscaping', 'Snow removal'], 2018, 10, false),
  ('zillions', 'Zillions', 'https://zillions.ca', 'Custom merchandise production, fulfillment and branded merch systems.',
     'Zillions started in 2017 as a clothing brand. Customers kept asking who the supplier was, so in 2019 it became the supplier: full custom merch services.',
     array['Screen printing', 'Embroidery', 'Print on demand', 'A la carte orders'], 2017, 20, false),
  ('almash-auto', 'Almash Auto', 'https://almashauto.ca', 'Private Mercedes rental fleet.',
     'Almash Auto grew from a real interest in premium vehicles. It runs a private Mercedes rental fleet.',
     array['Mercedes rentals', 'Private bookings'], 2022, 30, false),
  ('ajar', 'Ajar', 'https://ajar.rent', 'Peer-to-peer marketplace for renting out almost anything.',
     'Rentals had no real home, only buy-and-sell marketplaces. Ajar is a peer-to-peer platform built for listing and renting almost anything.',
     array['List an item', 'Rent an item'], 2025, 40, false),
  ('tokenrocket', 'TokenRocket', 'https://tokenrocket.ca', 'Web3 marketing for token launches, crypto projects and community growth.',
     'TokenRocket launched in 2021 to serve token projects, crypto launches and community growth.',
     array['Token launch marketing', 'Community growth'], 2021, 50, false),
  ('adrunners', 'AdRunners', 'https://adrunners.ca', 'Door hanger printing and distribution for local customer acquisition.',
     'Door hangers were the best performing marketing tactic at CleanGuys. AdRunners sells that same reach to other local businesses.',
     array['Door hanger printing', 'Door to door distribution'], 2020, 60, false),
  ('buyback', 'BuyBack Program', 'https://buybackprogram.ca', 'Buy and sell used phones.',
     'Small businesses upgrading their phone lines were sitting on used devices with nowhere to sell them. BuyBack Program buys them and moves them locally.',
     array['Sell used phones', 'Buy used phones'], 2020, 70, false),
  ('piggybank', 'PiggyBank', 'https://piggybank.cards', 'Spend crypto in the real world through card-based financial tools.',
     'Crypto marketing clients kept hitting the same wall: no clean way to spend what they earned. PiggyBank bridges crypto holdings to everyday spending through card products.',
     array['Card products'], 2026, 80, false);

create function app.brands_public() returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'url', url, 'summary', summary, 'description', description, 'what', to_jsonb(what), 'since_year', since_year) order by sort, name), '[]'::jsonb)
    from app.brand where active and listed and not is_parent $$;

-- ---------------------------------------------------------------- enquiries: app.lead grows the fields the site needs
alter table app.lead drop constraint lead_status_check;
alter table app.lead add constraint lead_status_check check (status in ('new', 'contacted', 'qualified', 'quoted', 'won', 'lost', 'spam'));
alter table app.lead
  add column company           text,
  add column topic             text not null default 'general' check (topic in ('general', 'partnership', 'press', 'careers', 'investor', 'brand', 'relay')),
  add column form              text not null default 'contact',
  add column consent_marketing boolean not null default false,
  add column consent_text      text,
  add column dedupe_key        text,
  add column last_contact_at   timestamptz,
  add column next_step         text,
  add column updated_at        timestamptz not null default now(),
  add constraint lead_lengths check (coalesce(length(name), 0) <= 120 and coalesce(length(email), 0) <= 254 and coalesce(length(phone), 0) <= 20
    and coalesce(length(message), 0) <= 4000 and coalesce(length(company), 0) <= 160 and coalesce(length(next_step), 0) <= 300);
create unique index lead_dedupe on app.lead (dedupe_key) where dedupe_key is not null;
create index lead_owner on app.lead (owner_id);
create index lead_created on app.lead (created_at desc, id desc);
create index lead_phone on app.lead (phone) where phone is not null;
create index lead_updated on app.lead (updated_at desc, id desc);

create table app.lead_note (
  id        uuid primary key default gen_random_uuid(),
  lead_id   uuid not null references app.lead (id) on delete cascade,
  staff_id  uuid references app.staff (id) on delete set null,
  body      text not null check (length(body) between 1 and 2000),
  at        timestamptz not null default now()
);
create index lead_note_lead on app.lead_note (lead_id, at desc);
create index lead_note_staff on app.lead_note (staff_id);
alter table app.lead_note enable row level security;
revoke all on app.lead_note from public, anon, authenticated;

alter table app.todo add column lead_id uuid references app.lead (id) on delete cascade, add column kind text not null default 'general',
  add column assignee uuid references app.staff (id) on delete set null;
create index todo_lead on app.todo (lead_id);
create index todo_assignee on app.todo (assignee);
create index todo_open on app.todo (created_at desc) where done_at is null;
create index contact_consent_brand on app.contact_consent (brand_id);
create index contact_consent_email on app.contact_consent (email, brand_id, channel, at desc);
create index lead_brand_fk on app.lead (brand_id);
create index visitor_signal_brand on app.visitor_signal (brand_id);
-- the kit's telephony template leaves these foreign keys without an index
create index phone_thread_tagged_brand on app.phone_thread (tagged_brand);
create index phone_call_thread on app.phone_call (thread_id);
create index phone_call_answered_by on app.phone_call (answered_by);
create index phone_call_matched_brand on app.phone_call (matched_brand);
create index phone_message_sent_by on app.phone_message (sent_by);
create index phone_note_thread on app.phone_note (thread_id);
create index phone_note_brand on app.phone_note (brand_id);
create index phone_note_author on app.phone_note (author);
create index phone_note_from_call on app.phone_note (from_call);

-- ---------------------------------------------------------------- the email queue
alter table app.notification_outbox add column template text, add column reply_to text, add column lead_id uuid references app.lead (id) on delete set null;
create index notification_outbox_lead on app.notification_outbox (lead_id);
create index notification_outbox_created on app.notification_outbox (created_at desc);

-- One email into the queue. Marketing mail is refused until the legal entity and mailing address are set (CASL).
create function app.outbox_queue(p jsonb) returns uuid language plpgsql security definer set search_path = app as $$
declare v_id uuid; v_cat text := coalesce(p->>'category', 'transactional');
begin
  if coalesce(p->>'to', '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'That email address is not valid.' using errcode = '22023'; end if;
  if v_cat = 'marketing' and (coalesce(app.setting_text('legal_entity'), '') = '' or coalesce(app.setting_text('mailing_address'), '') = '') then
    raise exception 'Set the legal entity and mailing address in Settings before sending marketing email.' using errcode = '22023';
  end if;
  if v_cat = 'marketing' and coalesce(p->>'unsubscribe_url', '') = '' then raise exception 'Marketing email needs an unsubscribe link.' using errcode = '22023'; end if;
  insert into app.notification_outbox (to_address, subject, html, body_text, category, unsubscribe_url, template, reply_to, lead_id, send_after)
  values (lower(p->>'to'), left(p->>'subject', 200), p->>'html', p->>'text', v_cat, nullif(p->>'unsubscribe_url', ''), p->>'template', nullif(p->>'reply_to', ''),
          nullif(p->>'lead_id', '')::uuid, coalesce((p->>'send_after')::timestamptz, now()))
  returning id into v_id;
  return v_id;
end $$;

-- The minute tick reads the due rows with today's counts, sends, then writes each outcome back.
create function app.outbox_due(p_limit integer default 50) returns jsonb language sql security definer set search_path = app as $$
  select jsonb_build_object(
    'rows', coalesce((select jsonb_agg(to_jsonb(r)) from (
        select id, to_address as "to", subject, html, body_text as text, category, attempts, unsubscribe_url, reply_to
          from app.notification_outbox where status = 'queued' and send_after <= now() order by send_after, created_at limit greatest(1, least(p_limit, 200))) r), '[]'::jsonb),
    'suppressed', coalesce((select jsonb_agg(address) from app.email_suppression), '[]'::jsonb),
    'ses_today', (select count(*) from app.notification_outbox where provider = 'ses' and sent_at >= date_trunc('day', now())),
    'resend_today', (select count(*) from app.notification_outbox where provider = 'resend' and sent_at >= date_trunc('day', now())),
    'ses_enabled', app.setting_on('ses_enabled'), 'ses_cap', app.setting_int('ses_daily_cap', 200), 'resend_cap', app.setting_int('resend_daily_cap', 100),
    'from', app.setting_text('email_from'), 'reply_to', nullif(app.setting_text('email_reply_to'), '')) $$;

create function app.outbox_result(p_id uuid, p jsonb) returns void language plpgsql security definer set search_path = app as $$
declare v text := p->>'status';
begin
  if v = 'sent' then
    update app.notification_outbox set status = 'sent', provider = p->>'provider', message_id = p->>'message_id', sent_at = now(), attempts = attempts + 1, last_error = null where id = p_id and status = 'queued';
  elsif v = 'suppressed' then
    update app.notification_outbox set status = 'suppressed' where id = p_id and status = 'queued';
  elsif v = 'retry' then
    update app.notification_outbox set attempts = attempts + 1, last_error = left(p->>'error', 500), send_after = (p->>'retry_at')::timestamptz where id = p_id and status = 'queued';
  elsif v = 'failed' then
    update app.notification_outbox set status = 'failed', attempts = attempts + 1, last_error = left(p->>'error', 500) where id = p_id and status = 'queued';
    insert into app.activity (kind, summary, url) values ('email_failed', 'An email could not be sent after every retry.', '/staff/outbox');
  end if;
end $$;

-- A bounce or complaint from the provider, or an unsubscribe: the address gets no more mail of that kind.
create function app.suppress(p_address text, p_reason text) returns void language sql security definer set search_path = app as $$
  insert into app.email_suppression (address, reason) values (lower(trim(p_address)), p_reason) on conflict (address) do nothing $$;

-- ---------------------------------------------------------------- enquiry intake (the public form and the old relay)
-- p: name, email, phone, message, company, topic, brand, form, source, path, visitor, consent_marketing, consent_text,
--    address_key (salted hash of the sender's address, for the rate limit), emails: [{to | 'staff', subject, html, text, template, category}]
create function app.enquiry_submit(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare
  v_email text := nullif(lower(trim(p->>'email')), '');
  v_phone text := nullif(trim(p->>'phone'), '');
  v_name  text := nullif(trim(p->>'name'), '');
  v_brand text := coalesce(nullif(p->>'brand', ''), 'almash');
  v_form  text := coalesce(nullif(p->>'form', ''), 'contact');
  v_topic text := coalesce(nullif(p->>'topic', ''), 'general');
  v_key   text; v_id uuid; v_first text; e jsonb; v_to text; v_staff record;
begin
  if v_email is null and v_phone is null then raise exception 'Add an email address or a phone number so we can reply.' using errcode = '22023'; end if;
  if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'That email address is not valid.' using errcode = '22023'; end if;
  if v_phone is not null and v_phone !~ '^\+[0-9]{8,15}$' then raise exception 'That phone number is not valid.' using errcode = '22023'; end if;
  if not exists (select 1 from app.brand where id = v_brand and active) then v_brand := 'almash'; end if;
  if p->>'address_key' is not null and not app.rate_limit('enquiry:' || (p->>'address_key'), app.setting_int(case when v_form = 'relay' then 'relay_rate_hour' else 'enquiry_rate_hour' end, 5), interval '1 hour') then
    raise exception 'That is a lot of messages in a short time. Try again in an hour.' using errcode = '54000';
  end if;
  -- the same person sending the same form twice in a day is one enquiry
  v_key := md5(coalesce(v_email, '') || '|' || coalesce(v_phone, '') || '|' || v_form || '|' || v_brand || '|' || to_char(now() at time zone 'America/Toronto', 'YYYY-MM-DD'));
  select id into v_id from app.lead where dedupe_key = v_key;
  if v_id is not null then
    update app.lead set message = coalesce(nullif(left(p->>'message', 4000), ''), message), updated_at = now() where id = v_id;
    return jsonb_build_object('id', v_id, 'duplicate', true);
  end if;
  insert into app.lead (name, email, phone, message, company, topic, form, source, path, visitor, brand_id, consent_marketing, consent_text, dedupe_key)
  values (left(v_name, 120), v_email, v_phone, nullif(left(p->>'message', 4000), ''), nullif(left(trim(p->>'company'), 160), ''), v_topic, v_form,
          coalesce(nullif(p->>'source', ''), 'website'), nullif(left(p->>'path', 500), ''), nullif(p->>'visitor', ''), v_brand,
          coalesce((p->>'consent_marketing')::boolean, false), nullif(left(p->>'consent_text', 500), ''), v_key)
  returning id into v_id;
  -- consent is recorded for Almash only, and only when the box was ticked (express). One business's consent never covers another.
  if coalesce((p->>'consent_marketing')::boolean, false) and v_form <> 'relay' then
    if v_email is not null then insert into app.contact_consent (email, phone, brand_id, channel, status, basis) values (v_email, v_phone, 'almash', 'email', 'granted', 'express'); end if;
    if v_phone is not null then insert into app.contact_consent (email, phone, brand_id, channel, status, basis) values (v_email, v_phone, 'almash', 'text', 'granted', 'express'); end if;
  end if;
  v_first := coalesce(nullif(split_part(coalesce(v_name, ''), ' ', 1), ''), 'a visitor');
  if v_first ~ '[@0-9]' then v_first := 'a visitor'; end if;
  insert into app.todo (title, priority, source, lead_id, kind) values ('Reply to the enquiry from ' || v_first, 1, 'enquiry', v_id, 'lead_reply');
  insert into app.activity (kind, summary, url, actor) values ('enquiry_new', 'New enquiry from ' || v_first || ' (' || v_topic || ').', '/staff/enquiries/' || v_id, 'website');
  insert into app.alert (staff_id, code, tier, title, body, url, grp)
    select s.id, 'enquiry_new', 'normal', 'New enquiry from ' || v_first, 'Topic: ' || v_topic, '/staff/enquiries/' || v_id, 'leads' from app.staff s where s.active;
  for e in select * from jsonb_array_elements(coalesce(p->'emails', '[]'::jsonb)) loop
    if e->>'to' = 'staff' then
      for v_to in select email from app.staff where active and (owner or role = 'admin')
                  union select lower(x) from jsonb_array_elements_text(coalesce((select value from app.setting where key = 'enquiry_notify'), '[]'::jsonb)) x loop
        perform app.outbox_queue(e || jsonb_build_object('to', v_to, 'category', 'staff', 'lead_id', v_id));
      end loop;
    elsif e->>'to' = 'enquirer' and v_email is not null then
      perform app.outbox_queue(e || jsonb_build_object('to', v_email, 'category', 'transactional', 'lead_id', v_id));
    end if;
  end loop;
  perform app.live_bump(array['leads', 'todos', 'alerts', 'activity']);
  return jsonb_build_object('id', v_id, 'duplicate', false);
end $$;

-- ---------------------------------------------------------------- staff side of enquiries (reached through the door or the hub's actions)
create function app.lead_card(l app.lead) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('id', l.id, 'created_at', l.created_at, 'updated_at', l.updated_at, 'status', l.status, 'name', l.name, 'email', l.email, 'phone', l.phone,
    'company', l.company, 'topic', l.topic, 'form', l.form, 'source', l.source, 'path', l.path, 'brand', l.brand_id, 'message', l.message,
    'consent_marketing', l.consent_marketing, 'owner_id', l.owner_id, 'owner_name', (select name from app.staff where id = l.owner_id),
    'last_contact_at', l.last_contact_at, 'next_step', l.next_step) $$;

create function app.enquiries_list(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'rows', coalesce((select jsonb_agg(app.lead_card(l) - 'message' order by l.created_at desc, l.id desc) from (
        select * from app.lead l where (nullif(p->>'status', '') is null or l.status = p->>'status')
           and (nullif(p->>'brand', '') is null or l.brand_id = p->>'brand')
         order by l.created_at desc, l.id desc limit 200) l), '[]'::jsonb),
    'counts', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (select status, count(*) n from app.lead group by status) c)) $$;

create function app.enquiry_get(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select app.lead_card(l) || jsonb_build_object(
    'notes', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'body', n.body, 'at', n.at, 'by', coalesce(s.name, 'Hub')) order by n.at desc) from app.lead_note n left join app.staff s on s.id = n.staff_id where n.lead_id = l.id), '[]'::jsonb),
    'emails', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'subject', o.subject, 'status', o.status, 'category', o.category, 'at', coalesce(o.sent_at, o.created_at)) order by o.created_at desc) from app.notification_outbox o where o.lead_id = l.id), '[]'::jsonb))
    from app.lead l where l.id = (p->>'id')::uuid $$;

-- A status change closes the "reply" to-do by itself and stamps the last contact (CarmaCars: tasks close themselves).
create function app.enquiry_set_status(p_id uuid, p_status text, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_old text;
begin
  if p_status not in ('new', 'contacted', 'qualified', 'quoted', 'won', 'lost', 'spam') then raise exception 'That status is not one of the choices.' using errcode = '22023'; end if;
  select status into v_old from app.lead where id = p_id for update;
  if v_old is null then raise exception 'That enquiry was not found.' using errcode = 'P0002'; end if;
  update app.lead set status = p_status, updated_at = now(), last_contact_at = case when p_status in ('contacted', 'qualified', 'quoted', 'won') then now() else last_contact_at end where id = p_id;
  if p_status <> 'new' then update app.todo set done_at = now() where lead_id = p_id and kind = 'lead_reply' and done_at is null; end if;
  insert into app.activity (kind, summary, url, actor) values ('enquiry_status', 'An enquiry moved from ' || v_old || ' to ' || p_status || '.', '/staff/enquiries/' || p_id, coalesce(p_staff::text, 'hub'));
  perform app.live_bump(array['leads', 'todos', 'activity']);
  return jsonb_build_object('id', p_id, 'status', p_status);
end $$;

create function app.enquiry_add_note(p_id uuid, p_body text, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app as $$
declare v uuid;
begin
  if length(trim(coalesce(p_body, ''))) = 0 then raise exception 'Write the note first.' using errcode = '22023'; end if;
  if length(p_body) > 2000 then raise exception 'Keep the note under 2,000 characters.' using errcode = '22023'; end if;
  if not exists (select 1 from app.lead where id = p_id) then raise exception 'That enquiry was not found.' using errcode = 'P0002'; end if;
  insert into app.lead_note (lead_id, staff_id, body) values (p_id, (select id from app.staff where id = p_staff), trim(p_body)) returning id into v;
  update app.lead set updated_at = now() where id = p_id;
  insert into app.activity (kind, summary, url, actor) values ('enquiry_note', 'A note was added to an enquiry.', '/staff/enquiries/' || p_id, coalesce(p_staff::text, 'hub'));
  perform app.live_bump(array['leads', 'activity']);
  return jsonb_build_object('id', v);
end $$;

create function app.enquiry_assign(p_id uuid, p_to uuid, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app as $$
begin
  if p_to is not null and not exists (select 1 from app.staff where id = p_to and active) then raise exception 'That person is not active staff here.' using errcode = '22023'; end if;
  update app.lead set owner_id = p_to, updated_at = now() where id = p_id;
  if not found then raise exception 'That enquiry was not found.' using errcode = 'P0002'; end if;
  update app.todo set assignee = p_to where lead_id = p_id and done_at is null;
  insert into app.activity (kind, summary, url, actor) values ('enquiry_assign', 'An enquiry was assigned.', '/staff/enquiries/' || p_id, coalesce(p_staff::text, 'hub'));
  perform app.live_bump(array['leads', 'todos', 'activity']);
  return jsonb_build_object('id', p_id, 'owner_id', p_to);
end $$;

create function app.setting_save(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_old jsonb;
begin
  select value into v_old from app.setting where key = p->>'key' for update;
  if v_old is null then raise exception 'That setting does not exist.' using errcode = 'P0002'; end if;
  if jsonb_typeof(p->'value') is distinct from jsonb_typeof(v_old) then raise exception 'That value is not in the allowed form.' using errcode = '22023'; end if;
  update app.setting set value = p->'value', updated_at = now(), updated_by = p_staff where key = p->>'key';
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'setting_save', p->>'key', jsonb_build_object('from', v_old, 'to', p->'value'));
  return jsonb_build_object('key', p->>'key');
end $$;

-- ---------------------------------------------------------------- staff sign-in from the hub, and sessions the hub ended
create function app.staff_sign_in(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare v_role text := case when coalesce((p->>'owner')::boolean, false) or p->>'role' in ('admin', 'almash_admin') then 'admin' else 'staff' end;
begin
  insert into app.staff as s (id, email, name, role, owner, active, last_sign_in_at)
  values ((p->>'id')::uuid, lower(p->>'email'), p->>'name', v_role, coalesce((p->>'owner')::boolean, false), true, now())
  on conflict (id) do update set email = excluded.email, name = excluded.name, role = excluded.role, owner = excluded.owner, active = true, last_sign_in_at = now();
  insert into app.audit_log (actor, action, subject) values (p->>'id', 'sign_in', 'hub');
  return jsonb_build_object('id', p->>'id', 'role', v_role);
end $$;
create function app.session_revoke(p_sid text, p_reason text default null) returns void language sql security definer set search_path = app as $$
  insert into app.revoked_sessions (sid, reason) values (p_sid, p_reason) on conflict (sid) do nothing $$;
create function app.session_revoked(p_sid text) returns boolean language sql stable security definer set search_path = app as $$
  select exists (select 1 from app.revoked_sessions where sid = p_sid) $$;
-- The hub says a person lost access here: they are switched off at once and every later door call refuses them.
create function app.staff_set_active(p_id uuid, p_active boolean) returns void language plpgsql security definer set search_path = app as $$
begin
  update app.staff set active = p_active where id = p_id;
  insert into app.audit_log (actor, action, subject, detail) values ('hub', 'staff_set_active', p_id::text, jsonb_build_object('active', p_active));
end $$;

-- ---------------------------------------------------------------- the staff door's allow-list
create or replace function app.door_route(p_key text, p_staff uuid, p_role text, p_owner boolean, p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
begin
  case p_key
    when 'staff_read:whoami' then return jsonb_build_object('id', p_staff, 'role', p_role, 'owner', p_owner, 'name', (select name from app.staff where id = p_staff));
    when 'staff_read:enquiries' then return app.enquiries_list(p);
    when 'staff_read:enquiry' then return app.enquiry_get(p);
    when 'staff_read:staff' then return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'role', role) order by name) from app.staff where active), '[]'::jsonb);
    when 'staff_read:todos' then return coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'priority', t.priority, 'created_at', t.created_at, 'lead_id', t.lead_id) order by t.priority, t.created_at desc)
        from app.todo t where t.done_at is null and (t.snoozed_until is null or t.snoozed_until < now())), '[]'::jsonb);
    when 'staff_read:activity' then return coalesce((select jsonb_agg(to_jsonb(a) order by a.at desc) from (select id, at, kind, summary, url from app.activity order by at desc limit 100) a), '[]'::jsonb);
    when 'staff_read:outbox' then return coalesce((select jsonb_agg(to_jsonb(o) order by o.created_at desc) from (
        select id, subject, category, status, template, attempts, provider, last_error, created_at, sent_at from app.notification_outbox order by created_at desc limit 200) o), '[]'::jsonb);
    when 'staff_do:enquiry_status' then return app.enquiry_set_status((p->>'id')::uuid, p->>'status', p_staff);
    when 'staff_do:enquiry_note' then return app.enquiry_add_note((p->>'id')::uuid, p->>'body', p_staff);
    when 'staff_do:enquiry_assign' then return app.enquiry_assign((p->>'id')::uuid, nullif(p->>'to', '')::uuid, p_staff);
    when 'admin_read:settings' then return coalesce((select jsonb_agg(jsonb_build_object('key', key, 'value', value, 'label', label, 'grp', grp, 'updated_at', updated_at) order by grp, key) from app.setting), '[]'::jsonb);
    when 'admin_read:audit' then return coalesce((select jsonb_agg(to_jsonb(a) order by a.at desc) from (select id, at, actor, action, subject from app.audit_log order by at desc limit 200) a), '[]'::jsonb);
    when 'admin_do:setting_save' then return app.setting_save(p, p_staff);
    else raise exception 'That action is not available.' using errcode = '42883';
  end case;
end $$;

-- Functions are for the server role only.
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.prokind = 'f' loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;
grant execute on function app.setting_text(text), app.public_settings(), app.brands_public(), app.outbox_queue(jsonb), app.outbox_due(integer), app.outbox_result(uuid, jsonb),
  app.suppress(text, text), app.enquiry_submit(jsonb), app.staff_sign_in(jsonb), app.session_revoke(text, text), app.session_revoked(text), app.staff_set_active(uuid, boolean),
  app.door(uuid, text, text, text, jsonb), app.db_schema(), app.sso_jti_remember(text, timestamptz), app.rate_check(text, integer, text), app.rate_limit_purge(), app.live_bump(text[]) to service_role;
update app.schema_marker set version = 7, applied_at = now();
