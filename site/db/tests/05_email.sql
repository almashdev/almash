-- 05: the email queue: marketing needs the legal line, an unsubscribe link and Almash's own consent; suppression; outcomes.
select test.suite('05 email');
select test.throws('marketing is refused until the legal entity and address are set', $$select app.outbox_queue('{"to":"m@example.test","subject":"s","html":"h","text":"t","category":"marketing","unsubscribe_url":"https://almash.ca/unsubscribe?t=x"}')$$, 'legal entity');
update app.setting set value = '"Almash Test Inc."' where key = 'legal_entity';
update app.setting set value = '"1 Example St, Toronto"' where key = 'mailing_address';
select test.throws('marketing needs an unsubscribe link', $$select app.outbox_queue('{"to":"m@example.test","subject":"s","html":"h","text":"t","category":"marketing"}')$$, 'unsubscribe link');
select test.throws('marketing needs the person''s consent for Almash', $$select app.outbox_queue('{"to":"m@example.test","subject":"s","html":"h","text":"t","category":"marketing","unsubscribe_url":"https://almash.ca/unsubscribe?t=x"}')$$, 'not agreed');
-- consent given to another business does not count
insert into app.contact_consent (email, brand_id, channel, status, basis) values ('m@example.test', 'zillions', 'email', 'granted', 'express');
select test.eq('consent for another business never covers Almash', app.may_market('m@example.test'), false);
insert into app.contact_consent (email, brand_id, channel, status, basis) values ('m@example.test', 'almash', 'email', 'granted', 'express');
select test.lives('with Almash consent the marketing email is queued', $$select app.outbox_queue('{"to":"m@example.test","subject":"News","html":"h","text":"t","category":"marketing","unsubscribe_url":"https://almash.ca/unsubscribe?t=x"}')$$);
select app.unsubscribe('M@example.test');
select test.eq('one click withdraws Almash consent', app.may_market('m@example.test'), false);
select test.eq('and leaves the other business''s consent alone', (select status from app.contact_consent where email = 'm@example.test' and brand_id = 'zillions'), 'granted');
select test.eq('queued marketing to that address is stopped', (select status from app.notification_outbox where to_address = 'm@example.test' and category = 'marketing'), 'suppressed');
select test.lives('a transactional email still goes', $$select app.outbox_queue('{"to":"m@example.test","subject":"Re: your message","html":"h","text":"t"}')$$);
select test.throws('a bad address is refused', $$select app.outbox_queue('{"to":"nope","subject":"s","html":"h","text":"t"}')$$, 'not valid');

-- outcomes
create temp table t_m as select app.outbox_queue('{"to":"o@example.test","subject":"One","html":"h","text":"t"}') as id;
grant select on t_m to public;
select test.ok('due rows come with today''s counts and the sender', (app.outbox_due(50)->>'from') like 'Almash <%' and jsonb_array_length(app.outbox_due(50)->'rows') >= 1);
select app.outbox_result((select id from t_m), '{"status":"retry","error":"throttled","retry_at":"2099-01-01T00:00:00Z"}');
select test.eq('a retry waits and counts the attempt', (select attempts::text || '/' || status from app.notification_outbox where id = (select id from t_m)), '1/queued');
select test.eq('a waiting row is not due', (select count(*) from jsonb_array_elements(app.outbox_due(50)->'rows') r where r->>'id' = (select id::text from t_m)), 0::bigint);
update app.notification_outbox set send_after = now() where id = (select id from t_m);
select app.outbox_result((select id from t_m), '{"status":"sent","provider":"ses","message_id":"m-1"}');
select test.eq('a sent row is marked with its provider', (select status || '/' || provider from app.notification_outbox where id = (select id from t_m)), 'sent/ses');
select test.eq('today''s provider count includes it', (app.outbox_due(50)->>'ses_today')::int, 1);
select app.email_suppress('Bounce@Example.test', 'bounce');
select test.ok('a bounced address is on the suppression list in lower case', (app.outbox_due(50)->'suppressed') ? 'bounce@example.test');
select test.ok('an unsubscribed address is listed apart: it still gets replies', (app.outbox_due(50)->'unsubscribed') ? 'm@example.test' and not (app.outbox_due(50)->'suppressed') ? 'm@example.test');
select app.outbox_queue('{"to":"bounce@example.test","subject":"Re","html":"h","text":"t"}');
select test.eq('mail to a bounced address is suppressed as it is queued', (select status from app.notification_outbox where to_address = 'bounce@example.test'), 'suppressed');
select test.lives('a marketing row may be marked as sent through SES (REQ-062: no Resend)', $$update app.notification_outbox set provider = 'ses' where category = 'marketing'$$);
select test.throws('an unknown category is refused', $$select app.outbox_queue('{"to":"x@example.test","subject":"s","html":"h","text":"t","category":"newsletter"}')$$, 'category');

-- 0036: old mail expires and is never sent late; the stuck alert names the cause
reset role;
update app.notification_outbox set status = 'sent' where status = 'queued';
insert into app.notification_outbox (to_address, subject, html, body_text, category, send_after, created_at, attempts, last_error) values
  ('old@example.test', 'Old', 'h', 't', 'transactional', now() + interval '5 hours', now() - interval '50 hours', 3, 'SES 403 UnrecognizedClientException: bad token'),
  ('wait@example.test', 'Retrying', 'h', 't', 'transactional', now() + interval '5 hours', now() - interval '2 hours', 3, 'SES 403 UnrecognizedClientException: bad token'),
  ('planned@example.test', 'Planned', 'h', 't', 'transactional', now() - interval '1 minute', now() - interval '80 hours', 0, null);
select app.outbox_due(50) as due \gset
select test.eq('an email that waited more than 48 hours is not sent', (select count(*) from jsonb_array_elements(:'due'::jsonb -> 'rows') r where r ->> 'to' = 'old@example.test'), 0::bigint);
select test.eq('it is marked expired', (select status from app.notification_outbox where to_address = 'old@example.test'), 'expired');
select test.eq('a scheduled email counts from when it was due', (select status from app.notification_outbox where to_address = 'planned@example.test'), 'queued');
update app.notification_outbox set status = 'sent' where to_address = 'planned@example.test';
select app.watchdog();
reset role;
select test.eq('the alert names the cause and counts both', (select detail from app.site_alert where code = 'outbox_stuck' and cleared_at is null),
  'Waiting more than 30 minutes: 1. Waited more than 48 hours and not sent (last 24 hours): 1. Amazon SES refused the keys on the server.');
update app.notification_outbox set last_error = 'SES 400 BadRequestException: no such box someone@example.test' where to_address in ('wait@example.test', 'old@example.test');
select app.watchdog();
reset role;
select test.ok('an open alert follows the newest cause, with no address in it', (select detail like '%The last error was: SES 400 BadRequestException: no such box an address' from app.site_alert where code = 'outbox_stuck'));
update app.notification_outbox set status = 'sent' where to_address = 'wait@example.test';
select app.watchdog();
reset role;
select test.eq('with nothing waiting it still says what was not sent', (select title from app.site_alert where code = 'outbox_stuck' and cleared_at is null), 'Emails were not sent');
update app.notification_outbox set expired_at = now() - interval '25 hours' where status = 'expired';
select app.watchdog();
reset role;
select test.eq('and clears a day later', (select count(*) from app.site_alert where code = 'outbox_stuck' and cleared_at is null), 0::bigint);
