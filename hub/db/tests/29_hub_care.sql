-- 29: what running the hub as every role found (0034, REQ-116): who sees an approval in Unanswered and Search, who may
-- change a To do, whose decision an application is, a year of earnings, a feed with a bad row, snoozes that end, activity pages.
select test.suite('29 hub care');
select test.mk_business('kilo');
select test.mk_staff('kc_ann'); select test.mk_staff('kc_sam'); select test.mk_staff('kc_fin');
select test.grant(test.id('staff:kc_ann'), 'kilo', 'admin');
select test.grant(test.id('staff:kc_sam'), 'kilo', 'support');
select test.grant(test.id('staff:kc_fin'), 'kilo', 'finance');

select app.sync_approvals('kilo', jsonb_build_array(
  jsonb_build_object('id', 'content:k1', 'kind', 'content', 'title', 'Kestrel page', 'money', false, 'decide', 'hub', 'url', '/a', 'raised_at', now() - interval '3 days'),
  jsonb_build_object('id', 'refund:k2', 'kind', 'refund', 'title', 'Kestrel refund', 'money', true, 'decide', 'portal', 'role', 'support', 'url', '/a', 'raised_at', now() - interval '3 days'),
  jsonb_build_object('id', 'quote:k3', 'kind', 'quote', 'title', 'Kestrel quote', 'money', false, 'decide', 'hub', 'role', 'support', 'url', '/a', 'raised_at', now() - interval '3 days')));
select test.eq('Unanswered shows a member the approvals of their own role only', (select string_agg(r ->> 'id', ',') from jsonb_array_elements(app.portal_unanswered(test.id('staff:kc_sam')) -> 'approvals') r), 'quote:k3');
select test.eq('Search too', (select string_agg(r ->> 'id', ',') from jsonb_array_elements(app.portal_search(test.id('staff:kc_sam'), 'kestrel') -> 'approvals') r), 'quote:k3');
select test.eq('an admin still sees all three', jsonb_array_length(app.portal_search(test.id('staff:kc_ann'), 'kestrel') -> 'approvals'), 3);

-- one bad row and a list that is not a list: the rest arrives
select test.eq('a feed with bad rows brings the good ones', app.sync_changes('kilo', jsonb_build_object(
  'todos', jsonb_build_array(jsonb_build_object('id', null, 'title', 'no id', 'url', '/'), jsonb_build_object('id', 'kt1', 'title', 'For an admin', 'role', 'admin', 'url', '/t'),
                             jsonb_build_object('id', 'kt2', 'title', 'Bad date', 'due_at', 'soon', 'url', '/t'), jsonb_build_object('id', 'kt3', 'title', 'For support', 'role', 'support', 'url', '/t')),
  'alerts', 'none', 'counts', jsonb_build_object('open_leads', 4)), 'c1'), '{"todos": 3, "alerts": 0, "activity": 0, "left_out": 1}'::jsonb);
select test.ok('the stream counts as working and says what was left out', (select fail_count = 0 and cursor = 'c1' and last_error like '1 rows left out%' from hub.sync_state where business = 'kilo' and stream = 'changes'));
select test.ok('a date nobody can read is left empty', (select due_at is null from hub.todo where business = 'kilo' and ext_id = 'kt2'));
select app.sync_changes('kilo', '{}', 'c1');
select test.eq('what was left out stays an alert after the next good feed', (select string_agg(ext_id, ',') from hub.alert where business = 'kilo' and ext_id like 'hub:feed:%' and cleared_at is null), 'hub:feed:todo:?');

select test.throws('a member may not change a To do their role does not see', format('select app.todo_check(%L, ''kilo'', ''kt1'')', test.id('staff:kc_sam')), 'do not have access');
select test.throws('nor record a change to it', format('select app.todo_after_action(%L, ''kilo'', ''kt1'', ''todo.close'', ''{}'', '''', ''r'')', test.id('staff:kc_sam')), 'do not have access');
select app.todo_check(test.id('staff:kc_sam'), 'kilo', 'kt3');
select app.todo_after_action(test.id('staff:kc_sam'), 'kilo', 'kt3', 'todo.close', '{}', '', 'r');
select test.throws('a closed To do is not closed twice', format('select app.todo_check(%L, ''kilo'', ''kt3'')', test.id('staff:kc_sam')), 'already closed');

-- the hub's own To dos come back when the snooze ends
insert into hub.todo (business, ext_id, kind, title, status, url, opened_at) values ('kilo', 'hub:test:1', 'todo', 'Hub one', 'open', 'https://kilo.example.test/', now());
select app.todo_after_action(test.id('staff:kc_ann'), 'kilo', 'hub:test:1', 'todo.snooze', jsonb_build_object('until', now() + interval '2 hours'), '', 'r');
select app.tick_clean();
select test.eq('it stays away until then', (select status from hub.todo where ext_id = 'hub:test:1'), 'snoozed');
update hub.todo set snoozed_until = now() - interval '1 minute' where ext_id = 'hub:test:1';
select app.tick_clean();
select test.eq('and is open again after', (select status from hub.todo where ext_id = 'hub:test:1'), 'open');

-- applications: the hub's own applicant, and a business's item with the same kind of id
insert into hub.hire_candidate (id, business, role, name, email) values ('00000000-0000-4000-8000-0000000000a1', 'kilo', 'support', 'Pat Applicant', 'pat@example.test');
select app.sync_approvals('kilo', jsonb_build_array(jsonb_build_object('id', 'application:77', 'kind', 'application', 'title', 'A dealer applies', 'money', false, 'decide', 'hub', 'url', '/a', 'raised_at', now())));
select test.eq('the hub decides its own applicant', app.approval_check(test.id('staff:kc_ann'), 'kilo', 'application:00000000-0000-4000-8000-0000000000a1'), 'hire');
select test.eq('a business''s application goes to that business', app.approval_check(test.id('staff:kc_ann'), 'kilo', 'application:77'), 'hub');
select test.throws('a member who is not an admin decides neither', format('select app.approval_check(%L, ''kilo'', ''application:00000000-0000-4000-8000-0000000000a1'')', test.id('staff:kc_sam')), 'do not have access');

-- the money cursor: once a day the whole range
select test.eq('the old two-argument call still works', app.sync_money('kilo', '[]'), 0);
select test.eq('a new business has no money cursor yet', (select x ->> 'money_cursor' from jsonb_array_elements(app.sync_plan()) x where x ->> 'business' = 'kilo'), null);
select app.sync_money('kilo', jsonb_build_array(jsonb_build_object('day', app._today() - 200, 'currency', 'CAD', 'gross_cents', 100, 'refunds_cents', 0, 'fees_cents', 0, 'net_cents', 100, 'payouts_cents', 0, 'outstanding_cents', 0, 'orders_count', 1)), app._today()::text);
select app.sync_money('kilo', '[]');
select test.eq('a short read keeps the day of the last full read', (select cursor from hub.sync_state where business = 'kilo' and stream = 'money'), app._today()::text);
select test.throws('an answer that is not a list is refused', 'select app.sync_money(''kilo'', ''{"rows": 1}'')', 'must be a list');

-- activity: ids that arrived out of time order; two pages show every row once
insert into hub.activity (business, ext_id, at, actor_label, verb, object_kind, object_id, summary)
select 'kilo', 'ka' || i, now() - make_interval(mins => (i * 37) % 150), 'x', 'did', 'thing', '1', 'row ' || i from generate_series(1, 150) i;
select test.eq('every activity row is on exactly one page', (with a as (select r from jsonb_array_elements(app.portal_activity(test.id('staff:kc_ann'), 'kilo')) with ordinality x(r, o)),
  l as (select (r ->> 'id')::bigint as id from a order by (r ->> 'at')::timestamptz, (r ->> 'id')::bigint limit 1),
  b as (select r from jsonb_array_elements(app.portal_activity(test.id('staff:kc_ann'), 'kilo', null, (select id from l))) r)
  select count(distinct id) || '/' || count(*) from (select r ->> 'id' as id from a union all select r ->> 'id' from b) z), '150/150');
