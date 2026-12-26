-- the three functions a brand writes before lead-email.sql.tmpl, over the kit's own lead table
create function app.lead_email_to(p_staff uuid, p_id text) returns text language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v text;
begin
  -- a brand names the roles that may write to a lead here
  if not exists (select 1 from app.staff s where s.id = p_staff and s.active and (s.owner or s.role in ('admin', 'sales'))) then raise exception 'This is for sales staff.' using errcode = '42501'; end if;
  select email into v from app.lead where id::text = p_id;
  if not found then raise exception 'That lead was not found.' using errcode = 'P0001'; end if;
  return v;
end $$;
create function app.lead_email_put(p_to text, p_subject text, p_html text, p_text text) returns void language sql security definer set search_path = app, pg_temp as $$
  insert into app.notification_outbox (to_address, subject, html, body_text, category) values (p_to, p_subject, p_html, p_text, 'transactional') $$;
create function app.lead_email_done(p_staff uuid, p_id text, p_subject text, p_body text) returns void language sql security definer set search_path = app, pg_temp as $$
  update app.lead set message = p_subject || ': ' || p_body, status = case when status = 'new' then 'contacted' else status end, owner_id = coalesce(owner_id, p_staff) where id::text = p_id $$;
-- the function a brand writes before lead-email-add.sql.tmpl
create function app.lead_email_added(p_staff uuid, p_id text, p_email text) returns void language sql security definer set search_path = app, pg_temp as $$
  update app.lead set email = p_email, message = 'Email address added' where id::text = p_id $$;
