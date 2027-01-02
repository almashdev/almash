-- follow-ups.sql.tmpl is part of a business (it reads its leads): this stands in for its watch.
create table app.follow_seen (at timestamptz not null);
create function app._agent_follow_watch(p_now timestamptz) returns void language sql security definer set search_path = pg_catalog, pg_temp as $$ insert into app.follow_seen values (p_now) $$;
alter table app.follow_seen enable row level security;
revoke all on app.follow_seen from public, anon, authenticated;
grant select on app.follow_seen to service_role;
revoke all on function app._agent_follow_watch(timestamptz) from public, anon, authenticated;
grant execute on function app._agent_follow_watch(timestamptz) to service_role;
