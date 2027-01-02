-- 43: the daily read of the pages where customers pay (0045, REQ-001): when a page is due, the second look, the alert, the accept.
select test.suite('43 payment pages');
select test.mk_business('ppone'); select test.mk_business('ppsetup', 'setup');
select test.mk_staff('pp_owner', true); select test.mk_staff('pp_admin'); select test.grant(test.id('staff:pp_admin'), 'ppone', 'admin');
-- Dec 1 2026, 05:30 in Toronto; every time below is counted from it
create function pg_temp.t(p_after interval) returns timestamptz language sql as $$ select timestamptz '2026-12-01 05:30 America/Toronto' + p_after $$;
create function pg_temp.take(p_after interval) returns text language sql as $$ select coalesce(string_agg(x ->> 'path', ',' order by x ->> 'path'), '') from jsonb_array_elements(app.payment_pages_take(10, pg_temp.t(p_after))) x where x ->> 'business' like 'pp%' $$;
create function pg_temp.said(p_after interval, p_causes text[], p_path text default '/pay/x') returns text language sql as $$
  select app.payment_page_save('ppone', p_path, jsonb_build_object('causes', to_jsonb(p_causes), 'snapshot', jsonb_build_object('version', 'v1', 'hosts', jsonb_build_array('a.example.test', 'new.example.test'))), pg_temp.t(p_after)) $$;
create function pg_temp.unread(p_after interval) returns text language sql as $$ select app.payment_page_save('ppone', '/pay/x', '{"unread":"the page answered 502"}', pg_temp.t(p_after)) $$;
create function pg_temp.alert() returns text language sql as $$ select severity || case when cleared_at is null then ' open' else ' closed' end from hub.alert where business = 'ppone' and ext_id = 'hub:payment-page' $$;

select test.eq('every brand whose customers pay has its page', (select string_agg(business || ':' || n, ',' order by business) from (select business, count(*) n from hub.payment_page group by 1) x), 'adrunners:1,ajar:1,boook:1,cleanguys:1,tokenrocket:1,zillions:3');
select test.ok('no page of the list holds a real private link', not exists (select 1 from hub.payment_page where path ~ '^/(pay|order)/' and path !~ '(hub-daily-page-check-0000|0{12})'));
insert into hub.payment_page (business, path, script_hosts) values ('ppone', '/pay/x', '{a.example.test}'), ('ppsetup', '/pay/x', '{}');

select test.eq('not before six in the morning', pg_temp.take('0'), '');
select test.eq('due from six, only for an open business', pg_temp.take('30 minutes'), '/pay/x');
select test.eq('taken once: a restart does not read it again', pg_temp.take('31 minutes'), '');
select test.eq('as expected', pg_temp.said('31 minutes', '{}'), 'same');
select test.eq('and done for the day', pg_temp.take('17 hours'), '');
select test.ok('the read is on record', exists (select 1 from hub.job_runs where business = 'ppone' and job = 'payment-page' and ok and note = '/pay/x: as expected'));

select test.eq('due the next day', pg_temp.take('1 day 1 hour'), '/pay/x');
select test.eq('a first difference alerts nobody', pg_temp.said('1 day 1 hour', '{x}') || coalesce(pg_temp.alert(), ''), 'again');
select test.eq('it is read again a minute later', pg_temp.take('1 day 1 hour 30 seconds') || '|' || pg_temp.take('1 day 1 hour 1 minute'), '|/pay/x');
select test.eq('gone by then: nothing', pg_temp.said('1 day 1 hour 1 minute', '{}') || coalesce(pg_temp.alert(), ''), 'same');

select pg_temp.said('2 days 1 hour', '{a script changed}');
select test.eq('still there: an urgent alert', pg_temp.said('2 days 1 hour 1 minute', '{a script changed}') || ' ' || pg_temp.alert(), 'changed urgent open');
select test.ok('which names the page and the cause and opens that business', (select detail like '/pay/x: a script changed%' and title = 'A page where customers pay changed: Ppone' and url = '/businesses#b-ppone' from hub.alert where business = 'ppone' and ext_id = 'hub:payment-page'));
insert into hub.alert_seen (staff_id, business, ext_id) values (test.id('staff:pp_admin'), 'ppone', 'hub:payment-page');
select pg_temp.said('2 days 2 hours', '{a script changed}');
select test.ok('the same cause an hour later is not new', exists (select 1 from hub.alert_seen where business = 'ppone' and ext_id = 'hub:payment-page'));
select pg_temp.said('2 days 3 hours', '{another one}');
select test.ok('another cause is', not exists (select 1 from hub.alert_seen where business = 'ppone' and ext_id = 'hub:payment-page'));
select pg_temp.unread('2 days 4 hours');
select test.eq('a read that fails does not close it', pg_temp.alert(), 'urgent open');
select test.eq('a clean read does', pg_temp.said('2 days 5 hours', '{}') || ' ' || pg_temp.alert(), 'same urgent closed');

select pg_temp.unread('3 days 1 hour');
select test.eq('a page that cannot be read is tried each hour', (select taken_at is not null from hub.payment_page where business = 'ppone')::text || '|' || pg_temp.take('3 days 1 hour'), 'true|/pay/x');
select pg_temp.unread('4 days 23 hours');
select test.eq('and says nothing for two days', pg_temp.alert(), 'urgent closed');
select pg_temp.unread('5 days 1 hour');
select test.eq('then it is a softer alert', pg_temp.alert(), 'warn open');
select pg_temp.said('5 days 2 hours', '{}');
select test.eq('closed by a read', pg_temp.alert(), 'warn closed');

-- two pages of one business share the alert
insert into hub.payment_page (business, path, script_hosts) values ('ppone', '/checkout', '{}');
select pg_temp.said('6 days', '{one}'), pg_temp.said('6 days', '{two}', '/checkout'); select pg_temp.said('6 days 1 minute', '{one}'), pg_temp.said('6 days 1 minute', '{two}', '/checkout');
select pg_temp.said('6 days 1 hour', '{}', '/checkout');
select test.eq('one clean page leaves the other''s alert open', (select left(detail, 11) from hub.alert where business = 'ppone' and ext_id = 'hub:payment-page' and cleared_at is null), '/pay/x: one');

select test.throws('an admin cannot accept a change', $$select app.payment_page_accept(test.id('staff:pp_admin'), 'ppone', '/pay/x', '{one}')$$, 'Only the owner');
select test.throws('nor read the list', $$select app.payment_pages_view(test.id('staff:pp_admin'))$$, 'Only the owner');
select test.throws('the owner accepts only what was shown', $$select app.payment_page_accept(test.id('staff:pp_owner'), 'ppone', '/pay/x', '{two}')$$, 'read again');
select app.payment_page_accept(test.id('staff:pp_owner'), 'ppone', '/pay/x', '{one}');
select test.eq('accepted: what was found is now expected', (select result || ',' || array_to_string(script_hosts, ',') || ',' || (last_good ->> 'version') from hub.payment_page where business = 'ppone' and path = '/pay/x'), 'same,a.example.test,new.example.test,v1');
select test.eq('and the alert closes', pg_temp.alert(), 'urgent closed');
select test.ok('it is in the log', exists (select 1 from hub.audit_log where action = 'payment_page_accept' and business = 'ppone'));
set role hub_app;
select test.throws('the server reads no table', 'select * from hub.payment_page', 'permission denied');
reset role;
