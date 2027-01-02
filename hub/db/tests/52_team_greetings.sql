-- 52: the team is greeted on a holiday by itself, once a person (0067).
select test.suite('52 team greetings');
select test.mk_staff('greet_ana'), test.mk_staff('greet_ben'), test.mk_staff('greet_gone');
update hub.staff set status = 'suspended' where id = test.id('staff:greet_gone');
create function pg_temp.greeted(p text) returns bigint language sql as $$ select count(*) from hub.email_outbox where template = 'staff_holiday_greeting' and staff_id = test.id('staff:' || p) $$;
select test.eq('the days of 2027', (select string_agg(h.code || ' ' || to_char(d, 'MM-DD'), ', ' order by d) from generate_series('2027-01-01'::date, '2027-12-31', '1 day') d, lateral app._team_holiday(d::date) h),
  'new_year 01-01, family_day 02-15, eid_al_fitr 03-09, good_friday 03-26, easter 03-28, eid_al_adha 05-16, canada_day 07-01, labour_day 09-06, thanksgiving 10-11, christmas 12-25');
select test.eq('an ordinary day has none', app.team_greet('2027-02-16 16:00+00'), 0);
select test.eq('none before 10 AM', app.team_greet('2027-02-15 14:30+00'), 0);
select test.ok('at 10 AM the team is greeted', app.team_greet('2027-02-15 15:05+00') >= 2);
select test.eq('not again a minute later', app.team_greet('2027-02-15 15:06+00'), 0);
select test.eq('one each, none to somebody who is not active', array[pg_temp.greeted('greet_ana'), pg_temp.greeted('greet_ben'), pg_temp.greeted('greet_gone')], array[1, 1, 0]::bigint[]);
update hub.setting set value = 'false' where key = 'team.greetings';
select test.eq('switched off: none', app.team_greet('2027-07-01 16:00+00'), 0);
update hub.setting set value = 'true' where key = 'team.greetings';
