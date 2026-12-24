-- 30: the improvements (0041, REQ-115): health, goals, saved views, the week, a person's calls, teammates, own devices.
select test.suite('30 hub better');
select test.mk_business('lima'); select test.mk_business('mike');
select test.mk_staff('hb_own', true); select test.mk_staff('hb_ann'); select test.mk_staff('hb_sam');
select test.grant(test.id('staff:hb_ann'), 'lima', 'admin');
select test.grant(test.id('staff:hb_sam'), 'lima', 'support');

-- health
select app.health_save('lima', true, '{"version": "v1", "schema": "0042", "db_schema": "0042"}');
update hub.biz_health set since = now() - interval '2 days', version_at = now() - interval '2 days' where business = 'lima';
select app.health_save('lima', true, '{"version": "v1", "schema": "0042", "db_schema": "0042"}');
select test.ok('the same version keeps its deploy time', (select version_at < now() - interval '1 day' and since < now() - interval '1 day' from hub.biz_health where business = 'lima'));
select app.health_save('lima', false, '{"message": "The business could not be reached."}');
select test.ok('down starts a new time and keeps the last version', (select not up and since > now() - interval '1 minute' and version = 'v1' from hub.biz_health where business = 'lima'));
insert into hub.job_runs (job, business, started_at, finished_at, ok, note) values ('nightly-x', 'lima', now() - interval '2 hours', now() - interval '2 hours', true, null), ('nightly-x', 'lima', now(), now(), false, 'disk full'),
  ('nightly-y', 'lima', now() - interval '2 hours', now() - interval '2 hours', false, 'x'), ('nightly-y', 'lima', now(), now(), true, null);
select test.eq('only a job whose last run failed is failing', (select string_agg(f ->> 'job', ',') from jsonb_array_elements(app.brand_health(test.id('staff:hb_ann')) -> 0 -> 'failing') f), 'nightly-x');
select test.eq('an admin sees the health of their own business only', jsonb_array_length(app.brand_health(test.id('staff:hb_ann'))), 1);
select test.eq('a member who is not an admin sees none', app.brand_health(test.id('staff:hb_sam')), '[]'::jsonb);

-- goals
select test.throws('only the owner sets a goal', format('select app.goal_save(%L, ''lima'', ''CAD'', 100000)', test.id('staff:hb_ann')), 'owner');
select app.goal_save(test.id('staff:hb_own'), 'lima', 'cad', 3100000);
select app.sync_money('lima', jsonb_build_array(
  jsonb_build_object('day', app._today(), 'currency', 'CAD', 'gross_cents', 5000, 'refunds_cents', 0, 'fees_cents', 0, 'net_cents', 4000, 'payouts_cents', 0, 'outstanding_cents', 0, 'orders_count', 1),
  jsonb_build_object('day', (date_trunc('month', app._today()) - interval '1 month')::date, 'currency', 'CAD', 'gross_cents', 900, 'refunds_cents', 0, 'fees_cents', 0, 'net_cents', 800, 'payouts_cents', 0, 'outstanding_cents', 0, 'orders_count', 1)));
select test.eq('the goal, this month and the same days of last month', (select (g ->> 'goal_cents') || ' ' || (g ->> 'net_cents') || ' ' || (g ->> 'prev_cents') from jsonb_array_elements(app.portal_goals(test.id('staff:hb_ann'))) g), '3100000 4000 800');
select test.eq('support sees no goals', app.portal_goals(test.id('staff:hb_sam')), '[]'::jsonb);
select app.goal_save(test.id('staff:hb_own'), 'lima', 'CAD', 0);
select test.eq('zero takes the goal away', (select count(*) from hub.money_goal where business = 'lima'), 0::bigint);

-- saved views: mine only, filters only
select app.view_save(test.id('staff:hb_sam'), '/leads', 'Zed mine', 'business=lima&who=mine');
select test.eq('a view is its owner''s', jsonb_array_length(app.views_mine(test.id('staff:hb_sam'))) || '/' || jsonb_array_length(app.views_mine(test.id('staff:hb_ann'))), '1/0');
select test.throws('a word search is never saved', format('select app.view_save(%L, ''/leads'', ''x'', ''q=pat'')', test.id('staff:hb_sam')), 'at least one filter');
select test.throws('nor an address outside the hub''s lists', format('select app.view_save(%L, ''//evil'', ''x'', ''a=b'')', test.id('staff:hb_sam')), 'at least one filter');
select test.throws('nobody removes another person''s view', format('select app.view_drop(%L, %L)', test.id('staff:hb_ann'), (select id from hub.saved_view where staff_id = test.id('staff:hb_sam'))), 'gone');

-- the week
insert into hub.todo (business, ext_id, kind, title, status, url, opened_at, closed_at) values ('lima', 'w1', 'todo', 'Done last week', 'done', 'https://lima.example.test/', now() - interval '9 days', (app._week_of(now()) - 3)::timestamp at time zone 'America/Toronto');
select test.eq('the week counts what was closed in it', (app.week_summary(test.id('staff:hb_ann')) -> 'businesses' -> 0 ->> 'todos_done') || '/' || (app.week_summary(test.id('staff:hb_ann'), false) -> 'businesses' -> 0 ->> 'todos_done'), '1/0');
select test.eq('a member who is not an admin has no week', app.week_summary(test.id('staff:hb_sam')) -> 'businesses', '[]'::jsonb);
update hub.staff set totp_confirmed_at = now() where id = test.id('staff:hb_ann');
select test.eq('nobody gets the weekly email without asking for it', app.weekly_queue('2026-12-28 14:00+00'), 0);
select app.notify_set(test.id('staff:hb_ann'), '{"digest_morning": true, "digest_eod": true, "digest_weekly": true}');
select test.eq('not on a Tuesday', app.weekly_queue('2026-12-29 14:00+00'), 0);
select test.eq('on Monday morning, one', app.weekly_queue('2026-12-28 14:00+00'), 1);
select test.eq('and only one', app.weekly_queue('2026-12-28 15:00+00'), 0);
select test.ok('it holds counts and no amount', (select o.text !~ '\$' and o.text ~ 'To dos done' from hub.email_outbox o where o.template = 'staff_digest_weekly'));

-- teammates and calls
select test.eq('an admin sees who a lead can go to', (select count(*) from jsonb_array_elements(app.portal_team(test.id('staff:hb_ann')) -> 'lima') p where p ->> 0 in (test.id('staff:hb_ann')::text, test.id('staff:hb_sam')::text)), 2::bigint);
select test.eq('others see no list of staff', app.portal_team(test.id('staff:hb_sam')), '{}'::jsonb);
select test.ok('an admin picks from the roles of their own business', jsonb_array_length(app.hire_role_options(test.id('staff:hb_ann'))) > 0 and not exists (select 1 from jsonb_array_elements(app.hire_role_options(test.id('staff:hb_ann'))) r where r ->> 'business' <> 'lima'));
select test.eq('others have nobody to hire', app.hire_role_options(test.id('staff:hb_sam')), '[]'::jsonb);
insert into hub.person (id, display_name) values ('00000000-0000-4000-8000-0000000000b1', 'Quinn Caller');
select test.eq('no calls for a person outside your businesses', app.person_calls(test.id('staff:hb_ann'), '00000000-0000-4000-8000-0000000000b1'), '[]'::jsonb);

-- my devices
do $$
declare a uuid := test.mk_session(test.id('staff:hb_sam')); b uuid := test.mk_session(test.id('staff:hb_ann'));
begin
  update hub.session set aal = 'aal2' where id in (a, b);
  perform test.eq('my devices are mine', jsonb_array_length(app.my_sessions(test.id('staff:hb_sam'))), 1);
  perform test.throws('nobody signs out another person''s device', format('select app.my_session_end(%L, %L)', test.id('staff:hb_sam'), b), 'already signed out');
  perform app.my_session_end(test.id('staff:hb_sam'), a);
  perform test.eq('a device I sign out is out', app.session_get(a), null::jsonb);
end $$;
