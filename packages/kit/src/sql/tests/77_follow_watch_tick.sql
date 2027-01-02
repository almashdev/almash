-- follow-watch-tick.sql.tmpl (REQ-150): late follow-ups are counted when the agents' box is silent.
\set ON_ERROR_STOP 1
set client_min_messages = warning;
select test.suite('77 follow watch tick');
update app.agent_setting set swept_at = '2027-01-05 15:00+00';
delete from app.follow_seen;
select app.reply_watch('2027-01-05 15:10+00');
select test.eq('the agents'' round ran 10 minutes ago: nothing twice', (select count(*)::int from app.follow_seen), 0);
select app.reply_watch('2027-01-05 15:20+00');
select test.eq('silent for 20 minutes: the minute tick counts', (select count(*)::int from app.follow_seen), 1);
select app.reply_watch('2027-01-05 15:21+00');
select test.eq('once in 10 minutes', (select count(*)::int from app.follow_seen), 1);
update app.agent_setting set swept_at = null;
select app.reply_watch('2027-01-05 15:30+00');
select test.eq('agents that never ran: it counts too', (select count(*)::int from app.follow_seen), 2);
-- closed by a person while they are late: quiet for a day
create function pg_temp.late() returns text language sql as $$ select count(*) filter (where done_at is null) || ' open of ' || count(*) from app.todo where source like 'agent_handback:sales:follow_ups_late%' $$;
insert into app.follow_late values (now() - interval '3 days');
select app.reply_watch(date_trunc('hour', now()));
select test.eq('late: one To do', pg_temp.late(), '1 open of 1');
update app.todo set done_at = now() where source = 'agent_handback:sales:follow_ups_late';
select app._agent_follow_watch(now() + interval '10 minutes'), app._agent_follow_watch(now() + interval '23 hours');
select test.eq('a person closed it: no new one that day', pg_temp.late(), '0 open of 1');
select app._agent_follow_watch(now() + interval '25 hours');
select test.eq('still late after a day: it comes again', pg_temp.late(), '1 open of 2');
delete from app.follow_late; select app._agent_follow_watch(now());
select test.eq('nothing is late: it closes by itself', pg_temp.late(), '0 open of 2');
update app.todo set done_at = done_at - interval '2 days' where source = 'agent_handback:sales:follow_ups_late';   -- the one a person closed
insert into app.follow_late values (now() - interval '3 days'); select app._agent_follow_watch(now() + interval '20 minutes');
select test.eq('and that one does not hold up the next late ones', pg_temp.late(), '1 open of 3');
delete from app.follow_late; delete from app.todo where source like 'agent_handback:sales:follow_ups_late%';
