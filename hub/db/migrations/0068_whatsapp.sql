-- 0068_whatsapp: WhatsApp on the shared line, and a message to one of our own people (REQ-162). See docs/changes/hub-0068.md.
-- Tests: hub/db/tests/53_whatsapp.sql. A WhatsApp message is a text that came another way: the same thread, so STOP, the waiting list, who answers and the
-- limits are the ones of texts. Only the door a text leaves by is new:
--   1. Their last message came by WhatsApp in the last 24 hours: ours goes there. Refused or failed: it goes as a text at once. No answer from the
--      provider: nobody knows whether it went, so it waits for the delivery report, and goes as a text after 5 minutes without one.
--   2. Whoever writes one can choose WhatsApp (by: whatsapp). Later than 24 hours after their last WhatsApp, Meta takes only a template it approved.
--      Only to somebody we know or who wrote to us, never after STOP. Not delivered in 15 minutes: it goes as a text. Marketing never goes by WhatsApp.
--   3. A business's alert to its staff (app.comms_staff_request) names the person, never a number: WhatsApp first, a text when it is not delivered in 5
--      minutes. It is not a customer conversation: the phone inbox does not show it, nor what they write back. The business asks what became of it
--      (app.comms_staff_state) and sends its email when nothing arrived.
--   4. A question of an agent has numbered answers. No two questions on one phone have the same numbers, whatever business asks. It is never a text.
-- Off until the owner sets the number, the templates and the switch (comms.whatsapp) and the keys are on the server: every text goes as before.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into hub.setting (key, value) values ('comms.whatsapp', '{"on": false, "number": null, "staff_template": null, "open_template": null}'), ('comms.staff_messages_per_day', '60');

-- locks-ok: new columns with constant defaults
alter table hub.comms_event add column via text not null default 'sms' check (via in ('sms', 'whatsapp'));
alter table hub.comms_text_out add column via text not null default 'sms' check (via in ('sms', 'whatsapp')),
  add column want_whatsapp boolean not null default false,       -- whoever wrote it chose WhatsApp
  add column written boolean not null default false,             -- a person or an agent wrote it, not a fixed notice
  add column by_template boolean not null default false,
  add column delivered_at timestamptz, add column wa_failed_at timestamptz,
  add column try_at timestamptz not null default now(),         -- when it was last given out to be sent
  add column to_staff uuid references hub.staff on delete cascade,
  alter column thread_id drop not null,
  add constraint comms_text_out_to_whom check (thread_id is not null or to_staff is not null);
create index on hub.comms_text_out (to_staff, created_at desc);
create index comms_text_out_whatsapp on hub.comms_text_out (sent_at) where via = 'whatsapp' and status = 'sent' and delivered_at is null;
create index comms_text_out_staff_open on hub.comms_text_out (try_at) where to_staff is not null and status = 'approved';
create index comms_text_out_ext on hub.comms_text_out (ext_id) where ext_id is not null;
-- when a number last wrote on WhatsApp: Meta's 24 hours count from it. Staff who only answer questions have no thread, so it stands here
create table hub.comms_wa_window (e164 text primary key check (e164 ~ '^\+[1-9][0-9]{6,14}$'), in_at timestamptz not null);
-- each message of a delivery once; and, as 'st:<id>', what WhatsApp said about one of ours (fate), which can be here before our own note of the send
create table hub.comms_wa_seen (ext_id text primary key check (length(ext_id) between 1 and 128), at timestamptz not null default now(), fate text check (fate in ('delivered', 'read', 'failed')));
create table hub.comms_ask (
  id          uuid primary key default gen_random_uuid(),
  text_out_id uuid not null unique references hub.comms_text_out on delete cascade,
  business    text not null references hub.business,
  staff_id    uuid not null references hub.staff on delete cascade,
  question_id uuid not null,
  phone       text not null,
  title       text not null,
  options     int not null check (options between 0 and 8),
  allow_text  boolean not null,
  first_no    int,                                  -- null: nothing to answer here, it only links
  slots       int not null default 0,               -- own words included
  created_at  timestamptz not null default now(),
  closed_at   timestamptz                           -- answered, or not needed any more
);
create index on hub.comms_ask (phone, created_at desc);
create index on hub.comms_ask (business);
create index on hub.comms_ask (staff_id);
insert into app.audit_exempt (table_name, why) values ('comms_wa_window', 'when a number last wrote on WhatsApp'), ('comms_wa_seen', 'each WhatsApp delivery once, kept 14 days'),
  ('comms_ask', 'which numbers answer which question; the business audits the answer');

-- ---- the door
create function app._wa_ready() returns boolean language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce((v ->> 'on')::boolean, false) and v ->> 'number' is not null from (select app._setting('comms.whatsapp') as v) s $$;
-- Meta's window is 24 hours from their last message there; 10 minutes are kept in hand
create function app._wa_open(p_e164 text) returns boolean language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select exists (select 1 from hub.comms_wa_window w where w.e164 = p_e164 and w.in_at > now() - interval '23 hours 50 minutes') $$;
-- A sign-in or signing code is kept with its digits hidden (0064). A template and the text after WhatsApp take the words we kept, so they would bring
-- 000000: such a message is always a text
create function app._wa_code(p_body text) returns boolean language sql immutable set search_path = pg_catalog, pg_temp as $$ select coalesce(app._code_hidden(p_body) ~ '(?<![0-9])000000(?![0-9])', false) $$;
-- how one message to a thread can go by WhatsApp: open, template, or null (as a text)
create function app._wa_way(p_thread uuid, p_chosen boolean, p_written boolean, p_body text) returns text language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare t hub.phone_thread; v_last text;
begin
  if not app._wa_ready() or app._wa_code(p_body) then return null; end if;
  select * into t from hub.phone_thread where id = p_thread;
  if t.id is null or t.marketing_opt_out_at is not null then return null; end if;
  select e.via into v_last from hub.comms_event e where e.thread_id = t.id and e.channel = 'text' and e.direction = 'in' order by e.at desc limit 1;
  if (p_chosen or v_last = 'whatsapp') and app._wa_open(t.e164) then return 'open'; end if;
  if (p_chosen or (p_written and v_last = 'whatsapp')) and app._setting('comms.whatsapp') ->> 'open_template' is not null and length(p_body) <= 900
     and p_body !~* '\mreply stop\M'
     and (v_last is not null or t.person_id is not null or t.contact_name is not null or exists (select 1 from hub.phone_thread_match m where m.thread_id = t.id)) then return 'template'; end if;
  return null;
end $$;
-- WhatsApp was chosen and cannot be: say why, before anything is sent
create function app._wa_must(p_thread uuid, p_body text, p_kind text) returns void language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if p_kind <> 'marketing' and app._wa_way(p_thread, true, true, p_body) is not null then return; end if;
  raise exception '%', case when p_kind = 'marketing' then 'Marketing does not go by WhatsApp: send it as a text.'
    when not app._wa_ready() then 'WhatsApp is not connected yet: send it as a text.'
    when app._wa_code(p_body) then 'A sign-in or signing code does not go by WhatsApp: send it as a text.'
    when exists (select 1 from hub.phone_thread t where t.id = p_thread and t.marketing_opt_out_at is not null) then 'This number opted out (STOP), so no WhatsApp goes to it.'
    when app._setting('comms.whatsapp') ->> 'open_template' is null then 'They did not write on WhatsApp in the last 24 hours, and our template for a first message is not set yet: send it as a text.'
    when length(p_body) > 900 then 'A first WhatsApp message is at most 900 characters.'
    when p_body ~* '\mreply stop\M' then 'A sales message does not go this way on WhatsApp: send it as a text.'
    else 'We do not know this number and it never wrote to us: WhatsApp allows no first message.' end using errcode = '23P01';
end $$;
-- asked right before a message is sent: {via: sms} or {via: whatsapp, from, template, params}; a question that cannot go there: {via: none}
create function app.comms_door(p_id uuid) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare o hub.comms_text_out; v jsonb := coalesce(app._setting('comms.whatsapp'), '{}'); v_way text; v_template text; v_no constant jsonb := '{"via": "sms"}'; v_ask boolean;
begin
  select * into o from hub.comms_text_out where id = p_id;
  v_ask := o.about_kind = 'agent_question';
  if o.id is null or o.status <> 'approved' then return '{"via": "none"}'; end if;
  if o.kind = 'marketing' or o.wa_failed_at is not null or not app._wa_ready() then return case when v_ask then '{"via": "none"}' else v_no end; end if;
  if o.to_staff is not null then
    v_way := case when app._wa_open((select phone_e164 from hub.staff where id = o.to_staff)) then 'open' when v ->> 'staff_template' is not null then 'template' end;
    v_template := v ->> 'staff_template';
  else
    v_way := app._wa_way(o.thread_id, o.want_whatsapp, o.written, o.body);
    v_template := v ->> 'open_template';
  end if;
  if v_way is null then return case when v_ask then '{"via": "none"}' else v_no end; end if;
  return jsonb_build_object('via', 'whatsapp', 'from', v ->> 'number') || case when v_way = 'open' then '{}' else jsonb_build_object('template', v_template,
    -- a template variable takes no line break and no run of spaces
    'params', jsonb_build_array(left(btrim(regexp_replace(regexp_replace(o.body, '\s*\n\s*', case when v_ask then ' / ' else ' ' end, 'g'), '\s+', ' ', 'g')), 900))) end;
end $$;

-- What WhatsApp said about one of ours, by its id or by ours. 'wa-out:<our id>' stands where its id is not known: it did not answer, or gave none
create function app._wa_fate(p_id uuid, p_ext_id text) returns text language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select f.fate from hub.comms_wa_seen f where f.ext_id in ('st:' || p_ext_id, 'st:wa-out:' || p_id) and f.fate is not null order by f.fate = 'failed' limit 1 $$;
-- WhatsApp took it, or did not answer. This says nothing about Quo, so it ends no alert about texts
create function app.comms_wa_done(p_id uuid, p_ext_id text, p_template boolean) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare o hub.comms_text_out;
begin
  update hub.comms_text_out set status = 'sent', via = 'whatsapp', ext_id = left(p_ext_id, 128), by_template = coalesce(p_template, false), sent_at = now(), error = null,
         delivered_at = case when app._wa_fate(p_id, left(p_ext_id, 128)) in ('delivered', 'read') then now() end
   where id = p_id and status = 'approved' and p_ext_id is not null returning * into o;
  -- null: WhatsApp refused it, and it goes as a text
  if p_ext_id is null then update hub.comms_text_out set wa_failed_at = now() where id = p_id and status = 'approved'; return; end if;
  if o.id is null or o.to_staff is not null then return; end if;
  update hub.phone_thread set last_at = now() where id = o.thread_id;
  insert into hub.comms_event (thread_id, ext_id, channel, direction, at, status, text_length, body, via) values (o.thread_id, o.ext_id, 'text', 'out', now(), case when o.delivered_at is null then 'sent' else 'delivered' end, o.text_length, o.body, 'whatsapp')
  on conflict (ext_id) do nothing;
end $$;
-- one that WhatsApp did not deliver, as a text: {id, from, to, body} to send, or null. Never a question, never after STOP, once
create function app._wa_to_text(p_id uuid) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare o hub.comms_text_out; v_to text; v_why text;
begin
  select * into o from hub.comms_text_out where id = p_id and via = 'whatsapp' and status = 'sent' and wa_failed_at is null and delivered_at is null for update;
  if not found then return null; end if;
  v_to := coalesce((select phone_e164 from hub.staff where id = o.to_staff and status = 'active'), (select e164 from hub.phone_thread where id = o.thread_id));
  v_why := case when o.about_kind = 'agent_question' then 'WhatsApp did not deliver it. The question is in the app.' when v_to is null then 'No phone number on file.'
    when exists (select 1 from hub.phone_thread t where t.e164 = v_to and t.marketing_opt_out_at is not null) then 'WhatsApp did not deliver it, and they asked for no more messages.'
    when o.sent_at < now() - interval '1 day' then 'WhatsApp did not deliver it, and it is too old for a text.' end;
  update hub.comms_event set status = 'failed' where ext_id = o.ext_id and via = 'whatsapp';
  update hub.comms_text_out set wa_failed_at = now(), try_at = now(), via = 'sms', ext_id = null, sent_at = null, status = case when v_why is null then 'approved' else 'failed' end, error = v_why where id = o.id;
  return case when v_why is null then jsonb_build_object('id', o.id, 'from', (select e164 from hub.comms_line where id = o.line_id), 'to', v_to, 'body', o.body) end;
end $$;
-- What WhatsApp says about one of ours: {id, status, out}. out is our own id, from the address we gave with the message. It is written down whatever we
-- know of the message yet. failed: a text has to go now (app.comms_wa_due gives it, and gives it in the next minute when this process stops here)
create function app.comms_wa_status(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare o hub.comms_text_out; v text := p ->> 'status'; v_ext text := left(p ->> 'id', 120); v_out uuid := case when p ->> 'out' ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then (p ->> 'out')::uuid end; k text;
begin
  if v_ext is null or v is null or v not in ('delivered', 'read', 'failed') then return '{"found": false}'; end if;
  foreach k in array array_remove(array['st:' || v_ext, 'st:wa-out:' || v_out], null) loop
    insert into hub.comms_wa_seen (ext_id, fate) values (k, v) on conflict (ext_id) do update set fate = excluded.fate, at = now() where hub.comms_wa_seen.fate = 'failed';
  end loop;
  select * into o from hub.comms_text_out where via = 'whatsapp' and ext_id in (v_ext, 'wa-out:' || v_out) for update;
  if o.id is null then return '{"found": false}'; end if;
  if o.ext_id <> v_ext then
    update hub.comms_event set ext_id = v_ext where ext_id = o.ext_id;
    update hub.comms_text_out set ext_id = v_ext where id = o.id;
  end if;
  if v <> 'failed' then
    update hub.comms_text_out set delivered_at = coalesce(delivered_at, now()) where id = o.id;
    update hub.comms_event set status = 'delivered' where ext_id = v_ext and status = 'sent';
  end if;
  return jsonb_build_object('found', true, 'failed', v = 'failed' and o.delivered_at is null);
end $$;
-- Every minute, and at once after a failure: what goes as a text now. WhatsApp said it failed; or nobody received it, to our own people and when
-- WhatsApp did not answer after 5 minutes, a first message to anybody after 15
create function app.comms_wa_due() returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r record; v jsonb; v_out jsonb := '[]';
begin
  -- the send to one of our people stopped before its end: it is not sent late, the business sends its email
  update hub.comms_text_out set status = 'failed', error = 'It stopped before it was sent.' where to_staff is not null and status = 'approved' and try_at < now() - interval '5 minutes';
  for r in select o.id from hub.comms_text_out o where o.via = 'whatsapp' and o.status = 'sent' and o.delivered_at is null and o.wa_failed_at is null and o.sent_at > now() - interval '3 days'
              and (app._wa_fate(o.id, o.ext_id) = 'failed' or o.sent_at > now() - interval '2 hours'
                and case when o.to_staff is not null or o.ext_id like 'wa-out:%' then o.sent_at < now() - interval '5 minutes' else o.by_template and o.sent_at < now() - interval '15 minutes' end) order by o.sent_at limit 50 loop
    v := app._wa_to_text(r.id);
    if v is not null then v_out := v_out || v; end if;
  end loop;
  delete from hub.comms_wa_seen where at < now() - interval '14 days';
  delete from hub.comms_ask where created_at < now() - interval '60 days';
  return v_out;
end $$;

-- ---- to our own people
-- p: staff_id, body, urgent, ask {id, title, body, url, brand, options: [{label, note}], allow_text}. The number is the one on the person's own record.
create function app.comms_staff_request(p_business text, p_key text, p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare s hub.staff; o hub.comms_text_out; v_line hub.comms_line; v_thread hub.phone_thread; a jsonb := p -> 'ask'; v_body text := btrim(coalesce(p ->> 'body', '')); v_ask boolean := jsonb_typeof(p -> 'ask') = 'object';
  v_options jsonb; v_first int; v_slots int := 0; v_text boolean; v_head text; v_tail text;
begin
  if not app._line_biz(p_business) or not exists (select 1 from hub.business where slug = p_business and status <> 'paused') then raise exception 'That business does not use the shared line.' using errcode = '42501'; end if;
  select * into s from hub.staff where id = (p ->> 'staff_id')::uuid and status = 'active' and not is_demo;
  if not found or not (s.is_owner or exists (select 1 from hub.membership m where m.staff_id = s.id and m.business = p_business and m.status = 'active')) then
    raise exception 'That person does not work for this business.' using errcode = '42501'; end if;
  if s.phone_e164 is null then raise exception 'No phone number on file for this person.' using errcode = '23P01'; end if;
  select * into o from hub.comms_text_out where business = p_business and idem_key = p_key for update;
  if found then
    if o.status = 'approved' and o.try_at < now() - interval '5 minutes' then raise exception 'It stopped before it was sent.' using errcode = '23P01'; end if;
    if o.status = 'failed' and o.created_at > now() - interval '30 minutes' and coalesce(o.error, '') ~* 'out of credits|slow down|key is not set|refused our key' then
      update hub.comms_text_out set status = 'approved', error = null, try_at = now() where id = o.id;
      return jsonb_build_object('send', true, 'id', o.id, 'from', (select e164 from hub.comms_line where id = o.line_id), 'to', s.phone_e164, 'body', o.body);
    end if;
    if o.status = 'failed' then raise exception '%', coalesce(o.error, 'It was not sent.') using errcode = '23P01'; end if;
    return jsonb_build_object('send', false, 'id', o.id, 'status', o.status, 'via', o.via);
  end if;
  select * into v_line from hub.comms_line order by created_at, id limit 1;
  if not found then raise exception 'The shared line is not set up yet.' using errcode = '42501'; end if;
  select * into v_thread from hub.phone_thread where line_id = v_line.id and e164 = s.phone_e164;
  if v_thread.marketing_opt_out_at is not null then raise exception 'This number opted out of texts (STOP).' using errcode = '23P01'; end if;
  if length(v_body) not between 1 and 1000 then raise exception 'The message is empty or too long.' using errcode = '22023'; end if;
  if not app.rate_check('staff-message:' || s.id, coalesce((app._setting('comms.staff_messages_per_day') #>> '{}')::int, 60), interval '1 day') then raise exception 'This person had today''s number of messages.' using errcode = '23P01'; end if;
  if v_ask then
    v_options := case when jsonb_typeof(a -> 'options') = 'array' then a -> 'options' else '[]' end;
    v_text := coalesce((a ->> 'allow_text')::boolean, false);
    if (a ->> 'id') is null or jsonb_array_length(v_options) > 8 or coalesce(a ->> 'url', '') !~ '^https://' then raise exception 'A question has an id, a link and at most 8 answers.' using errcode = '22023'; end if;
    perform pg_advisory_xact_lock(hashtext('ask:' || s.phone_e164));      -- two questions at once never get the same numbers
    v_slots := jsonb_array_length(v_options) + v_text::int;
    -- the lowest numbers that no question of the last day, and none still open, has on this phone; used before: the longest ago. None: only the link
    if v_slots > 0 then
      select c into v_first from generate_series(1, 100 - v_slots) c
        left join lateral (select max(w.created_at) as at, bool_or(w.created_at > now() - interval '1 day' or (w.closed_at is null and w.created_at > now() - interval '7 days')) as busy
                             from hub.comms_ask w where w.phone = s.phone_e164 and w.first_no < c + v_slots and w.first_no + w.slots > c) u on true
       where not coalesce(u.busy, false) order by case when u.at > now() - interval '7 days' then u.at end nulls first, c limit 1;
    end if;
    if v_first is null then v_slots := 0; end if;
    v_head := concat(case when (p ->> 'urgent')::boolean then 'Urgent. ' end, nullif(a ->> 'brand', '') || ': ', left(coalesce(a ->> 'title', v_body), 300));
    v_tail := concat_ws(E'\n',
      case when v_first is not null then (select string_agg(format('%s. %s%s', v_first + x.n - 1, left(x.v ->> 'label', 60), coalesce(' (' || left(nullif(x.v ->> 'note', ''), 60) || ')', '')), E'\n' order by x.n) from jsonb_array_elements(v_options) with ordinality x(v, n)) end,
      case when v_first is not null and v_text then format('%s. Something else: send %s: and your words', v_first + v_slots - 1, v_first + v_slots - 1) end,
      case when v_first is not null then 'Answer with the number.' else 'Answer it here:' end, left(a ->> 'url', 200));
    -- what it found is cut before an answer is: a template takes 900 characters
    v_body := concat_ws(E'\n', v_head, nullif(left(coalesce(a ->> 'body', ''), greatest(0, 850 - length(v_head) - length(v_tail))), ''), v_tail);
  end if;
  insert into hub.comms_text_out (business, idem_key, thread_id, line_id, kind, text_length, signed_by, about_kind, about_id, body, to_staff)
  values (p_business, p_key, v_thread.id, v_line.id, 'transactional', length(v_body), left((select name from hub.business where slug = p_business), 40), case when v_ask then 'agent_question' else 'staff_alert' end, coalesce(a ->> 'id', p_key), v_body, s.id)
  returning * into o;
  if v_ask then insert into hub.comms_ask (text_out_id, business, staff_id, question_id, phone, title, options, allow_text, first_no, slots)
    values (o.id, p_business, s.id, (a ->> 'id')::uuid, s.phone_e164, left(coalesce(a ->> 'title', v_body), 300), jsonb_array_length(v_options), v_text, v_first, v_slots); end if;
  return jsonb_build_object('send', true, 'id', o.id, 'from', v_line.e164, 'to', s.phone_e164, 'body', v_body);
end $$;
-- What became of them, for the business that asks: [{key, state: waiting | arrived | failed, channel, error}]. failed: its email goes now
create function app.comms_staff_state(p_business text, p_keys text[]) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('key', o.idem_key, 'state', case when o.status = 'failed' then 'failed' when o.delivered_at is not null then 'arrived' else 'waiting' end,
      'channel', case when o.via = 'whatsapp' then 'whatsapp' else 'text' end, 'error', case when o.status = 'failed' then o.error end) order by o.created_at), '[]')
    from hub.comms_text_out o where o.business = p_business and o.idem_key = any (p_keys[1:200]) and o.to_staff is not null $$;
-- opened in the app since: no text follows, and its numbers can be used again
create function app.comms_staff_off(p_business text, p_keys text[]) returns int language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare n int;
begin
  update hub.comms_ask a set closed_at = now() from hub.comms_text_out o where o.id = a.text_out_id and o.business = p_business and o.idem_key = any (p_keys) and o.to_staff is not null and a.closed_at is null;
  update hub.comms_text_out set delivered_at = now() where business = p_business and idem_key = any (p_keys) and to_staff is not null and via = 'whatsapp' and status = 'sent' and delivered_at is null;
  get diagnostics n = row_count;
  return n;
end $$;

-- ---- what comes in
-- A WhatsApp message that may answer a question. Null: it does not, and goes on as any other message. {reply}: a word back. {ask}: the answer
create function app._wa_answer(p_phone text, p_text text) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_text text := btrim(translate(coalesce(p_text, ''), chr(65039) || chr(8419), '')); m text[]; v_no int; v_rest text; w hub.comms_ask; v_free int;      -- the number emoji
begin
  if v_text = '' or not exists (select 1 from hub.comms_ask x where x.phone = p_phone and x.first_no is not null) then return null; end if;
  m := regexp_match(v_text, '^[\s(#*"]*([0-9]{1,2})(?:\s*([.,:;)])(?!\s*[0-9])\s*|\s+|$)(.*)$');      -- "1-2 days", "4-door" and "10:30 works" are sentences
  if m is null then m := regexp_match(v_text, '^([0-9]{1,2})\s*(,|&|\+)\s*([0-9]{1,2})$'); end if;      -- "1, 2": told to send one
  if m is null then
    -- a plain yes or no, while a question waits for its number
    if v_text !~* '^\W*(yes|yeah|yep|no|nope|ok|okay|sure|go ahead|do it)( please)?\W*$' then return null; end if;
    select x.* into w from hub.comms_ask x where x.phone = p_phone and x.first_no is not null and x.closed_at is null and x.created_at > now() - interval '12 hours' order by x.created_at desc limit 1;
    if w.id is null then return null; end if;
    return jsonb_build_object('reply', format('Nothing is decided yet. For "%s", send the number of the answer: %s to %s.', w.title, w.first_no, w.first_no + w.slots - 1));
  end if;
  v_no := m[1]::int; v_rest := case when m[3] ~ '[[:alnum:]]' then btrim(m[3]) else '' end;
  select x.* into w from hub.comms_ask x where x.phone = p_phone and v_no between x.first_no and x.first_no + x.slots - 1 and x.created_at > now() - interval '7 days' order by x.created_at desc limit 1;
  -- the person it was sent to still works there, and the number is still theirs
  if w.id is null or not exists (select 1 from hub.staff s where s.id = w.staff_id and s.status = 'active' and s.phone_e164 = p_phone
       and (s.is_owner or exists (select 1 from hub.membership b where b.staff_id = s.id and b.business = w.business and b.status = 'active'))) then return null; end if;
  v_free := case when w.allow_text then w.first_no + w.slots - 1 end;
  if w.closed_at is not null and v_rest <> '' and m[2] is distinct from ':' then return null; end if;      -- a sentence, and nothing waits
  if v_rest ~ '^[^[:alnum:]]*[0-9]{1,2}[^[:alnum:]]*$' then return '{"reply": "One number in each message, please. Nothing is decided yet."}'; end if;
  if v_no = v_free and length(v_rest) < 2 then return jsonb_build_object('reply', format('Send %s: and your answer in the same message.', v_no)); end if;
  -- an answer is the number alone. Words count only after "4:", where 4 is "Something else": "2 vans need a wash" and "1, maybe, let me call first" decide nothing
  if v_rest <> '' and not (v_no is not distinct from v_free and m[2] is not distinct from ':') then
    return jsonb_build_object('reply', concat(format('Nothing is decided yet. For "%s", send only the number', w.title), case when v_free is not null then format(', or %s: and your words', v_free) end, '. Was it something new? Send it again, starting with a word.'));
  end if;
  return jsonb_build_object('ask', jsonb_build_object('id', w.id, 'business', w.business, 'question_id', w.question_id, 'staff_id', w.staff_id,
    'option', case when v_no is distinct from v_free then v_no - w.first_no end, 'words', case when v_no is not distinct from v_free then v_rest end));
end $$;
create function app.comms_ask_done(p_id uuid) returns void language sql security definer set search_path = pg_catalog, public, pg_temp as $$
  update hub.comms_ask set closed_at = coalesce(closed_at, now()) where id = p_id $$;

-- One message of a verified delivery. p: ours, ext_id, direction, number, text, at, keyword, no_reply. {ignored}, {seen}, {recorded}, {reply, to}
-- or {ask, to}. A delivery that comes again does nothing twice; one that fails is rolled back whole, so the provider's next try works.
create function app.comms_wa_in(p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_ours text := app._setting('comms.whatsapp') ->> 'number'; v_number text := p ->> 'number'; v_in boolean := p ->> 'direction' = 'in'; v_line text; v jsonb; v_at timestamptz := least(coalesce((p ->> 'at')::timestamptz, now()), now()); v_staff uuid;
begin
  if v_ours is null or p ->> 'ours' is distinct from v_ours then return '{"ignored": "not our number"}'; end if;
  insert into hub.comms_wa_seen (ext_id) values (p ->> 'ext_id') on conflict do nothing;
  if not found then return '{"seen": true}'; end if;
  if v_number is null then
    if v_in then perform app._hub_alert('hub:whatsapp-hidden', 'warn', 'Somebody wrote on WhatsApp without showing a number', 'We cannot put it with a customer or answer it from here. Open WhatsApp on the phone to read and answer it.', '/phone'); end if;
    return '{"ignored": "no number"}';
  end if;
  if v_in then
    insert into hub.comms_wa_window (e164, in_at) values (v_number, v_at) on conflict (e164) do update set in_at = greatest(hub.comms_wa_window.in_at, excluded.in_at);
    if p ->> 'keyword' is null and app._wa_ready() then
      v := app._wa_answer(v_number, p ->> 'text');
      if v is not null then return v || jsonb_build_object('to', v_number, 'from', v_ours); end if;
    end if;
  end if;
  -- one of our own people is no customer: no conversation, no reply watch, no agent. They are told where to write, once in 12 hours. STOP and START count
  select s.id into v_staff from hub.staff s where s.phone_e164 = v_number and s.status = 'active' and not s.is_demo limit 1;
  if v_staff is not null and p ->> 'keyword' is null then
    if v_in and app._wa_ready() and app.rate_check('wa-staff-back:' || v_staff, 1, interval '12 hours') then
      return jsonb_build_object('reply', 'Nobody reads this chat: it only brings your alerts and takes the numbers that answer a question. Write to the team in the app, please.', 'to', v_number, 'from', v_ours);
    end if;
    return '{"ignored": "staff message"}';
  end if;
  select e164 into v_line from hub.comms_line order by created_at, id limit 1;
  return jsonb_build_object('recorded', app.comms_record(v_line, jsonb_build_object('ext_id', p ->> 'ext_id', 'channel', 'text', 'direction', p ->> 'direction', 'number', v_number, 'at', v_at,
    'status', case when v_in then 'received' else 'delivered' end, 'body', p ->> 'text', 'text_length', length(p ->> 'text'), 'keyword', p -> 'keyword', 'no_reply', p -> 'no_reply', 'via', 'whatsapp')));
end $$;

-- ---- the owner's card
create function app.whatsapp_get(p_staff uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select app._setting('comms.whatsapp') || jsonb_build_object('week', (select jsonb_build_object('whatsapp', count(*) filter (where via = 'whatsapp'), 'after', count(*) filter (where wa_failed_at is not null)) from hub.comms_text_out where created_at > now() - interval '7 days'))
   where exists (select 1 from hub.staff x where x.id = p_staff and x.is_owner and x.status = 'active') $$;
create function app.whatsapp_set(p_actor uuid, p jsonb) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v jsonb := jsonb_build_object('on', coalesce((p ->> 'on')::boolean, false), 'number', nullif(p ->> 'number', ''), 'staff_template', nullif(p ->> 'staff_template', ''), 'open_template', nullif(p ->> 'open_template', ''));
begin
  if v ->> 'number' !~ '^\+[1-9][0-9]{6,14}$' then raise exception 'That phone number is not valid.' using errcode = '22023'; end if;
  if v ->> 'staff_template' !~ '^[a-z0-9_]{1,100}$' or v ->> 'open_template' !~ '^[a-z0-9_]{1,100}$' then raise exception 'A template name has small letters, digits and _ only, as in Meta.' using errcode = '22023'; end if;
  if (v ->> 'on')::boolean and v ->> 'number' is null then raise exception 'Add the WhatsApp number first.' using errcode = '22023'; end if;
  perform app.setting_save(p_actor, 'comms.whatsapp', v);
end $$;

-- ---- the functions of texts
select pg_temp.patch_fn('app.comms_record(text,jsonb)'::regprocedure, $o$  select k.person_id into v_person from$o$,
  $n$  -- 0068: what Quo says about a message to our own people is no customer conversation. Whether it arrived is kept for the business that asks
  if p ->> 'channel' = 'text' and p ->> 'direction' = 'out' and v_status in ('delivered', 'failed') then
    update hub.comms_text_out o set delivered_at = case when v_status = 'delivered' then now() end, status = case when v_status = 'failed' then 'failed' else o.status end,
           error = case when v_status = 'failed' then 'The phone company did not deliver the text.' end
     where o.ext_id = p ->> 'ext_id' and o.to_staff is not null and o.via = 'sms' and o.status = 'sent' and o.delivered_at is null;
  end if;
  if p ->> 'channel' = 'text' and p ->> 'direction' = 'out' and exists (select 1 from hub.comms_text_out o join hub.staff s on s.id = o.to_staff
       where o.ext_id = p ->> 'ext_id' or (s.phone_e164 = v_e164 and o.body = p ->> 'body' and o.created_at > now() - interval '1 hour')) then return '{"ignored": "staff message"}'; end if;
  select k.person_id into v_person from$n$);
select pg_temp.patch_fn('app.comms_record(text,jsonb)'::regprocedure, $o$voicemail_text, voicemail_url, no_reply)$o$, $n$voicemail_text, voicemail_url, no_reply, via)$n$);
select pg_temp.patch_fn('app.comms_record(text,jsonb)'::regprocedure, $o$('stop', 'start', 'code', 'auto') then p ->> 'no_reply' end)$o$, $n$('stop', 'start', 'code', 'auto') then p ->> 'no_reply' end, case when p ->> 'via' = 'whatsapp' then 'whatsapp' else 'sms' end)$n$);

select pg_temp.patch_fn('app.comms_text_request(text,text,jsonb)'::regprocedure, $o$  insert into hub.comms_text_out (business, idem_key, thread_id, line_id, kind, text_length, signed_by, about_kind, about_id, body)$o$,
  $n$  if p ->> 'by' = 'whatsapp' then perform app._wa_must(v_thread.id, p ->> 'body', v_kind); end if;      -- 0068
  insert into hub.comms_text_out (want_whatsapp, written, business, idem_key, thread_id, line_id, kind, text_length, signed_by, about_kind, about_id, body)$n$);
select pg_temp.patch_fn('app.comms_text_request(text,text,jsonb)'::regprocedure, $o$  values (p_business, p_key, v_thread.id,$o$,
  $n$  values (coalesce(p ->> 'by' = 'whatsapp', false), not coalesce((p ->> 'auto')::boolean, false), p_business, p_key, v_thread.id,$n$);
select pg_temp.patch_fn('app.comms_reply_request(uuid,uuid,text,jsonb)'::regprocedure, $o$  insert into hub.comms_text_out (business,$o$,
  $n$  if p ->> 'by' = 'whatsapp' then perform app._wa_must(t.id, v_body, 'transactional'); end if;      -- 0068
  insert into hub.comms_text_out (want_whatsapp, written, business,$n$);
select pg_temp.patch_fn('app.comms_reply_request(uuid,uuid,text,jsonb)'::regprocedure, $o$  values (v_biz, p_key,$o$, $n$  values (coalesce(p ->> 'by' = 'whatsapp', false), true, v_biz, p_key,$n$);
select pg_temp.patch_fn('app.comms_text_done(uuid,text,text)'::regprocedure, $o$  update hub.phone_thread set last_at = now() where id = o.thread_id;$o$,
  $n$  if o.to_staff is not null then return; end if;      -- 0068: not a customer conversation
  update hub.phone_thread set last_at = now() where id = o.thread_id;$n$);

-- WhatsApp says nothing about texts or about a phone number
select pg_temp.patch_fn('app._text_fate()'::regprocedure, $o$  select * into t from hub.phone_thread where id = new.thread_id;$o$,
  $n$  if new.via = 'whatsapp' and new.direction = 'out' then return null; end if;      -- 0068
  select * into t from hub.phone_thread where id = new.thread_id;$n$);
select pg_temp.patch_fn('app._text_fate()'::regprocedure, $o$e.channel = 'text' and e.direction = 'out'$o$, $n$e.channel = 'text' and e.via = 'sms' and e.direction = 'out'$n$);
select pg_temp.patch_fn('app._staff_phone_check(uuid)'::regprocedure, $o$e.channel = 'text' and e.direction = 'out'$o$, $n$e.channel = 'text' and e.via = 'sms' and e.direction = 'out'$n$);

select pg_temp.patch_fn('app.comms_thread(uuid,uuid)'::regprocedure, $o$'contact_name', t.contact_name,$o$, $n$'contact_name', t.contact_name, 'whatsapp', app._wa_way(t.id, true, true, ''),$n$);
select pg_temp.patch_fn('app.comms_thread(uuid,uuid)'::regprocedure, $o$select e.id, e.channel, e.direction,$o$, $n$select e.id, e.channel, e.via, e.direction,$n$);
select pg_temp.patch_fn('app.comms_history(text,text,text)'::regprocedure, $o$e.channel, e.direction, e.status, e.at, e.duration$o$, $n$e.channel, e.via, e.direction, e.status, e.at, e.duration$n$);

select app._lock_tables();
select app.attach_audit();
-- _grant_server() would also open what 0028 closed: only the new ones
revoke all on function app._wa_ready(), app._wa_open(text), app._wa_way(uuid, boolean, boolean, text), app._wa_must(uuid, text, text), app._wa_to_text(uuid), app._wa_fate(uuid, text), app._wa_answer(text, text), app.comms_door(uuid),
  app.comms_wa_done(uuid, text, boolean), app.comms_wa_status(jsonb), app.comms_wa_due(), app.comms_staff_request(text, text, jsonb), app.comms_staff_off(text, text[]), app.comms_staff_state(text, text[]), app.comms_ask_done(uuid), app.comms_wa_in(jsonb),
  app.whatsapp_get(uuid), app.whatsapp_set(uuid, jsonb) from public;
grant execute on function app.comms_door(uuid), app.comms_wa_done(uuid, text, boolean), app.comms_wa_status(jsonb), app.comms_wa_due(), app.comms_staff_request(text, text, jsonb), app.comms_staff_off(text, text[]), app.comms_staff_state(text, text[]),
  app.comms_ask_done(uuid), app.comms_wa_in(jsonb), app.whatsapp_get(uuid), app.whatsapp_set(uuid, jsonb) to hub_app;
