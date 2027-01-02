-- follow-watch-tick.sql.tmpl (REQ-150): late follow-ups are counted when the agents' box is silent.
\set ON_ERROR_STOP 1
set client_min_messages = warning;
select test.suite('68 follow watch tick');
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
