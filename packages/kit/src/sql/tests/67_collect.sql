-- The finance agent asks for what customers owe (collect.sql.tmpl).
select test.suite('collect');
-- a made-up business: what it owes, says and sends
set role kit_owner;
create table app.co_item (item text primary key, number text, person text, name text, what text, open_cents bigint, due_cents bigint, since timestamptz, url text, hold text);
create table app.co_line (item text, label text, cents bigint, n serial);
create table app.co_word (person text, at timestamptz, who text, way text, item text, body text);
create table app.co_mind (person text, at timestamptz);
create table app.co_way (person text primary key, ways text[]);
create table app.co_key (person text, key text);
create table app.co_sent (n serial, person text, way text, body text);
create table app.co_file (dispute text, part text, done boolean);
reset role;
create or replace function app._collect_owed_rows(p_now timestamptz) returns table (item text, number text, person text, names text[], what text, open_cents bigint, due_cents bigint, since timestamptz, url text, hold text)
language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select i.item, i.number, i.person, array[i.name], i.what, i.open_cents, i.due_cents, i.since, i.url, i.hold from app.co_item i $$;
create or replace function app._collect_lines(p_item text) returns table (label text, cents bigint) language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select l.label, l.cents from app.co_line l where l.item = p_item order by l.n $$;
create or replace function app._collect_keys(p_person text) returns text[] language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select array(select p_person union select k.key from app.co_key k where k.person = p_person) $$;
create or replace function app._collect_words(p_person text, p_from timestamptz) returns table (at timestamptz, who text, way text, item text, body text) language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select w.at, w.who, w.way, w.item, w.body from app.co_word w where w.person = p_person and w.at >= p_from $$;
create or replace function app._collect_reminded(p_person text, p_from timestamptz) returns setof timestamptz language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select m.at from app.co_mind m where m.person = p_person and m.at >= p_from $$;
select test.mk_staff('CoAdmin', 'admin', true);
select test.throws('hooks that nobody wrote: it cannot be switched on', $$select app.collect_do(test.id('staff:CoAdmin'), '{"do": "switch", "on": true}')$$, 'not connected');
create or replace function app._collect_ways(p_person text) returns text[] language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select coalesce((select ways from app.co_way where person = p_person), '{text,email}') $$;
create or replace function app._collect_send(p_staff uuid, p_person text, p_way text, p_body text) returns text language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare n integer; begin if p_body like '%breaks%' then raise exception 'The text did not go out.'; end if; insert into app.co_sent (person, way, body) values (p_person, p_way, p_body) returning co_sent.n into n; return 'm' || n; end $$;
create or replace function app._collect_link(p_staff uuid, p_item text, p_cents bigint) returns text language sql security definer set search_path = pg_catalog, pg_temp as $$ select 'https://shop.example.test/pay/' || p_item || '-' || p_cents $$;
create or replace function app._collect_dispute_file(p_dispute text) returns table (part text, done boolean) language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select f.part, f.done from app.co_file f where f.dispute = p_dispute $$;

create function pg_temp.k(h numeric default 0) returns timestamptz language sql immutable as $$ select timestamptz '2026-06-10 15:00+00' + make_interval(secs => (h * 3600)::float8) $$;  -- a Wednesday, 11:00 in Toronto
create function pg_temp.owe(p_item text, p_person text, p_cents bigint, p_h numeric default -100) returns void language sql as $$
  insert into app.co_item values (p_item, 'KT-' || p_item, p_person, 'Sam ' || initcap(p_person), 'the booking', p_cents, p_cents, pg_temp.k(p_h), 'https://shop.example.test/i/' || p_item, null) $$;
create function pg_temp.st(p_person text, h numeric default 0) returns text language sql as $$ select state from app.collect_rows(pg_temp.k(h)) where person = p_person $$;
create function pg_temp.hold(p_item text) returns text language sql as $$ select hold from app.collect_owed(pg_temp.k()) where item = p_item $$;
create function pg_temp.err(p_sql text) returns text language plpgsql as $$ declare j text; begin execute p_sql into j; return coalesce(j, 'null'); exception when others then return sqlerrm; end $$;
create function pg_temp.wipe() returns void language sql as $$ delete from app.co_item where true; delete from app.co_line where true; delete from app.co_word where true; delete from app.co_mind where true; delete from app.co_way where true; delete from app.co_key where true; delete from app.co_sent where true;
  delete from app.collect_ask where true; delete from app.collect_promise where true; delete from app.collect_stop where true; delete from app.collect_checked where true; delete from app.collect_link where true; delete from app.agent_item where source_ref like 'collect:%'; $$;
delete from app.bank_receipt where status = 'new';
select test.mk_staff('CoAdmin', 'admin', true), test.mk_staff('CoFin', 'finance'), test.mk_staff('CoSales', 'sales'), test.mk_staff('CoBot', 'finance'), test.mk_staff('CoCs', 'support');
create temp table co_keep as select * from app.agent_role where role in ('finance', 'cs');
delete from app.agent_item where role in ('finance', 'cs'); delete from app.agent_tool where role in ('finance', 'cs'); delete from app.agent_role where role in ('finance', 'cs');
insert into app.agent_role (role, label, brief, staff_id) values ('finance', 'Finance agent', repeat('Asks for what is owed. ', 3), test.id('staff:CoBot')), ('cs', 'Service agent', repeat('Answers customers. ', 4), test.id('staff:CoCs'));
-- a turn of the agent: it takes the item of today and does one thing
create function pg_temp.item(p_person text, h numeric default 0, p_status text default 'running', p_role text default 'finance') returns uuid language sql as $$
  insert into app.agent_item (role, source, source_ref, title, status, created_at, claimed_at) values (p_role, 'routine', 'collect:' || p_person || '@' || (pg_temp.k(h) at time zone 'America/Toronto')::date, 'Ask', p_status, pg_temp.k(h), pg_temp.k(h))
  on conflict (role, source, source_ref) where source_ref is not null do update set status = excluded.status returning id $$;
create function pg_temp.go(p_name text, p jsonb, h numeric default 0, p_who text default 'CoBot') returns text language plpgsql as $$
begin return app.collect_agent(test.id('staff:' || p_who), p_name, p, pg_temp.k(h))::text; exception when others then return sqlerrm; end $$;
create function pg_temp.ask(p_person text, p_body text, h numeric default 0) returns text language plpgsql as $$
declare v uuid := pg_temp.item(p_person, h); r text := pg_temp.go('ask', jsonb_build_object('person', p_person, 'body', p_body), h);
begin update app.agent_item set status = 'done' where id = v; return r; end $$;

-- 1. off until an Admin switches it on, and one owner of reminders
select test.ok('everything starts off', (select not is_on and not cash_on and not disputes_on from app.collect_setting));
select pg_temp.owe('A1', 'ann', 30000);
select test.eq('off: no work for the agent', (select count(*) from app.collect_work('finance', pg_temp.k())), 0::bigint);
select test.eq('off: the site reminds', app.collect_owner(), 'site');
select test.ok('off: the site may remind', app.collect_site_may_remind('A1', pg_temp.k()));
select test.ok('off: the agent cannot ask', pg_temp.ask('ann', 'To pay: $300.00 for the booking.') like '%switched off%' or pg_temp.ask('ann', 'To pay: $300.00 for the booking.') like 'Only an agent%');
select test.throws('Finance cannot switch it', $$select app.collect_do(test.id('staff:CoFin'), '{"do": "switch", "on": true}')$$, 'Only an Admin');
select app.collect_do(test.id('staff:CoAdmin'), '{"do": "switch", "on": true}');
update app.collect_setting set started_at = pg_temp.k(-72);
select test.eq('on, and the agent does not run: the site still reminds', app.collect_owner(), 'site');
update app.agent_role set enabled = true, preview_only = true where role = 'finance';
select test.eq('an agent that only previews owns nothing', app.collect_owner(), 'site');
update app.agent_role set enabled = true, preview_only = false where role in ('finance', 'cs');
select test.eq('on and running: the agent owns the reminders', app.collect_owner(), 'agent');
select test.ok('so the site stops', not app.collect_site_may_remind('A1', pg_temp.k()));
delete from app.agent_item where source_ref like 'collect:%';

-- 2. the list: one line a person, in the hours, the largest first
select pg_temp.owe('A2', 'ann', 5000, -50), pg_temp.owe('B1', 'bea', 90000), pg_temp.owe('C1', 'cal', 400), pg_temp.owe('D1', 'dan', 20000, -1);
select test.eq('one line a person', (select cents || ' ' || numbers from app.collect_rows(pg_temp.k()) where person = 'ann'), '35000 KT-A1, KT-A2');
select test.eq('a few dollars are left alone', pg_temp.st('cal'), null);
select test.eq('what became due an hour ago waits', pg_temp.st('dan'), 'resting');
select test.eq('the largest first', (select string_agg(ref, ' ') from app.collect_work('finance', pg_temp.k())), 'collect:bea@2026-06-10 collect:ann@2026-06-10');
select test.ok('the item names the sum and the request', (select detail like '%request 1 of 6%' and detail like '%KT-A1: $300.00%' from app.collect_work('finance', pg_temp.k()) where ref like 'collect:ann%'));
select test.eq('not before 9', (select count(*) from app.collect_work('finance', pg_temp.k(-2.1))), 0::bigint);
select test.eq('from 9', (select count(*) from app.collect_work('finance', pg_temp.k(-2))), 2::bigint);
select test.eq('not from 20', (select count(*) from app.collect_work('finance', pg_temp.k(9))), 0::bigint);
select test.eq('only for the finance agent', (select count(*) from app.collect_work('cs', pg_temp.k())), 0::bigint);
update app.collect_setting set at_once = 1;
select test.eq('few at a time', (select count(*) from app.collect_work('finance', pg_temp.k())), 1::bigint);
select pg_temp.item('bea');
select test.eq('and no more while one is open', (select count(*) from app.collect_work('finance', pg_temp.k())), 0::bigint);
update app.collect_setting set at_once = 4, per_day = 1;
select test.eq('and not above the limit of a day', (select count(*) from app.collect_work('finance', pg_temp.k())), 0::bigint);
update app.collect_setting set per_day = 20;
delete from app.agent_item where source_ref like 'collect:%';
insert into app.co_key values ('ann', 'chat:9'), ('bea', 'chat:9');
select test.eq('two accounts of one person: the larger debt only', (select string_agg(person, ',') from app.collect_rows(pg_temp.k()) where state = 'due'), 'bea');
delete from app.co_key where true;

-- 3. a request: right amount, right words, once a day, six in three weeks
select test.ok('asks', pg_temp.ask('ann', 'Hi Sam, $350.00 is still open for KT-A1 and KT-A2. You can pay here: https://shop.example.test/i/A1') like '%"sent": true%');
select test.eq('it went out by text', (select way || ':' || person from app.co_sent), 'text:ann');
select test.ok('not twice a day', pg_temp.ask('ann', 'A note about the $350.00 that is open.', 3) like 'No request now: done today%');
select test.eq('it went once', (select count(*) from app.co_sent), 1::bigint);
select test.eq('the next one rests', pg_temp.st('ann', 19), 'resting');
select test.eq('until the next day', pg_temp.st('ann', 23), 'due');
select test.ok('a message that cannot go out leaves nothing behind', pg_temp.ask('bea', 'To pay: $900.00 breaks.') like 'The text did not go out%' and not exists (select 1 from app.collect_ask where person = 'bea'));
delete from app.agent_item where source_ref like 'collect:bea%';
select test.ok('at night nothing goes', pg_temp.ask('bea', 'To pay: $900.00 for the booking.', 10) like 'It is too late%');
delete from app.agent_item where source_ref like 'collect:bea%';
select pg_temp.item('bea');
select test.ok('never to somebody else than the item is about', pg_temp.go('ask', '{"person": "ann", "body": "To pay: $350.00."}', 24) like 'The item you work on%');
update app.agent_item set status = 'done' where status = 'running';
do $$ declare h numeric := 23; n integer := 1; begin
  while n < 6 loop
    if pg_temp.st('ann', h) = 'due' and extract(hour from pg_temp.k(h) at time zone 'America/Toronto') between 9 and 19 then
      if pg_temp.ask('ann', format('Message %s: $350.00 is open for the booking.', n), h) not like '%"sent": true%' then raise exception 'not sent at %: %', h, pg_temp.ask('ann', 'x $350.00', h); end if; n := n + 1; end if;
    h := h + 1; exit when h > 900;
  end loop; end $$;
select test.eq('six requests', (select count(*) from app.collect_ask where person = 'ann'), 6::bigint);
select test.ok('in about three weeks', (select max(at) - min(at) between interval '12 days' and interval '23 days' from app.collect_ask where person = 'ann'));
select test.ok('never two on one day, by text and by email', (select count(distinct day) = 6 and count(distinct way) = 2 from app.collect_ask where person = 'ann'));
select test.eq('then no more', pg_temp.st('ann', 900), 'no answer');
select test.eq('and no work', (select count(*) from app.collect_work('finance', pg_temp.k(912)) where ref like 'collect:ann%'), 0::bigint);

-- 4. it stops: paid, answered, promised, on hold
select pg_temp.wipe(); select pg_temp.owe('A1', 'ann', 30000);
insert into app.co_word values ('ann', pg_temp.k(-5), 'customer', 'text', null, 'Is this right? I thought it was less');
select test.eq('a question waits for our answer', pg_temp.st('ann'), 'waits for our answer');
select test.eq('for as long as nobody answers', pg_temp.st('ann', 24 * 70), 'waits for our answer');
select app.collect_watch(pg_temp.k(66));
select test.eq('not three days yet: no To do', (select count(*) from app.todo where source = 'collect_unanswered:all' and done_at is null), 0::bigint);
select app.collect_watch(pg_temp.k(68));
select test.ok('after three days: a To do for Finance', (select role = 'finance' and detail like '%KT-A1: they wrote on June 10%' from app.todo where source = 'collect_unanswered:all' and done_at is null));
insert into app.co_word values ('ann', pg_temp.k(-4), 'staff', 'text', null, 'Yes, it is the last week.'), ('ann', pg_temp.k(-3.9), 'customer', 'text', null, 'Ok thanks!');
select test.eq('thanks is no question', pg_temp.st('ann'), 'due');
select app.collect_watch(pg_temp.k(68));
select test.eq('answered: it closes', (select count(*) from app.todo where source = 'collect_unanswered:all' and done_at is null), 0::bigint);
select pg_temp.item('ann');
select test.ok('a day they named', pg_temp.go('promised', '{"person": "ann", "day": "2026-06-12"}') like '%2026-06-12%');
update app.agent_item set status = 'done' where status = 'running';
select test.eq('is waited for', pg_temp.st('ann', 24), 'promised');
select test.eq('the whole day', pg_temp.st('ann', 57), 'promised');
select test.eq('then asked again the day after, from 10', pg_temp.st('ann', 71), 'due');
-- something else falls due while the promise holds
select pg_temp.owe('A9', 'ann', 7000, 20);
select test.eq('what fell due later is asked for, the promised debt is not', (select state || ' ' || ask_cents || ' ' || ask_items::text || ' of ' || cents from app.collect_rows(pg_temp.k(30)) where person = 'ann'), 'due 7000 {A9} of 37000');
select test.ok('the item names only that one', (select title like '%KT-A9' and detail not like '%KT-A1%' from app.collect_work('finance', pg_temp.k(30)) where ref like 'collect:ann%'));
select test.ok('a request with the promised sum is refused', app.collect_text_error('ann', 'Hi Sam, $370.00 is open for KT-A1 and KT-A9.', true, pg_temp.k(30)) like '$370.00 is not what they owe. They owe $70.00 now.');
select test.eq('the new one goes out', pg_temp.ask('ann', 'Hi Sam, $70.00 is open for KT-A9.', 30), '{"way": "text", "sent": true, "request": 1}');
select test.eq('and is written down alone', (select items::text || cents from app.collect_ask where person = 'ann'), '{A9}7000');
select app.collect_do(test.id('staff:CoAdmin'), '{"do": "switch", "on": false}');
delete from app.collect_ask where person = 'ann';
select test.eq('the site does the same, and both start again at the same hour', (select string_agg(app.collect_site_may_remind(i, pg_temp.k(h))::text, ' ' order by o) from (values (1, 'A1', 30), (2, 'A9', 30), (3, 'A1', 70.9), (4, 'A1', 71)) v(o, i, h)), 'false true false true');
update app.collect_setting set is_on = true, started_at = pg_temp.k(-72);
delete from app.co_item where item = 'A9'; delete from app.agent_item where source_ref like 'collect:%'; delete from app.co_sent where true;
select pg_temp.item('ann');
select test.ok('a far day is two weeks at most', pg_temp.go('promised', '{"person": "ann", "day": "2026-09-01"}', 0.5) like '%2026-06-24%');
select test.ok('a day that is over is refused', pg_temp.go('promised', '{"person": "ann", "day": "2026-06-01"}') like 'That day is over%');
delete from app.co_item where item = 'A1';
select test.ok('paid since: nothing is sent', pg_temp.go('ask', '{"person": "ann", "body": "To pay: $300.00."}') like 'Nothing is owed any more%');
select test.eq('paid: no line', pg_temp.st('ann'), null);

select pg_temp.wipe(); select pg_temp.owe('A1', 'ann', 30000), pg_temp.owe('A2', 'ann', 7000), pg_temp.owe('B1', 'bea', 8000);
select app.collect_do(test.id('staff:CoFin'), '{"do": "stop", "item": "B1", "why": "Her lawyer writes to us"}');
select test.eq('do not chase', pg_temp.hold('B1'), 'a note says: do not chase');
update app.collect_setting set is_on = false;
select test.ok('it stops the reminders of the site too', not app.collect_site_may_remind('B1', pg_temp.k()) and app.collect_site_may_remind('A1', pg_temp.k()));
update app.collect_setting set is_on = true;
select app.collect_do(test.id('staff:CoFin'), jsonb_build_object('do', 'resume', 'id', (select id from app.collect_stop)));
select test.eq('and again', pg_temp.hold('B1'), null);
-- a person: every item, the small ones and those of their other account too
select pg_temp.owe('B2', 'bea', 300), pg_temp.owe('B3', 'beatwo', 200);
insert into app.co_key values ('bea', 'beatwo'), ('beatwo', 'bea');
update app.collect_setting set is_on = false;
select test.ok('a small one is reminded by the site', app.collect_site_may_remind('B2', pg_temp.k()));
select app.collect_do(test.id('staff:CoFin'), '{"do": "stop", "person": "bea", "why": "She moved away"}');
select test.eq('do not chase a person: no item at all', (select count(*) from unnest(array['B1', 'B2', 'B3']) i where app.collect_site_may_remind(i, pg_temp.k())), 0::bigint);
select test.ok('others go on', app.collect_site_may_remind('A1', pg_temp.k()));
delete from app.collect_stop where true; delete from app.co_key where true; delete from app.co_item where item in ('B2', 'B3');
-- one customer is read, not everybody
create or replace function app._collect_owed_near(p_item text, p_now timestamptz) returns table (item text, number text, person text, names text[], what text, open_cents bigint, due_cents bigint, since timestamptz, url text, hold text)
language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select i.item, i.number, i.person, array[i.name], i.what, i.open_cents, i.due_cents, i.since, i.url, i.hold from app.co_item i where i.person = (select person from app.co_item where item = p_item) $$;
begin;
create or replace function app._collect_owed_rows(p_now timestamptz) returns table (item text, number text, person text, names text[], what text, open_cents bigint, due_cents bigint, since timestamptz, url text, hold text)
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$ begin raise exception 'everybody was read'; end $$;
select test.ok('the site asks about one item: only that customer is read', app.collect_site_may_remind('A1', pg_temp.k())) ;
select pg_temp.err('select app.collect_site_may_remind(''A1'', now())') as one \gset
rollback;
select test.eq('so it was', :'one', 'true');
update app.collect_setting set is_on = true;
insert into app.agent_person_only (conv) values ('bea');
select test.eq('only a person writes', pg_temp.hold('B1'), 'only a person writes to this customer');
delete from app.agent_person_only where conv = 'bea';
-- money that is being checked is not owed
insert into app.bank_receipt (ref, amount_cents, sender_name, memo, sent_at) values ('co-1', 7000, 'Other Name', 'for KT A2', pg_temp.k(-3));
select test.ok('a bank transfer that waits for a person', pg_temp.hold('A2') like 'being checked%');
select test.ok('stops the questions about all they owe', pg_temp.hold('A1') like 'being checked%' and pg_temp.hold('B1') is null);
select test.eq('and no line of the sum is shown as open', app.collect_lines('A1', null, pg_temp.k()), null);
select pg_temp.item('ann');
select test.ok('the agent is told why, with no amount', pg_temp.go('owes', '{"person": "ann"}') like '%do_not_ask%' and pg_temp.go('owes', '{"person": "ann"}') not like '%300%');
select test.ok('no link', pg_temp.go('link', '{"item": "A1"}') like 'No pay link for KT-A1: being checked%');
select test.ok('no request', pg_temp.go('ask', '{"person": "ann", "body": "To pay: $370.00."}') like 'Ask for nothing: being checked%');
update app.bank_receipt set memo = null, sender_name = 'ANN SAM' where ref = 'co-1';
select test.ok('by the full name', pg_temp.hold('A1') like 'being checked%');
update app.bank_receipt set sender_name = 'Nobody Known', amount_cents = 8000 where ref = 'co-1';
select test.ok('by exactly the amount', pg_temp.hold('B1') like 'being checked%' and pg_temp.hold('A1') is null);
update app.bank_receipt set amount_cents = 8001 where ref = 'co-1';
select test.eq('another amount from a stranger is nobody''s', pg_temp.hold('B1'), null);
delete from app.bank_receipt where ref = 'co-1';
insert into app.payment (reference, kind, method, status, amount_cents, created_at, recorded_by) values ('A1', 'manual', 'etransfer', 'pending', 30000, pg_temp.k(-20), test.id('staff:CoFin'));
select test.ok('a payment under way', pg_temp.hold('A1') like 'being checked%');
update app.payment set status = 'succeeded', captured_cents = 30000, refunded_cents = 100 where reference = 'A1';
select test.ok('money given back: a person looks first', pg_temp.hold('A1') like 'we gave money back%');
update app.collect_setting set is_on = false;
select app.collect_watch(pg_temp.k());
select test.ok('off: the site holds its reminder too, and a To do says so', not app.collect_site_may_remind('A1', pg_temp.k()) and (select detail like '%KT-A1: $300.00%' from app.todo where source = 'collect_check:all' and done_at is null));
update app.collect_setting set is_on = true;
select test.eq('the page says how much was given back', (select h ->> 'gave_back' from jsonb_array_elements(app.collect_page(test.id('staff:CoFin'), pg_temp.k()) -> 'held') h where h ->> 'item' = 'A1'), '100');
select test.throws('another sum than the person saw is refused', $$select app.collect_do(test.id('staff:CoFin'), '{"do": "owed", "item": "A1", "gave_back": 50}')$$, 'changed since you opened it');
select test.throws('Sales does not mark it', $$select app.collect_do(test.id('staff:CoSales'), '{"do": "owed", "item": "A1", "gave_back": 100}')$$, 'Only an Admin and Finance');
select app.collect_do(test.id('staff:CoFin'), '{"do": "owed", "item": "A1", "gave_back": 100}');
select test.eq('checked, it is owed: asked again', pg_temp.hold('A1'), null);
select app.collect_watch(pg_temp.k());
select test.eq('and the To do closes', (select count(*) from app.todo where source = 'collect_check:all' and done_at is null), 0::bigint);
update app.payment set refunded_cents = 200 where reference = 'A1';
select test.ok('more given back: a person looks again', pg_temp.hold('A1') like 'we gave money back%');
update app.payment set refunded_cents = 0 where reference = 'A1';
insert into app.payment_dispute (dispute_id, payment_id, status, amount_cents, evidence_due_at) select 'co_dp_1', id, 'needs_response', 30000, pg_temp.k(48) from app.payment where reference = 'A1';
select test.eq('a card dispute', pg_temp.hold('A1'), 'a card dispute is open');
delete from app.payment_dispute where dispute_id = 'co_dp_1'; delete from app.payment where reference = 'A1';
update app.co_item set hold = 'an insurer pays' where item = 'A1';
select test.eq('the business''s own reason', pg_temp.hold('A1') || '|' || coalesce(pg_temp.hold('A2'), 'asked'), 'an insurer pays|asked');
update app.co_item set person = 'ann@example.test' where item = 'B1';
select test.ok('a key that would break the list is held and seen', pg_temp.hold('B1') like 'the key of this customer%');

-- 5. one owner: what the site sent counts, and the site leaves alone whom the agent asked
select pg_temp.wipe(); select pg_temp.owe('A1', 'ann', 30000, -400);
insert into app.co_mind values ('ann', pg_temp.k(-200)), ('ann', pg_temp.k(-100)), ('ann', pg_temp.k(-3));
select test.eq('reminders of the site are requests', (select asks from app.collect_rows(pg_temp.k()) where person = 'ann'), 3);
select test.eq('nobody is asked the same day', pg_temp.st('ann'), 'done today');
select test.eq('nor before the wait after it', pg_temp.st('ann', 60), 'resting');
delete from app.co_mind where true;
select test.ok('asked by the agent', pg_temp.ask('ann', 'Hi Sam, $300.00 is open for KT-A1.') like '%"sent": true%');
update app.agent_role set enabled = false where role = 'finance';
select test.ok('the agent goes off: the site waits three days, then goes on', not app.collect_site_may_remind('A1', pg_temp.k(70)) and app.collect_site_may_remind('A1', pg_temp.k(73)));
update app.agent_role set enabled = true where role = 'finance';

-- a limit for any 30 days, also when they answer in between
select pg_temp.wipe(); select pg_temp.owe('A1', 'ann', 30000, -24 * 40);
insert into app.co_mind select 'ann', pg_temp.k(-24 * d) from unnest(array[26, 24, 22, 20, 18, 16, 14, 12]) d;
insert into app.co_word values ('ann', pg_temp.k(-24 * 11), 'customer', 'text', null, 'I look at it'), ('ann', pg_temp.k(-24 * 10.9), 'staff', 'text', null, 'Thank you.');
select test.eq('eight in 30 days: none more, until the first is 30 days old', (select state || ' ' || asks || ' ' || round(extract(epoch from due_at - pg_temp.k()) / 86400) from app.collect_rows(pg_temp.k()) where person = 'ann'), 'resting 0 4');
select test.eq('then again', pg_temp.st('ann', 24 * 4), 'due');
delete from app.co_mind where at = pg_temp.k(-24 * 20);
select test.eq('seven: one more', pg_temp.st('ann'), 'due');

-- 6. the pay link asks no more than is owed
select pg_temp.wipe(); select pg_temp.owe('A1', 'ann', 30000), pg_temp.owe('B1', 'bea', 8000);
update app.co_item set open_cents = 90000 where item = 'A1'; -- a plan: 300 of 900 is due
select test.ok('a link needs an item about them', pg_temp.go('link', '{"item": "KT-A1"}') like 'The item you work on%');
select pg_temp.item('ann');
select test.ok('a link for what is due', pg_temp.go('link', '{"item": "KT-A1"}') like '%A1-30000%');
select test.ok('or less', pg_temp.go('link', '{"item": "A1", "cents": 10000}') like '%A1-10000%');
select test.ok('never more than is due', pg_temp.go('link', '{"item": "A1", "cents": 30001}') like 'One pay link for KT-A1 is from $5.00 to $300.00 now%');
select test.ok('nor a few cents', pg_temp.go('link', '{"item": "A1", "cents": 100}') like 'One pay link%');
select test.ok('not for somebody else', pg_temp.go('link', '{"item": "B1"}') like 'The item you work on%');
select test.ok('and nothing where nothing is owed', pg_temp.go('link', '{"item": "Z9"}') like 'Nothing is due there%');
update app.co_item set due_cents = 20000, open_cents = 20000 where item = 'A1';
select test.ok('an old link for more than is owed now is not sent', app.collect_text_error('ann', 'To pay: $200.00. https://shop.example.test/pay/A1-30000', true, pg_temp.k()) like 'This link is not for%');
select test.eq('the one below is fine', app.collect_text_error('ann', 'To pay: $200.00. https://shop.example.test/pay/A1-10000', true, pg_temp.k()), null);
select test.ok('the service agent makes one for the person it talks to', pg_temp.go('link', '{"item": "B1"}', 0, 'CoCs') like 'The item you work on%');
insert into app.agent_item (role, source, source_ref, title, status) values ('cs', 'inbox', 'bea@1', 'A message', 'running');
select test.ok('then it does', pg_temp.go('link', '{"item": "B1"}', 0, 'CoCs') like '%B1-8000%');
select test.ok('it does not ask by itself', pg_temp.go('ask', '{"person": "bea", "body": "To pay: $80.00."}', 0, 'CoCs') like 'Only the finance agent%');
select test.ok('a person of the staff is no agent', pg_temp.go('link', '{"item": "B1"}', 0, 'CoFin') like 'Only an agent%');
delete from app.agent_item where source_ref = 'bea@1';

-- 7. the words
select pg_temp.wipe(); select pg_temp.owe('A1', 'ann', 30000);
insert into app.co_line (item, label, cents) values ('A1', 'Seven days', 70000), ('A1', 'Cleaning', 5000), ('A1', 'Paid from your deposit', -20000), ('A1', 'Paid already', -25000);
create function pg_temp.say(p text, p_ask boolean default true) returns text language sql as $$ select app.collect_text_error('ann', p, p_ask, pg_temp.k()) $$;
select test.eq('fine: ' || t, pg_temp.say(t), null) from unnest(array['Hi Sam, $300.00 is still open for your booking. You can pay here: https://shop.example.test/i/A1', 'Hi Sam, the last $300 for KT-A1 is open.', 'Seven days $700.00 and cleaning $50.00, less what you paid: $300.00 is open.', 'Bonjour Sam, il reste 300 $ à payer pour KT-A1.']) t;
select test.ok('refused: ' || t, pg_temp.say(t) is not null) from unnest(array[
  'To pay: $310.00.', 'You owe $700.00 for seven days.', 'Please pay what is open.', 'Pay $300.00 or we call the police.', 'This goes to a collection agency: $300.00.', 'Final notice: $300.00 is open.', 'A late fee comes on top of the $300.00.',
  'Pay $300.00 today and get a discount.', 'You can pay the $300.00 in two parts.', 'We can do a payment plan for the $300.00.', 'We will charge your card $300.00.', 'We take the $300.00 from your card on file.', 'Feel free to pay the $300.00 today.', 'We received your payment of $300.00.', 'Your booking is paid, $300.00.',
  'We have not received your payment of $300.00.', 'Your transfer of $300.00 did not arrive.', 'You ignored our message about the $300.00.', 'You have not paid the $300.00.', 'We will cancel your booking: $300.00 is open.', 'We waived the cleaning: $300.00 is open.', 'Hi. We write again. It is about the booking. The sum is $300.00. Please pay. Thanks.',
  'You owe $700.00 for seven days, of which $300.00 is open.', 'Please pay CAD 700 today. $300.00 is open.', 'Please pay 700,00 $ for seven days, $300.00 is open.', 'The $700.00 is due, and $300.00 is open.',
  'Pay the $300.00 later, no problem.', 'You can pay the $300.00 whenever you like.', 'No rush with the $300.00.', 'Take your time: $300.00 is open.', 'The $300.00 is open. The money can wait.',
  'To pay: $300.00 at elsewhere.example.test/pay', 'To pay: $300.00 on www.elsewhere.test.', 'Send the $300.00 to pay@elsewhere.test', 'We sent the $300.00 to a lawyer.', 'To pay: $300.00. https://elsewhere.example.test/pay', 'To pay: $300.00 ' || chr(8212) || ' thanks.']) t;
select test.eq('their page without https is their page', pg_temp.say('To pay: $300.00 at shop.example.test/i/A1.'), null);
select test.eq('no later than is no gift of time', pg_temp.say('Hi Sam, please pay the $300.00 no later than Friday.'), null);
select test.eq('amount: ' || t, app._collect_amounts(t), w::bigint[]) from (values ('CAD 700', '{70000}'), ('USD: 1,200.50', '{120050}'), ('CAD $700', '{70000}'), ('700,50 $', '{70050}'), ('700 CAD 3 days', '{70000}'), ('$300.00 CAD 2 days', '{30000}'), ('KT-700 in 2027', '{}')) v(t, w);
select test.ok('"CAD 300 is due" is a request', app.collect_asks('CAD 300 is due for the booking'));
select test.eq('beside owe, pay or due: ' || t, app._collect_beside(t), w::bigint[]) from (values ('You owe $700.50.', '{70050}'), ('Seven days $700.00 and cleaning $50.00, less what you paid: $300.00 is open.', '{}'), ('CAD 700 is due', '{70000}'), ('The total was $750.00. Please pay $300.00.', '{30000}'), ('The total is $750.00 and you pay $300.00.', '{30000}'), ('$1,200.00 is what you owe', '{120000}'), ('700 dollars, please pay', '{}')) v(t, w);
select test.eq('offered: ' || t, app._collect_offers(t), w::bigint[]) from (values ('I can send $120 on Friday', '{12000}'), ('I''ll pay $120.50 tomorrow', '{12050}'), ('I''m sending $120 tonight', '{12000}'), ('I paid $120 yesterday', '{}'), ('You said it was $120', '{}'), ('I can''t pay $120', '{}'), ('Can you send me $120?', '{}'), ('I paid $120, and I can pay $80 on Friday', '{8000}'), ('I can see $120 was charged', '{}'), ('Je peux payer 120 $ vendredi', '{12000}')) v(t, w);
insert into app.co_word values ('ann', pg_temp.k(-45), 'customer', 'text', null, 'I paid $150 already'), ('ann', pg_temp.k(-44), 'staff', 'text', null, 'Thank you.');
select test.ok('what they paid is no offer', pg_temp.say('Hi Sam, you can pay the $150.00 on your page.') like '$150.00 is not what they owe%');
select test.ok('a total or a paid part is never said to be the debt, in an answer too', pg_temp.say('You owe $700.00 for seven days.', false) like '$700.00 is more than is due%');
insert into app.co_word values ('ann', pg_temp.k(-40), 'customer', 'text', null, 'I can send $120 on Friday'), ('ann', pg_temp.k(-39), 'staff', 'text', null, 'Thank you.');
select test.eq('the part they offered is taken', pg_temp.say('Thank you Sam. You can pay the $120.00 here: https://shop.example.test/i/A1'), null);
select test.ok('asked once', pg_temp.ask('ann', 'Hi Sam, $300.00 is open for KT-A1.') like '%true%', (select string_agg(state || due_at, ',') from app.collect_rows(pg_temp.k())));
select test.ok('the same words twice', pg_temp.say('Hi Sam, $300.00 is open for KT-A1!') like 'They got these same words%');
update app.co_item set hold = 'an insurer pays' where item = 'A1';
select test.ok('nobody says "you owe" to somebody on hold', pg_temp.say('You still owe us for the booking.', false) like 'The record says%');
select test.eq('another answer is fine', pg_temp.say('The cleaning is done by our own team.', false), null);
update app.co_item set hold = null where item = 'A1';

-- 8. what the sum is made of
select test.eq('the lines and the rest', (select string_agg(x ->> 'label', ', ') from jsonb_array_elements(app.collect_lines('A1', null, pg_temp.k())) x), 'Seven days, Cleaning, Paid from your deposit, Paid already, Still open');
select test.eq('a part of it', app.collect_lines('A1', 10000, pg_temp.k()) -> -1, '{"cents": 10000, "label": "This payment", "total": true}'::jsonb);
select test.eq('more than is open is never shown', app.collect_lines('A1', 30001, pg_temp.k()), null);
update app.co_line set cents = 4900 where label = 'Cleaning';
select test.eq('lines that do not add up are never shown', app.collect_lines('A1', null, pg_temp.k()), null);

-- 9. cash that somebody only mentioned
select test.eq('cash: ' || t, app.collect_says_cash(t) is not null, w) from (values ('Hi. I gave Remy the cash on Friday', true), ('paid $320 cash when I picked it up', true), ('J''ai payé comptant hier', true), ('I have not received the refund, I paid cash', true), ('I paid cash yesterday, not e-transfer', true),
  ('Can I pay cash?', false), ('He didn''t pay cash', false), ('if paid by cash the deposit is doubled', false), ('I paid the parking ticket in cash', false), ('The customer asked whether the cash was received', false)) v(t, w);
select pg_temp.wipe(); select pg_temp.owe('A1', 'ann', 30000), pg_temp.owe('A2', 'ann', 9000, -20), pg_temp.owe('B1', 'bea', 8000);
insert into app.co_word values ('ann', pg_temp.k(-5), 'customer', 'text', null, 'I paid cash for KT-A1 on Monday'), ('bea', pg_temp.k(-100), 'customer', 'text', null, 'I paid cash');
select test.eq('off: no To do', app.collect_cash_watch(pg_temp.k()), 0);
update app.collect_setting set cash_on = true;
select test.eq('one To do, and old words are old', app.collect_cash_watch(pg_temp.k()), 1);
select test.eq('for the one they named, for Finance', (select source || ' ' || role from app.todo where source like 'cash_not%' and done_at is null), 'cash_not_recorded:A1 finance');
select test.eq('once', app.collect_cash_watch(pg_temp.k()), 0);
select test.ok('nobody asks them for money until then', pg_temp.hold('A1') like 'being checked%' and pg_temp.hold('A2') like 'being checked%');
update app.todo set done_at = now() where source = 'cash_not_recorded:A1';
select test.eq('a person closed it: not opened again', app.collect_cash_watch(pg_temp.k()), 0);
select test.eq('and they are asked again', pg_temp.hold('A1'), null);
delete from app.todo where source like 'cash_not%';
select app.collect_cash_watch(pg_temp.k());
insert into app.payment (reference, kind, method, status, amount_cents, created_at, recorded_by) values ('KT-A1', 'manual', 'cash', 'succeeded', 30000, now(), test.id('staff:CoFin'));
select app.collect_cash_watch(pg_temp.k());
select test.eq('recorded: it closes by itself', (select count(*) from app.todo where source like 'cash_not%' and done_at is null), 0::bigint);
delete from app.payment where reference = 'KT-A1'; delete from app.todo where source like 'cash_not%'; update app.collect_setting set cash_on = false;

-- 10. what a person has to do
select pg_temp.wipe(); select pg_temp.owe('A1', 'ann', 30000), pg_temp.owe('B1', 'bea', 8000);
insert into app.co_way values ('bea', '{}');
create function pg_temp.todo(p text) returns text language sql as $$ select detail from app.todo where source = p || ':all' and done_at is null $$;
select app.collect_watch(pg_temp.k());
select test.ok('nobody asks: an Admin is told', pg_temp.todo('collect_late') like '1 customer owes $300.00%' and (select role = 'admin' from app.todo where source = 'collect_late:all' and done_at is null));
select test.ok('no way to write: a call', pg_temp.todo('collect_no_answer') like 'KT-B1: $80.00%no phone or email%');
select pg_temp.ask('ann', 'Hi Sam, $300.00 is open for KT-A1.');
update app.co_way set ways = '{email}' where person = 'bea';
select pg_temp.ask('bea', 'Hi Sam, $80.00 is open for KT-B1.');
select test.eq('by the way that works', (select way from app.co_sent where person = 'bea'), 'email');
select app.collect_watch(pg_temp.k(1));
select test.ok('they close by themselves', pg_temp.todo('collect_late') is null and pg_temp.todo('collect_no_answer') is null);
insert into app.co_mind values ('ann', pg_temp.k(-90)), ('ann', pg_temp.k(-60));
update app.co_item set since = pg_temp.k(-400) where item = 'A1';
select app.collect_watch(pg_temp.k(2));
select test.ok('asked three times with no answer: a call', pg_temp.todo('collect_no_answer') like 'KT-A1: $300.00, asked 3 times%');
select pg_temp.wipe(); select pg_temp.owe('A1', 'ann', 30000);
select pg_temp.item('ann', -72, 'done'), pg_temp.item('ann', -48, 'handed_back'), pg_temp.item('ann', -24, 'failed');
select test.eq('three runs and nothing sent: a person looks', pg_temp.st('ann'), 'not sent');
select pg_temp.item('ann', 0, 'queued');
select app.collect_watch(pg_temp.k(9.5));
select test.eq('what nobody took by the evening is not sent at night', (select status from app.agent_item where source_ref = 'collect:ann@2026-06-10'), 'cancelled');
insert into app.todo (title, source) values ('AG-1 needs a person', 'agent_handback:finance:collect:ann');
delete from app.agent_item where source_ref like 'collect:%';
select test.eq('handed back: a person has it', pg_temp.st('ann'), 'a person looks at it');
delete from app.todo where source like 'agent_handback:finance:collect%';
update app.collect_setting set is_on = false; select app.collect_watch(pg_temp.k());
select test.eq('off: its To dos close', (select count(*) from app.todo where source like 'collect\_%' and done_at is null), 0::bigint);
update app.collect_setting set is_on = true;

-- 11. a card dispute gets one answer, with a complete file
insert into app.payment (reference, kind, method, status, amount_cents) values ('KT-D1', 'charge', 'card', 'succeeded', 5000);
insert into app.payment_dispute (dispute_id, payment_id, status, amount_cents, evidence_due_at) select 'co_dp_2', id, 'needs_response', 5000, pg_temp.k(48) from app.payment where reference = 'KT-D1';
select test.ok('off', pg_temp.go('dispute_claim', '{"dispute": "co_dp_2"}') like 'Answering card disputes is switched off%');
update app.collect_setting set disputes_on = true;
select test.ok('no file: refused', pg_temp.go('dispute_claim', '{"dispute": "co_dp_2"}') like 'The file of KT-D1 is not complete: the file.%');
insert into app.co_file values ('co_dp_2', 'the signed agreement', false), ('co_dp_2', 'the receipt', true);
select test.ok('a part is missing: refused with its name', pg_temp.go('dispute_claim', '{"dispute": "co_dp_2"}') like '%not complete: the signed agreement.%');
select test.eq('and no work', (select count(*) from app.collect_work('finance', pg_temp.k()) where kind = 'dispute'), 0::bigint);
update app.co_file set done = true;
select test.eq('complete: work, also at night', (select count(*) from app.collect_work('finance', pg_temp.k(10)) where kind = 'dispute'), 1::bigint);
select test.ok('only the finance agent', pg_temp.go('dispute_claim', '{"dispute": "co_dp_2"}', 0, 'CoCs') like 'Only the finance agent%');
select test.ok('after the deadline: refused', pg_temp.go('dispute_claim', '{"dispute": "co_dp_2"}', 49) like 'The deadline%');
select test.ok('claimed', pg_temp.go('dispute_claim', '{"dispute": "co_dp_2"}') like '%KT-D1%');
select test.ok('not twice at once', pg_temp.go('dispute_claim', '{"dispute": "co_dp_2"}', 0.1) like 'It is being sent now%');
select test.ok('a clear no of the card company: it may go again', pg_temp.go('dispute_failed', '{"dispute": "co_dp_2"}', 0.1) like '%true%' and pg_temp.go('dispute_claim', '{"dispute": "co_dp_2"}', 0.1) like '%due_at%');
-- it broke off: nobody knows
select test.ok('never again by itself, also when nobody said that it broke', pg_temp.go('dispute_claim', '{"dispute": "co_dp_2"}', 0.5) like 'Nobody knows whether%' and not exists (select 1 from app.collect_work('finance', pg_temp.k(0.5)) where kind = 'dispute'));
select test.ok('unknown', pg_temp.go('dispute_unknown', '{"dispute": "co_dp_2", "ref": "ev0"}', 0.2) like '%true%' and pg_temp.go('dispute_claim', '{"dispute": "co_dp_2"}', 0.21) like 'Nobody knows whether%');
select test.ok('the agent cannot clear it', pg_temp.go('dispute_failed', '{"dispute": "co_dp_2"}', 0.3) like 'Claim the dispute first%' and pg_temp.go('dispute_sent', '{"dispute": "co_dp_2"}', 0.3) like 'Claim the dispute first%');
select app.collect_watch(pg_temp.k(0.3));
select test.ok('a To do with the reference', (select role = 'finance' and detail like '%KT-D1: $50.00, deadline June 12%reference ev0' from app.todo where source = 'collect_dispute:all' and done_at is null));
select test.eq('it stands on the page', app.collect_page(test.id('staff:CoFin'), pg_temp.k(0.3)) #>> '{disputes,0,id}', 'co_dp_2');
select test.throws('Sales does not clear it', $$select app.collect_do(test.id('staff:CoSales'), '{"do": "dispute", "dispute": "co_dp_2", "sent": false}')$$, 'Only an Admin and Finance');
select app.collect_do(test.id('staff:CoFin'), '{"do": "dispute", "dispute": "co_dp_2", "sent": false}');
select test.throws('once', $$select app.collect_do(test.id('staff:CoFin'), '{"do": "dispute", "dispute": "co_dp_2", "sent": false}')$$, 'settled already');
select app.collect_watch(pg_temp.k(0.3));
select test.eq('the To do closes', (select count(*) from app.todo where source = 'collect_dispute:all' and done_at is null), 0::bigint);
select test.ok('a person said that it did not go out: now it may', pg_temp.go('dispute_claim', '{"dispute": "co_dp_2"}', 0.3) like '%due_at%');
select test.ok('sent', pg_temp.go('dispute_sent', '{"dispute": "co_dp_2", "ref": "ev1"}', 0.35) like '%true%');
select test.ok('one answer', pg_temp.go('dispute_claim', '{"dispute": "co_dp_2"}', 1) like '%takes one answer%');
update app.collect_dispute set sent_at = null, unknown_at = pg_temp.k(0.4) where dispute_id = 'co_dp_2';
select app.collect_do(test.id('staff:CoFin'), '{"do": "dispute", "dispute": "co_dp_2", "sent": true}');
select test.ok('a person said that it went out: answered', pg_temp.go('dispute_claim', '{"dispute": "co_dp_2"}', 1) like '%takes one answer%');
update app.collect_dispute set sent_at = pg_temp.k(0.4) where dispute_id = 'co_dp_2';
update app.payment_dispute set status = 'under_review' where dispute_id = 'co_dp_2'; update app.payment_dispute set status = 'needs_response' where dispute_id = 'co_dp_2';
update app.collect_dispute set reopened_at = pg_temp.k(2) where dispute_id = 'co_dp_2' and reopened_at is not null;
select test.ok('asked again by the card company: one more', pg_temp.go('dispute_claim', '{"dispute": "co_dp_2"}', 3) like '%KT-D1%');
delete from app.payment_dispute where dispute_id = 'co_dp_2'; delete from app.payment where reference = 'KT-D1'; delete from app.collect_dispute where true; update app.collect_setting set disputes_on = false;

-- 12. who may see it
select test.throws('Sales does not see it', $$select app.collect_page(test.id('staff:CoSales'))$$, 'Only an Admin and Finance');
select test.throws('nor an agent', $$select app.collect_page(test.id('staff:CoBot'))$$, 'Only an Admin and Finance');
select test.throws('nor stops it', $$select app.collect_do(test.id('staff:CoSales'), '{"do": "stop", "person": "ann", "why": "because"}')$$, 'Only an Admin and Finance');
select test.throws('a stop says why', $$select app.collect_do(test.id('staff:CoFin'), '{"do": "stop", "person": "ann"}')$$, 'Write why');
select test.eq('Finance sees who owes', app.collect_page(test.id('staff:CoFin'), pg_temp.k()) #>> '{asked,0,numbers}', 'KT-A1');
select test.ok('a list with no money written by anybody here', (select count(*) = 0 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname ~ '^_?collect' and p.prosrc ~* '(insert into|update|delete from)\s+app\.(payment|payment_request|bank_receipt)\M'));

-- leave nothing behind
select pg_temp.wipe();
update app.collect_setting set is_on = false, started_at = null;
delete from app.todo where source ~ '^(collect_|cash_not_recorded)';
delete from app.agent_item where role in ('finance', 'cs'); delete from app.agent_role where role in ('finance', 'cs'); insert into app.agent_role select * from co_keep;
update app.staff set active = false where id in (test.id('staff:CoAdmin'), test.id('staff:CoFin'), test.id('staff:CoSales'), test.id('staff:CoBot'), test.id('staff:CoCs'));
drop table app.co_item, app.co_line, app.co_word, app.co_mind, app.co_way, app.co_key, app.co_sent, app.co_file;
