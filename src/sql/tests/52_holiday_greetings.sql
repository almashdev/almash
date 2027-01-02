-- kit holiday-greetings (REQ-132): once a person and holiday, only who agreed, points once, no gift on a day of remembrance.
-- the greetings also wait for the list of STOP numbers (kit text-stop): the hub sent an empty one
select app.text_stops_set('[]');
select test.suite('kit holiday greetings');
insert into app.brand (id, name) values ('greet', 'Greet') on conflict do nothing;
insert into app.fx_greet (email, name, profile) values ('Ann@example.test', 'Ann Example', true), ('bob@example.test', 'Bob', false), ('out@example.test', 'Out', true),
  ('never@example.test', 'Never', true), ('late@example.test', 'Late', true), ('old@example.test', 'Old', true);
insert into app.contact_consent (email, brand_id, channel, status, basis, at) values
  ('ann@example.test', 'greet', 'email', 'granted', 'express', now() - interval '3 years'), ('bob@example.test', 'greet', 'email', 'granted', 'implied', now() - interval '1 month'),
  ('out@example.test', 'greet', 'email', 'granted', 'express', now() - interval '2 days'), ('out@example.test', 'greet', 'email', 'withdrawn', 'express', now() - interval '1 day'),
  ('late@example.test', 'greet', 'email', 'granted', 'express', now()), ('old@example.test', 'greet', 'email', 'granted', 'implied', now() - interval '8 months');
insert into app.email_suppression (address, reason) values ('late@example.test', 'unsubscribe');
create function pg_temp.at(p text) returns timestamptz language sql as $$ select p::timestamp at time zone 'America/Toronto' $$;
create function pg_temp.next(p text) returns jsonb language sql as $$ select app.greeting_next(25, pg_temp.at(p)) $$;
create function pg_temp.done(p text) returns void language sql as $$ select app.greeting_queue((x ->> 'run_id')::uuid, x ->> 'email', 'Hello', '<p>Hello</p>', 'Hello', 'https://example.test/u', pg_temp.at(p)) from jsonb_array_elements(pg_temp.next(p)) x $$;

select test.eq('off until the business turns it on', app.greeting_open(pg_temp.at('2030-10-14 10:30')), 'off');
select app.greeting_save('{"enabled": true}');
select test.eq('not before the hours', app.greeting_open(pg_temp.at('2030-10-14 09:59')), 'outside the hours');
select test.eq('an ordinary day', app.greeting_open(pg_temp.at('2030-10-15 10:30')), 'no holiday');
select test.eq('only who agreed: not withdrawn, silent, unsubscribed, or an enquiry of 8 months ago', app.greeting_open(pg_temp.at('2030-10-14 10:30')), 'thanksgiving: 2');
select test.eq('a second run opens nothing', app.greeting_open(pg_temp.at('2030-10-14 10:31')), 'open');
select test.eq('points for a profile only', (select string_agg(x ->> 'name' || ' ' || (x ->> 'points'), ', ' order by x ->> 'email') from jsonb_array_elements(pg_temp.next('2030-10-14 10:32')) x), 'Ann 100, Bob 0');
select test.eq('a run that stopped in between adds no points again, and still says them', (select string_agg(x ->> 'points', ',' order by x ->> 'email') from jsonb_array_elements(pg_temp.next('2030-10-14 10:33')) x) || ' ' || (select points from app.fx_greet where name like 'Ann%'), '100,0 100');
select test.eq('one capped code, 14 days', (select code || ' ' || bps || ' ' || max_cents || ' ' || (until_at at time zone 'America/Toronto')::date from app.fx_greet_code), 'THANKSGIVINGGIFT30 500 5000 2030-10-29');
select pg_temp.done('2030-10-14 10:34');
select test.eq('and nobody twice', pg_temp.next('2030-10-14 10:35'), '[]'::jsonb);
select test.eq('a second worker with the same person writes nothing', (select bool_or(app.greeting_queue(run_id, email, 'Hello', 'h', 't', 'https://example.test/u'))::text from app.greeting_send)
  || (select count(*) from app.notification_outbox where template = 'holiday_greeting'), 'false2');

update app.notification_outbox set status = 'sent' where to_address = 'ann@example.test' and template = 'holiday_greeting';
select app.greeting_open(pg_temp.at('2030-11-11 11:00'));
select test.eq('an email held in the outbox never leaves after its day', (select string_agg(status, ',' order by to_address) from app.notification_outbox where template = 'holiday_greeting'), 'sent,suppressed');
select test.eq('a day of remembrance: words only', (select x ->> 'points' || (x ->> 'offer') || (x ->> 'solemn') from jsonb_array_elements(pg_temp.next('2030-11-11 11:01')) x where x ->> 'name' = 'Ann'), '0{}true');
insert into app.email_suppression (address, reason) values ('bob@example.test', 'unsubscribe');
select test.eq('unsubscribed while waiting: not sent', (select string_agg(x ->> 'name', ',') from jsonb_array_elements(pg_temp.next('2030-11-11 11:02')) x), 'Ann');
select app.greeting_open(pg_temp.at('2030-11-11 18:00'));
select test.eq('who was not reached that day is skipped', (select string_agg(status || ':' || coalesce(reason, ''), ',' order by email) from app.greeting_send w join app.greeting_run r on r.id = w.run_id where r.code = 'remembrance_day'), 'skipped:the holiday was over,skipped:unsubscribed or not to be emailed');

select app.greeting_open(pg_temp.at('2030-12-25 10:00'));
select app.greeting_save('{"enabled": false}');
select test.eq('switched off: nothing more goes', pg_temp.next('2030-12-25 10:01'), '[]'::jsonb);
select app.greeting_open(pg_temp.at('2030-12-25 10:02'));
select test.eq('and who waited is skipped', (select reason from app.greeting_send w join app.greeting_run r on r.id = w.run_id where r.code = 'christmas'), 'switched off');
select test.throws('a day moves by a week at most', $q$select app.greeting_save(jsonb_build_object('code', 'eid_al_fitr', 'next_on', ((select min(on_date) from app.greeting_date where code = 'eid_al_fitr' and on_date >= current_date) + 8)::text))$q$);
select test.eq('25 holidays, two of them solemn', (select count(*) || ' ' || count(*) filter (where is_solemn) from app.greeting_holiday), '25 2');
-- a business's points that fail never stop the greeting, and a holiday moved onto a day of remembrance gives way
select app.greeting_save('{"enabled": true}');
create or replace function app.greeting_points(p_email text, p_points integer, p_key text, p_note text) returns integer language plpgsql as $$ begin raise exception 'broken'; end $$;
update app.greeting_date set on_date = '2031-11-11' where code = 'diwali' and extract(year from on_date) = 2031;
select test.eq('a day of remembrance wins', app.greeting_open(pg_temp.at('2031-11-11 10:30')), 'remembrance_day: 1');
select app.greeting_open(pg_temp.at('2031-12-25 10:30'));
select test.eq('broken points: the greeting goes without them', (select x ->> 'points' from jsonb_array_elements(pg_temp.next('2031-12-25 10:31')) x), '0');
insert into app.contact_consent (email, brand_id, channel, status, basis, at) values ('ann@example.test', 'greet', 'email', 'withdrawn', 'transactional', now() + interval '1 minute');
select test.eq('a withdrawal counts on any basis', app.greeting_may('Ann@example.test'), false);
