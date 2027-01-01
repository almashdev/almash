-- 49: every page of every open site is told to Bing, day by day (0054, REQ-155).
select test.suite('49 offer pages');
select test.mk_business('oplive'); select test.mk_business('opsetup', 'setup');
select test.mk_staff('op_admin'); select test.grant(test.id('staff:op_admin'), 'oplive', 'admin');
update hub.setting set value = '"owner@example.test"' where key = 'milestones.email';
create function pg_temp.t0() returns timestamptz language sql as $$ select (app._today() + 1)::timestamp at time zone 'America/Toronto' + interval '12 hours' $$;
-- a look that takes nothing: the hold of an hour is put back
create function pg_temp.due(p_after interval) returns jsonb language plpgsql as $$
declare v jsonb; n timestamptz;
begin
  select next_at into n from hub.page_offer where business = 'oplive';
  v := app.offer_due(pg_temp.t0() + p_after);
  update hub.page_offer set next_at = coalesce(n, next_at - interval '1 hour') where business = 'oplive' and v <> 'null'::jsonb;
  return v;
end $$;
create function pg_temp.todo() returns text language sql as $$ select status from hub.todo where business = 'oplive' and ext_id = 'hub:found:bing' $$;
-- the other businesses of the test database are through already
insert into hub.page_offer (business, tried_at, next_at, done_at) select slug, now(), now(), now() from hub.business where slug not in ('oplive', 'opsetup');

select test.eq('an open site starts at its first page, with the day''s share', (pg_temp.due('0') ->> 'business') || (pg_temp.due('0') ->> 'pos') || ' ' || (pg_temp.due('0') ->> 'max'), 'oplive0 10000');
select app.offer_due(pg_temp.t0());
select test.ok('taken, it is held for an hour, whatever happens to the answer', app.offer_due(pg_temp.t0() + interval '59 minutes') = 'null'::jsonb and pg_temp.due('1 hour') ->> 'pos' = '0');
select app.offer_store('oplive', 'https://oplive.example.test/g-1.xml', 1, 20, 400, false, pg_temp.t0());
select test.ok('the rest of the day''s share follows from there', pg_temp.due('1 minute') @> '{"file":"https://oplive.example.test/g-1.xml","file_no":1,"pos":20,"max":9600}');
select app.offer_store('oplive', 'https://oplive.example.test/g-1.xml', 1, 9620, 9600, false, pg_temp.t0() + interval '1 minute');
select test.eq('then nothing until tomorrow', pg_temp.due('11 hours'), 'null'::jsonb);
select test.eq('and tomorrow a full share', pg_temp.due('13 hours') ->> 'max', '10000');
update hub.setting set value = '0' where key = 'offer.daily';
select test.eq('the setting stops it', pg_temp.due('13 hours'), 'null'::jsonb);
update hub.setting set value = '10000' where key = 'offer.daily';
select app.offer_fail('oplive', 'IndexNow answered 429', pg_temp.t0() + interval '1 day');
select test.ok('a refusal waits a day and keeps the place', pg_temp.due('1 day 23 hours') = 'null'::jsonb and pg_temp.due('2 days') @> '{"pos":9620}' and pg_temp.todo() is null);
select app.offer_fail('oplive', 'IndexNow answered 429', pg_temp.t0() + interval '2 days');
select app.offer_fail('oplive', 'IndexNow answered 403', pg_temp.t0() + interval '3 days');
select test.eq('the third in a row opens a To do that says why', pg_temp.todo() || ': ' || (select detail from hub.todo where business = 'oplive' and ext_id = 'hub:found:bing'), 'open: 3 sends in a row failed. The last answer: IndexNow answered 403');
select test.eq('with one email', (select count(*) from hub.email_outbox where template = 'found_online' and subject = 'Oplive: Bing does not get our pages'), 1::bigint);
select app.offer_store('oplive', null, 2, 0, 30, true, pg_temp.t0() + interval '4 days');
select test.eq('a send that works closes it', pg_temp.todo(), 'done');
select test.ok('a site that is through is left alone', pg_temp.due('40 days') = 'null'::jsonb);
select test.ok('the Growth page shows how many were told', app.growth_view(test.id('staff:op_admin')) -> 'offers' @> '[{"business":"oplive","offered":10030,"done":true,"error":null}]');
update hub.business set status = 'live', public_url = 'https://opsetup.example.test' where slug = 'opsetup';
select test.eq('a business starts on the day it opens', pg_temp.due('40 days') ->> 'business', 'opsetup');
