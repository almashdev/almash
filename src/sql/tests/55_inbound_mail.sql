-- inbound-mail.sql.tmpl: filed only when it is certain.
select test.suite('kit inbound mail');
create or replace function app._mail_people(p_address text) returns table (person text, label text) language sql stable set search_path = app, pg_temp as $$
  select a, b from (values ('p1', 'One', 'one@example.com'), ('p2', 'Two', 'two@example.com'), ('p3', 'Twin', 'twin@example.com'), ('p4', 'Twin', 'twin@example.com')) v(a, b, c) where c = p_address $$;
create or replace function app._mail_items(p_number text, p_item text) returns table (item text, number text, person text, url text) language sql stable set search_path = app, pg_temp as $$
  select a, b, c, '/o/' || a from (values ('i1', 'KT-2001', 'p1'), ('i2', 'KT-2002', 'p2'), ('i3', 'KT-2003', 'p3')) v(a, b, c) where replace(b, '-', '') = p_number or a = p_item $$;
create function pg_temp.mail(p_id text, p_from text, p_subject text, p_more jsonb default '{}') returns text language sql as $$
  select app.inbound_mail_take(jsonb_build_object('message_id', p_id, 'from', p_from, 'to', 'desk@example.com', 'subject', p_subject, 'body', 'Words', 'received_at', now()) || p_more) $$;
create function pg_temp.at(p_id text) returns text language sql as $$ select concat_ws('/', status, person, item, how, known) from app.inbound_mail where message_id = p_id $$;
select pg_temp.mail('<1>', 'One@example.com', 'Hello');
select test.eq('one customer has this address', pg_temp.at('<1>'), 'filed/p1/address/t');
select test.eq('kept once', pg_temp.mail('<1>', 'one@example.com', 'Hello'), 'repeat');
select pg_temp.mail('<2>', 'one@example.com', 'Re: order kt 2001');
select test.eq('and names their own order', pg_temp.at('<2>'), 'filed/p1/i1/number/t');
select pg_temp.mail('<3>', 'one@example.com', 'KT-2002');
select test.eq('somebody else''s order: a person looks', pg_temp.at('<3>'), 'waiting/t');
select pg_temp.mail('<4>', 'stranger@example.com', 'KT-2001');
select test.eq('an address we do not know, shown as such', pg_temp.at('<4>'), 'filed/i1/number/f');
select pg_temp.mail('<5>', 'stranger@example.com', 'KT-2001 and KT-2002');
select test.eq('two numbers', pg_temp.at('<5>'), 'waiting/f');
select pg_temp.mail('<6>', 'twin@example.com', 'Hello');
select test.eq('two customers with one address', pg_temp.at('<6>'), 'waiting/t');
select pg_temp.mail('<7>', 'twin@example.com', 'KT-2003');
select test.eq('the number tells them apart', pg_temp.at('<7>'), 'filed/p3/i3/number/t');
select pg_temp.mail('<8>', 'noreply@example.net', 'Your receipt', '{"automated": true}');
select test.eq('a machine''s mail', pg_temp.at('<8>'), 'system/f');
insert into app.staff (id, email, name, role) values ('55000000-0000-4000-8000-000000000001', 'mail@example.com', 'M', 'support');
select test.throws('nothing with that number', $$ select app.inbound_mail_file(jsonb_build_object('id', (select id from app.inbound_mail where message_id = '<5>'), 'do', 'file', 'number', 'KT-9'), '55000000-0000-4000-8000-000000000001') $$, 'There is nothing%');
select test.throws('staff only', $$ select app.inbound_mail_file(jsonb_build_object('id', (select id from app.inbound_mail where message_id = '<5>'), 'do', 'aside'), gen_random_uuid()) $$, 'You do not have access.');
select app.inbound_mail_file(jsonb_build_object('id', (select id from app.inbound_mail where message_id = '<5>'), 'do', 'file', 'number', 'kt 2002'), '55000000-0000-4000-8000-000000000001');
select test.eq('filed by a person', pg_temp.at('<5>'), 'filed/p2/i2/by a person/f');
select test.eq('the emails of one order, with its page', app.inbound_mail_of('i2') -> 0 ->> 'url', '/o/i2');
select test.eq('two still wait', (app.inbound_mail_list() ->> 'waiting')::int, 2);
update app.inbound_mail set received_at = now() - interval '31 days', created_at = now() - interval '31 days';
select test.eq('only automated mail goes after 30 days', app.inbound_mail_clean(), 1);
update app.inbound_mail set received_at = now() - interval '181 days', created_at = now() - interval '181 days';
select test.eq('and what belongs to nobody after 180', app.inbound_mail_clean(), 2);
select test.ok('browsers reach none of it', not (has_function_privilege('anon', 'app.inbound_mail_take(jsonb)', 'execute') or has_table_privilege('authenticated', 'app.inbound_mail', 'select')));
