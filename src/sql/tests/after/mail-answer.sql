-- mail-answer.sql.tmpl: every email of a person becomes a lead of its own (REQ-142). The customers and orders are those of 55_inbound_mail.
select test.suite('kit mail answer');
-- the note stands in the path of the lead here
create or replace function app._mail_lead(p_from text, p_name text, p_words text, p_note text) returns uuid language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid;
begin
  insert into app.lead (name, email, message, source, path) values (p_name, p_from, p_words, 'email', p_note) returning id into v;
  return v;
end $$;
create or replace function app._mail_open(p_person text) returns table (number text) language sql stable set search_path = app, pg_temp as $$ select 'KT-2001' where p_person = 'p1' $$;
create function pg_temp.mail(p_id text, p_from text, p_subject text, p_more jsonb default '{}') returns text language sql as $$
  select app.inbound_mail_take(jsonb_build_object('message_id', p_id, 'from', p_from, 'to', 'desk@example.com', 'subject', p_subject, 'body', 'Words and the old email', 'words', 'Words', 'received_at', now()) || p_more) $$;
create function pg_temp.lead(p_id text) returns text language sql as $$
  select concat_ws('|', m.status, m.why, l.email, l.message, l.status, l.path) from app.inbound_mail m left join app.lead l on l.id = m.lead_id where m.message_id = p_id $$;
create function pg_temp.said(p_note text) returns text language sql as $$ select 'This came by email. An address is no proof of who wrote: answer, and change nothing that was agreed.' || p_note $$;
select test.eq('a stranger is answered', pg_temp.mail('<m1>', 'New@example.com', 'A question'), 'filed');
select test.eq('with their words, as a new lead', pg_temp.lead('<m1>'), 'filed|new@example.com|A question' || E'\n\n' || 'Words|new|' || pg_temp.said(''));
select test.eq('the same email twice is one lead', pg_temp.mail('<m1>', 'new@example.com', 'A question') || (select count(*) from app.lead where email = 'new@example.com'), 'repeat1');
select pg_temp.mail('<m2>', 'new@example.com', 'Re: A question');
select test.eq('they write again: a new lead, not hidden behind the answered one', pg_temp.lead('<m2>') || (select count(*) from app.lead where email = 'new@example.com'), 'filed|new@example.com|Words|new|' || pg_temp.said('') || '2');
select pg_temp.mail('<m3>', 'one@example.com', 'Hello');
select test.ok('a customer: the desk sees which orders are theirs', pg_temp.lead('<m3>') like '%Theirs: KT-2001.');
select pg_temp.mail('<m4>', 'one@example.com', 'KT-2001');
select test.ok('and which one they name', pg_temp.lead('<m4>') like '%They name KT-2001. Open it first.');
select pg_temp.mail('<m5>', 'stranger@example.com', 'KT-2001');
select test.ok('a stranger who names an order learns nothing about it', pg_temp.lead('<m5>') like '%tell them nothing about it%' and pg_temp.lead('<m5>') not like '%Open it%');
select pg_temp.mail('<m6>', 'one@example.com', 'KT-2002');
select test.ok('nor does a customer about somebody else''s', pg_temp.lead('<m6>') like 'filed|%tell them nothing about it%' and pg_temp.lead('<m6>') not like '%Open it%');
select pg_temp.mail('<m6b>', 'one@example.com', 'Hi', '{"words": "Is KT 2001 still on? My friend has KT-2002."}');
select test.ok('numbers in the words count too', pg_temp.lead('<m6b>') like '%tell them nothing%They name KT-2001. Open it first.');
select test.eq('a newsletter needs no answer', pg_temp.mail('<m7>', 'deals@example.net', 'Big sale', '{"why": "automatic", "automated": true}') || pg_temp.lead('<m7>'), 'systemsystem|automatic');
select test.eq('nor a pitch', pg_temp.mail('<m8>', 'sam@example.net', 'SEO', '{"why": "pitch"}') || pg_temp.lead('<m8>'), 'set asideset aside|pitch');
select test.eq('but a customer who sounds like one is answered', pg_temp.mail('<m9>', 'two@example.com', 'Your invoice', '{"why": "receipt"}'), 'filed');
select test.eq('an absence note of a customer is not', pg_temp.mail('<m10>', 'two@example.com', 'Away', '{"why": "automatic"}'), 'system');
select pg_temp.mail('<n' || n || '>', 'loop@example.net', 'Re: hi') from generate_series(1, 22) n;
select test.eq('two machines that answer each other stop', (select count(*) filter (where lead_id is not null) || '/' || count(*) filter (where why = 'too many') from app.inbound_mail where from_address = 'loop@example.net'), '20/2');
select test.eq('after eight a person writes', (select count(*) from app.agent_person_only o join app.inbound_mail m on o.conv = 'lead:' || m.lead_id where m.from_address = 'loop@example.net')::int, 12);
select test.ok('browsers reach none of it', not (has_function_privilege('anon', 'app._mail_desk(text, jsonb)', 'execute') or has_function_privilege('authenticated', 'app._mail_lead(text, text, text, text)', 'execute')));
update app.inbound_mail set created_at = now() - interval '31 days' where message_id in ('<m1>', '<m7>');
select pg_temp.mail('<m11>', 'new@example.com', 'Re: once more');
select test.eq('each new email clears what is old: a newsletter after 30 days', (select string_agg(message_id, ',' order by created_at) from app.inbound_mail where message_id in ('<m1>', '<m7>', '<m11>')), '<m1>,<m11>');
delete from app.lead where email = 'new@example.com';
select test.eq('and an email goes with its lead', (select count(*) from app.inbound_mail where from_address = 'new@example.com')::int, 0);
