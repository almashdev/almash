-- inbox.sql.tmpl, the faults of Jan 2 (REQ-150), each as it happened. People: i<n>@example.test. All of it is rolled back.
-- Ada sees all. Sam and Tom sell: a lead of a colleague is hidden. Sue is support: she sees customers and what belongs to no lead.
select test.suite('kit inbox repairs');
create temp table got68 (n int generated always as identity, name text, got text, want text);
grant all on got68 to public;
begin;
alter table app.lead disable trigger user;
update app.reply_channel set enabled = true where channel = 'email';
insert into app.reply_channel (channel, label, window_minutes, enabled) values ('chat', 'Chat', 10, true) on conflict (channel) do update set enabled = true;
delete from app.chat_conversation; delete from app.inbound_mail; delete from app.lead_email_sent; delete from app.inbox_state; delete from app.reply_event where channel in ('email', 'chat');
create trigger chat68 after insert on app.chat_message for each row execute function app.reply_watch_row('chat', 'conversation_id', 'sender', 'visitor', '', 'ai', 'staff', '', 'at');
insert into app.staff (id, email, name, role) values ('68000000-0000-4000-8000-000000000001', 'boss68@example.test', 'Ada Boss', 'admin'), ('68000000-0000-4000-8000-000000000002', 's68@example.test', 'Sam Sales', 'sales'),
  ('68000000-0000-4000-8000-000000000003', 'u68@example.test', 'Sue Support', 'support'), ('68000000-0000-4000-8000-000000000004', 't68@example.test', 'Tom Sales', 'sales');
create function pg_temp.st(n int) returns uuid language sql as $$ select ('68000000-0000-4000-8000-00000000000' || n)::uuid $$;
create function pg_temp.id(p text) returns uuid language sql as $$ select ('68000000-0000-4000-8000-0000000000' || p)::uuid $$;
create function pg_temp.conv(p_address text) returns text language sql as $$ select 'mailx:' || md5(p_address) $$;
create function pg_temp.eq(p_name text, p_got text, p_want text) returns void language sql as $$ insert into got68 (name, got, want) values (p_name, p_got, p_want) $$;
create function pg_temp.say(p_sql text) returns text language plpgsql as $$ declare v text; begin execute p_sql into v; return v; exception when others then return sqlerrm; end $$;
create function pg_temp.mail(p_id text, p_from text, p_ago interval default '0') returns void language sql as $$
  select app.inbox_mail_in(jsonb_build_object('message_id', p_id, 'from', p_from, 'name', 'Writer', 'to', 'desk@example.test', 'subject', 'Q', 'body', 'Words ' || p_id, 'words', 'Words ' || p_id, 'received_at', now() - p_ago)) $$;
create function pg_temp.send(n int, p_id text, p_body text) returns text language sql as $$
  select pg_temp.say(format('select app.lead_email_send(%L, %L) ->> ''ok''', pg_temp.st(n), jsonb_build_object('id', p_id, 'subject', 'Re', 'body', p_body, 'html', 'x', 'text', 'x'))) $$;
create function pg_temp.does(n int, p_do text, p_c text, p_more jsonb default '{}') returns text language sql as $$ select pg_temp.say(format('select app.inbox_do(%L, %L) ->> ''ok''', pg_temp.st(n), jsonb_build_object('do', p_do, 'c', p_c) || p_more)) $$;
create function pg_temp.says(p_c text, n int, p_body text) returns text language sql as $$ select pg_temp.does(n, 'reply', p_c, jsonb_build_object('channel', 'chat', 'id', substr(p_c, 6), 'body', p_body)) $$;
-- who of Ada, Sam, Sue and Tom has this conversation in the list as waiting, and whether the number in the menu is that of the list
create function pg_temp.who(p_key text) returns text language sql as $$
  select string_agg(case when exists (select 1 from jsonb_array_elements(l -> 'rows') r where r ->> 'c' = p_key and (r ->> 'waits')::boolean) then left(s.name, 3) else '-' end
    || case when (l #>> '{counts,waiting}')::int <> app.inbox_waiting(s.id) then ' menu ' || app.inbox_waiting(s.id) else '' end, ' ' order by s.id)
  from app.staff s cross join lateral (select app.inbox_read(s.id, '{"tab": "all"}') as l) x where s.email like '%68@example.test' $$;
create function pg_temp.chat(n text) returns text language sql as $$ select concat_ws(' ', c.status, right(c.assigned_to::text, 1), case when exists (select 1 from app.reply_event e where e.channel = 'chat' and e.ref = c.id::text and e.replied_at is null) then 'reminder' end) from app.chat_conversation c where c.id = pg_temp.id(n) $$;
create function pg_temp.lead(n text, p_email text, p_owner int, p_ago interval) returns void language sql as $$
  insert into app.lead (id, name, email, message, source, owner_id, status, created_at) values (pg_temp.id(n), 'Lead ' || n, p_email, 'Form ' || n, 'inbox test', case when p_owner > 0 then pg_temp.st(p_owner) end, 'new', now() - p_ago) $$;
create function pg_temp.status(n text) returns text language sql as $$ select status from app.lead where id = pg_temp.id(n) $$;
create function pg_temp.visitor(n text, p_body text, p_at timestamptz) returns void language sql as $$
  insert into app.chat_conversation (id, name, status, human_requested_at, last_visitor_at, last_message_at) values (pg_temp.id(n), 'Chat ' || n, 'waiting', p_at, p_at, p_at) on conflict (id) do update set last_visitor_at = p_at, last_message_at = p_at;
  insert into app.chat_message (conversation_id, sender, body, at) values (pg_temp.id(n), 'visitor', p_body, p_at) $$;
create function pg_temp.belongs(p_conv text, p_to text) returns void language sql as $$ insert into app.inbox_state (conv, link_to) values (p_conv, p_to) on conflict (conv) do update set link_to = p_to $$;
-- the hooks of a business with these roles
create or replace function app._inbox_sees(p_staff uuid, p_person text, p_lead text) returns boolean language sql stable set search_path = app, pg_temp as $$
  select case s.role when 'support' then p_lead is null when 'sales' then not exists (select 1 from app.lead l where l.id::text = p_lead and l.owner_id <> p_staff) else true end from app.staff s where s.id = p_staff and s.active $$;
create or replace function app._inbox_can(p_staff uuid, p_what text, p_person text, p_lead text) returns boolean language sql stable set search_path = app, pg_temp as $$ select app._inbox_sees(p_staff, p_person, p_lead) $$;
create or replace function app._inbox_lead_do(p_staff uuid, p_lead text, p_do text) returns void language plpgsql set search_path = app, pg_temp as $$
begin
  if p_do in ('take', 'done') and exists (select 1 from app.lead where id::text = p_lead and owner_id <> p_staff) then raise exception 'A colleague has this lead.' using errcode = 'P0001'; end if;
  update app.lead set status = case when p_do = 'done' and status = 'new' then 'contacted' when p_do = 'undone' and status = 'contacted' then 'new' else status end, owner_id = case p_do when 'take' then p_staff when 'release' then null else owner_id end where id::text = p_lead;
end $$;
create or replace function app._inbox_lead_answered(p_staff uuid, p_lead text) returns void language sql set search_path = app, pg_temp as $$ update app.lead set status = 'contacted', owner_id = coalesce(owner_id, p_staff) where id::text = p_lead and status = 'new' $$;

-- 1. decided for each part and who may see it. One customer: a chat that anybody may read, and a lead of Sam
select pg_temp.lead('a1', 'i1@example.test', 2, '2 hours'), pg_temp.visitor('c1', 'Is it open today', now() - interval '1 hour');
select pg_temp.belongs('lead:' || pg_temp.id('a1'), 'p1'), pg_temp.belongs('chat:' || pg_temp.id('c1'), 'p1');
select app.inbox_wait_fill();
select pg_temp.eq('1 a customer waits for everybody', pg_temp.who('p1'), 'Ada Sam Sue Tom');
select pg_temp.says('chat:' || pg_temp.id('c1'), 3, 'Yes, until six');
select pg_temp.eq('1 support answers the chat: the lead she cannot see still waits for its seller', pg_temp.who('p1') || ' ' || pg_temp.status('a1'), 'Ada Sam - - new');
select app.inbox_minute();
select pg_temp.eq('1 also after the minute job', pg_temp.who('p1'), 'Ada Sam - -');
select pg_temp.lead('a2', 'i2@example.test', 2, '2 hours'), pg_temp.visitor('c2', 'And on Sunday', now() - interval '1 hour');
select pg_temp.belongs('lead:' || pg_temp.id('a2'), 'p2'), pg_temp.belongs('chat:' || pg_temp.id('c2'), 'p2');
select pg_temp.does(3, 'done', 'p2');
select pg_temp.eq('1 put away by who may not see the lead: the same', pg_temp.who('p2'), 'Ada Sam - -');
select pg_temp.eq('1 the seller answers the lead: nobody waits', pg_temp.send(2, pg_temp.id('a2')::text, 'About the form') || ' ' || pg_temp.who('p2'), 'true - - - -');

-- 4. answered by a person in another channel of the same conversation
select pg_temp.visitor('c3', 'Can you help', now() - interval '30 minutes'), pg_temp.mail('<i3>', 'i3@example.test', '40 minutes');
select pg_temp.belongs('chat:' || pg_temp.id('c3'), 'p3'), pg_temp.belongs(pg_temp.conv('i3@example.test'), 'p3');
select app.inbox_wait_fill();
select pg_temp.eq('4 a chat after the email waits', pg_temp.chat('c3') || ' ' || pg_temp.who('p3'), 'waiting reminder Ada Sam Sue Tom');
select pg_temp.send(1, 'inbox:' || pg_temp.conv('i3@example.test'), 'Answer by email');
select pg_temp.eq('4 answered by email: the chat waits nowhere, so no second person and no agent answers it', pg_temp.chat('c3') || ' ' || pg_temp.who('p3'), 'human 1 - - - -');
select pg_temp.visitor('c3', 'One more question', now() + interval '1 second');
select app.inbox_wait_fill();
select pg_temp.eq('4 what they write after the answer waits', pg_temp.chat('c3') || ' ' || pg_temp.who('p3'), 'human 1 reminder Ada Sam Sue Tom');
select pg_temp.visitor('c4', 'Hello', now() - interval '50 minutes'), pg_temp.lead('a4', 'i4@example.test', 2, '20 minutes');
select pg_temp.belongs('lead:' || pg_temp.id('a4'), 'p4'), pg_temp.belongs('chat:' || pg_temp.id('c4'), 'p4');
select pg_temp.says('chat:' || pg_temp.id('c4'), 2, 'Hello, I saw your form too');
select pg_temp.eq('4 one answer of who sees both is an answer to both', pg_temp.who('p4') || ' ' || pg_temp.status('a4'), '- - - - contacted');
-- an agent answered one conversation, not all
select pg_temp.visitor('c5', 'Anybody', now() - interval '9 minutes'), pg_temp.lead('a5', 'i5@example.test', 0, '20 minutes');
select pg_temp.belongs('lead:' || pg_temp.id('a5'), 'p5'), pg_temp.belongs('chat:' || pg_temp.id('c5'), 'p5');
insert into app.agent_role (role, label, brief, staff_id) values ('sales', 'Sales', 'Answer the lead. Answer the lead. Answer the lead. Answer the lead.', pg_temp.st(4)) on conflict (role) do update set staff_id = excluded.staff_id;
select pg_temp.send(4, pg_temp.id('a5')::text, 'The assistant writes');
select pg_temp.eq('4 an agent answers the lead: the chat still waits for a person', pg_temp.chat('c5') || ' ' || (app.inbox_read(pg_temp.st(3), '{"what": "thread", "c": "p5"}') ->> 'waits'), 'waiting reminder true');
update app.agent_role set staff_id = null where staff_id = pg_temp.st(4);

-- 5. not a customer yet: an email, and the form they sent from the same address
select pg_temp.lead('a6', 'i6@example.test', 0, '2 hours'), pg_temp.mail('<i6>', 'i6@example.test', '1 hour');
select app.inbox_wait_fill();
create function pg_temp.six() returns text language sql as $$ select pg_temp.who(pg_temp.conv('i6@example.test')) || ', ' || pg_temp.who('lead:' || pg_temp.id('a6')) || ' ' || pg_temp.status('a6') $$;
select pg_temp.eq('5 both wait', pg_temp.six(), 'Ada Sam - Tom, Ada Sam - Tom new');
select pg_temp.does(2, 'done', pg_temp.conv('i6@example.test'));
select pg_temp.eq('5 no answer needed: the lead waits for nobody either', pg_temp.six(), '- - - -, - - - - contacted');
select pg_temp.does(2, 'undone', pg_temp.conv('i6@example.test'));
select pg_temp.eq('5 and back, both', pg_temp.six(), 'Ada Sam - Tom, Ada Sam - Tom new');
select pg_temp.send(2, 'inbox:' || pg_temp.conv('i6@example.test'), 'We can, on Friday');
select pg_temp.eq('5 an answer to the email reaches the lead too', pg_temp.who('lead:' || pg_temp.id('a6')) || ' ' || pg_temp.status('a6') || ' ' || (select right(owner_id::text, 1) from app.lead where id = pg_temp.id('a6')), '- - - - contacted 2');
select pg_temp.lead('a7', 'i7@example.test', 0, '1 minute'), pg_temp.mail('<i7>', 'i7@example.test', '1 hour'), pg_temp.lead('a8', 'i8@example.test', 2, '2 hours'), pg_temp.mail('<i8>', 'i8@example.test', '1 hour'),
  pg_temp.lead('b1', 'i9@example.test', 0, '2 hours'), pg_temp.lead('b2', 'i9@example.test', 0, '2 hours'), pg_temp.mail('<i9>', 'i9@example.test', '1 hour');
select pg_temp.eq('5 a form they did not see, a lead a colleague has and an address of two leads are left alone',
  concat_ws(' ', pg_temp.does(1, 'done', pg_temp.conv('i7@example.test'), jsonb_build_object('at', now() - interval '30 minutes')), pg_temp.does(1, 'done', pg_temp.conv('i8@example.test')), pg_temp.does(1, 'done', pg_temp.conv('i9@example.test')),
    pg_temp.status('a7'), pg_temp.status('a8'), pg_temp.status('b1'), pg_temp.status('b2'), (select count(*) from app.inbox_state where conv = 'lead:' || pg_temp.id('a8') and done_at is not null)), 'true true true new new new new 0');

-- 2. forgotten: the lead came from another address, staff linked it
create table if not exists app.lead_note (id bigint generated always as identity, lead_id uuid not null, body text not null);
alter table app.lead_note owner to kit_owner;
select pg_temp.lead('a9', 'i10other@example.test', 2, '2 hours'), pg_temp.lead('b3', 'i11@example.test', 2, '2 hours'), pg_temp.belongs('lead:' || pg_temp.id('a9'), 'customer:68');
insert into app.lead_note (lead_id, body) values (pg_temp.id('a9'), E'Emailed: Your visit\n\nDear customer'), (pg_temp.id('a9'), 'Called: no answer'), (pg_temp.id('b3'), E'Emailed: Hello\n\nSomebody else');
select app.inbox_forget('i10@example.test', 'customer:68');
select pg_temp.eq('2 no words of our email are left on that lead, the rest stays', (select string_agg(split_part(body, E'\n', 1), ', ' order by body) from app.lead_note where lead_id in (pg_temp.id('a9'), pg_temp.id('b3'))), 'Called: no answer, Emailed: Hello');

-- who has it: the owner of the lead, also when that changed on its own page
create or replace function app._inbox_held(p_convs text[] default null) returns table (conv text, owner uuid) language plpgsql stable set search_path = app, pg_temp as $$
begin
  return query select h.conv, h.owner from app._inbox_chats_held(p_convs) h union all select 'lead:' || l.id, l.owner_id from app.lead l where l.status in ('new', 'contacted') and (p_convs is null or 'lead:' || l.id = any (p_convs));
end $$;
create function pg_temp.mine() returns text language sql as $$ select concat_ws(' ', (select 'Sam' where exists (select 1 from jsonb_array_elements(app.inbox_read(pg_temp.st(2), '{"tab": "mine"}') -> 'rows') r where r ->> 'c' = 'lead:' || pg_temp.id('b4'))), (select 'Tom' where exists (select 1 from jsonb_array_elements(app.inbox_read(pg_temp.st(4), '{"tab": "mine"}') -> 'rows') r where r ->> 'c' = 'lead:' || pg_temp.id('b4')))) $$;
select pg_temp.lead('b4', 'i12@example.test', 0, '2 hours');
update app.lead set owner_id = pg_temp.st(2) where id = pg_temp.id('b4');
select pg_temp.eq('a lead taken on the page Leads is mine in the inbox', pg_temp.mine(), 'Sam');
select pg_temp.does(2, 'release', 'lead:' || pg_temp.id('b4'));
select pg_temp.does(4, 'take', 'lead:' || pg_temp.id('b4'));
select pg_temp.eq('taken in the inbox too', pg_temp.mine(), 'Tom');
update app.lead set owner_id = pg_temp.st(2) where id = pg_temp.id('b4');
select pg_temp.eq('and no longer of who had it before', pg_temp.mine(), 'Sam');
-- Send pressed twice
select pg_temp.visitor('c6', 'How much', now() - interval '5 minutes');
create function pg_temp.ours() returns bigint language sql as $$ select count(*) from app.chat_message where conversation_id = pg_temp.id('c6') and sender = 'staff' $$;
select pg_temp.says('chat:' || pg_temp.id('c6'), 2, 'Ten');
select pg_temp.eq('a reply sent twice is one message', pg_temp.says('chat:' || pg_temp.id('c6'), 2, 'Ten ') || pg_temp.ours(), 'true1');
select pg_temp.visitor('c6', 'And the big one', now() + interval '1 second');
select pg_temp.says('chat:' || pg_temp.id('c6'), 2, 'Ten');
select pg_temp.eq('the same words to a new question are a new answer', pg_temp.ours()::text, '2');

-- 6. an email linked to the wrong customer, who was answered in the chat: taken off them, it waits again, with what follows it
select pg_temp.visitor('d1', 'Where is it', now() - interval '1 hour'), pg_temp.mail('<j1>', 'j1@example.test', '50 minutes'), pg_temp.belongs('chat:' || pg_temp.id('d1'), 'p6'), pg_temp.belongs(pg_temp.conv('j1@example.test'), 'p6');
select app.inbox_wait_fill();
select pg_temp.says('chat:' || pg_temp.id('d1'), 1, 'On its way');
select pg_temp.eq('6 one answer, nobody waits', pg_temp.who('p6'), '- - - -');
select pg_temp.does(1, 'unlink', 'p6', jsonb_build_object('conv', pg_temp.conv('j1@example.test')));
select pg_temp.eq('6 not them: the stranger was never answered and waits, the customer does not', pg_temp.who(pg_temp.conv('j1@example.test')) || ', ' || pg_temp.who('p6'), 'Ada Sam Sue Tom, - - - -');
select pg_temp.visitor('d2', 'Hello', now() - interval '1 hour'), pg_temp.lead('d3', 'j3@example.test', 2, '2 hours'), pg_temp.visitor('d4', 'About my form', now() - interval '1 hour');
update app.chat_conversation set lead_ref = pg_temp.id('d3')::text where id = pg_temp.id('d4');
select pg_temp.belongs('chat:' || pg_temp.id('d2'), 'p7'), pg_temp.belongs('lead:' || pg_temp.id('d3'), 'p7');
select app.inbox_wait_fill();
select pg_temp.says('chat:' || pg_temp.id('d2'), 1, 'Hello');
select pg_temp.eq('6 the chat of a lead follows the lead', pg_temp.who('p7'), '- - - -');
select pg_temp.does(1, 'unlink', 'p7', jsonb_build_object('conv', 'lead:' || pg_temp.id('d3')));
select pg_temp.eq('6 and waits with it', pg_temp.who('lead:' || pg_temp.id('d3')) || ', ' || pg_temp.who('p7'), 'Ada Sam - -, - - - -');

-- 7. answered on another page than the inbox: the page Chat, and the page where staff text
create temp table text68 (id uuid, in_at timestamptz, out_at timestamptz);
grant all on text68 to public;
alter function app._inbox_own(text[]) rename to _inbox_own68;
create function app._inbox_own(p_convs text[] default null) returns setof app.inbox_conv language sql stable set search_path = app, pg_temp as $$
  select * from app._inbox_own68(p_convs) union all select 'text:' || t.id, 'text', null, null, null, null, null, t.in_at, t.out_at, greatest(t.in_at, t.out_at), 'Text', t.out_at is not null, null, false from text68 t where p_convs is null or 'text:' || t.id = any (p_convs) $$;
create function pg_temp.chat_page(n int, p_id text) returns text language sql as $$ select pg_temp.say(format('select app.chat_staff_do(%L, ''reply'', %L) ->> ''ok''', pg_temp.st(n), jsonb_build_object('id', pg_temp.id(p_id), 'body', 'From the page Chat'))) $$;
create function pg_temp.text_page(n int, p_id text) returns void language sql as $$ update text68 set out_at = now() where id = pg_temp.id(p_id); select app._inbox_answered(pg_temp.st(n), 'text:' || pg_temp.id(p_id)) $$;
select pg_temp.lead('e' || n, 'k' || n || '@example.test', 2, '2 hours'), pg_temp.belongs('lead:' || pg_temp.id('e' || n), 'p8' || n), pg_temp.belongs(case when n < 3 then 'chat:' else 'text:' end || pg_temp.id('f' || n), 'p8' || n) from generate_series(1, 4) n;
select pg_temp.visitor('f1', 'Are you there', now() - interval '1 hour'), pg_temp.visitor('f2', 'Are you there', now() - interval '1 hour');
insert into text68 values (pg_temp.id('f3'), now() - interval '1 hour'), (pg_temp.id('f4'), now() - interval '1 hour');
select app.inbox_wait_fill();
select pg_temp.eq('7 a lead and a chat, a lead and a text: both wait', pg_temp.who('p81') || ', ' || pg_temp.who('p83'), 'Ada Sam Sue Tom, Ada Sam Sue Tom');
select pg_temp.eq('7 the seller answers on the page Chat: his lead waits no longer', pg_temp.chat_page(2, 'f1') || ' ' || pg_temp.who('p81') || ' ' || pg_temp.status('e1'), 'true - - - - contacted');
select pg_temp.eq('7 support answers there: the lead she cannot see still waits', pg_temp.chat_page(3, 'f2') || ' ' || pg_temp.who('p82') || ' ' || pg_temp.status('e2'), 'true Ada Sam - - new');
select pg_temp.text_page(2, 'f3'), pg_temp.text_page(3, 'f4');
select pg_temp.eq('7 by text the same: the seller', pg_temp.who('p83') || ' ' || pg_temp.status('e3'), '- - - - contacted');
select pg_temp.eq('7 and support', pg_temp.who('p84') || ' ' || pg_temp.status('e4'), 'Ada Sam - - new');

-- 8. an out of office answer from the address of a new lead waits for nobody, so "no answer needed" on it says nothing about the lead
select pg_temp.lead('d9', 'j9@example.test', 0, '2 hours');
select app.inbox_mail_in(jsonb_build_object('message_id', '<j9>', 'from', 'j9@example.test', 'to', 'desk@example.test', 'subject', 'Away', 'body', 'I am away', 'words', 'I am away', 'received_at', now() - interval '1 hour', 'automated', true));
select app.inbox_wait_fill();
select pg_temp.eq('8 put away: the lead still waits', pg_temp.does(2, 'done', pg_temp.conv('j9@example.test')) || ' ' || pg_temp.who('lead:' || pg_temp.id('d9')) || ' ' || pg_temp.status('d9'), 'true Ada Sam - Tom new');
select pg_temp.eq('8 but an email to that address reaches the lead', pg_temp.send(2, 'inbox:' || pg_temp.conv('j9@example.test'), 'When are you back') || ' ' || pg_temp.who('lead:' || pg_temp.id('d9')) || ' ' || pg_temp.status('d9'), 'true - - - - contacted');

-- 3. a large inbox whose minute job stood still: a press in that time is not lost when the job runs again
create or replace function app._inbox_big() returns integer language sql immutable set search_path = pg_catalog as $$ select 0 $$;
select pg_temp.mail('<i13>', 'i13@example.test', '1 hour'), pg_temp.mail('<i14>', 'i14@example.test', '1 hour');
select app.inbox_minute();
select pg_temp.eq('3 the large way, and it waits', app._inbox_ready() || ' ' || pg_temp.who(pg_temp.conv('i13@example.test')), 'true Ada Sam Sue Tom');
update app.inbox_sync set ticked_at = now() - interval '6 minutes' where one;
select pg_temp.does(1, 'done', pg_temp.conv('i13@example.test')), pg_temp.send(1, 'inbox:' || pg_temp.conv('i14@example.test'), 'Answered meanwhile');
select app.inbox_minute();
select pg_temp.eq('3 put away and answered while the job stood still: so it stays', app._inbox_ready() || ' ' || pg_temp.who(pg_temp.conv('i13@example.test')) || ' ' || pg_temp.who(pg_temp.conv('i14@example.test')), 'true - - - - - - - -');
select pg_temp.eq('3 what is kept is what there is', (select count(*) from ((select to_jsonb(r) - 'guess' from app.inbox_row r except all select to_jsonb(a) from app._inbox_all() a) union all (select to_jsonb(a) from app._inbox_all() a except all select to_jsonb(r) - 'guess' from app.inbox_row r)) q)::text, '0');
update app.lead set owner_id = pg_temp.st(4) where id = pg_temp.id('b4');
select app.inbox_minute();
select pg_temp.eq('a large inbox sees a new owner with the next minute', pg_temp.mine(), 'Tom');
create function pg_temp.finds(p_q text) returns text language sql as $$ select count(*)::text from jsonb_array_elements(app.inbox_read(pg_temp.st(1), jsonb_build_object('tab', 'all', 'q', p_q)) -> 'rows') $$;
select pg_temp.eq('a large inbox finds words over the name and the message, and _ is a sign, not any letter', pg_temp.finds('b4 i12@example.test form b') || pg_temp.finds('f_rm b4'), '10');
select jsonb_agg(to_jsonb(s) order by n) as kept from got68 s \gset
rollback;
select test.eq(r ->> 'name', r ->> 'got', r ->> 'want') from jsonb_array_elements(:'kept'::jsonb) r;
