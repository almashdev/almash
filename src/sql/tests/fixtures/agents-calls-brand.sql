-- what a business writes before agents-calls.sql.tmpl: whose number this is. The newest lead, kept by sales.
create function app._agent_call_who(p_phone text) returns table (role text, conv text, words text)
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select 'sales', 'lead:' || l.id, 'Open their lead with read, id ' || l.id || '.' from app.lead l where l.phone = p_phone order by l.created_at desc, l.id limit 1 $$;
grant execute on function app._agent_call_who(text) to service_role;
