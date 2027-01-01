-- inbox.sql.tmpl: one thread a person, who waits on top, a typed address only suggests, linking is logged and undone, answers come back.
-- The customers are those of 55_inbound_mail (p1 one@example.com, p2 two@example.com, p3 and p4 share twin@example.com).
select test.suite('kit inbox');
create or replace function app._inbox_card(p_person text) returns jsonb language sql stable set search_path = app, pg_temp as $$
  select jsonb_build_object('label', b, 'email', c, 'url', '/c/' || a, 'records', '[]'::jsonb) from (values ('p1', 'Customer One', 'one@example.com'), ('p2', 'Customer Two', 'two@example.com')) v(a, b, c) where a = p_person $$;
create or replace function app._inbox_own(p_convs text[] default null) returns setof app.inbox_conv language sql stable set search_path = app, pg_temp as $$
  select 'lead:' || l.id, 'form', l.name, l.email, l.phone, null, null, case when l.status = 'new' then l.created_at end, null::timestamptz, l.created_at, l.message, false, null::timestamptz, false from app.lead l where l.source = 'inbox test' and (p_convs is null or 'lead:' || l.id = any (p_convs)) $$;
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
select test.ok('browsers reach none of it', not (has_function_privilege('anon', 'app.inbox_read(uuid,jsonb)', 'execute') or has_function_privilege('authenticated', 'app._inbox_all(text[])', 'execute') or has_table_privilege('authenticated', 'app.inbox_state', 'select')));
-- an agent, a merge, and a customer who is forgotten
update app.agent_role set staff_id = pg_temp.st(4) where role = (select min(role) from app.agent_role);
select test.eq('an agent keeps to its own tools', pg_temp.say(format('select app.inbox_read(%L, %L)', pg_temp.st(4), '{}')) || pg_temp.send(4, 'inbox:p2'), 'The inbox is for people.The inbox is for people.');
update app.agent_role set staff_id = null where staff_id = pg_temp.st(4);
-- ---- what a reviewer found. Each part has its own people: r<n>@example.test
create or replace function app._inbox_people() returns table (person text, email text, phone text) language sql stable set search_path = app, pg_temp as $$ values ('p1', 'one@example.com', null), ('p2', 'two@example.com', null), ('p3', 'twin@example.com', null), ('p4', 'twin@example.com', null), ('p2', null, '+1 555 010 0177') $$;
create function pg_temp.ways(n int, p_c text) returns text language sql as $$ select (w ->> 'id') || ' ' || (w ->> 'to') from jsonb_array_elements(app.inbox_read(pg_temp.st(n), jsonb_build_object('what', 'thread', 'c', p_c)) -> 'ways') w where w ->> 'channel' = 'email' $$;
create function pg_temp.sent(p_lead text, p_id text) returns void language sql as $$ update app.notification_outbox set message_id = p_id where id = (select outbox_id from app.lead_email_sent where lead_id = p_lead order by id desc limit 1) $$;
create function pg_temp.waits(p_c text) returns text language sql as $$ select app.inbox_read(pg_temp.st(1), jsonb_build_object('what', 'thread', 'c', p_c)) ->> 'waits' $$;
insert into app.lead (id, name, email, phone, message, source, owner_id, status, created_at) values
  ('64000000-0000-4000-8000-0000000000b1', 'Rae One', 'r1@example.test', '5550100177', 'Rae first', 'inbox test', pg_temp.st(2), 'new', now() - interval '3 hours'), ('64000000-0000-4000-8000-0000000000b2', 'Rae Two', 'r1@example.test', null, 'Rae second', 'inbox test', pg_temp.st(4), 'new', now() - interval '2 hours'),
  ('64000000-0000-4000-8000-0000000000b3', 'Old Lead', 'r3@example.test', null, 'Rae old', 'inbox test', null, 'new', now() - interval '20 days');
select test.eq('a number somebody typed is only suggested', pg_temp.list(1, 'all', 'rae first'), 'Rae One|waits|Customer Two');
-- 1: the address of who wrote last, not of what we did last
select pg_temp.mail('<r1a>', 'r1b@example.test', jsonb_build_object('words', 'From my other address', 'received_at', now() - interval '5 minutes'));
select app.inbox_do(pg_temp.st(1), jsonb_build_object('do', 'link', 'c', pg_temp.conv('r1b@example.test'), 'to', 'lead:64000000-0000-4000-8000-0000000000b1'));
select test.eq('the answer goes where the newest email came from', pg_temp.ways(1, pg_temp.conv('r1b@example.test')), 'inbox:' || pg_temp.conv('r1b@example.test') || ' r1b@example.test');
insert into app.chat_conversation (id, name, email, status, lead_ref, last_visitor_at) values ('64000000-0000-4000-8000-0000000000c2', 'Rae Chat', 'r1c@example.test', 'human', '64000000-0000-4000-8000-0000000000b1', now());
insert into app.chat_message (conversation_id, sender, body, at) values ('64000000-0000-4000-8000-0000000000c2', 'visitor', 'Chat words', now() - interval '1 hour'), ('64000000-0000-4000-8000-0000000000c2', 'staff', 'We are on it', now() - interval '1 minute');
select test.eq('also after our own words in the chat', pg_temp.ways(1, pg_temp.conv('r1b@example.test')), 'inbox:' || pg_temp.conv('r1b@example.test') || ' r1b@example.test');
select test.eq('another address than the person saw is refused', pg_temp.say(format('select app.lead_email_send(%L, %L)', pg_temp.st(1), jsonb_build_object('id', 'inbox:' || pg_temp.conv('r1b@example.test'), 'to', 'r1@example.test', 'subject', 'Re', 'body', 'Hello there', 'html', 'x', 'text', 'x'))), 'The address of this conversation changed. Look at it, then send again.');
select test.eq('and nothing went out', (select count(*) from app.notification_outbox where to_address = 'r1b@example.test'), 0);
-- 5: two leads of one address, two sellers
select pg_temp.send(2, '64000000-0000-4000-8000-0000000000b1', 'Sam writes.') as sam_says, pg_temp.sent('64000000-0000-4000-8000-0000000000b1', '0100018f-rae1-000000');
select pg_temp.send(4, '64000000-0000-4000-8000-0000000000b2', 'Tom writes.'), pg_temp.sent('64000000-0000-4000-8000-0000000000b2', '0100018f-rae2-000000');
select pg_temp.mail('<r5a>', 'r1@example.test', '{"in_reply_to": "<0100018f-rae1-000000@x.example.net>", "words": "To Sam only"}');
select pg_temp.mail('<r5b>', 'r1@example.test', '{"in_reply_to": "<0100018f-rae2-000000@x.example.net>", "words": "To Tom only"}');
select test.eq('each seller sees the answers to their own lead', concat_ws('/', pg_temp.list(2, 'all', 'to sam only'), pg_temp.list(2, 'all', 'to tom only'), pg_temp.list(4, 'all', 'to sam only'), pg_temp.list(4, 'all', 'to tom only')), 'Writer|waits|Customer Two///Writer|waits');
-- an answer from another address, and a new email from the address of one lead: not linked, and not for the other sellers
insert into app.lead (id, name, email, message, source, owner_id, status, created_at) values ('64000000-0000-4000-8000-0000000000b4', 'Rae Four', 'r4@example.test', 'Rae fourth', 'inbox test', pg_temp.st(2), 'contacted', now() - interval '2 hours');
select pg_temp.mail('<s1>', 'r4@example.test', '{"words": "New from the address of Sam"}'), pg_temp.mail('<s2>', 'r1other@example.test', '{"in_reply_to": "<0100018f-rae1-000000@x.example.net>", "words": "To Sam from elsewhere"}');
select test.eq('not linked, and only its seller and the boss see it', (select string_agg(pg_temp.list(n, 'all', 'from the address of sam') || '/' || pg_temp.list(n, 'all', 'to sam from elsewhere'), ' ' order by n) from unnest(array[1, 2, 4]) n), 'Writer|waits/Writer|waits|a lead Writer|waits/Writer|waits|a lead /');
select test.eq('nor opens it', pg_temp.say(format('select app.inbox_read(%L, %L)', pg_temp.st(4), jsonb_build_object('what', 'thread', 'c', pg_temp.conv('r4@example.test')))) || pg_temp.send(4, 'inbox:' || pg_temp.conv('r4@example.test')), 'That conversation was not found.That conversation was not found.');
select pg_temp.mail('<s3>', 'r1@example.test', '{"words": "From an address of two leads"}');
select test.ok('the address of two leads says nothing', (select bool_and(sees is null) from app._inbox_all() where conv = pg_temp.conv('r1@example.test')));
update app.reply_event set received_at = now() - interval '2 hours' where channel = 'email' and ref = pg_temp.conv('r4@example.test') and replied_at is null;
select app.reply_watch();
select test.eq('its To do has no words either', (select detail from app.todo where source = 'reply_unanswered:email:' || pg_temp.conv('r4@example.test') and done_at is null), 'About a lead. Open it to read it.');
-- 4: the To do is for a whole role
update app.reply_event set received_at = now() - interval '2 hours' where channel = 'email' and ref = 'lead:64000000-0000-4000-8000-0000000000b1' and replied_at is null;
select app.reply_watch();
select test.eq('the To do of a lead keeps the words to itself', (select detail || ' ' || url from app.todo where source = 'reply_unanswered:email:lead:64000000-0000-4000-8000-0000000000b1' and done_at is null), 'About a lead. Open it to read it. /staff/inbox?c=lead:64000000-0000-4000-8000-0000000000b1');
-- 7: the number in the menu is the number of the list, for each role
select test.eq('the menu counts what the list counts', (select string_agg(app.inbox_waiting(pg_temp.st(n))::text, ' ' order by n) from generate_series(1, 4) n), (select string_agg(app.inbox_read(pg_temp.st(n), '{}') #>> '{counts,waiting}', ' ' order by n) from generate_series(1, 4) n));
select test.ok('and somebody waits, not the same number for each', (select count(distinct app.inbox_waiting(pg_temp.st(n))) from generate_series(1, 4) n) > 1);
-- one thread is read without the others, and is the same as in the whole inbox
select test.eq('one thread reads as in the whole', (select count(*) from (select distinct conv, key from app._inbox_all()) c where (select array_agg(t order by t.conv, t.last_at, t.words) from app._inbox_thread(c.conv) t) is distinct from (select array_agg(a order by a.conv, a.last_at, a.words) from app._inbox_all() a where a.key = c.key)), 0);
select test.ok('an answer reads one thread, the minute reads the inbox once', (select bool_and(prosrc not like '%_inbox_all(%') from pg_proc where oid in ('app.lead_email_to(uuid,text)'::regprocedure, 'app.lead_email_done(uuid,text,text,text)'::regprocedure, 'app.inbox_do(uuid,jsonb)'::regprocedure, 'app._inbox_after(uuid,text,text)'::regprocedure))
  and (select array_length(string_to_array(prosrc, '_inbox_all('), 1) = 2 from pg_proc where oid = 'app.inbox_minute()'::regprocedure) and (select prosrc not like '%_inbox_all(%' from pg_proc where proname = '_inbox_todo_words'));
-- 14: a message that came in unseen still waits
select app.inbox_do(pg_temp.st(4), jsonb_build_object('do', 'done', 'c', 'lead:64000000-0000-4000-8000-0000000000b2', 'at', now() - interval '1 minute'));
select test.eq('done is about what was on the screen', pg_temp.waits('lead:64000000-0000-4000-8000-0000000000b2') || (select replied_at is null from app.reply_event where ref = 'lead:64000000-0000-4000-8000-0000000000b2'), 'truetrue');
select app.inbox_do(pg_temp.st(4), jsonb_build_object('do', 'done', 'c', 'lead:64000000-0000-4000-8000-0000000000b2', 'at', now()));
select test.eq('with the newest on the screen it is done, and the menu knows at once', pg_temp.waits('lead:64000000-0000-4000-8000-0000000000b2') || (select count(*) from app.inbox_wait where key = 'lead:64000000-0000-4000-8000-0000000000b2'), 'false0');
-- 6: the first day
select test.eq('an old lead that is still new waits before the first day', pg_temp.waits('lead:64000000-0000-4000-8000-0000000000b3'), 'true');
select app.inbox_start();
select test.eq('and no longer after it, a new one still does', pg_temp.waits('lead:64000000-0000-4000-8000-0000000000b3') || pg_temp.waits('lead:64000000-0000-4000-8000-0000000000b1'), 'falsetrue');
select pg_temp.mail('<r6>', 'r3@example.test', '{"words": "Still there?"}');
select app.inbox_do(pg_temp.st(1), jsonb_build_object('do', 'link', 'c', pg_temp.conv('r3@example.test'), 'to', 'lead:64000000-0000-4000-8000-0000000000b3'));
select test.eq('a new message of the same person waits', pg_temp.waits('lead:64000000-0000-4000-8000-0000000000b3'), 'true');
-- 8: the customer, with a number of theirs in the subject
insert into app.inbound_mail (message_id, from_address, to_address, body, received_at, proven, known, status, person, item, how) values ('<r8>', 'two@example.com', 'desk@example.com', 'About my number', now(), true, true, 'filed', 'p2', 'i2', 'number');
select test.eq('proven, and filed by its number: it is the customer', (select key from app._inbox_all() where conv = pg_temp.conv('two@example.com', 'mail') limit 1), 'p2');
-- 10: an out of office answer
select pg_temp.mail('<r10>', 'twin@example.com', '{"proven": true, "automated": true, "words": "I am away until Monday."}');
update app.inbound_mail set status = 'filed', person = 'p3', how = 'address' where message_id = '<r10>';
select test.eq('an out of office answer of a customer waits for nobody', (select count(*) from app._inbox_all() where conv = pg_temp.conv('twin@example.com', 'mail') and in_at is not null), 0);
-- 11: the nightly clean
update app.inbound_mail set received_at = now() - interval '200 days', status = 'waiting' where message_id in ('<r1a>', '<r5a>', '<i4>');
select app.inbound_mail_clean();
select test.eq('what staff linked and what answers us is kept, the rest goes', (select string_agg(message_id, ' ' order by message_id) from app.inbound_mail where message_id in ('<r1a>', '<r5a>', '<i4>')), '<r1a> <r5a>');
-- 13: a merge leaves what was linked to a lead with the lead
select app.inbox_do(pg_temp.st(1), '{"do": "link", "c": "lead:64000000-0000-4000-8000-0000000000b1", "to": "p2"}');
select app.inbox_moved('p2', 'p1');
select test.eq('what staff linked to a lead stays with the lead, and hidden with it', (select link_to from app.inbox_state where conv = pg_temp.conv('r1b@example.test')) || (select min(lead) from app._inbox_all() where conv = pg_temp.conv('r1b@example.test')), 'lead:64000000-0000-4000-8000-0000000000b164000000-0000-4000-8000-0000000000b1');
-- 12: forgotten with the other address staff linked, and the emails to their leads from before this
insert into app.lead_email_sent (lead_id, staff_id, subject, body_hash) values ('64000000-0000-4000-8000-0000000000b1', pg_temp.st(2), 'Before this', 'x');
select test.ok('two customers became one: one thread', not exists (select 1 from app._inbox_all() where key = 'p2') and (select count(*) from app.lead_email_sent where lead_id = 'inbox:p1') = 1);
select app.inbox_forget('One@example.com', 'p1');
select test.eq('forgotten: no email to or from them is left', (select count(*) from app.inbound_mail where from_address = 'one@example.com') + (select count(*) from app.lead_email_sent s join app.notification_outbox o on o.id = s.outbox_id where o.to_address = 'one@example.com') + (select count(*) from app._inbox_all() where key = 'p1'), 0::bigint);
select test.eq('nor from the other address they wrote from, nor to their leads', (select count(*) from app.inbound_mail where from_address in ('r1b@example.test')) + (select count(*) from app.lead_email_sent where lead_id = '64000000-0000-4000-8000-0000000000b1') + (select count(*) from app.inbound_mail where message_id = '<r5a>'), 0::bigint);
select test.ok('the emails of somebody else stay', exists (select 1 from app.inbound_mail where message_id = '<r5b>'));
delete from app.lead where source = 'inbox test';
update app.reply_channel set enabled = false where channel = 'email';
