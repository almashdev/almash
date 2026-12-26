-- kit text-stop (REQ-132): who texted STOP gets no marketing email either, START ends it, and other email still goes.
select test.suite('kit text stop');
insert into app.fx_stop values ('stop@example.test', '(555) 010-0144'), ('go@example.test', '+15550100145'), ('none@example.test', null);
insert into app.notification_outbox (to_address, subject, html, body_text, category, unsubscribe_url)
  select a, 'Hello', 'h', 't', 'marketing', 'https://example.test/u' from unnest(array['stop@example.test', 'go@example.test']) a;
delete from app.text_stop_sync;
select test.eq('nobody told us yet', app.text_stops_known(), false);
select test.eq('the list is taken whole', app.text_stops_set('["+15550100144", "+15550100199"]'), 2);
select test.eq('and we know it now', app.text_stops_known(), true);
select test.eq('the waiting marketing email of that person is held, the other goes', (select string_agg(to_address || ' ' || status, ', ' order by to_address) from app.notification_outbox where to_address in ('stop@example.test', 'go@example.test')), 'go@example.test queued, stop@example.test suppressed');
select test.eq('no marketing, however the number was typed', app.email_may_send(' STOP@example.test', 'marketing'), false);
select test.eq('nor with an extension or a second number beside it', (select string_agg(app.text_stop_key(x), ',') from unnest(array['555-010-0144 ext 12', '1 555 010 0144 x9']) x), '5550100144,5550100144');
update app.fx_stop set phone = '555-010-0145 / 555-010-0144 ext. 2' where email = 'stop@example.test';
select test.eq('two numbers in one field: both count', app.email_may_send('stop@example.test', 'marketing'), false);
select test.eq('a booking email still goes', app.email_may_send('stop@example.test', 'booking'), true);
select test.eq('somebody without a number is not held', app.email_may_send('none@example.test', 'marketing'), true);
insert into app.contact_consent (email, brand_id, channel, status, basis, at) select a, 'greet', 'email', 'granted', 'express', now() from unnest(array['stop@example.test', 'go@example.test']) a;
select test.eq('the greeting leaves that person out', app.greeting_may('stop@example.test')::text || app.greeting_may('go@example.test'), 'falsetrue');
select app.text_stops_set('["+15550100199"]');
select test.eq('START ends it', app.email_may_send('stop@example.test', 'marketing'), true);
select test.throws('a list that is not one changes nothing', $q$select app.text_stops_set('{"a":1}')$q$);
select test.throws('nor one with something else in it', $q$select app.text_stops_set('["hello"]')$q$);
select test.eq('the last list stays', (select count(*) from app.text_stop), 1::bigint);
update app.text_stop_sync set synced_at = now() - interval '25 hours';
select app.greeting_save('{"enabled": true}');
insert into app.greeting_run (code, on_date) values ('christmas', '2033-12-25');
insert into app.greeting_send (run_id, email, name) select id, 'go@example.test', 'Go' from app.greeting_run where on_date = '2033-12-25';
select test.eq('and one already under way stops', app.greeting_next(25, '2033-12-25 10:30-05'), '[]'::jsonb);
select test.eq('greetings wait when the hub was silent for a day', app.greeting_open('2032-12-25 10:30-05'), 'waiting for the STOP list');
