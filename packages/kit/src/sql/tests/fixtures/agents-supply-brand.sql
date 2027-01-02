create function app._agent_supply(l app.lead) returns text language sql stable set search_path = pg_catalog, pg_temp as $$ select case when l.source = 'shops' then 'a print shop' end $$;
