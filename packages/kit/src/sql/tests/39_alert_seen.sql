-- kit alert-seen (alert-seen.sql.tmpl): opened by one, a customer's chat counts for nobody and still waits; an alert is one person's.
select test.suite('kit alert seen');
insert into app.staff (id, email, name, role, owner, active) values
  ('00000000-0000-4000-8000-0000000039f1', 'seen.ada@example.test', 'Ada Seen', 'sales', false, true),
  ('00000000-0000-4000-8000-0000000039f2', 'seen.sam@example.test', 'Sam Seen', 'sales', false, true),
  ('00000000-0000-4000-8000-0000000039f4', 'agent-seen@agents.invalid', 'Seen agent', 'sales', false, true);
create function pg_temp.bell(p_who text) returns integer language sql as $$
  select count(*)::integer from app.alert where read_at is null and staff_id = ('00000000-0000-4000-8000-0000000039' || p_who)::uuid $$;
create function pg_temp.row39() returns text language sql as $$
  select concat_ws(' ', c ->> 'unread', c ->> 'needs_reply', c ->> 'status') from jsonb_array_elements(app.chat_inbox('00000000-0000-4000-8000-0000000039f2', '{}') -> 'chats') c where c ->> 'name' = 'Seen Visitor' $$;
create temp table base39 as select app.chat_unread() as n;
create function pg_temp.more() returns integer language sql as $$ select app.chat_unread() - (select n from base39) $$;
set role service_role;
select app.chat_open('{"vid": "00000000-0000-4000-8000-0000000039e1", "page": "/"}') ->> 'token' as tok \gset
select app.chat_contact(:'tok', '{"name": "Seen Visitor"}');
select app.chat_visitor_message(:'tok', 'I need to talk to somebody');
reset role;
select test.eq('a chat the assistant answers has no number', pg_temp.more() || ' ' || pg_temp.row39(), '0 0 false ai');
select app.chat_handoff(:'tok', 'asked for a person');
select id as cid from app.chat_conversation where token = :'tok' \gset
select test.eq('it waits: one chat, one message, an alert each', concat_ws(' ', pg_temp.more(), pg_temp.row39(), pg_temp.bell('f1'), pg_temp.bell('f2')), '1 1 true waiting 1 1');
select app.chat_thread('00000000-0000-4000-8000-0000000039f4', jsonb_build_object('id', :'cid'));
select test.eq('an agent that reads it opens nothing', concat_ws(' ', pg_temp.more(), pg_temp.bell('f1'), pg_temp.bell('f2')), '1 1 1');
select app.chat_thread('00000000-0000-4000-8000-0000000039f1', jsonb_build_object('id', :'cid'));
select test.eq('Ada opened it: no number and no alert for Sam either', concat_ws(' ', pg_temp.more(), app.chat_counts('00000000-0000-4000-8000-0000000039f2') ->> 'unread', pg_temp.bell('f1'), pg_temp.bell('f2')),
  concat_ws(' ', 0, (select n from base39), 0, 0));
select test.eq('and it still waits for an answer', pg_temp.row39(), '0 true waiting');
select app.chat_visitor_message(:'tok', 'Hello?');
select test.eq('the visitor writes again: it counts for both', concat_ws(' ', pg_temp.more(), pg_temp.row39(), pg_temp.bell('f1'), pg_temp.bell('f2')), '1 1 true waiting 1 1');
select app.chat_staff_do('00000000-0000-4000-8000-0000000039f2', 'reply', jsonb_build_object('id', :'cid', 'body', 'Hi, Sam here.'));
select app.chat_thread('00000000-0000-4000-8000-0000000039f2', jsonb_build_object('id', :'cid'));
select test.eq('answered: no number', pg_temp.more(), 0);

insert into app.alert (staff_id, code, tier, title, url) select s, 'lead_new', 'normal', 'New lead', u
  from unnest(array['00000000-0000-4000-8000-0000000039f1', '00000000-0000-4000-8000-0000000039f2']::uuid[]) s,
       unnest(array['/staff/leads/00000000-0000-4000-8000-0000000039aa', '/staff/visitors?v=abc', '/staff/leads']) u;
select test.eq('three alerts each', pg_temp.bell('f1') || ' ' || pg_temp.bell('f2'), '3 3');
set role service_role;
select test.eq('the page an alert points at reads it', app.alert_seen('00000000-0000-4000-8000-0000000039f1', null, '/staff/leads/00000000-0000-4000-8000-0000000039aa?tab=notes'), 1);
select test.eq('another record of the page does not', app.alert_seen('00000000-0000-4000-8000-0000000039f1', null, '/staff/visitors?v=xyz'), 0);
select test.eq('nor the alerts page, nor a page outside the portal', app.alert_seen('00000000-0000-4000-8000-0000000039f1', null, '/staff/alerts') + app.alert_seen('00000000-0000-4000-8000-0000000039f1', null, '/leads'), 0);
reset role;
select test.eq('for that person only', pg_temp.bell('f1') || ' ' || pg_temp.bell('f2'), '2 3');
select id as aid from app.alert where staff_id = '00000000-0000-4000-8000-0000000039f2' and url = '/staff/leads' \gset
select test.eq('nobody reads the alert of another person', app.alert_seen('00000000-0000-4000-8000-0000000039f1', array[:'aid'::uuid]), 0);
select test.eq('an opened alert is read once, on whichever device', concat_ws(' ', app.alert_seen('00000000-0000-4000-8000-0000000039f2', array[:'aid'::uuid]), app.alert_seen('00000000-0000-4000-8000-0000000039f2', array[:'aid'::uuid]), pg_temp.bell('f2')), '1 0 2');
update app.staff set active = false where id = '00000000-0000-4000-8000-0000000039f1';
select test.throws('a suspended person marks nothing', $$select app.alert_seen('00000000-0000-4000-8000-0000000039f1', null, '/staff')$$, 'do not have access');
select test.eq('only a full id names a conversation', app.alert_seen_all('/staff') + coalesce(app.alert_seen_all(null), 0), 0);
-- the suites after this one count alerts of their own
delete from app.alert where staff_id in ('00000000-0000-4000-8000-0000000039f1', '00000000-0000-4000-8000-0000000039f2', '00000000-0000-4000-8000-0000000039f4');
