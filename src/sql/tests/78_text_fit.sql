-- text-fit.sql.tmpl (REQ-150): an automatic text is never cut in the middle of a sentence.
\set ON_ERROR_STOP 1
set client_min_messages = warning;
select test.suite('78 text fit');
select test.eq('a short text stays as it is', app.text_fit('Your visit is on Monday. See you then.'), 'Your visit is on Monday. See you then.');
create temp table tf as select string_agg(format('Line %s tells one more thing about the visit to your home.', i), ' ' order by i) f from generate_series(1, 8) i;
select test.ok('a long text has at most 300 letters, its first sentence and its link', (select length(x) <= 300 and x like 'Your payment did not go through. Line 1 %home. % https://example.test/p/1' from (select app.text_fit('Your payment did not go through. ' || f || ' Pay here: https://example.test/p/1') x from tf) y));
select test.ok('of a list only the first item', (select x like '%- One thing.%' and x not like '%Another%' from (select app.text_fit(E'You have news:\n- One thing.\n- Another thing.\n' || f) x from tf) y));
select test.ok('"St." ends no sentence', (select app.text_fit('Come to 12 St. Example Street. ' || f) like 'Come to 12 St. Example Street.%' from tf));
select test.ok('one sentence that is too long is not sent', app.text_fit(repeat('a', 301)) is null);
-- what is left out never makes the rest untrue, and how to stop always stays: the cases of comms.test.ts
create temp table tc as select string_agg(format('Line %s tells one more thing about the visit to your home.', i), ' ' order by i) m, 'and a second paper that shows the same name and address as the one before it, printed this year' l from generate_series(1, 4) i;
create temp table tn as select format(E'Please bring all of these:\n- Your licence, %1$s\n- Your contract, %1$s\n- Your card, %1$s', l) n from tc;
select test.eq('a list that says all of these: the link only', (select app.text_fit(n || E'\nSee https://example.test/p') from tn), 'See https://example.test/p');
select test.eq('and how to stop', (select app.text_fit(n || E'\nSee https://example.test/p\nText STOP to end these messages.') from tn), E'See https://example.test/p\nText STOP to end these messages.');
select test.ok('without a link: nothing', (select app.text_fit(n) is null from tn));
select test.eq('"we need all of them" after the list', (select app.text_fit(replace(n, 'Please bring all of these', 'Your papers') || E'\nWe need all of them.\nSee https://example.test/p') from tn), 'See https://example.test/p');
select test.ok('a sentence never stands without the condition after it', (select x not like '%money back%' and x like 'Your visit is on Monday.%Bye.' from (select app.text_fit('Your visit is on Monday. ' || left(m, 180) || ' You get the money back. Only when the room is clean and the keys are in the box by the door at noon on that day. Bye.') x from tc) y));
create temp table tu as select 'Your deposit comes back tomorrow. Unless ' || repeat('the room is not as it was ', 11) || 'today.' u;
select test.eq('the first sentence too: the link, or nothing', (select (app.text_fit(u || ' Read more: https://example.test/d'), app.text_fit(u) is null)::text from tu), '("Read more: https://example.test/d",t)');
select test.eq('every way to stop stays', (select count(*)::int from tc, unnest(array['Text STOP to end.', 'To unsubscribe, answer this text.', 'You can opt out at any time.', 'Reply with stop and we stop.', 'If you no longer want these, tell us.']) s, app.text_fit('We have news. ' || m || ' ' || m || ' ' || s) x where x like '%' || s and length(x) <= 300), 5);
