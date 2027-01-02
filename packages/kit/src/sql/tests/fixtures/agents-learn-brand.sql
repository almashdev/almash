-- What a business has before agents-learn: its live chats and app._agent_talk.
create table app.fx_chat (id text primary key, email text);
create table app.fx_talk (key text, ref text, email text, at timestamptz default now(), ours boolean, body text, name text);
alter table app.fx_chat enable row level security;
alter table app.fx_talk enable row level security;
grant select on app.fx_chat, app.fx_talk to service_role;
create function app._agent_talk(p_from timestamptz) returns table (key text, ref text, email text, at timestamptz, ours boolean, body text, name text)
language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select * from app.fx_talk t where t.at >= p_from $$;
