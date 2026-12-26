-- 44: every person who waits, in one list, and one email for each (0047, REQ-001).
select test.suite('44 people waiting');
select test.mk_business('waone'); select test.mk_business('watwo'); select test.mk_business('waoff', 'setup');
select test.mk_staff('wa_admin'); select test.grant(test.id('staff:wa_admin'), 'waone', 'admin');
select test.mk_staff('wa_fin'); select test.grant(test.id('staff:wa_fin'), 'waone', 'finance');
select test.mk_staff('wa_other'); select test.grant(test.id('staff:wa_other'), 'watwo', 'admin');
update hub.setting set value = '"owner@example.test"' where key = 'waiting.email';
update hub.business set status = 'setup' where slug not in ('waone', 'watwo');
-- a morning of its own, 08:00 in Toronto, so no other test's emails count
create function pg_temp.t(p_after interval default '0') returns timestamptz language sql as $$ select timestamptz '2027-03-02 08:00 America/Toronto' + p_after $$;
create function pg_temp.todo(p_id text, p_kind text, p_url text, p_title text, p_detail text default null, p_status text default 'open', p_role text default null, p_biz text default 'waone') returns void language sql as $$
  select app.sync_changes(p_biz, jsonb_build_object('todos', jsonb_build_array(jsonb_build_object('id', p_id, 'kind', p_kind, 'title', p_title, 'detail', p_detail, 'priority', 'high', 'status', p_status, 'role', p_role, 'url', p_url, 'opened_at', '2027-03-02T12:00:00Z',
    'closed_at', case when p_status = 'closed' then '2027-03-02T13:00:00Z' end))), null) $$;
create function pg_temp.list(p_who text) returns text language sql as $$ select coalesce(string_agg(x ->> 'kind' || coalesce(' ' || (x ->> 'who'), '') || ' ' || (x ->> 'title'), ' | ' order by x ->> 'kind', x ->> 'title'), '') from jsonb_array_elements(app.portal_waiting(test.id('staff:' || p_who))) x $$;
create function pg_temp.mails(p_template text default 'waiting_new') returns bigint language sql as $$ select count(*) from hub.email_outbox where template = p_template and to_email = 'owner@example.test' $$;
create function pg_temp.last() returns hub.email_outbox language sql as $$ select o from hub.email_outbox o where to_email = 'owner@example.test' order by ctid desc limit 1 $$;

select test.eq('only open businesses are read', app.waiting_businesses(), '["waone","watwo"]'::jsonb);
select app.waiting_save('waone', '[{"id":"L1","name":"Avery Sample","source":"quote form","url":"/staff/leads/1","at":"2027-03-02T12:30:00Z"}]', '[{"id":"O1","kind":"booking","number":"B-7","name":"Blake Tester","url":"/staff/requests/7","at":"2027-03-02T12:40:00Z"}]', '[]', pg_temp.t());
select test.eq('a new lead and a new request are on the list, by first name', pg_temp.list('wa_admin'), 'lead Avery New lead from quote form | request Blake New booking B-7');
select test.eq('another business does not see them', pg_temp.list('wa_other'), '');
select test.eq('two at once are told', app.waiting_tick(pg_temp.t()), 2);
select test.eq('in one email', pg_temp.mails(), 1::bigint);
select test.ok('with the brand, what it is and the page to open', (pg_temp.last()).subject = '2 people wait for an answer' and (pg_temp.last()).text like '%Waone: a new lead, from Avery. New lead from quote form. Since March 2, 7:30 am. Open it: https://waone.example.test/staff/leads/1%');
select test.eq('and never again', app.waiting_tick(pg_temp.t('1 minute')), 0);

-- chats and messages, from the To dos
select pg_temp.todo('T1', 'task', '/staff/inbox/11', 'Live chat message waited over 10 minutes');
select pg_temp.todo('T2', 'agent_handback', '/staff/inbox/11', 'The Support agent left a chat for a person', 'They ask about June. Write to avery@example.test or +1 555 010 0199.');
select pg_temp.todo('T3', 'task', '/staff/stock', 'Order more boxes');
select pg_temp.todo('T4', 'lead_followup', '/staff/leads/9', 'Follow up');
select pg_temp.todo('T5', 'agent_handback', '/staff/leads/1', 'A lead for a person', 'Wants a quote for two weeks');
select test.eq('one chat with two To dos is one person', app.waiting_tick(pg_temp.t('2 minutes')), 1);
select test.eq('other work, a follow-up and the lead already listed add nobody', (select count(*) from hub.waiting where business = 'waone' and closed_at is null), 3::bigint);
select test.eq('the email names the brand and the chat', (pg_temp.last()).subject, 'Waone: a live chat waits for you');
select test.ok('it says what they want and holds no address or number', (pg_temp.last()).text like '%They ask about June.%' and (pg_temp.last()).text !~ '(example\.test or|avery@|555)');
select test.ok('its button opens the chat', (pg_temp.last()).html like '%href="https://waone.example.test/staff/inbox/11"%');
select test.ok('the lead shows what its To do says', exists (select 1 from jsonb_array_elements(app.portal_waiting(test.id('staff:wa_admin'))) x where x ->> 'id' = 'lead:L1' and x ->> 'detail' = 'Wants a quote for two weeks'));

-- closed there is closed here: the contract's word is "closed"
select pg_temp.todo('T1', 'task', '/staff/inbox/11', 'x', null, 'closed'); select app.waiting_tick(pg_temp.t('3 minutes'));
select test.eq('a closed To do is done', (select status from hub.todo where business = 'waone' and ext_id = 'T1'), 'done');
select test.ok('the chat stays while its other To do is open', exists (select 1 from hub.waiting where kind = 'chat' and business = 'waone' and closed_at is null));
select app.waiting_save('waone', null, null, '["T3","T4","T5"]', now() + interval '1 second'); select app.waiting_tick(pg_temp.t('4 minutes'));
select test.eq('an open To do the business no longer lists is done, and the chat leaves', (select t.status || ',' || (select count(*) from hub.waiting where kind = 'chat' and business = 'waone' and closed_at is null) from hub.todo t where business = 'waone' and ext_id = 'T2'), 'done,0');
select test.eq('a part that was not read closes nobody', pg_temp.list('wa_admin'), 'lead Avery New lead from quote form | request Blake New booking B-7');
select app.waiting_save('waone', '[]', null, null, pg_temp.t('5 minutes'));
select test.eq('a lead no longer new leaves', pg_temp.list('wa_admin'), 'request Blake New booking B-7');
select test.eq('an agent left it to a person before that: it stays, without a second email', app.waiting_tick(pg_temp.t('5 minutes')) || ' ' || pg_temp.list('wa_admin'), '0 lead A lead for a person | request Blake New booking B-7');
select pg_temp.todo('T2', 'agent_handback', '/staff/inbox/11', 'They wrote again');
select test.eq('somebody who waits again is told again', app.waiting_tick(pg_temp.t('6 minutes')), 1);

-- who sees what, and the number in the menu
select pg_temp.todo('T6', 'task', '/staff/messages/3', 'For the admin only', null, 'open', 'admin'); select app.waiting_tick(pg_temp.t('7 minutes'));
select test.ok('a row for another role is not shown', pg_temp.list('wa_fin') not like '%admin only%' and pg_temp.list('wa_admin') like '%admin only%');
select test.eq('the menu counts the same', (app.portal_badges(test.id('staff:wa_admin')) ->> 'waiting')::int, jsonb_array_length(app.portal_waiting(test.id('staff:wa_admin'))));

-- 9:00: who still waits from the day before, once
update hub.waiting set told_at = pg_temp.t('-1 day') where told_at is not null;
select test.eq('not before nine', app.waiting_tick(pg_temp.t('30 minutes')), 0);
select test.eq('at nine, everybody who still waits', app.waiting_tick(pg_temp.t('1 hour')), 4);
select test.eq('once a day', app.waiting_tick(pg_temp.t('2 hours')) || ',' || pg_temp.mails('waiting_day'), '0,1');

-- a burst never floods the mailbox
update hub.email_outbox set created_at = pg_temp.t('5 hours') where to_email = 'owner@example.test';
insert into hub.email_outbox (to_email, template, category, subject, html, text, created_at) select 'owner@example.test', 'waiting_new', 'account', 's', 'h', 't', pg_temp.t('5 hours') from generate_series(1, 12);
select app.waiting_save('watwo', '[{"id":"L2","name":"Casey","url":"javascript:alert(1)","at":"2027-03-02T18:00:00Z"}]', null, null, pg_temp.t('5 hours'));
select test.eq('past 12 in an hour it waits', app.waiting_tick(pg_temp.t('5 hours 10 minutes')), 0);
select test.eq('and goes with the next', app.waiting_tick(pg_temp.t('6 hours 10 minutes')), 1);
select test.ok('a link never leaves the business''s own address', (pg_temp.last()).html like '%href="https://watwo.example.test/"%' and (pg_temp.last()).html not like '%javascript%');
update hub.setting set value = '""' where key = 'waiting.email';
select app.waiting_save('watwo', '[{"id":"L3","url":"/staff/leads/3"}]', null, null, pg_temp.t('7 hours'));
select test.eq('no address, no email', app.waiting_tick(pg_temp.t('7 hours')), 0);
set role hub_app;
select test.throws('the server reads no table', 'select * from hub.waiting', 'permission denied');
reset role;
