-- inbox.sql.tmpl: one thread a person, who waits on top, a typed address only suggests, linking is logged and undone, answers come back.
-- The customers are those of 55_inbound_mail (p1 one@example.com, p2 two@example.com, p3 and p4 share twin@example.com).
select test.suite('kit inbox');
create or replace function app._inbox_card(p_person text) returns jsonb language sql stable set search_path = app, pg_temp as $$
  select jsonb_build_object('label', b, 'email', c, 'url', '/c/' || a, 'records', '[]'::jsonb) from (values ('p1', 'Customer One', 'one@example.com'), ('p2', 'Customer Two', 'two@example.com')) v(a, b, c) where a = p_person $$;
create or replace function app._inbox_own() returns setof app.inbox_conv language sql stable set search_path = app, pg_temp as $$
  select 'lead:' || l.id, 'form', l.name, l.email, l.phone, null, null, case when l.status = 'new' then l.created_at end, null::timestamptz, l.created_at, l.message, false, null::timestamptz, false from app.lead l where l.source = 'inbox test' $$;
create or replace function app._inbox_own_lines(p_convs text[]) returns setof app.inbox_line language sql stable set search_path = app, pg_temp as $$
  select 'lead:' || l.id, l.created_at, 'form', false, l.name, null, l.message, false, null from app.lead l where 'lead:' || l.id = any (p_convs) $$;
create or replace function app._inbox_people() returns table (person text, email text, phone text) language sql stable set search_path = app, pg_temp as $$ values ('p1', 'one@example.com', null), ('p2', 'two@example.com', null), ('p3', 'twin@example.com', null), ('p4', 'twin@example.com', null) $$;
-- sales sees its own leads and those of nobody; finance sees customers only, and only reads
create or replace function app._inbox_sees(p_staff uuid, p_person text, p_lead text) returns boolean language sql stable set search_path = app, pg_temp as $$
  select case s.role when 'finance' then p_person is not null when 'sales' then not exists (select 1 from app.lead l where l.id::text = p_lead and l.owner_id <> p_staff) else true end from app.staff s where s.id = p_staff and s.active $$;
create or replace function app._inbox_can(p_staff uuid, p_what text, p_person text, p_lead text) returns boolean language sql stable set search_path = app, pg_temp as $$
  select app._inbox_sees(p_staff, p_person, p_lead) and exists (select 1 from app.staff s where s.id = p_staff and s.role <> 'finance') $$;
create or replace function app._inbox_lead_answered(p_staff uuid, p_lead text) returns void language sql set search_path = app, pg_temp as $$ update app.lead set status = 'contacted' where id::text = p_lead and status = 'new' $$;
create or replace function app._inbox_find(p_text text) returns table (key text, label text, detail text) language sql stable set search_path = app, pg_temp as $$ select 'p1', 'Customer One', 'one@example.com' where 'customer one' like '%' || p_text || '%' $$;
insert into app.staff (id, email, name, role) values ('64000000-0000-4000-8000-000000000001', 'boss64@example.test', 'Ada Boss', 'admin'), ('64000000-0000-4000-8000-000000000002', 's64@example.test', 'Sam Sales', 'sales'),
  ('64000000-0000-4000-8000-000000000003', 'f64@example.test', 'Fay Money', 'finance'), ('64000000-0000-4000-8000-000000000004', 't64@example.test', 'Tom Sales', 'sales');
create function pg_temp.st(n int) returns uuid language sql as $$ select ('64000000-0000-4000-8000-00000000000' || n)::uuid $$;
create function pg_temp.mail(p_id text, p_from text, p_more jsonb default '{}') returns text language sql as $$
  select app.inbox_mail_in(jsonb_build_object('message_id', p_id, 'from', p_from, 'name', 'Writer', 'to', 'desk@example.com', 'subject', 'A question', 'body', 'Words and the old email', 'words', 'Can you help?', 'received_at', now()) || p_more) $$;
create function pg_temp.list(n int, p_tab text default 'all', p_q text default null) returns text language sql as $$
  select coalesce(string_agg(concat_ws('|', r ->> 'name', case when (r ->> 'waits')::boolean then 'waits' end, r ->> 'guess'), ', ' order by o), '') from jsonb_array_elements(app.inbox_read(pg_temp.st(n), jsonb_build_object('tab', p_tab, 'q', p_q)) -> 'rows') with ordinality x(r, o) where r ->> 'at' > '2001' $$;
create function pg_temp.say(p_sql text) returns text language plpgsql as $$ declare v text; begin execute p_sql into v; return v; exception when others then return sqlerrm; end $$;
create function pg_temp.conv(p_address text, p_kind text default 'mailx') returns text language sql as $$ select p_kind || ':' || md5(p_address) $$;
create function pg_temp.send(n int, p_id text, p_body text default 'Yes, we can.') returns text language sql as $$
  select pg_temp.say(format('select app.lead_email_send(%L, %L)', pg_temp.st(n), jsonb_build_object('id', p_id, 'subject', 'Re: A question', 'body', p_body, 'html', '<p>x</p>', 'text', p_body))) $$;
-- without what the other suites left
update app.reply_channel set enabled = true where channel = 'email';
delete from app.chat_conversation;
delete from app.inbound_mail;
delete from app.todo where source like 'reply_unanswered:email:%';
delete from app.reply_event where channel = 'email';

select pg_temp.mail('<i1>', 'one@example.com');
select test.eq('an address anybody can type is a suggestion, not the customer', pg_temp.list(1, 'waiting'), 'Writer|waits|Customer One');
select test.eq('and counted as one to link', app.inbox_read(pg_temp.st(1), '{}') -> 'counts', '{"link": 1, "mine": 0, "waiting": 1}'::jsonb);
select test.eq('finance does not see what belongs to nobody', pg_temp.list(3), '');
select test.eq('nor opens it', pg_temp.say(format('select app.inbox_read(%L, %L)', pg_temp.st(3), jsonb_build_object('what', 'thread', 'c', pg_temp.conv('one@example.com')))), 'That conversation was not found.');
select app.inbox_read(pg_temp.st(1), jsonb_build_object('what', 'thread', 'c', pg_temp.conv('one@example.com')));
select test.eq('opened: still waits, no longer new', (select (r ->> 'waits') || (r ->> 'unread') from jsonb_array_elements(app.inbox_read(pg_temp.st(1), '{}') -> 'rows') r), 'truefalse');
select app.inbox_do(pg_temp.st(2), jsonb_build_object('do', 'link', 'c', pg_temp.conv('one@example.com'), 'to', 'p1'));
select test.eq('a person says yes', pg_temp.list(3), 'Customer One|waits');
select test.eq('linking sends nothing and answers nobody', (select count(*) from app.lead_email_sent where lead_id like 'inbox:%'), 0);
select test.eq('it is written down', (select detail ->> 'to' from app.audit_log where action = 'inbox.link' and subject = pg_temp.conv('one@example.com')), 'p1');
select test.eq('finance only reads', pg_temp.say(format('select app.inbox_do(%L, %L)', pg_temp.st(3), '{"do": "done", "c": "p1"}')) || pg_temp.send(3, 'inbox:' || pg_temp.conv('one@example.com')), 'You can read this conversation, not answer it.You can read this conversation, not answer it.');
select app.inbox_do(pg_temp.st(2), jsonb_build_object('do', 'unlink', 'conv', pg_temp.conv('one@example.com')));
select test.eq('and undone', pg_temp.list(3) || pg_temp.list(1), 'Writer|waits|Customer One');
select app.inbox_do(pg_temp.st(2), jsonb_build_object('do', 'unlink', 'c', pg_temp.conv('one@example.com')));
select test.eq('not them: no longer suggested', pg_temp.list(1), 'Writer|waits');
select test.eq('nobody to link to', pg_temp.say(format('select app.inbox_do(%L, %L)', pg_temp.st(1), jsonb_build_object('do', 'link', 'c', pg_temp.conv('one@example.com'), 'to', 'p9'))), 'Choose a customer or a lead from the list.');

-- the To do that is there already, with the conversation
update app.reply_event set received_at = now() - interval '2 hours' where channel = 'email' and ref = pg_temp.conv('one@example.com');
select app.reply_watch();
select test.eq('the To do says what they wrote and opens it', (select detail || ' ' || url from app.todo where source = 'reply_unanswered:email:' || pg_temp.conv('one@example.com') and done_at is null), 'They wrote: Can you help? /staff/inbox?c=' || pg_temp.conv('one@example.com'));
-- the answer, and the answer to it
select test.eq('staff answer', pg_temp.send(2, 'inbox:' || pg_temp.conv('one@example.com')), '{"ok": true, "first": true}');
select test.eq('to the address, kept with its words, one email', (select o.to_address || '|' || s.body || '|' || (select count(*) from app.lead_email_sent x where x.lead_id = s.lead_id) from app.lead_email_sent s join app.notification_outbox o on o.id = s.outbox_id where s.lead_id = 'inbox:' || pg_temp.conv('one@example.com')), 'one@example.com|Yes, we can.|1');
select test.eq('nobody waits, the To do is done, and it is hers', pg_temp.list(1) || '|' || (select count(*) from app.todo where source like 'reply_unanswered:email:%' and done_at is null) || '|' || pg_temp.list(2, 'mine'), 'Writer|0|Writer');
update app.inbox_state set done_at = null, read_at = now() - interval '3 hours';
update app.lead_email_sent set sent_at = now() - interval '1 hour' where lead_id like 'inbox:%';
update app.inbound_mail set received_at = now() - interval '2 hours' where message_id = '<i1>';
update app.notification_outbox set message_id = '0100018f-test-000000', status = 'sent' where id = (select outbox_id from app.lead_email_sent where lead_id = 'inbox:' || pg_temp.conv('one@example.com'));
select pg_temp.mail('<i2>', 'one@example.com', '{"in_reply_to": "<other@x> <0100018f-test-000000@region.example.net>", "words": "And tomorrow?"}');
select test.eq('their answer to us proves the address: it is the customer', pg_temp.list(3), 'Customer One|waits');
-- "not them" still holds for the first one; taken back, both are one thread
update app.inbox_state set apart = false;
select test.eq('one thread, waiting again', pg_temp.list(3), 'Customer One|waits');
select test.eq('with every message in order', (select string_agg(l ->> 'body', ' / ' order by o) from jsonb_array_elements(app.inbox_read(pg_temp.st(1), '{"what": "thread", "c": "p1"}') -> 'lines') with ordinality x(l, o)), 'Can you help? / Yes, we can. / And tomorrow?');
select pg_temp.mail('<i3>', 'stranger@example.com', '{"in_reply_to": "<0100018f-test-000000@region.example.net>"}');
select test.eq('the same answer from another address proves nothing, it suggests', pg_temp.list(1, 'link'), 'Writer|waits|Customer One');
select pg_temp.mail('<i4>', 'pitch@example.com', '{"why": "pitch"}');
select pg_temp.mail('<i5>', 'two@example.com', '{"why": "pitch", "words": "ok thanks"}');
select test.eq('a pitch of a stranger is put aside', pg_temp.list(1, 'aside', null), 'Writer');
select test.eq('a customer is not, and thanks waits for nobody', (select status from app.inbound_mail where message_id = '<i5>') || pg_temp.list(1, 'all', 'thanks'), 'filedWriter|Customer Two');
select test.eq('kept once', pg_temp.mail('<i5>', 'two@example.com'), 'repeat');

-- a form and its lead, a chat
insert into app.lead (id, name, email, message, source, owner_id, created_at) values ('64000000-0000-4000-8000-0000000000a1', 'Lea Form', 'lea@example.test', 'My form', 'inbox test', pg_temp.st(2), now() - interval '5 minutes');
select test.eq('the lead of somebody else is not in the list of a sales person', pg_temp.list(4, 'all', 'my form') || '/' || pg_temp.list(2, 'all', 'my form'), '/Lea Form|waits');
select pg_temp.send(2, '64000000-0000-4000-8000-0000000000a1', 'About your form.');
update app.lead_email_sent set sent_at = now() - interval '4 minutes' where lead_id = '64000000-0000-4000-8000-0000000000a1';
update app.notification_outbox set message_id = '0100018f-form-000000' where id = (select outbox_id from app.lead_email_sent where lead_id = '64000000-0000-4000-8000-0000000000a1');
select pg_temp.mail('<i6>', 'lea@example.test', '{"in_reply_to": "<0100018f-form-000000@region.example.net>", "words": "Good, go on."}');
select test.eq('the answer to an email to a lead comes back to the lead', (select string_agg(l ->> 'body', ' / ' order by o) from jsonb_array_elements(app.inbox_read(pg_temp.st(2), '{"what": "thread", "c": "lead:64000000-0000-4000-8000-0000000000a1"}') -> 'lines') with ordinality x(l, o)), 'Re: A question: About your form. / About your form. / Good, go on.');
select test.eq('and is hidden with it', pg_temp.list(4, 'all', 'good, go on'), '');
insert into app.chat_conversation (id, name, email, status, lead_ref, last_visitor_at) values ('64000000-0000-4000-8000-0000000000c1', 'Lea Chat', 'lea@example.test', 'waiting', '64000000-0000-4000-8000-0000000000a1', now());
insert into app.chat_message (conversation_id, sender, body, at) values ('64000000-0000-4000-8000-0000000000c1', 'visitor', 'Hello from the chat', now() + interval '1 second');
select test.eq('the chat of that lead is the same thread, answered in the chat first', app.inbox_read(pg_temp.st(2), '{"what": "thread", "c": "chat:64000000-0000-4000-8000-0000000000c1"}') #>> '{ways,0}', '{"id": "64000000-0000-4000-8000-0000000000c1", "to": null, "channel": "chat"}');
select test.eq('not by somebody who may not see the lead', pg_temp.say(format('select app.inbox_do(%L, %L)', pg_temp.st(4), '{"do": "reply", "c": "chat:64000000-0000-4000-8000-0000000000c1", "channel": "chat", "id": "64000000-0000-4000-8000-0000000000c1", "body": "Hi"}')), 'That conversation was not found.');
select app.inbox_do(pg_temp.st(2), '{"do": "reply", "c": "chat:64000000-0000-4000-8000-0000000000c1", "channel": "chat", "id": "64000000-0000-4000-8000-0000000000c1", "body": "Hi Lea"}');
select test.eq('the chat has the answer', (select body from app.chat_message where conversation_id = '64000000-0000-4000-8000-0000000000c1' and sender = 'staff'), 'Hi Lea');
select app.inbox_do(pg_temp.st(1), jsonb_build_object('do', 'link', 'c', pg_temp.conv('stranger@example.com'), 'to', 'lead:64000000-0000-4000-8000-0000000000a1'));
select test.eq('a conversation can be linked to a lead', app.inbox_read(pg_temp.st(1), jsonb_build_object('what', 'thread', 'c', pg_temp.conv('stranger@example.com'))) ->> 'c', 'lead:64000000-0000-4000-8000-0000000000a1');
-- an email from the page of a customer
select test.eq('a customer is emailed from their page', pg_temp.send(1, 'inbox:p2', 'About your order.'), '{"ok": true, "first": true}');
select test.eq('to the address of the customer', (select o.to_address from app.lead_email_sent s join app.notification_outbox o on o.id = s.outbox_id where s.lead_id = 'inbox:p2'), 'two@example.com');
select test.eq('somebody who does not exist', pg_temp.send(1, 'inbox:p9'), 'That conversation was not found.');
select test.eq('the history of a customer', app.inbox_read(pg_temp.st(3), '{"what": "history", "person": "p2"}') #>> '{rows,0,detail}', 'About your order.');
select app.inbox_do(pg_temp.st(1), '{"do": "done", "c": "p1"}');
select test.ok('no answer needed: it no longer waits', pg_temp.list(3) not like '%Customer One|waits%' and pg_temp.list(3) like '%Customer One%');
select app.inbox_do(pg_temp.st(1), '{"do": "undone", "c": "p1"}');
select test.ok('and back', pg_temp.list(3) like '%Customer One|waits%');
select test.eq('find', app.inbox_read(pg_temp.st(1), '{"what": "find", "q": "one"}') #>> '{0,key}', 'p1');
select test.eq('what is not ours waits in no key: no address in an address', (select count(*) from app._inbox_all() where key like '%@%'), 0);
select test.ok('browsers reach none of it', not (has_function_privilege('anon', 'app.inbox_read(uuid,jsonb)', 'execute') or has_function_privilege('authenticated', 'app._inbox_all()', 'execute') or has_table_privilege('authenticated', 'app.inbox_state', 'select')));
-- an agent, a merge, and a customer who is forgotten
update app.agent_role set staff_id = pg_temp.st(4) where role = (select min(role) from app.agent_role);
select test.eq('an agent keeps to its own tools', pg_temp.say(format('select app.inbox_read(%L, %L)', pg_temp.st(4), '{}')) || pg_temp.send(4, 'inbox:p2'), 'The inbox is for people.The inbox is for people.');
update app.agent_role set staff_id = null where staff_id = pg_temp.st(4);
select app.inbox_moved('p2', 'p1');
select test.ok('two customers became one: one thread', not exists (select 1 from app._inbox_all() where key = 'p2') and (select count(*) from app.lead_email_sent where lead_id = 'inbox:p1') = 1);
select app.inbox_forget('One@example.com', 'p1');
select test.eq('forgotten: no email to or from them is left', (select count(*) from app.inbound_mail where from_address = 'one@example.com') + (select count(*) from app.lead_email_sent s join app.notification_outbox o on o.id = s.outbox_id where o.to_address = 'one@example.com') + (select count(*) from app._inbox_all() where key = 'p1'), 0::bigint);
delete from app.lead where source = 'inbox test';
update app.reply_channel set enabled = false where channel = 'email';
