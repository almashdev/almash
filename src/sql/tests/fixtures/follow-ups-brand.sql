-- What a business has before follow-ups, after agents-learn-brand.sql: the day we last wrote to a lead, and its own rules for who is followed up.
alter table app.lead add column if not exists last_contact_at timestamptz;
create function app._agent_follow_ok(l app.lead) returns boolean language sql stable set search_path = pg_catalog, pg_temp as $$ select l.email like '%@follow.test' $$;
create function app._agent_follow_about(p_lead uuid) returns text language sql stable set search_path = pg_catalog, pg_temp as $$ select null::text $$;
create function app._agent_follow_last(p_email text, p_since timestamptz) returns timestamptz language sql stable set search_path = pg_catalog, pg_temp as $$ select null::timestamptz $$;
create function app._agent_follow_site(p_email text, p_since timestamptz) returns table (at timestamptz) language sql stable set search_path = pg_catalog, pg_temp as $$ select null::timestamptz where false $$;
-- what follow-watch-tick-brand.sql stood in for
drop function app._agent_follow_watch(timestamptz), app._agent_follow_due(timestamptz);
