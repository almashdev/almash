-- 12: the hub's staff email outbox and the digests across businesses (R2).
select test.suite('12 outbox and digests');
select test.mk_business('dga');
select test.mk_business('dgb');
select test.mk_staff('dg_admin');
select test.mk_staff('dg_support');
select test.mk_staff('dg_new', false, false);
select test.grant(test.id('staff:dg_admin'), 'dga', 'admin');
select test.grant(test.id('staff:dg_admin'), 'dgb', 'support');
select test.grant(test.id('staff:dg_support'), 'dga', 'support');
select test.grant(test.id('staff:dg_new'), 'dgb', 'admin');
select app.sync_changes('dga', jsonb_build_object('todos', jsonb_build_array(jsonb_build_object('id', 'dg1', 'kind', 'lead', 'title', 'Reply to a lead', 'priority', 1, 'status', 'open', 'url', '/admin/leads/1', 'opened_at', '2026-11-01T10:00:00Z'))), 'c1');
select app.sync_changes('dgb', jsonb_build_object('alerts', jsonb_build_array(jsonb_build_object('id', 'dga1', 'severity', 'urgent', 'title', 'Emails stuck', 'url', '/admin', 'raised_at', '2026-11-02T10:00:00Z'))), 'c1');

set role hub_app;
select test.eq('before the set time nobody is due', jsonb_array_length(app.digest_due('morning', '2026-11-13 07:00:00 America/Toronto')), 0);
select test.ok('after it, an Admin of one business is due',
  exists (select 1 from jsonb_array_elements(app.digest_due('morning', '2026-11-13 07:45:00 America/Toronto')) x where x->>'staff_id' = test.id('staff:dg_admin')::text));
select test.ok('a person with no Admin role is not',
  not exists (select 1 from jsonb_array_elements(app.digest_due('morning', '2026-11-13 07:45:00 America/Toronto')) x where x->>'staff_id' = test.id('staff:dg_support')::text));
select test.ok('nor someone who has not set up two-step sign-in',
  not exists (select 1 from jsonb_array_elements(app.digest_due('morning', '2026-11-13 07:45:00 America/Toronto')) x where x->>'staff_id' = test.id('staff:dg_new')::text));
select test.eq('the digest covers every business the person can see, from the hub copies',
  (select string_agg(b->>'slug', ',' order by b->>'slug') from jsonb_array_elements(app.digest_due('morning', '2026-11-13 07:45:00 America/Toronto')) x, jsonb_array_elements(x->'businesses') b
    where x->>'staff_id' = test.id('staff:dg_admin')::text and b->>'slug' like 'dg%'), 'dga,dgb');
select test.eq('with the open to-do of the business they administer',
  (select b->'todos'->0->>'title' from jsonb_array_elements(app.digest_due('morning', '2026-11-13 07:45:00 America/Toronto')) x, jsonb_array_elements(x->'businesses') b
    where x->>'staff_id' = test.id('staff:dg_admin')::text and b->>'slug' = 'dga'), 'Reply to a lead');
select test.throws('an unknown digest is refused', $$select app.digest_due('hourly')$$, 'not known');

select test.ok('a digest is queued', app.outbox_queue(jsonb_build_object('staff_id', test.id('staff:dg_admin'), 'to', 'dg_admin@example.test', 'template', 'staff_digest_morning_admin', 'category', 'staff',
  'subject', 'Morning', 'html', '<p>x</p>', 'text', 'x', 'dedupe_key', 'digest:morning:' || test.id('staff:dg_admin') || ':2026-11-13')) is not null);
select test.ok('the same key queues nothing the second time', app.outbox_queue(jsonb_build_object('staff_id', test.id('staff:dg_admin'), 'to', 'dg_admin@example.test', 'template', 'staff_digest_morning_admin', 'category', 'staff',
  'subject', 'Morning', 'html', '<p>x</p>', 'text', 'x', 'dedupe_key', 'digest:morning:' || test.id('staff:dg_admin') || ':2026-11-13')) is null);
select test.ok('so that person is not due again that day',
  not exists (select 1 from jsonb_array_elements(app.digest_due('morning', '2026-11-13 09:00:00 America/Toronto')) x where x->>'staff_id' = test.id('staff:dg_admin')::text));
select test.ok('and is due again the next day',
  exists (select 1 from jsonb_array_elements(app.digest_due('morning', '2026-11-14 07:45:00 America/Toronto')) x where x->>'staff_id' = test.id('staff:dg_admin')::text));
select test.ok('the end-of-day digest is its own', exists (select 1 from jsonb_array_elements(app.digest_due('eod', '2026-11-13 18:00:00 America/Toronto')) x where x->>'staff_id' = test.id('staff:dg_admin')::text));
select test.throws('a marketing email cannot be queued at the hub', $$select app.outbox_queue('{"to":"a@example.test","template":"news_letter","category":"marketing","subject":"x","html":"x","text":"x"}')$$, 'check');

select test.ok('the queued row is due', (app.outbox_due(10)->'rows') @> '[{"to":"dg_admin@example.test"}]');
reset role;
select id as dg_row from hub.email_outbox where to_email = 'dg_admin@example.test' limit 1 \gset
set role hub_app;
select app.outbox_result(:'dg_row', '{"status":"sent","message_id":"m-1"}');
select test.eq('a sent row counts toward the SES day', (app.outbox_due(10)->>'ses_today')::int, 1);
select test.ok('and is not due again', not ((app.outbox_due(10)->'rows') @> '[{"to":"dg_admin@example.test"}]'));
select test.throws('an unknown outcome is refused', $$select app.outbox_result(gen_random_uuid(), '{"status":"maybe"}')$$, 'not known');

select app.email_suppress('bounced@example.test', 'bounce');
select app.outbox_queue('{"to":"bounced@example.test","template":"staff_digest_eod_admin","category":"staff","subject":"x","html":"x","text":"x"}') as dg_sup \gset
reset role;
select test.eq('mail to a suppressed address is kept as suppressed, never sent', (select status from hub.email_outbox where id = :'dg_sup'), 'suppressed');
select test.eq('the outbox is closed to every browser role', (select count(*) from information_schema.role_table_grants where table_schema = 'hub' and table_name = 'email_outbox' and grantee in ('anon', 'authenticated', 'PUBLIC', 'hub_app')), 0::bigint);
