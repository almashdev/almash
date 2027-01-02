-- inbox.sql.tmpl, a large inbox: the list kept in app.inbox_row says the same as the list built from everything, after each thing that
-- can happen. Made-up data, always the same (setseed). All of it is rolled back: the hooks of 64_inbox stay as they are.
select test.suite('kit inbox large');
create temp table same66 (n int generated always as identity, step text, looks int, wrong int, sample text);
grant all on same66 to public;
begin;
select setseed(0.66);
alter table app.lead disable trigger user;
alter table app.chat_message disable trigger user;
update app.reply_channel set enabled = true where channel in ('email', 'chat');
delete from app.chat_conversation; delete from app.inbound_mail; delete from app.lead_email_sent; delete from app.inbox_state; delete from app.reply_event where channel in ('email', 'chat');
create or replace function app._inbox_big() returns integer language sql immutable set search_path = pg_catalog as $$ select 0 $$;
create function pg_temp.st(n int) returns uuid language sql as $$ select ('64000000-0000-4000-8000-00000000000' || n)::uuid $$;
create function pg_temp.id(p text, n int) returns uuid language sql as $$ select ('66000000-0000-4000-8' || p || '-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.r(n int) returns int language sql volatile as $$ select floor(random() * n)::int $$;
-- 1 of 30 is a customer
create function pg_temp.addr(n int) returns text language sql as $$ select case when n % 30 = 0 then (array['one@example.com', 'two@example.com', 'twin@example.com'])[1 + n / 30 % 3] else 'w' || n || '@example.test' end $$;
insert into app.lead (id, name, email, message, source, owner_id, status, created_at)
  select pg_temp.id('001', n), 'Lead ' || n, pg_temp.addr(pg_temp.r(150)), 'Form ' || n, 'inbox test', case pg_temp.r(3) when 0 then pg_temp.st(2) when 1 then pg_temp.st(4) end, case when pg_temp.r(6) = 0 then 'new' else 'contacted' end, now() - pg_temp.r(9000) * interval '7 minutes' - interval '2 hours' from generate_series(1, 320) n;
insert into app.lead (id, name, email, message, source, status, created_at) values (pg_temp.id('001', 901), 'Lead alone', 'alone66@example.test', 'A form', 'inbox test', 'new', now() - interval '3 hours');
insert into app.chat_conversation (id, name, email, status, lead_ref, last_visitor_at, last_message_at, created_at)
  select pg_temp.id('002', n), 'Chat ' || n, case when pg_temp.r(2) = 0 then pg_temp.addr(pg_temp.r(150)) end, (array['waiting', 'human', 'closed', 'closed'])[1 + pg_temp.r(4)], case when pg_temp.r(4) = 0 then pg_temp.id('001', 1 + pg_temp.r(320))::text end, t, t, t
    from generate_series(1, 260) n cross join lateral (select now() - (pg_temp.r(9000) + 0 * n) * interval '7 minutes' - interval '2 hours' as t) x;
insert into app.chat_message (conversation_id, sender, body, at) select c.id, case m when 2 then 'ai' when 4 then 'staff' else 'visitor' end, 'Words ' || m || ' of ' || c.name, c.created_at + m * interval '10 seconds' from app.chat_conversation c, generate_series(1, 4) m where not (c.status = 'waiting' and m = 4);
insert into app.notification_outbox (id, category, to_address, subject, html, body_text, status, created_at, message_id) select pg_temp.id('003', n), 'transactional', pg_temp.addr(n), 'S', 'x', 'x', 'sent', now() - n * interval '90 minutes', '0100018f-large-' || n from generate_series(1, 150) n;
insert into app.lead_email_sent (lead_id, staff_id, subject, body_hash, body, sent_at, outbox_id) select case n % 3 when 0 then pg_temp.id('001', 1 + pg_temp.r(320))::text when 1 then 'inbox:mailx:' || md5(pg_temp.addr(n)) else 'inbox:p' || 1 + n % 4 end, pg_temp.st(2), 'Re', 'x66' || n, 'Our answer ' || n, now() - n * interval '90 minutes', pg_temp.id('003', n) from generate_series(1, 150) n;
insert into app.inbound_mail (message_id, from_address, from_name, to_address, subject, body, words, received_at, created_at, proven, known, status, person, how, answers)
  select '<large' || n || '>', a, 'Writer ' || n, 'desk@example.test', 'Q', 'Text ' || n, 'Text ' || n, t, t, k, k, case when k then 'filed' when pg_temp.r(5) = 0 then 'set aside' else 'waiting' end, case when k then 'p' || 1 + n % 4 end, case when k then 'address' end, case when pg_temp.r(5) = 0 then pg_temp.id('003', 1 + pg_temp.r(150)) end
    from generate_series(1, 420) n cross join lateral (select pg_temp.addr(pg_temp.r(150) + 0 * n) as a, pg_temp.r(6) + 0 * n = 0 as k, now() - (pg_temp.r(9000) + 0 * n) * interval '7 minutes' - interval '2 hours' as t) x;
insert into app.inbox_state (conv, assigned_to, done_at, read_at, link_to, apart)
  select c, case pg_temp.r(5) when 0 then pg_temp.st(2) when 1 then pg_temp.st(1) end, case when pg_temp.r(3) = 0 then now() - pg_temp.r(4000) * interval '7 minutes' end, case when pg_temp.r(2) = 0 then now() - pg_temp.r(4000) * interval '7 minutes' end,
    case pg_temp.r(12) when 0 then 'p' || 1 + pg_temp.r(4) when 1 then 'lead:' || pg_temp.id('001', 1 + pg_temp.r(320)) end, pg_temp.r(15) = 0
    from (select * from (select 'lead:' || l.id from app.lead l where l.source = 'inbox test' union select 'chat:' || c.id from app.chat_conversation c union select m.conv from app.inbound_mail m) u(c) where c not like '%901' order by c offset 0) q where pg_temp.r(2) = 0;
analyze app.lead; analyze app.chat_conversation; analyze app.chat_message; analyze app.inbound_mail; analyze app.lead_email_sent; analyze app.inbox_state; analyze app.notification_outbox;

-- the same look, built from everything as a small inbox does
create function pg_temp.whole(p_staff uuid, p jsonb) returns jsonb language plpgsql as $$
declare v jsonb; v_was timestamptz;
begin
  select ticked_at into v_was from app.inbox_sync;
  update app.inbox_sync set ticked_at = null where one;
  v := app.inbox_read(p_staff, p);
  update app.inbox_sync set ticked_at = v_was where one;
  return v;
end $$;
create function pg_temp.same(p_step text) returns void language plpgsql as $$
declare r record; a jsonb; b jsonb; v_n int := 0; v_wrong int := 0; v_sample text;
begin
  for r in select pg_temp.st(s) as staff, s, jsonb_build_object('tab', t, 'from', f, 'q', q) as p from generate_series(1, 3) s, unnest(array['waiting', 'mine', 'link', 'all', 'aside']) t, unnest(array[0, 50, 200]) f, unnest(array[null, 'lead 1', 'answer']) q where q is null and (f < 200 or t = 'all') or t = 'all' and f = 0 loop
    delete from app.inbox_links where pg_temp.r(4) = 0;
    a := app.inbox_read(r.staff, r.p); b := pg_temp.whole(r.staff, r.p); v_n := v_n + 1;
    if a is distinct from b then v_wrong := v_wrong + 1; v_sample := coalesce(v_sample, r.s || ' ' || r.p || ' ' || (a -> 'counts') || (b -> 'counts') || coalesce((select string_agg(coalesce(x ->> 'c', '-') || ' / ' || coalesce(y ->> 'c', '-') || x::text || y::text, '; ') from (select x, y from jsonb_array_elements(a -> 'rows') with ordinality i(x, o) full join jsonb_array_elements(b -> 'rows') with ordinality j(y, o) using (o) where x is distinct from y limit 1) z), '')); end if;
    if (b #>> '{counts,waiting}')::int <> app.inbox_waiting(r.staff) then v_wrong := v_wrong + 1; v_sample := coalesce(v_sample, 'the number in the menu ' || r.s || (b -> 'counts') || app.inbox_waiting(r.staff)); end if;
  end loop;
  if not app._inbox_ready() then v_wrong := v_wrong + 1; v_sample := coalesce(v_sample, 'not the large way'); end if;
  insert into same66 (step, looks, wrong, sample) values (p_step, v_n, v_wrong, v_sample);
end $$;
create function pg_temp.does(n int, p_do text, p_c text, p_to text default null) returns void language plpgsql as $$ begin perform app.inbox_do(pg_temp.st(n), jsonb_strip_nulls(jsonb_build_object('do', p_do, 'c', p_c, 'to', p_to))); end $$;
create function pg_temp.top(p_tab text, n int) returns text language sql as $$ select app.inbox_read(pg_temp.st(1), jsonb_build_object('tab', p_tab)) -> 'rows' -> n ->> 'c' $$;

select app.inbox_minute();
analyze app.inbox_row;
select pg_temp.same('as it is');
-- between two minutes: a new writer, one from before, a customer, a pitch, a form, a chat that goes on, an answer of ours
select app.inbox_mail_in(jsonb_build_object('message_id', '<large-new-' || n || '>', 'from', a, 'name', 'Writer', 'to', 'desk@example.test', 'subject', 'Q', 'body', 'New text', 'words', 'New text', 'received_at', now() - n * interval '1 second', 'why', case when n = 4 then 'pitch' end)) from (values (1, 'new66@example.test'), (2, 'w7@example.test'), (3, 'one@example.com'), (4, 'pitch66@example.test'), (5, 'w8@example.test')) v(n, a);
insert into app.lead (id, name, email, message, source, owner_id, status, created_at) values (pg_temp.id('001', 900), 'Lead new', 'w9@example.test', 'A new form', 'inbox test', pg_temp.st(4), 'new', now());
insert into app.chat_message (conversation_id, sender, body, at) values (pg_temp.id('002', 5), 'visitor', 'One more thing', now());
update app.chat_conversation set status = 'waiting', last_visitor_at = now(), last_message_at = now() where id = pg_temp.id('002', 5);
insert into app.lead_email_sent (lead_id, staff_id, subject, body_hash, body, sent_at, outbox_id) values (pg_temp.id('001', 12)::text, pg_temp.st(2), 'Re', 'x66n', 'Just now', now(), pg_temp.id('003', 1));
select pg_temp.same('what came in this minute');
-- what staff do
select pg_temp.does(1, 'done', pg_temp.top('waiting', 0));
select pg_temp.does(1, 'done', pg_temp.top('waiting', 9));
select pg_temp.does(2, 'take', pg_temp.top('waiting', 3)) where app._inbox_sees(pg_temp.st(2), null, null);
select pg_temp.does(1, 'take', pg_temp.top('all', 40));
select pg_temp.does(1, 'link', pg_temp.top('link', 0), 'p2');
select pg_temp.does(1, 'link', pg_temp.top('link', 4), 'lead:' || pg_temp.id('001', 901));
select pg_temp.does(1, 'unlink', pg_temp.top('link', 2));
select app.inbox_read(pg_temp.st(1), jsonb_build_object('what', 'thread', 'c', pg_temp.top('waiting', 1)));
select pg_temp.same('after what staff did');
-- changes the inbox is not told of: the next minute has them
update app.lead set owner_id = pg_temp.st(2), email = 'w20@example.test', name = 'Another name' where id in (pg_temp.id('001', 40), pg_temp.id('001', 41));
update app.lead set status = 'new' where id = pg_temp.id('001', 42);
delete from app.chat_conversation where id in (pg_temp.id('002', 20), pg_temp.id('002', 21));
delete from app.lead where id in (pg_temp.id('001', 50), pg_temp.id('001', 51));
delete from app.inbound_mail where message_id in ('<large10>', '<large11>');
update app.inbound_mail set status = 'filed', person = 'p3', how = 'address', proven = true where message_id in ('<large30>', '<large31>');
update app.inbox_state set apart = not apart where conv in (select m.conv from app.inbound_mail m where m.message_id in ('<large40>', '<large41>', '<large42>'));
select app.inbox_minute();
select pg_temp.same('changed behind its back');
insert into same66 (step, looks, wrong) select 'row by row', 1, (select count(*) from ((select to_jsonb(r) - 'guess' from app.inbox_row r except all select to_jsonb(a) from app._inbox_all() a) union all (select to_jsonb(a) from app._inbox_all() a except all select to_jsonb(r) - 'guess' from app.inbox_row r)) q);
select app.inbox_moved('p1', 'p2');
select app.inbox_minute();
select pg_temp.same('two customers became one');
select app.inbox_forget('w7@example.test', null);
insert into same66 (step, looks, wrong) select 'forgotten at once', 1, count(*) from app.inbox_row where email = 'w7@example.test';
select app.inbox_minute();
select pg_temp.same('a customer is forgotten');
-- the minute job stands still: the list does not
update app.inbox_sync set ticked_at = now() - interval '6 minutes' where one;
insert into app.inbound_mail (message_id, from_address, from_name, to_address, subject, body, words, received_at, status) values ('<large-late>', 'late66@example.test', 'Late', 'desk@example.test', 'Q', 'Late', 'Late', now(), 'waiting');
insert into same66 (step, looks, wrong) select 'the minute job stopped', 1, case when app._inbox_ready() or not app.inbox_read(pg_temp.st(1), '{"q": "late66"}') @> '{"rows": [{"name": "Late"}]}' then 1 else 0 end;
-- small again: nothing is kept twice
create or replace function app._inbox_big() returns integer language sql immutable set search_path = pg_catalog as $$ select 1000000 $$;
update app.inbox_sync set full_at = null where one;
select app.inbox_minute();
insert into same66 (step, looks, wrong) select 'small again', 1, count(*) + app._inbox_ready()::int from app.inbox_row;
select jsonb_agg(to_jsonb(s) order by n) as kept from same66 s \gset
rollback;
select test.ok('the kept list and the built one are the same: ' || (r ->> 'step'), (r ->> 'wrong')::int = 0 and (r ->> 'looks')::int > 0, (r ->> 'wrong') || ' of ' || (r ->> 'looks') || ' ' || coalesce(r ->> 'sample', '')) from jsonb_array_elements(:'kept'::jsonb) r;
select test.ok('a browser reads none of what is kept', not (has_table_privilege('anon', 'app.inbox_row', 'select') or has_table_privilege('authenticated', 'app.inbox_row', 'select') or has_table_privilege('authenticated', 'app.inbox_links', 'select')));
