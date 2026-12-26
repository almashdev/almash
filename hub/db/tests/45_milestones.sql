-- 45: an email when visitors at once or requests in a day reach a milestone, for each business and for all (0049, REQ-144).
select test.suite('45 milestones');
select test.mk_business('msone'); select test.mk_business('mstwo'); select test.mk_business('msoff', 'setup');
update hub.business set status = 'setup' where slug not in ('msone', 'mstwo');
update hub.setting set value = '"owner@example.test"' where key = 'milestones.email';
delete from hub.milestone_count where true;
delete from hub.milestone_hit where true;
create function pg_temp.t(p_after interval default '0') returns timestamptz language sql as $$ select timestamptz '2027-04-06 10:00 America/Toronto' + p_after $$;
create function pg_temp.mails() returns bigint language sql as $$ select count(*) from hub.email_outbox where template = 'milestone' and to_email = 'owner@example.test' $$;
create function pg_temp.hits() returns text language sql as $$ select coalesce(string_agg(scope || ':' || metric || ':' || step, ' ' order by scope, metric, step), '') from hub.milestone_hit $$;

select app.milestone_save('msone', 3, 2, pg_temp.t()), app.milestone_save('mstwo', 1, 1, pg_temp.t()), app.milestone_save('msoff', 100, 100, pg_temp.t());
select test.eq('below every step, and a business that is not open counts for nothing', app.milestone_tick(pg_temp.t()), 0);
select app.milestone_save('carmacars', 4, 4, pg_temp.t());
select test.eq('CarmaCars counts in the total', app.milestone_tick(pg_temp.t()), 2);
select test.eq('and only there', pg_temp.hits(), 'all:live:5 all:requests:5');
select test.eq('in one email', pg_temp.mails(), 1::bigint);
select test.ok('that says both', exists (select 1 from hub.email_outbox where template = 'milestone' and subject = '2 milestones reached' and text like '%All businesses: 5 visitors on the site at once (8 now).%' and text like '%All businesses: 5 requests in one day (7 so far).%'));
select test.eq('once', app.milestone_tick(pg_temp.t('30 seconds')), 0);
select app.milestone_save('msone', 30, null, pg_temp.t('1 minute'));
select test.eq('a jump is one line a scope, at the highest step', app.milestone_tick(pg_temp.t('1 minute')), 2);
select test.eq('for the business and for all', pg_temp.hits(), 'all:live:5 all:live:25 all:requests:5 msone:live:25');
select test.eq('a number that was not read stays', (select requests from hub.milestone_count where source = 'msone'), 2);
select test.eq('old visitor numbers count for nothing', app.milestone_tick(pg_temp.t('10 minutes')), 0);
select app.milestone_save('msone', 6, 5, pg_temp.t('1 day'));
select test.eq('a new day tells again, and yesterday''s requests are gone', app.milestone_tick(pg_temp.t('1 day')), 4);
select app.milestone_save('msone', 0, 0, pg_temp.t('1 day'));
