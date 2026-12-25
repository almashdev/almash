-- 05: the sync copies (D6) and the combined portal (6.6): visibility by membership and role, money for finance and
-- admin only, "not updating" after three failures, cleaned text and links.
select test.suite('05 portal and sync');

select test.mk_business('alpha');
select test.mk_business('bravo');
select test.mk_business('charly');
select test.mk_staff('fin_fay');
select test.mk_staff('sup_sam');
select test.mk_staff('boss_bea', true);
select test.grant(test.id('staff:fin_fay'), 'alpha', 'finance');
select test.grant(test.id('staff:fin_fay'), 'bravo', 'support');
select test.grant(test.id('staff:sup_sam'), 'alpha', 'support');

set role hub_app;
select test.eq('first sync applies to-dos, alerts and activity', app.sync_changes('alpha', jsonb_build_object(
  'todos', jsonb_build_array(
     jsonb_build_object('id', 't1', 'kind', 'lead', 'title', 'Call back jane@example.test at +1 416 555 0100', 'priority', 1, 'status', 'open', 'url', '/admin/leads/1', 'opened_at', '2026-11-01T10:00:00Z'),
     jsonb_build_object('id', 't2', 'kind', 'refund', 'title', 'Approve a refund', 'priority', 2, 'role', 'finance', 'status', 'open', 'url', 'javascript:alert(1)', 'opened_at', '2026-11-01T11:00:00Z'),
     jsonb_build_object('id', 't3', 'kind', 'order', 'title', 'Pack order', 'priority', 3, 'role', 'support', 'status', 'open', 'url', 'https://evil.example.test/x', 'assignee_staff_id', test.id('staff:sup_sam'), 'opened_at', '2026-11-01T12:00:00Z')),
  'alerts', jsonb_build_array(jsonb_build_object('id', 'a1', 'severity', 'urgent', 'title', 'Payment failed', 'url', '/admin/money', 'raised_at', '2026-11-02T10:00:00Z'),
                              jsonb_build_object('id', 'hub:sync:changes', 'severity', 'info', 'title', 'forged', 'url', '/', 'raised_at', '2026-11-02T10:00:00Z')),
  'activity', jsonb_build_array(jsonb_build_object('id', 'x1', 'at', '2026-11-02T09:00:00Z', 'actor_label', 'Sam', 'verb', 'closed', 'object_kind', 'order', 'object_id', '17', 'summary', 'Closed order 17')),
  'counts', jsonb_build_object('open_leads', 4, 'open_orders', 2, 'Bad Key', 9)), 'cursor-1'), '{"todos": 3, "alerts": 1, "activity": 1, "left_out": 0}'::jsonb);
reset role;

select test.eq('emails and phone numbers are removed from titles', (select title from hub.todo where business = 'alpha' and ext_id = 't1'), 'Call back [email] at [phone]');
select test.eq('a path link is put on the business''s own site', (select url from hub.todo where ext_id = 't1'), 'https://alpha.example.test/admin/leads/1');
select test.eq('a javascript: link becomes the site''s home page', (select url from hub.todo where ext_id = 't2'), 'https://alpha.example.test/');
select test.eq('a link to another host becomes the site''s home page', (select url from hub.todo where ext_id = 't3'), 'https://alpha.example.test/');
select test.eq('a business cannot write the hub''s own alerts', (select count(*) from hub.alert where ext_id like 'hub:%'), 0::bigint);
select test.eq('only well-formed metric names are kept', (select string_agg(metric, ',' order by metric) from hub.count_now where business = 'alpha'), 'open_leads,open_orders');
select test.eq('the assignee is linked to the hub staff id', (select assignee from hub.todo where ext_id = 't3'), test.id('staff:sup_sam'));
select test.eq('the cursor is kept', (select cursor from hub.sync_state where business = 'alpha' and stream = 'changes'), 'cursor-1');

-- visibility
set role hub_app;
select test.eq('finance in alpha sees the untagged and the finance to-do, not support''s',
  (select string_agg(x ->> 'id', ',' order by x ->> 'id') from jsonb_array_elements(app.portal_todos(test.id('staff:fin_fay'), null, null, null, 'open')) x), 't1,t2');
select test.eq('support in alpha sees the untagged and the support to-do',
  (select string_agg(x ->> 'id', ',' order by x ->> 'id') from jsonb_array_elements(app.portal_todos(test.id('staff:sup_sam'), null, null, null, 'open')) x), 't1,t3');
select test.eq('the owner sees all three', jsonb_array_length(app.portal_todos(test.id('staff:boss_bea'), null, null, null, 'open')), 3);
select test.eq('filter: assigned to me', (select string_agg(x ->> 'id', ',') from jsonb_array_elements(app.portal_todos(test.id('staff:sup_sam'), null, null, 'me', 'open')) x), 't3');
select test.eq('Today has one column per business with a membership',
  (select string_agg(x ->> 'slug', ',' order by x ->> 'slug') from jsonb_array_elements(app.portal_today(test.id('staff:fin_fay'))) x), 'alpha,bravo');
select test.eq('Today for the owner has every business', jsonb_array_length(app.portal_today(test.id('staff:boss_bea')))::bigint, jsonb_array_length(app.portal_businesses(test.id('staff:boss_bea')))::bigint);
select test.eq('Today has the tiles'' counts', (select x -> 'counts' ->> 'open_leads' from jsonb_array_elements(app.portal_today(test.id('staff:sup_sam'))) x), '4');
select test.eq('the urgent alert is on Today', (select x -> 'alerts' -> 0 ->> 'title' from jsonb_array_elements(app.portal_today(test.id('staff:sup_sam'))) x), 'Payment failed');
select test.eq('portal_me counts the unseen alert', (app.portal_me(test.id('staff:sup_sam')) ->> 'unseen_alerts')::int, 1);
-- opening one alert (the link, REQ-112) marks that one, once, for that person and nobody else
select (app.portal_me(test.id('staff:boss_bea')) ->> 'unseen_alerts')::int as before \gset
select test.eq('the owner opens the alert', app.alert_mark_seen(test.id('staff:boss_bea'), 'alpha', (select x ->> 'id' from jsonb_array_elements(app.portal_alerts(test.id('staff:sup_sam'), true)) x where x ->> 'title' = 'Payment failed')), 1);
select test.eq('one less for the owner', :before - (app.portal_me(test.id('staff:boss_bea')) ->> 'unseen_alerts')::int, 1);
select test.eq('the menu says the same number', (app.portal_badges(test.id('staff:boss_bea')) ->> 'unseen_alerts')::int, (app.portal_me(test.id('staff:boss_bea')) ->> 'unseen_alerts')::int);
select test.eq('and support still has it', (app.portal_me(test.id('staff:sup_sam')) ->> 'unseen_alerts')::int, 1);
select test.eq('marking all seen', app.alert_mark_seen(test.id('staff:sup_sam')), 1);
select test.eq('then nothing is unseen', (app.portal_me(test.id('staff:sup_sam')) ->> 'unseen_alerts')::int, 0);
select test.eq('activity for a member', jsonb_array_length(app.portal_activity(test.id('staff:sup_sam'))), 1);
select test.eq('no activity of a business without a membership', jsonb_array_length(app.portal_activity(test.id('staff:sup_sam'), 'bravo')), 0);

-- money
select app.sync_money('alpha', jsonb_build_array(
  jsonb_build_object('day', (now() at time zone 'America/Toronto')::date, 'currency', 'cad', 'gross_cents', 10000, 'refunds_cents', 0, 'fees_cents', 300, 'net_cents', 9700, 'payouts_cents', 0, 'outstanding_cents', 500, 'orders_count', 2)));
select test.eq('finance sees alpha''s money on Today', (select x -> 'money' -> 'today' -> 0 ->> 'net_cents' from jsonb_array_elements(app.portal_today(test.id('staff:fin_fay'))) x where x ->> 'slug' = 'alpha'), '9700');
select test.eq('support sees no money', (select x -> 'money' from jsonb_array_elements(app.portal_today(test.id('staff:sup_sam'))) x where x ->> 'slug' = 'alpha'), 'null'::jsonb);
select test.eq('the Money page for support is empty', app.portal_money(test.id('staff:sup_sam'), date '2026-01-01', date '2027-12-31') -> 'totals', '[]'::jsonb);
select test.eq('the Money page for finance has alpha in CAD', (select (x ->> 'business') || ':' || (x ->> 'currency') || ':' || (x ->> 'net_cents') from jsonb_array_elements(app.portal_money(test.id('staff:fin_fay'), date '2026-01-01', date '2027-12-31') -> 'totals') x), 'alpha:CAD:9700');

-- an action sent through the hub updates the copy at once and is audited
select app.todo_after_action(test.id('staff:sup_sam'), 'alpha', 't3', 'todo.close', '{}', 'biz-audit-1', 'req-1');
select test.eq('a closed to-do leaves the open list', (select string_agg(x ->> 'id', ',') from jsonb_array_elements(app.portal_todos(test.id('staff:sup_sam'), null, null, null, 'open')) x), 't1');
select test.throws('no action in a business without a membership', format('select app.todo_after_action(%L, ''bravo'', ''t1'', ''todo.close'', ''{}'', ''a'', ''r'')', test.id('staff:sup_sam')), 'No access');
reset role;
select test.ok('action_sent is audited with the business''s audit id', exists (select 1 from hub.audit_log where action = 'action_sent' and detail ->> 'audit_id' = 'biz-audit-1'));

-- failures: three in a row is "not updating" plus an alert; the first success clears it
select app.sync_failed('bravo', 'changes', 'timeout after 3000 ms');
select app.sync_failed('bravo', 'changes', 'timeout after 3000 ms');
select test.eq('two failures: still updating', (select x ->> 'not_updating' from jsonb_array_elements(app.portal_today(test.id('staff:fin_fay'))) x where x ->> 'slug' = 'bravo'), 'false');
select app.sync_failed('bravo', 'changes', 'timeout after 3000 ms');
select test.eq('three failures: not updating', (select x ->> 'not_updating' from jsonb_array_elements(app.portal_today(test.id('staff:fin_fay'))) x where x ->> 'slug' = 'bravo'), 'true');
select test.ok('and a hub alert in that business', exists (select 1 from hub.alert where business = 'bravo' and ext_id = 'hub:sync:changes' and cleared_at is null));
select test.ok('the plan skips it for 2 minutes',
  not exists (select 1 from jsonb_array_elements(app.sync_plan()) x where x ->> 'business' = 'bravo' and x -> 'streams' ? 'changes'));
update hub.sync_state set last_try_at = now() - interval '3 minutes' where business = 'bravo' and stream = 'changes';
select test.ok('then tries again', exists (select 1 from jsonb_array_elements(app.sync_plan()) x where x ->> 'business' = 'bravo' and x -> 'streams' ? 'changes'));
select app.sync_changes('bravo', '{}'::jsonb, 'c1');
-- 0031: the contract's words (high, normal, low) are read, and an unknown one never stops the feed
select app.sync_changes('bravo', jsonb_build_object('todos', (select jsonb_agg(jsonb_build_object('id', 'w-' || w, 'title', 'Reply', 'priority', w, 'status', 'open', 'url', null)) from unnest(array['high', 'normal', 'low', 'soon']) w),
  'alerts', (select jsonb_agg(jsonb_build_object('id', 'w-' || w, 'severity', w, 'title', 'Note')) from unnest(array['high', 'normal', 'low']) w), 'counts', '{"open_todos": 1.5}'::jsonb), 'c2');
select test.eq('a priority sent as a word is read', (select string_agg(ext_id || priority, ' ' order by ext_id) from hub.todo where business = 'bravo' and ext_id like 'w-%'), 'w-high1 w-low3 w-normal2 w-soon2');
select test.eq('and an alert''s severity', (select string_agg(ext_id || ':' || severity, ' ' order by ext_id) from hub.alert where business = 'bravo' and ext_id like 'w-%'), 'w-high:urgent w-low:info w-normal:warn');
delete from hub.todo where business = 'bravo' and ext_id like 'w-%';
delete from hub.alert where business = 'bravo' and ext_id like 'w-%';
select test.ok('the first success clears the alert', exists (select 1 from hub.alert where business = 'bravo' and ext_id = 'hub:sync:changes' and cleared_at is not null));
select test.eq('and the chip', (select x ->> 'not_updating' from jsonb_array_elements(app.portal_today(test.id('staff:fin_fay'))) x where x ->> 'slug' = 'bravo'), 'false');
select test.eq('a fresh business plans every stream it has not read yet (its roles were read when it was added)',
  (select x -> 'streams' from jsonb_array_elements(app.sync_plan()) x where x ->> 'business' = 'charly'), '["changes", "money", "customers"]'::jsonb);
select test.eq('a business just synced plans changes and the stream it never read (customers), not money or meta',
  (select x -> 'streams' from jsonb_array_elements(app.sync_plan()) x where x ->> 'business' = 'alpha'), '["changes", "customers"]'::jsonb);

-- the meta sync keeps roles still in use
select app.sync_meta('alpha', '{"roles":[{"role":"admin","label":"Admin","is_admin":true}]}');
select test.eq('roles still held stay; unused ones go', (select string_agg(role, ',' order by role) from hub.role_catalog where business = 'alpha'), 'admin,finance,support');
select app.sync_meta('charly', '{"roles":[{"role":"admin","label":"Admin","is_admin":true}]}');
select test.eq('in a business where nobody holds them they are removed', (select string_agg(role, ',' order by role) from hub.role_catalog where business = 'charly'), 'admin');

-- speed: Today for the owner over 7 businesses with 10,000 to-dos stays an index read
insert into hub.todo (business, ext_id, kind, title, priority, status, url, opened_at)
select 'charly', 'bulk-' || g, 'task', 'Task ' || g, 1 + g % 3, case when g % 4 = 0 then 'done' else 'open' end, 'https://charly.example.test/', now() - g * interval '1 minute'
  from generate_series(1, 10000) g;
analyze hub.todo;
do $$
declare t0 timestamptz := clock_timestamp();
begin
  perform app.portal_today(test.id('staff:boss_bea'));
  perform test.ok('Today with 10,000 to-dos answers in under 300 ms', clock_timestamp() - t0 < interval '300 milliseconds', (clock_timestamp() - t0)::text);
end $$;
