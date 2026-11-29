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
select test.throws('a marketing row can never be marked as sent through SES', $$update app.notification_outbox set provider = 'ses' where category = 'marketing'$$, 'marketing_not_ses');
select test.throws('an unknown category is refused', $$select app.outbox_queue('{"to":"x@example.test","subject":"s","html":"h","text":"t","category":"newsletter"}')$$, 'category');
