-- 06: the beacon, the careers copy, the relay, job runs and watchdogs.
select test.suite('06 jobs');
select app.track('{"sid":"11111111-1111-4111-8111-111111111111","visitor":"abcd1234abcd1234","device":"phone","landing":"/","events":[{"k":"page_view","path":"/"},{"k":"page_view","path":"/brands"},{"k":"cta_click","path":"/brands","d":{"via":"hero"}}]}');
select test.eq('page views and signals are stored', (select count(*) from app.visitor_signal where visitor = 'abcd1234abcd1234'), 3::bigint);
select test.eq('one visit counts its pages', (select pages from app.visit where sid = '11111111-1111-4111-8111-111111111111'), 2);
select app.track('{"sid":"11111111-1111-4111-8111-111111111111","visitor":"abcd1234abcd1234","events":[{"k":"page_view","path":"/about"}]}');
select test.eq('the same visit grows', (select pages::text || last_path from app.visit where sid = '11111111-1111-4111-8111-111111111111'), '3/about');
select test.eq('the visitors page shows who is on the site now', jsonb_array_length(app.visitors('{}')->'live'), 1);
select app.track('{"sid":"22222222-2222-4222-8222-222222222222","visitor":"v2","events":[{"k":"page_view","path":"javascript:alert(1)"}]}');
select test.eq('a path that is not a path is stored as the root', (select path from app.visitor_signal where visitor = 'v2'), '/');

-- careers: the hub feed replaces the copy; a role that left the feed is gone
select test.eq('two roles arrive', app.careers_apply_feed('[{"slug":"role-a","business":"almash","title":"A","sort":2},{"slug":"role-b","business":"cleanguys","title":"B","sort":1},{"slug":"Bad Slug","title":"x"}]'), 2);
select test.eq('roles are listed in the hub''s order', app.careers_roles()->'roles'->0->>'slug', 'role-b');
select app.careers_apply_feed('[{"slug":"role-a","business":"almash","title":"A","sort":2}]');
select test.eq('a paused role disappears from the list', jsonb_array_length(app.careers_roles()->'roles'), 1);
select test.ok('and is marked gone, so its pages answer 410', app.careers_roles()->'gone' ? 'role-b');
select app.careers_apply_feed('[{"slug":"role-a","business":"almash","title":"A","sort":2},{"slug":"role-b","business":"cleanguys","title":"B","sort":1}]');
select test.eq('a reopened role comes back', jsonb_array_length(app.careers_roles()->'gone'), 0);
select test.throws('a feed that is not a list is refused', $$select app.careers_apply_feed('{"roles":[]}')$$, 'must be a list');

-- careers: the outside feed is gone (0017): no outside list, no apply/failed functions, no piggybank business row
select test.eq('careers_roles has no outside list', app.careers_roles() ? 'outside', false);
select test.eq('the outside feed tables and functions are gone', (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname like 'careers_outside%') + (select count(*) from pg_class where relnamespace = 'app'::regnamespace and relname like 'careers_outside%'), 0::bigint);
select test.eq('the public brands list has no PiggyBank', (select count(*) from jsonb_array_elements(app.brands_public()) b where b->>'id' = 'piggybank' or b->>'name' ilike '%piggy%'), 0::bigint);
select test.eq('no business row for it either', (select count(*) from app.brand where id = 'piggybank'), 0::bigint);

-- the relay keeps field names only
select test.eq('a relay event is recorded', app.relay_record('zillions', 'order_shipped', array['email', 'order_id'], 'k1'), true);
select test.eq('with the names of its fields, never the values', (select array_to_string(fields, ',') from app.relay_event where kind = 'order_shipped'), 'email,order_id');
select test.ok('each active brand site may call the relay', app.relay_origins() ? 'https://cleanguys.ca');
select test.eq('only published posts are in the blog feed', jsonb_array_length(app.blog_posts('zillions')), 0);

-- jobs and watchdogs
select app.job_ran('careers', false, 'unreachable', 10);
select app.job_ran('careers', false, 'unreachable', 10);
select test.eq('two failures raise nothing', (select count(*) from app.site_alert where code = 'job_careers' and cleared_at is null), 0::bigint);
select app.job_ran('careers', false, 'unreachable', 10);
select test.eq('the third failure in a row raises an alert', (select count(*) from app.site_alert where code = 'job_careers' and cleared_at is null), 1::bigint);
select test.mk_staff('wendy', 'admin');
select test.ok('the watchdog reports the new alert once, to the admins', (select (w->'changed') @> '[{"code":"job_careers","cleared":false}]' and (w->'staff') ? 'wendy@example.test' from app.watchdog() w));
select test.eq('and not again while nothing changed', (select count(*) from jsonb_array_elements(app.watchdog()->'changed') c where c->>'code' = 'job_careers'), 0::bigint);
select app.job_ran('careers', true, null, 10);
select test.ok('a good run clears it and the watchdog reports the recovery', (select (w->'changed') @> '[{"code":"job_careers","cleared":true}]' from app.watchdog() w));
insert into app.notification_outbox (to_address, subject, html, body_text, category, send_after, created_at) values ('late@example.test', 's', 'h', 't', 'transactional', now() - interval '40 minutes', now() - interval '40 minutes');
select app.watchdog();
select test.ok('an email stuck for 30 minutes raises an urgent alert', exists (select 1 from app.site_alert where code = 'outbox_stuck' and severity = 'urgent' and cleared_at is null));
select test.ok('open alerts reach the hub through changes', (app.internal_changes(null)->'alerts') @> '[{"id":"outbox_stuck"}]');
select test.lives('housekeeping runs', $$select app.housekeeping()$$);
-- 0036: two write tries a day, and the write's own result is a job of its own
reset role;
select test.eq('two write tries a day, not a third', (select array_agg(app.notes_write_claim() order by i) from generate_series(1, 3) i), array[true, true, false]);
select app.job_ran('notes_write', false, 'the model did not answer', 10);
select test.eq('recording the result keeps the count', app.notes_write_claim(), false);
select test.eq('the failure is on the job', (select last_error from app.job_state where name = 'notes_write'), 'the model did not answer');
update app.job_state set tries_day = tries_day - 1 where name = 'notes_write';
select test.eq('a new day has tries again', app.notes_write_claim(), true);
select test.eq('the schema marker equals the newest migration', (select version from app.schema_marker), 37);
