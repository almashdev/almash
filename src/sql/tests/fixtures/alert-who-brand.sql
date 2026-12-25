-- what a brand writes before alert-who.sql.tmpl, over the kit's own lead table
create function app.alert_about(p_url text) returns table (visitor text, email text, phone text) language sql stable security definer set search_path = app, pg_temp as $$
  select l.visitor, l.email, l.phone from app.lead l where l.id::text = substring(p_url from '^/staff/leads/([0-9a-f-]{36})')
  union all select substring(p_url from '^/staff/visitors\?v=([^&]+)'), null, null where p_url ~ '^/staff/visitors\?v=.' $$;
