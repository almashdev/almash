-- 42: 0044: texts that are late, at night or to the never-text list; causes named once; the minute job's record; hub email that waits;
-- the newest holder of a phone number; the server's alerts.
select test.suite('42 waits and causes');

select test.mk_business('wca'); select test.mk_business('wcb');
select test.mk_staff('wc_owner', true);
insert into hub.comms_line (id, e164, label) values ('wc-test', '+15550160000', 'Shared line') on conflict do nothing;
create function pg_temp.hours(p_night boolean) returns void language sql as $$
  update hub.setting set value = case when p_night then jsonb_build_object('from', to_char((now() at time zone 'America/Toronto') + interval '2 hours', 'HH24:MI'), 'to', to_char((now() at time zone 'America/Toronto') + interval '3 hours', 'HH24:MI'), 'tz', 'America/Toronto')
    else '{"from": "00:00", "to": "23:59:59", "tz": "America/Toronto"}' end where key = 'comms.notice_hours' $$;
create function pg_temp.ask(p_key text, p_to text, p_more jsonb default '{}', p_body text default 'Your statement is ready.') returns text language sql as $$
  select app.comms_text_request('wca', p_key, jsonb_build_object('from', '+15550160000', 'to', p_to, 'kind', 'transactional', 'signed_by', 'Wca', 'text_length', 24, 'body', p_body,
    'about', jsonb_build_object('kind', 'notice', 'id', p_key), 'auto', true, 'can_wait', true) || p_more) ->> 'send' $$;
create function pg_temp.open(p_ext text) returns text language sql as $$ select string_agg(severity || ': ' || title, '; ') from hub.alert where ext_id = p_ext and cleared_at is null $$;

-- texts: age, night, the never-text list
select pg_temp.hours(true);
select test.throws('a notice that can wait does not go at night', $$select pg_temp.ask('wc-key-01', '+15550160001')$$, 'quiet hours');
select test.eq('one that cannot wait goes at night', pg_temp.ask('wc-key-02', '+15550160001', '{"can_wait": false}'), 'true');
select test.eq('a text a person wrote goes at night', pg_temp.ask('wc-key-03', '+15550160001', '{"auto": false}'), 'true');
select app.comms_record('+15550160000', jsonb_build_object('ext_id', 'WC-1', 'channel', 'text', 'direction', 'in', 'number', '+15550160002', 'body', 'Hello'));
select test.eq('somebody who wrote to us just now is awake', pg_temp.ask('wc-key-04', '+15550160002'), 'true');
select pg_temp.hours(false);
select test.eq('by day it goes', pg_temp.ask('wc-key-05', '+15550160001'), 'true');
select test.throws('a notice written over 30 minutes ago is not sent late', $$select pg_temp.ask('wc-key-06', '+15550160001', jsonb_build_object('written_at', now() - interval '31 minutes'))$$, 'too long');
insert into hub.phone_no_auto (e164, reason, added_by) values ('+15550160003', 'blocked', test.id('staff:wc_owner'));
select test.throws('no business''s notice goes to a number on the never-text list', $$select pg_temp.ask('wc-key-07', '+15550160003', '{"can_wait": false}')$$, 'never-text list');
select test.eq('a sign-in code the person asked for goes', pg_temp.ask('wc-key-08', '+15550160003', '{"asked": true}', 'Your sign-in code is 482913.'), 'true');
select test.eq('and so does a text a person wrote', pg_temp.ask('wc-key-09', '+15550160003', '{"auto": false}'), 'true');

-- a refusal by the provider names its cause at once, and a new key does not bring an old text back
create function pg_temp.fail(p_key text, p_to text, p_error text) returns void language sql as $$
  select pg_temp.ask(p_key, p_to, '{}', 'Words of ' || p_key);
  select app.comms_text_done((select id from hub.comms_text_out where business = 'wca' and idem_key = p_key), null, p_error) $$;
select pg_temp.fail('wc-key-10', '+15550160004', 'Not sent: Quo asked us to slow down. Send again in a minute.');
select test.eq('a limit raises one alert with its cause', pg_temp.open('hub:quo-refused'), 'warn: Quo is refusing texts: too many at once');
select pg_temp.fail('wc-key-11', '+15550160004', 'Not sent: Quo refused our key. A new one is needed on the server (Quo, Settings, API).');
select test.eq('a refused key says so, in the same alert', pg_temp.open('hub:quo-refused'), 'urgent: Texts are not going out: Quo refused our key');
select pg_temp.fail('wc-key-12', '+15550160004', 'Not sent: Quo 400: bad number');
select test.eq('one bad number is no alert of the line', pg_temp.open('hub:quo-refused'), 'urgent: Texts are not going out: Quo refused our key');
update hub.comms_text_out set created_at = now() - interval '31 minutes' where idem_key = 'wc-key-10';
select test.throws('the same words under a new key are still late', $$select pg_temp.ask('wc-key-13', '+15550160004', '{}', 'Words of wc-key-10')$$, 'too long');
select pg_temp.ask('wc-key-14', '+15550160004');
select app.comms_text_done((select id from hub.comms_text_out where idem_key = 'wc-key-14'), 'wc-quo-14', null);
select test.eq('the next text that goes clears it', pg_temp.open('hub:quo-refused'), null);

-- the minute job
set role hub_app;
select app.tick_ran('[{"name": "wc_step", "ok": true, "ms": 5}, {"name": "wc_other", "ok": true, "ms": 5}]');
select app.tick_ran('[{"name": "wc_step", "ok": false, "ms": 5, "error": "no answer"}]');
select app.tick_ran('[{"name": "wc_step", "ok": false, "ms": 5, "error": "no answer"}]');
reset role;
select test.eq('two failures are recorded, not alerted', (select fails::text || coalesce(pg_temp.open('hub:step:wc_step'), '') from hub.tick_step where name = 'wc_step'), '2');
set role hub_app;
select app.tick_ran('[{"name": "wc_step", "ok": false, "ms": 5, "error": "no answer"}]');
reset role;
select test.ok('the third raises an alert with the last good run and the cause', exists (select 1 from hub.alert where ext_id = 'hub:step:wc_step' and cleared_at is null and detail like '%no answer%' and detail not like '%none recorded%'));
select app.tick_ran('[{"name": "wc_step", "ok": true, "ms": 5}]');
select test.eq('a good run clears it', pg_temp.open('hub:step:wc_step'), null);
select test.ok('the last run is known', app.tick_last() = now() or app.tick_last() > now() - interval '1 minute');

-- hub email
update hub.email_outbox set status = 'sent' where status = 'queued';
create function pg_temp.mail(p_key text, p_age interval, p_error text) returns void language sql as $$
  insert into hub.email_outbox (to_email, template, category, subject, html, text, dedupe_key, created_at, attempts, error)
  values ('wc@example.test', 'staff_wc', 'staff', 'Subject', 'x', 'x', p_key, now() - p_age, case when p_error is null then 0 else 1 end, p_error) $$;
select pg_temp.mail('wc-fresh', '5 minutes', null);
select test.eq('mail that has just been queued is no alert', app.mail_watch(true)::text || coalesce(pg_temp.open('hub:mail'), ''), '0');
select pg_temp.mail('wc-old', '49 hours', 'throttled'); select pg_temp.mail('digest:morning:wc', '13 hours', null);
select test.eq('mail past its time expires', app.mail_watch(true), 2);
select test.eq('and is never sent', (select string_agg(distinct status, ',') from hub.email_outbox where dedupe_key in ('wc-old', 'digest:morning:wc')), 'expired');
select pg_temp.mail('wc-stuck', '30 minutes', 'Email address is not verified: wc@example.test');
select app.mail_watch(true);
select test.ok('mail that waits raises one alert with the cause and no address', exists (select 1 from hub.alert where ext_id = 'hub:mail' and cleared_at is null and detail like 'Amazon SES says: Email address is not verified: (address)%'));
select app.mail_watch(false);
select test.ok('missing settings are the cause when they are missing', exists (select 1 from hub.alert where ext_id = 'hub:mail' and detail like 'The server has no working%'));
update hub.email_outbox set status = 'sent' where dedupe_key = 'wc-stuck';
select app.mail_watch(true);
select test.eq('it clears when nothing waits', pg_temp.open('hub:mail'), null);

-- a number that moved to another person
create function pg_temp.holder(p text) returns text language sql as $$ select p2.display_name from hub.person_key k join hub.person p2 on p2.id = k.person_id where k.kind = 'phone' and k.value_norm = p $$;
select app.sync_customers('wca', jsonb_build_array(jsonb_build_object('id', 'h1', 'name', 'First Holder', 'phone', '+15550160010', 'updated_at', now() - interval '400 days')), 'c');
select app.comms_record('+15550160000', jsonb_build_object('ext_id', 'WC-2', 'channel', 'text', 'direction', 'in', 'number', '+15550160010', 'body', 'Hello'));
select app.sync_customers('wcb', jsonb_build_array(jsonb_build_object('id', 'h0', 'name', 'Old Record', 'phone', '+15550160010', 'updated_at', now() + interval '1 minute')), 'c');
select test.eq('the first read of a new business takes no number over', pg_temp.holder('+15550160010'), 'First Holder');
update hub.sync_state set last_ok_at = now() - interval '2 hours' where business = 'wcb' and stream = 'customers';
select app.sync_customers('wcb', jsonb_build_array(jsonb_build_object('id', 'h4', 'kind', 'lead', 'name', 'A Lead', 'phone', '+15550160010', 'updated_at', now() + interval '1 minute')), 'c');
select test.eq('nor does a lead', pg_temp.holder('+15550160010'), 'First Holder');
update hub.sync_state set last_ok_at = now() - interval '2 hours' where business = 'wcb' and stream = 'customers';
update hub.person_key set held_at = now() - interval '1 day' where value_norm = '+15550160010';
select app.sync_customers('wcb', jsonb_build_array(jsonb_build_object('id', 'h2', 'name', 'New Holder', 'phone', '+15550160010', 'updated_at', now())), 'c');
select test.eq('the newest customer with the number holds it', pg_temp.holder('+15550160010'), 'New Holder');
select test.eq('the thread follows', (select p.display_name from hub.phone_thread t join hub.person p on p.id = t.person_id where t.e164 = '+15550160010'), 'New Holder');
select test.eq('both businesses are still offered', (select string_agg(business, ',' order by business) from app._dir_matches('+15550160010')), 'wca,wcb');
select app.sync_customers('wca', jsonb_build_array(jsonb_build_object('id', 'h1', 'name', 'First Holder', 'phone', '+15550160010', 'updated_at', now())), 'c');
select test.eq('an edited profile takes nothing back', pg_temp.holder('+15550160010'), 'New Holder');
select app.sync_customers('wca', jsonb_build_array(jsonb_build_object('id', 'h1', 'name', 'First Holder', 'phone', '+15550160010', 'updated_at', now(), 'last_order_at', now() + interval '1 minute')), 'c');
select test.eq('a newer booking does', pg_temp.holder('+15550160010'), 'First Holder');
update hub.person_key set verified = true where value_norm = '+15550160010';
update hub.sync_state set last_ok_at = now() - interval '2 hours' where business = 'wcb' and stream = 'customers';
select app.sync_customers('wcb', jsonb_build_array(jsonb_build_object('id', 'h3', 'name', 'Typed It', 'phone', '+15550160010', 'updated_at', now() + interval '1 hour')), 'c');
select test.eq('a proved number is not taken by somebody who only typed it', pg_temp.holder('+15550160010'), 'First Holder');

-- a very late reply
insert into hub.todo (business, ext_id, kind, title, status, url, opened_at) values ('wca', 'hub:reply:text:wc', 'reply_unanswered', 'x', 'open', '/phone', now() - interval '3 hours');
create temp table keep as select value from hub.setting where key = 'alerts.text_hours';
update hub.setting set value = '{"from": "00:00", "to": "23:59:59", "tz": "America/Toronto"}' where key = 'alerts.text_hours';
select test.ok('two hours without a reply is one urgent alert', app.reply_late_watch() >= 1 and pg_temp.open('hub:reply-late') like 'urgent: %');
update hub.todo set status = 'done' where ext_id like 'hub:reply:%';
select app.reply_late_watch();
select test.eq('the reply clears it', pg_temp.open('hub:reply-late'), null);
update hub.setting set value = (select value from keep) where key = 'alerts.text_hours';

-- the server's own jobs and alerts
set role hub_app;
select app.job_run_record('backup-base', 'cluster', now(), now(), false, 'no space');
select app.server_alert('disk', true, 'disk 91% used');
select test.throws('an alert needs a usable name', $$select app.server_alert('../x', true, 'x')$$, 'usable name');
reset role;
select test.eq('a failed job of the whole server is the hub''s alert', pg_temp.open('hub:server-job:backup-base:cluster'), 'urgent: Job failed: backup-base (cluster)');
select app.job_run_record('backup-base', 'wca', now(), now(), true, null);
select test.ok('the same job of a business does not close it', pg_temp.open('hub:server-job:backup-base:cluster') is not null);
select test.eq('a server fault is the hub''s alert', pg_temp.open('hub:server:disk'), 'urgent: The server reports a fault: disk');
select app.job_run_record('backup-base', 'cluster', now(), now(), true, null); select app.server_alert('disk', false, null);
select test.eq('both clear', coalesce(pg_temp.open('hub:server-job:backup-base:cluster'), '') || coalesce(pg_temp.open('hub:server:disk'), ''), '');
update hub.setting set value = '{"from": "08:00", "to": "22:00", "tz": "America/Toronto"}' where key = 'comms.notice_hours';

-- a fault the server reports reaches the owner once, by email and phone (0059, REQ-160)
create function pg_temp.told(p_key text) returns text language sql as $$
  select (select count(*) from hub.email_outbox where template = 'staff_server_alert' and staff_id = test.id('staff:wc_owner') and dedupe_key like 'server-alert:hub:server:' || p_key || ':%')
    || '/' || (select count(*) from hub.push_outbox where staff_id = test.id('staff:wc_owner') and dedupe_key like 'server-alert:hub:server:' || p_key || ':%') $$;
set role hub_app;
select app.server_alert('health-strain-wca', true, 'wca still works, but it is close to its limit: 9 of its 10 open database connections are busy at once.');
select app.server_alert('health-container-x', true, 'container x is missing');
select app.server_alert_tell(); select app.server_alert_tell();
reset role;
select test.eq('a site near its limit is told at once, and once', pg_temp.told('health-strain-wca'), '1/1');
select test.eq('it names the business and opens its card', (select title || ' ' || url from hub.alert where ext_id = 'hub:server:health-strain-wca'), (select name || ' is close to its limit /businesses#b-wca' from hub.business where slug = 'wca'));
select test.ok('the email says what is happening, and both open the alert itself', exists (select 1 from hub.email_outbox e join hub.push_outbox p using (dedupe_key)
  where e.dedupe_key like 'server-alert:hub:server:health-strain-wca:%' and e.text like '%9 of its 10%' and e.text like '%/alerts?on=hub:server:health-strain-wca%' and p.url = '/alerts?on=hub:server:health-strain-wca' and p.body !~ '[0-9]'));
select test.eq('another fault waits: a release brings one for a minute', pg_temp.told('health-container-x'), '0/0');
update hub.alert set raised_at = now() - interval '5 minutes' where ext_id = 'hub:server:health-container-x';
select app.server_alert_tell();
select test.eq('and is told when it stays', pg_temp.told('health-container-x'), '1/1');
-- over, and back within two hours: no second message; still there or back later: one
select app.server_alert('health-strain-wca', false, null);
select test.eq('it clears', pg_temp.open('hub:server:health-strain-wca'), null);
update hub.alert set told_at = now() - interval '10 minutes' where ext_id = 'hub:server:health-strain-wca';
select app.server_alert('health-strain-wca', true, 'again'); select app.server_alert_tell();
select test.eq('a fault that comes and goes is told once in two hours', pg_temp.told('health-strain-wca'), '1/1');
update hub.alert set told_at = now() - interval '3 hours', raised_at = raised_at + interval '1 second' where ext_id = 'hub:server:health-strain-wca';
select app.server_alert_tell();
select test.eq('and again after that', pg_temp.told('health-strain-wca'), '2/2');
select app.server_alert('health-strain-server', true, 'x');
select test.eq('the whole server has no business', (select title || ' ' || url from hub.alert where ext_id = 'hub:server:health-strain-server'), 'The Almash server is close to its limit /businesses');
select app.server_alert('health-strain-server', false, null); select app.server_alert('health-strain-wca', false, null); select app.server_alert('health-container-x', false, null);

-- one business, one matter: several faults of a site that is down are one message, with the worst first
create function pg_temp.raise(p_key text, p_minutes int, p_message text default 'x') returns void language sql as $$
  select app.server_alert(p_key, true, p_message);
  update hub.alert set raised_at = now() - make_interval(mins => p_minutes) where ext_id = 'hub:server:' || p_key $$;
create function pg_temp.sent(p_biz text) returns bigint language sql as $$
  select count(*) from hub.push_outbox where staff_id = test.id('staff:wc_owner') and dedupe_key like 'server-alert:%' and app._server_alert_business(split_part(dedupe_key, ':', 4)) = p_biz $$;
select test.mk_business('wcd');
select pg_temp.raise('health-tick-stale-wcd', 5, 'the minute tick of wcd is late'); select pg_temp.raise('health-healthz-wcd', 1, 'wcd /healthz does not answer');
select app.server_alert_tell();
select test.eq('something worse is a minute old: wait for it', pg_temp.sent('wcd'), 0::bigint);
select pg_temp.raise('health-healthz-wcd', 5, 'wcd /healthz does not answer'); select pg_temp.raise('health-container-wcd-web-blue', 5, 'container wcd-web-blue is exited'); select pg_temp.raise('health-db-wcd', 5); select pg_temp.raise('tick-wcd', 5);
select app.server_alert_tell(); select app.server_alert_tell();
select test.eq('five faults of one site are one message', pg_temp.sent('wcd'), 1::bigint);
select test.ok('it names the worst, and lists the rest', exists (select 1 from hub.email_outbox where template = 'staff_server_alert' and subject = 'Wcd does not answer' and text like '%wcd /healthz does not answer%Also: container wcd-web-blue is exited%the minute tick of wcd is late%'));
select pg_temp.raise('health-memory-wcd', 5); select pg_temp.raise('health-container-wcd-auth', 5); select app.server_alert_tell();
select test.eq('what follows within two hours is silent', pg_temp.sent('wcd'), 1::bigint);
select test.eq('another business is another matter', pg_temp.sent('wcb'), 0::bigint);
-- near its limit, then down: told once more
select app.server_alert('health-strain-wcb', true, 'x'); select app.server_alert_tell();
select pg_temp.raise('health-healthz-wcb', 5); select pg_temp.raise('health-db-wcb', 5); select app.server_alert_tell(); select app.server_alert_tell();
select test.eq('a site near its limit that goes down is told once more', pg_temp.sent('wcb'), 2::bigint);
select app.server_alert('health-healthz-wcb', false, null); select app.server_alert('health-strain-wcb', false, null); select app.server_alert('health-strain-wcb', true, 'x'); select app.server_alert_tell();
select test.eq('and not again when it is only near its limit after that', pg_temp.sent('wcb'), 2::bigint);
select test.eq('a program of the whole server is no business', app._server_alert_business('health-container-wcb-agents'), null);
update hub.alert set cleared_at = now() where ext_id like 'hub:server:%' and cleared_at is null;
