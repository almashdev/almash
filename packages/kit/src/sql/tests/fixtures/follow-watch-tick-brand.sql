-- follow-ups.sql.tmpl is part of a business (it reads its leads) and goes on top at the end of bin/test-sql.sh. bin/test-sql.sh takes
-- its watch from there, word for word; the list of what is late is made up.
create table app.follow_late (due_at timestamptz not null);
create table app.follow_seen (at timestamptz not null);
create function app._agent_follow_due(p_now timestamptz) returns table (due_at timestamptz) language sql security definer set search_path = pg_catalog, pg_temp as $$ insert into app.follow_seen values (p_now); select due_at from app.follow_late $$;
alter table app.follow_late enable row level security;
alter table app.follow_seen enable row level security;
revoke all on app.follow_late, app.follow_seen from public, anon, authenticated;
grant select on app.follow_late, app.follow_seen to service_role;
revoke all on function app._agent_follow_due(timestamptz) from public, anon, authenticated;
grant execute on function app._agent_follow_due(timestamptz) to service_role;
