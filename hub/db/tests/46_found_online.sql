-- 46: is each business still found: the weekly read of its site, the AI questions, their To dos and emails (0051, REQ-153).
select test.suite('46 found online');
select test.mk_business('folive'); select test.mk_business('fosetup', 'setup');
select test.mk_staff('fo_admin'); select test.mk_staff('fo_none');
select test.grant(test.id('staff:fo_admin'), 'folive', 'admin'); select test.grant(test.id('staff:fo_none'), 'folive', 'support');
update hub.setting set value = '"owner@example.test"' where key = 'milestones.email';
-- a Wednesday at noon, so the hours and days below stay in the week they name
create function pg_temp.t0() returns timestamptz language sql as $$ select (app._week_of(now()) - 26)::timestamp at time zone 'America/Toronto' + interval '12 hours' $$;
create function pg_temp.todo(p_key text) returns text language sql as $$ select status from hub.todo where business = 'folive' and ext_id = 'hub:found:' || p_key $$;
create function pg_temp.mails() returns bigint language sql as $$ select count(*) from hub.email_outbox where template = 'found_online' $$;
create function pg_temp.due(p_after interval) returns boolean language sql as $$ select coalesce(app.found_due(pg_temp.t0() + p_after) ->> 'business' = 'folive', false) $$;
-- the other businesses of the test database are read already
insert into hub.found_check (business, week_of, read_at, addresses, usual) select slug, app._week_of(now()) + 70, now() + interval '100 days', 1, 1 from hub.business where slug not in ('folive', 'fosetup');

select test.ok('a live business is due', pg_temp.due('0'));
select app.found_store('folive', 100, '{}', pg_temp.t0());
select test.ok('a good read holds a week, and one being set up is never read', app.found_due(pg_temp.t0() + interval '6 days') = 'null'::jsonb and pg_temp.due('7 days'));
select app.found_store('folive', 0, '{"The home page answers 500."}', pg_temp.t0() + interval '7 days');
select test.eq('one bad read is only looked at again', coalesce(pg_temp.todo('site'), 'none') || pg_temp.mails(), 'none0');
select test.ok('an hour later', not pg_temp.due('7 days 50 minutes') and pg_temp.due('7 days 1 hour'));
select app.found_store('folive', 0, '{"The home page answers 500."}', pg_temp.t0() + interval '7 days 1 hour');
select test.eq('the second opens the To do and sends one email', pg_temp.todo('site') || pg_temp.mails(), 'open1');
select test.ok('which says what is wrong and where', exists (select 1 from hub.email_outbox where template = 'found_online' and to_email = 'owner@example.test' and subject = 'Folive: search engines meet a fault' and text like '%The home page answers 500.%' and text like '%/growth?view=found&business=folive%'));
select app.found_store('folive', 0, '{"The home page answers 500."}', pg_temp.t0() + interval '8 days 1 hour');
select test.eq('the same fault the next day sends nothing', pg_temp.mails(), 1::bigint);
update hub.todo set status = 'done', closed_at = pg_temp.t0() + interval '8 days 2 hours' where business = 'folive' and ext_id = 'hub:found:site';
select app.found_store('folive', 0, '{"The home page answers 500."}', pg_temp.t0() + interval '9 days 2 hours');
select test.eq('a person who closed it is not asked again about it', pg_temp.todo('site') || pg_temp.mails(), 'done1');
select app.found_store('folive', 98, '{}', pg_temp.t0() + interval '10 days 2 hours');
select app.found_store('folive', 70, '{}', pg_temp.t0() + interval '17 days 3 hours');
select test.eq('a fifth fewer addresses than usual is a drop', (select status || ': ' || detail from hub.todo where business = 'folive' and ext_id = 'hub:found:site') || ' ' || pg_temp.mails(), 'open: The sitemaps list fewer addresses than the usual 98. 2');
select app.found_store('folive', 0, '{"The home page answers 500."}', pg_temp.t0() + interval '24 days 3 hours');
select app.found_store('folive', 70, '{}', pg_temp.t0() + interval '24 days 4 hours');
select test.eq('it stays open while the number stays low, over one bad read too', pg_temp.todo('site') || pg_temp.mails(), 'open2');
select app.found_store('folive', 97, '{}', pg_temp.t0() + interval '24 days 5 hours');
select test.eq('back again, it closes itself', pg_temp.todo('site'), 'done');
select app.found_store('folive', 60, '{}', pg_temp.t0() + interval '25 days');
update hub.todo set status = 'done', closed_at = pg_temp.t0() + interval '25 days 1 hour' where business = 'folive' and ext_id = 'hub:found:site';
select app.found_store('folive', 60, '{}', pg_temp.t0() + interval '25 days 2 hours');
select app.found_store('folive', 40, '{}', pg_temp.t0() + interval '25 days 3 hours');
select test.eq('closed by a person, the lower number is the usual one, and a new drop is told', (select status || ': ' || detail from hub.todo where business = 'folive' and ext_id = 'hub:found:site'), 'open: The sitemaps list fewer addresses than the usual 60.');

-- the questions
create function pg_temp.say(p_who text, p_days int, p_named text, p_engine text default 'chatgpt') returns integer language sql as $$
  select app.found_answers_save(case when p_who is not null then test.id('staff:' || p_who) end, p_engine, app._week_of(now()) - p_days, jsonb_build_object('folive', p_named::jsonb)) $$;
select test.throws('a colleague without the job cannot record', $$select pg_temp.say('fo_none', 7, '[1]')$$, 'Only that business');
select test.throws('there are ten questions', $$select pg_temp.say('fo_admin', 7, '[11]')$$, 'numbered 1 to 10');
select test.throws('not before they were asked', $$select app.found_answers_save(null, 'chatgpt', app._today() + 1, '{"folive":[1]}')$$, 'the last 60 days');
select pg_temp.say('fo_admin', 7, '[4,1,4]');
select test.eq('the first result is no drop', coalesce(pg_temp.todo('answers'), 'none'), 'none');
select pg_temp.say(null, 0, '[2]');
select test.eq('fewer questions than the time before opens a To do', (select status || ': ' || detail from hub.todo where business = 'folive' and ext_id = 'hub:found:answers'), 'open: ChatGPT named us for 1 of 10 questions. The time before it was 2.');
update hub.todo set status = 'done', closed_at = clock_timestamp() where business = 'folive' and ext_id = 'hub:found:answers';
select app._found_todos('folive', now() + interval '1 day');
select test.eq('closed by a person, the same result does not open it again', pg_temp.todo('answers'), 'done');
select test.eq('with its email', (select count(*) from hub.email_outbox where template = 'found_online' and text like '%ChatGPT named us for 1 of 10%'), 1::bigint);
select pg_temp.say(null, 0, '[2,3]');
select test.eq('recorded again with more, it closes', pg_temp.todo('answers'), 'done');
select app.found_tick(app._week_of(now())::timestamp at time zone 'America/Toronto' + interval '9 days 10 hours');
select test.ok('two assistants that were never asked are late on their own', (select status = 'open' and detail like 'Ask Claude, Gemini the ten%' from hub.todo where business = 'folive' and ext_id = 'hub:found:late'));
select pg_temp.say(null, 0, '[2]', 'gemini'); select pg_temp.say(null, 0, '[]', 'claude');
select app.found_tick(app._week_of(now())::timestamp at time zone 'America/Toronto' + interval '9 days 10 hours');
select test.ok('asked now, it closes: nine days are not over', pg_temp.todo('late') is distinct from 'open');
create temp table m as select pg_temp.mails() as n;
select app.found_tick(app._week_of(now())::timestamp at time zone 'America/Toronto' + interval '9 days 13 hours');
select test.ok('then it is late, with one email', pg_temp.todo('late') = 'open' and pg_temp.mails() = (select n + 1 from m));
select test.eq('the page shows the week', (select f -> 'named' ->> 'chatgpt' from jsonb_array_elements(app.growth_view(test.id('staff:fo_admin')) -> 'found') f where (f ->> 'week_of')::date = app._week_of(now())), '[2, 3]');
set role hub_app;
select test.throws('the server reads no table', 'select * from hub.found_check', 'permission denied');
reset role;
