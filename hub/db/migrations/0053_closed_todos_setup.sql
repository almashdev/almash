-- 0053 (REQ-154): a To do that was closed in a business that is not open yet is closed here too. The once a minute check of
-- 0047 reads the open businesses only, so the hub kept 314 closed TokenRocket To dos about one cause (its email address was
-- not confirmed) as open, and counted them in the morning email. docs/changes/hub-0053.md. Test: hub/db/tests/44_people_waiting.sql.
create function app.todo_businesses() returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce(jsonb_agg(b.slug order by b.slug), '[]') from hub.business b
   where b.status <> 'live' and exists (select 1 from hub.todo t where t.business = b.slug and t.status = 'open' and t.ext_id not like 'hub:%');
$$;
revoke all on function app.todo_businesses() from public;
grant execute on function app.todo_businesses() to hub_app;
