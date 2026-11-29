-- 17: the one Admin inbox (0015): approvals copied from every business, visibility by role and money, decisions,
-- the hub's own hiring decisions, To dos and alerts in one list, the nav counts, earnings with a trend, one digest.
select test.suite('17 admin inbox');

select test.mk_business('delta');
select test.mk_business('echo');
select test.mk_staff('ad_ann');
select test.mk_staff('sup_sue');
select test.mk_staff('fin_fin');
select test.mk_staff('own_oli', true);
select test.grant(test.id('staff:ad_ann'), 'delta', 'admin');
select test.grant(test.id('staff:ad_ann'), 'echo', 'admin');
select test.grant(test.id('staff:sup_sue'), 'delta', 'support');
select test.grant(test.id('staff:fin_fin'), 'delta', 'finance');

set role hub_app;
select test.eq('a business''s queue is copied', app.sync_approvals('delta', jsonb_build_array(
  jsonb_build_object('id', 'social_post:p1', 'kind', 'social_post', 'title', 'Instagram post for Nov 30', 'detail', 'Write to sam@example.test', 'money', false, 'decide', 'hub', 'role', 'support', 'url', '/staff/social', 'raised_at', '2026-11-20T10:00:00Z'),
  jsonb_build_object('id', 'refund:r1', 'kind', 'refund', 'title', 'Refund on D-1', 'amount_cents', 2500, 'currency', 'cad', 'money', true, 'decide', 'hub', 'role', 'admin', 'url', '/staff/approvals', 'raised_at', '2026-11-21T10:00:00Z'),
  jsonb_build_object('id', 'review:v1', 'kind', 'review', 'title', 'New review', 'money', false, 'decide', 'hub', 'role', 'admin', 'url', 'javascript:alert(1)', 'raised_at', '2026-11-22T10:00:00Z'),
  jsonb_build_object('id', 'bad id', 'kind', 'x', 'title', 'dropped', 'url', '/', 'raised_at', '2026-11-22T10:00:00Z'))), 3);
select app.sync_approvals('echo', jsonb_build_array(jsonb_build_object('id', 'listing:l1', 'kind', 'listing', 'title', 'New listing', 'money', false, 'decide', 'hub', 'role', 'admin', 'url', '/staff/listings', 'raised_at', '2026-11-22T11:00:00Z')));
reset role;

select test.eq('an email in the detail is removed', (select detail from hub.approval where ext_id = 'social_post:p1'), 'Write to [email]');
select test.eq('money is always decided in the portal, whatever the business sent', (select decide from hub.approval where ext_id = 'refund:r1'), 'portal');
select test.eq('a bad link becomes the business''s home page', (select url from hub.approval where ext_id = 'review:v1'), 'https://delta.example.test/');
select test.eq('an admin of both sees every pending item', jsonb_array_length(app.portal_approvals(test.id('staff:ad_ann')) -> 'rows'), 4);
select test.eq('support sees only the item for support', (select string_agg(r ->> 'id', ',') from jsonb_array_elements(app.portal_approvals(test.id('staff:sup_sue')) -> 'rows') r), 'social_post:p1');
select test.eq('finance sees nothing that is admin only', jsonb_array_length(app.portal_approvals(test.id('staff:fin_fin')) -> 'rows'), 0);
select test.eq('the owner sees everything', (select count(*) from jsonb_array_elements(app.portal_approvals(test.id('staff:own_oli')) -> 'rows') r where r ->> 'business' in ('delta', 'echo')), 4::bigint);
select test.eq('counts by business', app.portal_approvals(test.id('staff:ad_ann')) -> 'by_business', '{"delta": 3, "echo": 1}'::jsonb);
select test.eq('a filter by business', jsonb_array_length(app.portal_approvals(test.id('staff:ad_ann'), 'echo') -> 'rows'), 1);
select test.eq('money items sort last', (select r ->> 'id' from jsonb_array_elements(app.portal_approvals(test.id('staff:ad_ann'), 'delta') -> 'rows') with ordinality x(r, o) order by o desc limit 1), 'refund:r1');
select test.eq('the nav count matches the queue', (app.portal_badges(test.id('staff:ad_ann')) ->> 'approvals')::int, 4);

set role hub_app;
select app.approval_after_action(test.id('staff:ad_ann'), 'delta', 'review:v1', false, 'Spam', '991', 'req-1');
reset role;
select test.eq('a decision changes the copy at once', (select status || ':' || reason from hub.approval where ext_id = 'review:v1'), 'declined:Spam');
select test.ok('the hub writes action_sent with the business audit id', exists (select 1 from hub.audit_log where action = 'action_sent' and target_id = 'review:v1' and detail ->> 'audit_id' = '991'));
select test.eq('the count drops', (app.portal_badges(test.id('staff:ad_ann')) ->> 'approvals')::int, 3);
select test.throws('support cannot decide an admin item', $$select app.approval_after_action(test.id('staff:sup_sue'), 'delta', 'refund:r1', true, null, '1', 'r')$$, 'access');

set role hub_app;
select app.sync_approvals('delta', jsonb_build_array(jsonb_build_object('id', 'refund:r1', 'kind', 'refund', 'title', 'Refund on D-1', 'money', true, 'role', 'admin', 'url', '/staff/approvals', 'raised_at', '2026-11-21T10:00:00Z')));
reset role;
select test.eq('an item the business no longer sends leaves the queue', (select status from hub.approval where ext_id = 'social_post:p1'), 'gone');
select test.eq('a decided item stays decided on the next sync', (select status from hub.approval where ext_id = 'review:v1'), 'declined');

-- the hub's own hiring decisions
insert into hub.hire_candidate (business, role, name, email, source) values ('delta', 'support', 'Ada Applicant', 'ada@example.test', 'careers');
select test.ok('a new application waits in the queue', exists (select 1 from jsonb_array_elements(app.portal_approvals(test.id('staff:ad_ann')) -> 'rows') r where r ->> 'kind' = 'application'));
select test.throws('a declined application needs a reason', $$select app.application_decide(test.id('staff:ad_ann'), (select id from hub.hire_candidate where email = 'ada@example.test'), false, null)$$, 'why');
select app.application_decide(test.id('staff:ad_ann'), (select id from hub.hire_candidate where email = 'ada@example.test'), true, null);
select test.eq('approving moves the applicant to screening', (select stage from hub.hire_candidate where email = 'ada@example.test'), 'screen');
select test.throws('an answered application cannot be answered again', $$select app.application_decide(test.id('staff:ad_ann'), (select id from hub.hire_candidate where email = 'ada@example.test'), true, null)$$, 'already');

-- To dos and alerts in one list
set role hub_app;
select app.sync_changes('delta', jsonb_build_object('todos', jsonb_build_array(jsonb_build_object('id', 'w1', 'title', 'Call back', 'priority', 2, 'status', 'open', 'url', '/x', 'opened_at', '2026-11-20T10:00:00Z')),
  'alerts', jsonb_build_array(jsonb_build_object('id', 'w2', 'severity', 'urgent', 'title', 'Card failed', 'url', '/y', 'raised_at', '2026-11-20T09:00:00Z'))), 'c1');
reset role;
select test.eq('urgent alert first, then the to-do', (select string_agg(r ->> 'id', ',') from jsonb_array_elements(app.portal_work(test.id('staff:ad_ann'), 'delta')) r), 'w2,w1');

-- earnings with the previous period
insert into hub.money_day (business, day, currency, gross_cents, refunds_cents, fees_cents, net_cents, payouts_cents, outstanding_cents, orders_count) values
  ('delta', '2026-11-10', 'CAD', 1000, 0, 30, 970, 0, 500, 1), ('delta', '2026-11-11', 'CAD', 2000, 100, 60, 1840, 900, 400, 2), ('delta', '2026-11-08', 'CAD', 500, 0, 15, 485, 0, 600, 1);
select test.eq('net over the range', (select (r ->> 'net_cents')::int from jsonb_array_elements(app.portal_earnings(test.id('staff:fin_fin'), '2026-11-10', '2026-11-11') -> 'rows') r), 2810);
select test.eq('the period before, for the trend', (select (r ->> 'prev_net_cents')::int from jsonb_array_elements(app.portal_earnings(test.id('staff:fin_fin'), '2026-11-10', '2026-11-11') -> 'rows') r), 485);
select test.eq('outstanding is the last day''s', (select (r ->> 'outstanding_cents')::int from jsonb_array_elements(app.portal_earnings(test.id('staff:fin_fin'), '2026-11-10', '2026-11-11') -> 'rows') r), 400);
select test.eq('a day series for the trend line', (select jsonb_array_length(r -> 'series') from jsonb_array_elements(app.portal_earnings(test.id('staff:fin_fin'), '2026-11-10', '2026-11-11') -> 'rows') r), 2);
select test.eq('support sees no earnings', jsonb_array_length(app.portal_earnings(test.id('staff:sup_sue'), '2026-11-01', '2026-11-30') -> 'rows'), 0);

-- one digest across every business, with one phone alert beside it
update hub.staff set totp_confirmed_at = now() where id = test.id('staff:ad_ann');
select test.ok('the digest is queued for the admin', app.digest_queue('morning', '2026-11-24 08:00:00 America/Toronto') >= 1);
select test.eq('one email for the person, not one per business', (select count(*) from hub.email_outbox where staff_id = test.id('staff:ad_ann') and template = 'staff_digest_morning'), 1::bigint);
select test.ok('the email names the count to approve', (select subject from hub.email_outbox where staff_id = test.id('staff:ad_ann') and template = 'staff_digest_morning') like '%to approve');
select test.ok('the email carries no money figure', (select html from hub.email_outbox where staff_id = test.id('staff:ad_ann') and template = 'staff_digest_morning') !~ '\$[0-9]');
select test.eq('one phone alert beside it', (select count(*) from hub.push_outbox where staff_id = test.id('staff:ad_ann')), 1::bigint);
select test.eq('a second run the same day queues nothing more', app.digest_queue('morning', '2026-11-24 08:30:00 America/Toronto'), 0);
select app.push_device_save(test.id('staff:ad_ann'), 'token-aaaaaaaaaaaaaaaaaaaa', 'android');
select test.ok('the due alert carries the person''s devices', exists (select 1 from jsonb_array_elements(app.push_due(500)) x where x -> 'tokens' ? 'token-aaaaaaaaaaaaaaaaaaaa'));
