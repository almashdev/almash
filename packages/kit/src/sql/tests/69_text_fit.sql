-- text-fit.sql.tmpl (REQ-150): an automatic text is never cut in the middle of a sentence.
\set ON_ERROR_STOP 1
set client_min_messages = warning;
select test.suite('67 text fit');
select test.eq('a short text stays as it is', app.text_fit('Your visit is on Monday. See you then.'), 'Your visit is on Monday. See you then.');
create temp table tf as select string_agg(format('Line %s tells one more thing about the visit to your home.', i), ' ' order by i) f from generate_series(1, 8) i;
select test.ok('a long text has at most 300 letters, its first sentence and its link', (select length(x) <= 300 and x like 'Your payment did not go through. Line 1 %home. % https://example.test/p/1' from (select app.text_fit('Your payment did not go through. ' || f || ' Pay here: https://example.test/p/1') x from tf) y));
select test.ok('of a list only the first item', (select x like '%- One thing.%' and x not like '%Another%' from (select app.text_fit(E'You have news:\n- One thing.\n- Another thing.\n' || f) x from tf) y));
select test.ok('"St." ends no sentence', (select app.text_fit('Come to 12 St. Example Street. ' || f) like 'Come to 12 St. Example Street.%' from tf));
select test.ok('one sentence that is too long is not sent', app.text_fit(repeat('a', 301)) is null);
