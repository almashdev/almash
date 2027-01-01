-- kit invite-who: a shared mailbox at the business's own website, or no email.
select test.suite('kit invite who');
select test.eq('mailboxes of a business and of a person', (select string_agg(app.is_shared_mailbox(x)::text, ',' order by o) from unnest(array['info@example.test', 'Stay.North@example.test', 'pinelake@pinelake.example.test', 'infosam@example.test', 'sam@example.test', '', null]) with ordinality u(x, o)), 'true,true,true,false,false,false,false');
select test.eq('at its own website: the same host, with www, or a part of it', (select string_agg(app.is_own_domain(e, w)::text, ',' order by o) from unnest(array['info@pine.example.test', 'info@pine.example.test', 'info@example.test'], array['https://pine.example.test/x', 'https://www.pine.example.test/', 'https://pine.example.test/']) with ordinality u(e, w, o)), 'true,true,true');
select test.eq('not another host, a look-alike, a mail provider, or nothing', (select string_agg(app.is_own_domain(e, w)::text, ',' order by o) from unnest(array['info@other.example.test', 'info@xpine.example.test', 'info@gmail.com', 'info@pine.example.test', null], array['https://pine.example.test/', 'https://pine.example.test/', 'https://pine.gmail.com/', null, 'https://pine.example.test/']) with ordinality u(e, w, o)), 'false,false,false,false,false');
-- every day of a year for each brand: 30 days of 120 each, never closer than 30 days to the other's
create temp table turn as select e, d, app.invite_turn(e, false, date '2026-12-26' + d) as one, app.invite_turn(e, true, date '2026-12-26' + d) as two from unnest(array['info@pine.example.test', 'stay@oak.example.test', 'hello@lake.example.test']) e, generate_series(0, 359) d;
select test.eq('each brand has 90 days of 360 for an address', (select array_agg(distinct array[a, b]) from (select count(*) filter (where one) a, count(*) filter (where two) b from turn group by e) x), array[array[90, 90]]::bigint[]);
select test.ok('and the two never write within 30 days', not exists (select 1 from turn x join turn y on y.e = x.e and x.one and y.two and abs(x.d - y.d) <= 30));
select test.eq('two addresses of one business have the same turn, no address has none', array[app.invite_turn('Info@pine.example.test', true, date '2026-12-26') = app.invite_turn('stay@pine.example.test', true, date '2026-12-26'), app.invite_turn(null, true, date '2026-12-26')], array[true, false]);

-- kit 0.97.0: who is on both lists, and who wrote last. pine: only here. oak: both. lake: both, the other wrote 10 days ago.
select test.eq('one key for an address, a host and www', (select count(distinct app.invite_domain_key(x))::int from unnest(array['Info@Pine.example.test ', 'pine.example.test', 'www.pine.example.test']) x), 1);
select test.ok('nothing has no key', app.invite_domain_key('') is null and app.invite_domain_key(null) is null);
create function pg_temp.list(variadic p text[]) returns jsonb language sql as $$ select jsonb_object_agg(app.invite_domain_key(split_part(x, '=', 1)), nullif(split_part(x, '=', 2), '')) from unnest(p) x $$;
create function pg_temp.year(p_email text) returns integer language sql as $$ select count(*) filter (where app.invite_may_write(p_email, false, current_date + d))::int from generate_series(0, 119) d $$;
select test.eq('no comparison yet: everybody takes turns', pg_temp.year('info@pine.example.test'), 30);
select app.invite_compare('tighten', pg_temp.list('pine.example.test'), pg_temp.list('oak.example.test')) as r \gset
select test.eq('the first step of the first comparison: turns for those it knows, the rest waits', array[pg_temp.year('info@pine.example.test'), pg_temp.year('info@new.example.test')], array[30, 0]);
select app.invite_compare('replace', pg_temp.list('pine.example.test', 'oak.example.test', 'lake.example.test'), pg_temp.list('oak.example.test', 'lake.example.test=' || (current_date - 10), 'elm.example.test')) as r \gset
select test.eq('the job gets counts only', :'r'::jsonb, '{"domains": 3, "both": 2, "other_wrote_30_days": 1}'::jsonb);
select test.eq('only here: any day; on both: its turn; new since then: waits', array[pg_temp.year('info@pine.example.test'), pg_temp.year('info@oak.example.test'), pg_temp.year('info@new.example.test')], array[120, 30, 0]);
select test.ok('30 days after the other wrote, whatever the turn', not exists (select 1 from generate_series(0, 19) d where app.invite_may_write('info@lake.example.test', false, current_date + d) or app.invite_may_write('info@lake.example.test', true, current_date + d)));
select app.invite_compare('tighten', pg_temp.list('pine.example.test'), pg_temp.list('pine.example.test=' || current_date)) as r \gset
select test.eq('the first step only makes it stricter', array[pg_temp.year('info@pine.example.test') <= 30, app.invite_may_write('info@pine.example.test', false, current_date), (select count(*) = 3 from app.invite_compared)], array[true, false, true]);
select app.invite_compare('replace', pg_temp.list('pine.example.test'), pg_temp.list('oak.example.test')) as r \gset
update app.invite_compared set compared_at = now() - interval '8 days' where true;
select test.eq('an old comparison: turns for those it knows, the rest waits', array[pg_temp.year('info@pine.example.test'), pg_temp.year('info@new.example.test')], array[30, 0]);
select test.throws('an empty list changes nothing', $$select app.invite_compare('replace', '{"a": null}', '{}')$$, 'missing or empty');
select test.eq('25, 50, 100, 200, then the limit; no start, no email', (select array_agg(app.invite_step(25, d, 200) order by d) from generate_series(0, 5) d) || app.invite_step(0, 3, 200) || app.invite_step(25, 9, 0), array[25, 50, 100, 200, 200, 200, 0, 0]);
delete from app.invite_compared where true;
