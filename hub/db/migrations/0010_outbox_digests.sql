-- 0010: the hub's own email outbox and the staff digests across businesses (R2, inventory 9 "Staff digests").
-- From CarmaCars: the outbox decisions of 0018 (suppression, attempts, backoff), the email cap of 0043 and the digest
-- emails staff_digest_morning_admin and staff_digest_eod_admin (emails/src/emails/_digest.mjs). Changed for the hub:
-- one digest per person across every business they can see (built from the hub's 30-second copies, D6, never live
-- business reads), no money figures in email, staff mail only (category staff or account, always Amazon SES).

create table hub.email_outbox (
  id          uuid primary key default gen_random_uuid(),
  staff_id    uuid references hub.staff,
  to_email    citext not null check (to_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  template    text not null check (template ~ '^[a-z][a-z0-9_]{2,60}$'),
  category    text not null check (category in ('staff', 'account')),
  subject     text not null check (length(subject) between 1 and 200),
  html        text not null check (length(html) <= 200000),
  text        text not null check (length(text) <= 100000),
  dedupe_key  text unique check (length(dedupe_key) <= 200),
  status      text not null default 'queued' check (status in ('queued', 'sent', 'failed', 'suppressed')),
  attempts    int not null default 0,
  next_at     timestamptz not null default now(),
  provider    text check (provider is null or provider = 'ses'),
  message_id  text,
  error       text check (length(error) <= 300),
  created_at  timestamptz not null default now(),
  sent_at     timestamptz
);
create index on hub.email_outbox (status, next_at);
create index on hub.email_outbox (staff_id);
create table hub.email_suppression (address citext primary key, reason text not null check (reason in ('bounce', 'complaint', 'manual')), at timestamptz not null default now());
insert into app.audit_exempt values ('email_outbox', 'a log of queued staff email (the rendered email is not audit material)');

insert into hub.setting (key, value) values
  ('email.from', '"Almash <team@almash.ca>"'),
  ('email.ses_daily_cap', '200'),
  ('digest.morning', '{"on": true, "at": "07:30"}'),
  ('digest.eod', '{"on": true, "at": "17:30"}')
on conflict (key) do nothing;

-- Who gets a digest of this kind now: active people with two-step sign-in set up who own Almash or are an Admin of at
-- least one business, once per Toronto day, after the set time. Each comes with Today as they would see it.
create function app.digest_due(p_kind text, p_now timestamptz default now()) returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, public, pg_temp as $$
declare v_cfg jsonb; v_local timestamp := p_now at time zone 'America/Toronto'; v_day date := (p_now at time zone 'America/Toronto')::date;
begin
  if p_kind not in ('morning', 'eod') then raise exception 'That digest is not known.' using errcode = '22023'; end if;
  select value into v_cfg from hub.setting where key = 'digest.' || p_kind;
  if v_cfg is null or not coalesce((v_cfg ->> 'on')::boolean, false) or v_local::time < coalesce((v_cfg ->> 'at')::time, '07:30') then return '[]'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('staff_id', s.id, 'email', s.email, 'name', s.name, 'day', v_day,
           'dedupe_key', 'digest:' || p_kind || ':' || s.id || ':' || v_day, 'businesses', app.portal_today(s.id)) order by s.id)
      from hub.staff s
     where s.status = 'active' and s.totp_confirmed_at is not null
       and (s.is_owner or exists (select 1 from hub.membership m join hub.role_catalog rc on rc.business = m.business and rc.role = m.role
                                   where m.staff_id = s.id and m.status = 'active' and rc.is_admin))
       and not exists (select 1 from hub.email_outbox o where o.dedupe_key = 'digest:' || p_kind || ':' || s.id || ':' || v_day)), '[]');
end $$;

-- One rendered email into the queue. A dedupe key already used queues nothing (null back); a suppressed address is
-- kept as suppressed, never sent.
create function app.outbox_queue(p jsonb) returns uuid language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_id uuid; v_to citext := nullif(trim(p ->> 'to'), '');
begin
  insert into hub.email_outbox (staff_id, to_email, template, category, subject, html, text, dedupe_key, status)
  values ((p ->> 'staff_id')::uuid, v_to, p ->> 'template', coalesce(p ->> 'category', 'staff'), p ->> 'subject', p ->> 'html', p ->> 'text', nullif(p ->> 'dedupe_key', ''),
          case when exists (select 1 from hub.email_suppression x where x.address = v_to) then 'suppressed' else 'queued' end)
  on conflict (dedupe_key) do nothing
  returning id into v_id;
  return v_id;
end $$;

-- Due rows for the minute tick, with what the sender needs to decide (caps, the sender address).
create function app.outbox_due(p_limit int default 25) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select jsonb_build_object(
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'to', o.to_email, 'subject', o.subject, 'html', o.html, 'text', o.text, 'category', o.category, 'attempts', o.attempts) order by o.created_at)
                        from (select * from hub.email_outbox where status = 'queued' and next_at <= now() order by created_at limit least(greatest(p_limit, 1), 100)) o), '[]'),
    'suppressed', coalesce((select jsonb_agg(x.address) from hub.email_suppression x
                             where x.address in (select to_email from hub.email_outbox where status = 'queued' and next_at <= now())), '[]'),
    'ses_today', (select count(*) from hub.email_outbox where provider = 'ses' and sent_at >= date_trunc('day', now())),
    'ses_cap', coalesce((select (value #>> '{}')::int from hub.setting where key = 'email.ses_daily_cap'), 200),
    'from', coalesce((select value #>> '{}' from hub.setting where key = 'email.from'), 'Almash <team@almash.ca>'));
$$;

create function app.outbox_result(p_id uuid, p jsonb) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  case p ->> 'status'
    when 'sent' then update hub.email_outbox set status = 'sent', provider = 'ses', message_id = left(p ->> 'message_id', 200), sent_at = now(), error = null, attempts = attempts + 1 where id = p_id and status = 'queued';
    when 'retry' then update hub.email_outbox set attempts = attempts + 1, error = left(p ->> 'error', 300), next_at = coalesce((p ->> 'retry_at')::timestamptz, now() + interval '5 minutes') where id = p_id and status = 'queued';
    when 'failed' then update hub.email_outbox set status = 'failed', attempts = attempts + 1, error = left(p ->> 'error', 300) where id = p_id and status = 'queued';
    when 'suppressed' then update hub.email_outbox set status = 'suppressed' where id = p_id and status = 'queued';
    else raise exception 'That outcome is not known.' using errcode = '22023';
  end case;
end $$;

-- A bounce or complaint (SES webhook) or a person asking: no more staff email to that address.
create function app.email_suppress(p_address text, p_reason text) returns void language sql security definer set search_path = pg_catalog, public, pg_temp as $$
  insert into hub.email_suppression (address, reason) values (trim(p_address), p_reason) on conflict (address) do update set reason = excluded.reason, at = now();
  update hub.email_outbox set status = 'suppressed' where to_email = trim(p_address)::citext and status = 'queued';
$$;

-- Sent and stopped mail is kept 30 days, then removed (the minute tick).
create function app.outbox_purge() returns int language sql security definer set search_path = pg_catalog, public, pg_temp as $$
  with d as (delete from hub.email_outbox where status <> 'queued' and created_at < now() - interval '30 days' returning 1) select count(*)::int from d;
$$;

select app._lock_tables();
select app.attach_audit();
select app._grant_server();
