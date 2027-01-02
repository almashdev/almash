-- inbox.sql.tmpl where mail-answer.sql.tmpl makes a lead of every email. Each part is a fault that was found in a business that has both.
select test.suite('kit inbox with leads from emails');
create or replace function app._inbox_own(p_convs text[] default null) returns setof app.inbox_conv language sql stable set search_path = app, pg_temp as $$
  select 'lead:' || l.id, case when l.source = 'email' then 'email' else 'form' end, l.name, l.email, l.phone, null, null, case when l.status = 'new' then l.created_at end, null::timestamptz, l.created_at, l.message, false, null::timestamptz, false
    from app.lead l where l.email like '%@leads.test' and (p_convs is null or 'lead:' || l.id = any (p_convs)) $$;
create or replace function app._inbox_lead_answered(p_staff uuid, p_lead text) returns void language sql set search_path = app, pg_temp as $$ update app.lead set status = 'contacted', owner_id = coalesce(owner_id, p_staff) where id::text = p_lead and status = 'new' $$;
-- a business closes the To do of a lead by a trigger, in the same statement
create function pg_temp.lead_done() returns trigger language plpgsql as $$ begin update app.todo set done_at = now() where kind = 'lead_reply' and url = new.id::text and done_at is null; return new; end $$;
create trigger lead65 after update of status on app.lead for each row when (new.email like '%@leads.test') execute function pg_temp.lead_done();
insert into app.staff (id, email, name, role) values ('65000000-0000-4000-8000-000000000001', 'boss65@example.test', 'Ada Boss', 'admin'), ('65000000-0000-4000-8000-000000000002', 's65@example.test', 'Sam Sales', 'sales'), ('65000000-0000-4000-8000-000000000004', 't65@example.test', 'Tom Sales', 'sales');
create function pg_temp.st(n int) returns uuid language sql as $$ select ('65000000-0000-4000-8000-00000000000' || n)::uuid $$;
create function pg_temp.mail(p_id text, p_from text, p_words text, p_answers text default null) returns uuid language plpgsql as $$ begin
  perform app.inbox_mail_in(jsonb_build_object('message_id', p_id, 'from', p_from, 'name', 'Writer', 'to', 'desk@example.com', 'subject', 'Re: x', 'body', p_words, 'words', p_words, 'received_at', clock_timestamp(), 'in_reply_to', '<' || p_answers || '@x.example.net>'));
  return (select lead_id from app.inbound_mail where message_id = p_id); end $$;
create function pg_temp.send(n int, p_id text, p_answers text) returns text language plpgsql as $$ declare v text; begin
  v := app.lead_email_send(pg_temp.st(n), jsonb_build_object('id', p_id, 'subject', 'Hello', 'body', 'We wrote ' || p_answers, 'html', '<p>x</p>', 'text', 'x')) ->> 'ok';
  update app.notification_outbox set message_id = p_answers where id = (select outbox_id from app.lead_email_sent where lead_id = p_id order by id desc limit 1);
  return v; exception when others then return sqlerrm; end $$;
create function pg_temp.key(p_lead uuid) returns text language sql as $$ select min(key) from app._inbox_all() where conv = 'lead:' || p_lead $$;
create function pg_temp.opens(n int, p_lead uuid) returns text language plpgsql as $$ begin return (select string_agg(l ->> 'body', ' / ' order by o) from jsonb_array_elements(app.inbox_read(pg_temp.st(n), jsonb_build_object('what', 'thread', 'c', 'lead:' || p_lead)) -> 'lines') with ordinality x(l, o)); exception when others then return sqlerrm; end $$;
create function pg_temp.sees(p_lead uuid) returns text language sql as $$ select min(sees) from app._inbox_all() where conv = 'lead:' || p_lead $$;
create function pg_temp.same() returns bigint language sql as $$ select count(*) from (select distinct conv, key from app._inbox_all()) c where (select array_agg(t order by t.conv, t.last_at, t.words, t) from app._inbox_thread(c.conv) t) is distinct from (select array_agg(a order by a.conv, a.last_at, a.words, a) from app._inbox_all() a where a.key = c.key) $$;
insert into app.lead (id, name, email, message, source, owner_id, created_at) values ('65000000-0000-4000-8000-0000000000a1', 'Lea Form', 'lea@leads.test', 'My form', 'website', pg_temp.st(2), now() - interval '2 hours');

-- 2: an answer is where our email was, and the lead it became with it
select test.eq('we write to the lead of a seller', pg_temp.send(2, '65000000-0000-4000-8000-0000000000a1', '0100018f-lead65-0001'), 'true');
create temp table got as select pg_temp.mail('<q1>', 'lea@leads.test', 'For Sam only', '0100018f-lead65-0001') as a;
select test.ok('the answer became a lead of its own', (select a is not null from got));
select test.eq('in the conversation we wrote in', (select pg_temp.key(a) from got), 'lead:65000000-0000-4000-8000-0000000000a1');
select test.ok('that reads on with the answer', pg_temp.opens(2, '65000000-0000-4000-8000-0000000000a1') like '%We wrote 0100018f-lead65-0001%For Sam only');
-- 3: who may see it
select test.eq('the new lead has nobody, yet another seller does not read it', (select owner_id::text || '' from app.lead, got where id = a) is null and (select pg_temp.opens(4, a) from got) = 'That conversation was not found.', true);
select test.eq('nor finds it in the list', app.inbox_read(pg_temp.st(4), '{"tab": "all", "q": "for sam only"}') -> 'rows', '[]'::jsonb);
-- an answer to the answer we gave to that new lead, and once more: still the first conversation
select test.eq('we answer the new lead', (select pg_temp.send(1, a::text, '0100018f-lead65-0002') from got), 'true');
alter table got add b uuid, add c uuid, add d uuid;
update got set b = pg_temp.mail('<q2>', 'lea@leads.test', 'Second', '0100018f-lead65-0002');
select pg_temp.send(1, b::text, '0100018f-lead65-0003') from got;
update got set c = pg_temp.mail('<q3>', 'lea@leads.test', 'Third', '0100018f-lead65-0003');
select test.eq('however often they write back', (select pg_temp.key(b) || ' ' || pg_temp.sees(c) || ' ' || pg_temp.key(c) from got), 'lead:65000000-0000-4000-8000-0000000000a1 65000000-0000-4000-8000-0000000000a1 lead:65000000-0000-4000-8000-0000000000a1');
-- from another address: not joined, suggested, and only for who sees the lead we wrote to
update got set d = pg_temp.mail('<q4>', 'other@leads.test', 'Quite another box', '0100018f-lead65-0001');
select test.eq('an answer from another address stays apart', (select pg_temp.key(d) = 'lead:' || d from got), true);
select test.eq('and is not for the other sellers', (select pg_temp.opens(4, d) || (pg_temp.opens(2, d) like '%Quite another box%') from got), 'That conversation was not found.true');
select test.eq('with a guess whose it is', (select r ->> 'guess' from got, jsonb_array_elements(app.inbox_read(pg_temp.st(2), '{"tab": "all", "q": "quite another box"}') -> 'rows') r), 'a lead');
select test.eq('one thread still reads as in the whole', pg_temp.same(), 0::bigint);
-- a first email: its own lead, for everybody
create temp table new as select pg_temp.mail('<q5>', 'new@leads.test', 'Hello there') as a;
select test.eq('a first email is its own conversation, for every seller', (select pg_temp.key(a) = 'lead:' || a and pg_temp.opens(4, a) like '%Hello there%' from new), true);

-- 1: an answer from the inbox reaches every lead of the thread, each with an open To do
insert into app.todo (title, kind, url, source) select 'Answer the lead', 'lead_reply', id::text, 'lead65:' || id from app.lead, got where id in (a, b, c, '65000000-0000-4000-8000-0000000000a1');
update app.lead set status = 'new' where id in (select unnest(array[a, b, c]) from got);
update app.todo set done_at = null where kind = 'lead_reply' and source like 'lead65:%';
select test.eq('an answer with the To do of the lead still open goes out', pg_temp.send(1, '65000000-0000-4000-8000-0000000000a1', '0100018f-lead65-0004'), 'true');
select test.eq('the leads that emails became are reached, and their To dos are gone', (select string_agg(l.status, ' ') || (select count(*) from app.todo where source like 'lead65:%' and done_at is null and url <> '65000000-0000-4000-8000-0000000000a1') from app.lead l, got where l.id in (a, b, c)), 'contacted contacted contacted0');
-- the seller of the lead answers, and the email had gone to a colleague: it is reached too, or somebody would answer it a second time
update app.lead set status = 'new', owner_id = pg_temp.st(4) where id = (select a from got);
select pg_temp.send(2, '65000000-0000-4000-8000-0000000000a1', '0100018f-lead65-0005');
select test.eq('the seller of the lead answers for all in it', (select status from app.lead, got where id = a), 'contacted');

-- 4: forgotten, with what their emails became
select app.inbox_forget('lea@leads.test', 'customer:none', array['65000000-0000-4000-8000-0000000000a1']);
select test.eq('no email of theirs is left', (select count(*) from app.inbound_mail where from_address = 'lea@leads.test'), 0::bigint);
select test.eq('and the leads made of them say nothing', (select string_agg(concat_ws('|', l.name, l.email, l.phone, l.message), '') from app.lead l, got where l.id in (a, b, c)), '');
select test.eq('somebody else keeps theirs', (select email || ' ' || message from app.lead, new where id = a), 'new@leads.test Hello there');
drop trigger lead65 on app.lead;
delete from app.lead where email like '%@leads.test';
