-- 0009 comms text: businesses send texts through the hub's one shared line (inventory 10b). A business never holds the
-- phone provider's key and never sets a caller id of its own: it posts a signed request and the hub decides.
-- Rules: only the shared line's number may be named as the sender; STOP from a number blocks marketing texts from every
-- business while a transactional text about an open job or booking still goes; marketing keeps quiet hours; the same
-- idempotency key sends once. The text itself is never stored: only its length, kind and outcome.
-- New for Almash (CarmaCars had a dedicated number: 0085_quo_phone, 0096).
create table hub.comms_text_out (
  id          uuid primary key default gen_random_uuid(),
  business    text not null references hub.business,
  idem_key    text not null check (length(idem_key) between 8 and 128),
  thread_id   uuid not null references hub.phone_thread,
  line_id     text not null references hub.comms_line,
  kind        text not null check (kind in ('transactional', 'marketing')),
  text_length int not null check (text_length between 1 and 1600),
  signed_by   text not null check (length(signed_by) between 1 and 40),
  about_kind  text, about_id text,                              -- the open job, booking or lead a transactional text is about
  status      text not null default 'approved' check (status in ('approved', 'sent', 'failed')),
  ext_id      text, error text check (length(error) <= 300),
  created_at  timestamptz not null default now(), sent_at timestamptz,
  unique (business, idem_key)
);
create index on hub.comms_text_out (thread_id, created_at desc);
create index on hub.comms_text_out (line_id);
insert into app.audit_exempt values ('comms_text_out', 'a log of texts sent through the shared line');
insert into hub.setting (key, value) values ('comms.marketing_per_number_day', '1');

-- A business asks to send. Returns {send: true, id, from, to} once per key; a replay returns the first answer with
-- send false. Refusals raise with a code the route maps: 42501 not the shared line, 23P01 opted out or quiet hours.
-- p: to, from (optional: must be the shared line), kind, signed_by, text_length, about {kind, id}.
create function app.comms_text_request(p_business text, p_key text, p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_line hub.comms_line; v_to text := p ->> 'to'; v_kind text := coalesce(p ->> 'kind', 'transactional'); v_thread hub.phone_thread; o hub.comms_text_out;
  v_hours jsonb; v_now time; v_person uuid;
begin
  if not exists (select 1 from hub.business where slug = p_business and status <> 'paused') then raise exception 'That business cannot send texts.' using errcode = '42501'; end if;
  select * into o from hub.comms_text_out where business = p_business and idem_key = p_key;
  if found then return jsonb_build_object('send', false, 'id', o.id, 'status', o.status, 'replayed', true); end if;
  if p ->> 'from' is not null then
    select * into v_line from hub.comms_line where e164 = p ->> 'from';
    if not found then raise exception 'That number is not on the shared line. Businesses send only from the shared line.' using errcode = '42501'; end if;
  else
    select * into v_line from hub.comms_line order by created_at limit 1;
    if not found then raise exception 'The shared line is not set up yet.' using errcode = '42501'; end if;
  end if;
  if v_to is null or v_to !~ '^\+[1-9][0-9]{6,14}$' then raise exception 'That phone number is not valid.' using errcode = '22023'; end if;
  if v_kind not in ('transactional', 'marketing') then raise exception 'A text is transactional or marketing.' using errcode = '22023'; end if;
  if length(trim(coalesce(p ->> 'signed_by', ''))) = 0 then raise exception 'A text is signed with a person''s first name.' using errcode = '22023'; end if;
  if v_kind = 'transactional' and (p -> 'about' ->> 'id') is null then raise exception 'A transactional text names the open job, booking or lead it is about.' using errcode = '22023'; end if;
  select k.person_id into v_person from hub.person_key k where k.kind = 'phone' and k.value_norm = v_to;
  insert into hub.phone_thread as t (line_id, e164, person_id) values (v_line.id, v_to, v_person)
  on conflict (line_id, e164) do update set person_id = coalesce(t.person_id, excluded.person_id) returning * into v_thread;
  if v_kind = 'marketing' then
    -- STOP covers every business
    if v_thread.marketing_opt_out_at is not null then raise exception 'This number opted out of marketing texts (STOP). That covers every business.' using errcode = '23P01'; end if;
    select value into v_hours from hub.setting where key = 'alerts.text_hours';
    v_now := (now() at time zone coalesce(v_hours ->> 'tz', 'America/Toronto'))::time;
    if v_now < (v_hours ->> 'from')::time or v_now >= (v_hours ->> 'to')::time then raise exception 'Marketing texts wait for the morning (quiet hours).' using errcode = '23P01'; end if;
    if (select count(*) from hub.comms_text_out x where x.thread_id = v_thread.id and x.kind = 'marketing' and x.created_at > now() - interval '1 day')
       >= (select (value #>> '{}')::int from hub.setting where key = 'comms.marketing_per_number_day') then
      raise exception 'This number already had a marketing text today.' using errcode = '23P01';
    end if;
  end if;
  insert into hub.comms_text_out (business, idem_key, thread_id, line_id, kind, text_length, signed_by, about_kind, about_id)
  values (p_business, p_key, v_thread.id, v_line.id, v_kind, greatest(1, least(coalesce((p ->> 'text_length')::int, 1), 1600)), left(trim(p ->> 'signed_by'), 40), p -> 'about' ->> 'kind', p -> 'about' ->> 'id')
  returning * into o;
  return jsonb_build_object('send', true, 'id', o.id, 'from', v_line.e164, 'to', v_to, 'status', o.status, 'replayed', false);
end $$;

-- The provider's answer for a text the hub approved.
create function app.comms_text_done(p_id uuid, p_ext_id text, p_error text) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare o hub.comms_text_out;
begin
  update hub.comms_text_out set status = case when p_error is null then 'sent' else 'failed' end, ext_id = p_ext_id, error = left(p_error, 300), sent_at = case when p_error is null then now() end
   where id = p_id and status = 'approved' returning * into o;
  if o.id is null or p_error is not null then return; end if;
  update hub.phone_thread set last_at = now() where id = o.thread_id;
  insert into hub.comms_event (thread_id, ext_id, channel, direction, at, status, text_length)
  values (o.thread_id, coalesce(p_ext_id, 'out:' || o.id), 'text', 'out', now(), 'sent', o.text_length) on conflict (ext_id) do nothing;
end $$;

select app._lock_tables();
select app.attach_audit();
select app._grant_server();
