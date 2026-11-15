-- 0010 unsubscribe: one click ends Almash marketing email for an address. Consent is withdrawn for Almash only (another
-- business's consent is its own record) and the address is suppressed for marketing here.
-- From CarmaCars 2520_r41_marketing_everyone / api/unsubscribe (the one-click rule), per-business consent added.
create function app.unsubscribe(p_email text) returns void language plpgsql security definer set search_path = app as $$
declare v text := lower(trim(p_email));
begin
  if v !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return; end if;
  insert into app.contact_consent (email, brand_id, channel, status, basis) values (v, 'almash', 'email', 'withdrawn', 'express');
  update app.lead set consent_marketing = false, updated_at = now() where email = v and consent_marketing;
  update app.notification_outbox set status = 'suppressed' where to_address = v and category = 'marketing' and status = 'queued';
  insert into app.activity (kind, summary, url, actor) values ('unsubscribe', 'Someone unsubscribed from Almash email.', '/staff', 'website');
end $$;
-- Whether Almash may send marketing email to an address: the newest consent record for Almash must be a grant.
create function app.may_market(p_email text) returns boolean language sql stable security definer set search_path = app as $$
  select coalesce((select c.status = 'granted' from app.contact_consent c where c.brand_id = 'almash' and c.channel = 'email' and c.email = lower(trim(p_email)) order by c.at desc, c.id desc limit 1), false) $$;
-- Marketing mail is queued only for an address that may be marketed to.
create or replace function app.outbox_queue(p jsonb) returns uuid language plpgsql security definer set search_path = app as $$
declare v_id uuid; v_cat text := coalesce(p->>'category', 'transactional');
begin
  if coalesce(p->>'to', '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'That email address is not valid.' using errcode = '22023'; end if;
  if v_cat = 'marketing' then
    if coalesce(app.setting_text('legal_entity'), '') = '' or coalesce(app.setting_text('mailing_address'), '') = '' then
      raise exception 'Set the legal entity and mailing address in Settings before sending marketing email.' using errcode = '22023';
    end if;
    if coalesce(p->>'unsubscribe_url', '') = '' then raise exception 'Marketing email needs an unsubscribe link.' using errcode = '22023'; end if;
    if not app.may_market(p->>'to') then raise exception 'That person has not agreed to Almash marketing email.' using errcode = '22023'; end if;
  end if;
  insert into app.notification_outbox (to_address, subject, html, body_text, category, unsubscribe_url, template, reply_to, lead_id, send_after)
  values (lower(p->>'to'), left(p->>'subject', 200), p->>'html', p->>'text', v_cat, nullif(p->>'unsubscribe_url', ''), p->>'template', nullif(p->>'reply_to', ''),
          nullif(p->>'lead_id', '')::uuid, coalesce((p->>'send_after')::timestamptz, now()))
  returning id into v_id;
  return v_id;
end $$;
revoke all on function app.unsubscribe(text), app.may_market(text) from public, anon, authenticated;
grant execute on function app.unsubscribe(text), app.may_market(text) to service_role;
update app.schema_marker set version = 10, applied_at = now();
