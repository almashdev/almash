-- bank-receipts.sql.tmpl: what is recorded by itself, and everything that is not.
select test.suite('kit bank receipts');
create table app.fx_bank_item (item text primary key, number text, names text[], owed bigint, parts bigint[]);
create table app.fx_bank_pay (id text primary key default gen_random_uuid()::text, item text, number text, names text[], amount bigint, paid_on date, bank_ref text, by_hand boolean default true);
grant all on app.fx_bank_item, app.fx_bank_pay to kit_owner;
create or replace function app._bank_owed() returns table (item text, number text, names text[], owed_cents bigint, parts bigint[], url text) language sql stable set search_path = app, pg_temp as $$ select item, number, names, owed, parts, '/x' from app.fx_bank_item where owed > 0 $$;
create or replace function app._bank_paid(p_since date) returns table (item text, number text, names text[], amount_cents bigint, paid_on date, bank_ref text, payment_ref text) language sql stable set search_path = app, pg_temp as $$ select item, number, names, amount, paid_on, bank_ref, id from app.fx_bank_pay where by_hand and paid_on >= p_since $$;
create or replace function app._bank_record(p_item text, p_amount_cents bigint, p_day date, p_bank_reference text, p_staff uuid) returns text language plpgsql set search_path = app, pg_temp as $$
declare v text; begin
  if p_item = 'broken' then raise exception 'This one is locked.' using errcode = 'P0001'; end if;
  update app.fx_bank_item set owed = owed - p_amount_cents where item = p_item and owed >= p_amount_cents;
  if not found then raise exception 'Not owed.' using errcode = 'P0001'; end if;
  insert into app.fx_bank_pay (item, amount, paid_on, bank_ref, by_hand) values (p_item, p_amount_cents, p_day, p_bank_reference, false) returning id into v; return v;
end $$;
insert into app.staff (id, email, name, role, owner) values ('54000000-0000-4000-8000-000000000001', 'bank-owner@example.com', 'O', 'admin', true), ('54000000-0000-4000-8000-000000000002', 'bank-plain@example.com', 'P', 'nobody54', false);
insert into app.fx_bank_item values ('a', 'KT-1001', array['Zoë O''Brien'], 50000, array[25000]), ('b', 'KT-1002', array['Sam Lee'], 7000, null), ('c', 'KT-1003', array['Sam Lee'], 7000, null), ('d', 'KT-1004', array['Ana Roy'], 9000, null), ('broken', 'KT-1005', array['Bo Kay'], 100, null), ('e', 'KT-1006', array['Eve Ng'], 3000, null);
create function pg_temp.take(p_ref text, p_amount bigint, p_name text, p_memo text, p_bank text, p_more jsonb default '{}') returns text language sql as $$
  select app.bank_receipt_take(jsonb_build_object('ref', p_ref, 'amount_cents', p_amount, 'sender_name', p_name, 'memo', p_memo, 'bank_reference', p_bank, 'sent_at', now(), 'verified', true, 'deposited', true) || p_more) $$;
create function pg_temp.st(p_ref text) returns text language sql as $$ select status || coalesce(':' || item, '') from app.bank_receipt where ref = p_ref $$;
create function pg_temp.why(p_ref text) returns text language sql as $$ select note from app.bank_receipt where ref = p_ref $$;

select test.eq('switched off: nothing is recorded by itself', pg_temp.take('m-off', 25000, 'ZOE OBRIEN', 'KT 1001', 'BANKAA01'), 'new');
select test.eq('and it says why', pg_temp.why('m-off'), 'Recording by itself is off.');
select test.throws('only an owner switches it on', $$ select app.bank_receipt_switch(true, '54000000-0000-4000-8000-000000000002') $$, 'Only an owner%');
select app.bank_receipt_switch(true, '54000000-0000-4000-8000-000000000001');
select test.eq('switched on, what waits is recorded', (app.bank_receipt_tick() ->> 'recorded')::int, 1);
select test.eq('a part of what is owed, by its number', (select owed from app.fx_bank_item where item = 'a'), 25000::bigint);
select test.eq('the same email again', pg_temp.take('m-off', 25000, 'ZOE OBRIEN', 'KT 1001', 'BANKAA01'), 'repeat');
select test.eq('another email about the same transfer', pg_temp.take('m-off2', 25000, 'ZOE OBRIEN', 'KT 1001', 'BANKAA01'), 'repeat');
select test.eq('is not paid twice', (select owed from app.fx_bank_item where item = 'a'), 25000::bigint);

select pg_temp.take('m-forged', 25000, 'Zoe OBrien', 'KT-1001', 'BANKAA02', '{"verified": false}');
select test.eq('not proven: never', pg_temp.st('m-forged'), 'new');
select pg_temp.take('m-undeposited', 25000, 'Zoe OBrien', 'KT-1001', 'BANKAA03', '{"deposited": false}');
select test.eq('not deposited: never', pg_temp.st('m-undeposited'), 'new');
select pg_temp.take('m-noref', 25000, 'Zoe OBrien', 'KT-1001', null);
select test.eq('no bank reference: never', pg_temp.st('m-noref'), 'new');
select pg_temp.take('m-over', 25101, 'Zoe OBrien', 'KT-1001', 'BANKAA04');
select test.eq('more than is owed: a person', pg_temp.why('m-over'), 'It is more than what is owed.');
select pg_temp.take('m-two', 100, 'Zoe OBrien', 'KT-1001 and KT-1002', 'BANKAA05');
select test.eq('two numbers: a person', pg_temp.st('m-two'), 'new');
select pg_temp.take('m-unknown', 9000, 'Ana Roy', 'KT-9999', 'BANKAA06');
select test.eq('an unknown number never falls back to the name', pg_temp.st('m-unknown'), 'new');
select pg_temp.take('m-otherno', 9000, 'Ana Roy', 'invoice 4411', 'BANKAA07');
select test.eq('nor does a number of another kind', pg_temp.st('m-otherno'), 'new');
select pg_temp.take('m-longer', 9000, 'Q Q', 'KT-10045', 'BANKAA08');
select test.eq('KT-10045 is not KT-1004', pg_temp.st('m-longer'), 'new');
select pg_temp.take('m-twin', 7000, 'Lee Sam', null, 'BANKAA09');
select test.eq('two open amounts fit the name: a person', pg_temp.why('m-twin'), 'It fits more than one open amount.');
select pg_temp.take('m-half', 8999, 'Ana Roy', 'rent', 'BANKAA10');
select test.eq('a name with another amount: a person', pg_temp.st('m-half'), 'new');
select pg_temp.take('m-first', 9000, 'Ana', null, 'BANKAA11');
select test.eq('a first name alone: a person', pg_temp.st('m-first'), 'new');
select test.eq('a full name and the exact amount', pg_temp.take('m-name', 9000, 'ROY, ANA', 'thank you', 'BANKAA12'), 'recorded');
select test.eq('goes to that one', pg_temp.st('m-name'), 'recorded:d');
select test.eq('a payment that cannot be recorded stays with a person', pg_temp.take('m-broken', 100, 'Bo Kay', 'KT-1005', 'BANKAA13'), 'new');
select test.eq('with the reason', pg_temp.why('m-broken'), 'It could not be recorded: This one is locked.');

-- recorded by hand before
insert into app.fx_bank_pay (id, item, number, names, amount, paid_on, bank_ref) values ('hand1', 'z', 'KT-1050', array['Ida Fox'], 4000, (now() at time zone 'America/Toronto')::date, null), ('hand2', 'y', 'KT-1051', array['Ivo Fox'], 4100, (now() at time zone 'America/Toronto')::date, 'BANKAA15'),
  ('hand3', 'e', 'KT-1006', array['Eve Ng'], 1500, (now() at time zone 'America/Toronto')::date, null);
select pg_temp.take('m-hand1', 4000, 'Ida Fox', 'KT-1050', 'BANKAA14'), pg_temp.take('m-hand2', 4100, 'Someone Else', null, 'BANKAA15');
select test.eq('recorded by hand already: tied, not recorded again', (select payment_ref || how from app.bank_receipt where ref = 'm-hand1'), 'hand1recorded before');
select test.eq('by its bank reference too', (select payment_ref from app.bank_receipt where ref = 'm-hand2'), 'hand2');
select test.eq('the same amount by hand and still owed: a person', pg_temp.take('m-hand3', 1500, 'Eve Ng', 'KT-1006', 'BANKAA16'), 'new');

-- a forged email first, the real one after it
select pg_temp.take('m-fake', 100, 'X Y', 'KT-1002', 'BANKAA20', '{"verified": false}');
select test.eq('the real email replaces what a false one said', pg_temp.take('m-real', 7000, 'Sam Lee', 'KT-1002', 'BANKAA20'), 'recorded');
select test.eq('with its own amount', (select owed from app.fx_bank_item where item = 'b'), 0::bigint);
select pg_temp.take('m-sent', 7000, 'Sam Lee', 'KT-1003', 'BANKAA21', '{"deposited": false}');
select test.eq('sent first, deposited after: recorded once', pg_temp.take('m-dep', 7000, 'Sam Lee', null, 'BANKAA21'), 'recorded');
insert into app.fx_bank_item values ('f', 'KT-1007', array['Fay Orr'], 50000, array[25000]), ('g', 'KT-1008', array['Gus Orr'], 6000, null);
select pg_temp.take('m-old', 6000, 'Gus Orr', 'KT-1008', 'BANKAA22', jsonb_build_object('sent_at', now() - interval '40 days'));
select test.eq('an old email waits for a person', pg_temp.st('m-old'), 'new');
insert into app.fx_bank_pay (id, item, number, names, amount, paid_on, bank_ref) values ('hand4', 'f', 'KT-1007', array['Fay Orr'], 25000, (now() at time zone 'America/Toronto')::date, 'EMT 123456'), ('hand5', 'h', 'KT-1060', array['Hal Orr'], 7100, (now() at time zone 'America/Toronto')::date - 1, null);
select pg_temp.take('m-hand4', 25000, 'Fay Orr', 'KT-1007', 'BANKAA40'), pg_temp.take('m-hand5', 7100, 'Hal Orr', 'KT-1060', 'BANKAA41');
select test.eq('recorded by hand with another reference: a person', pg_temp.why('m-hand4'), 'A person recorded the same amount by hand. It may be this payment.');
select test.eq('the payment of the day before is not this one for certain', pg_temp.st('m-hand5'), 'new');
select pg_temp.take('m-fake6', 6000, 'X Y', null, 'BANKAA42', '{"verified": false}');
select app.bank_receipt_settle(jsonb_build_object('id', id, 'do', 'ignore', 'note', 'false'), '54000000-0000-4000-8000-000000000001') from app.bank_receipt where ref = 'm-fake6';
select test.eq('a false email that was closed does not hide the real one', pg_temp.take('m-real6', 6000, 'Gus Orr', 'KT-1008', 'BANKAA42'), 'recorded');
select pg_temp.take('m-amt1', 1, 'No One', null, 'BANKAA43'), pg_temp.take('m-amt2', 2, 'No One', null, 'BANKAA43');
select test.eq('one reference with two amounts: both wait', pg_temp.st('m-amt1') || pg_temp.st('m-amt2'), 'newnew');

-- to dos
select test.eq('nobody is asked in the first ten minutes', (app.bank_receipt_tick() ->> 'asked')::int, 0);
update app.bank_receipt set received_at = now() - interval '21 minutes' where status = 'new'; -- the site's AI had its turn
select pg_temp.take('m-forged2', 1, 'A B', null, 'BANKAA30', '{"verified": false}');
update app.bank_receipt set received_at = now() - interval '11 minutes' where ref = 'm-forged2';
select app.bank_receipt_tick();
select test.eq('emails that are not proven share one To do', (select count(*)::int from app.todo where source = 'bank_receipt:unproven' and done_at is null), 1);
select test.eq('each proven one has its own', (select count(*)::int from app.todo where source like 'bank_receipt:%' and done_at is null), 1 + (select count(*)::int from app.bank_receipt where status = 'new' and verified));
select test.eq('nobody is asked twice', (app.bank_receipt_tick() ->> 'asked')::int, 0);

-- a person
select test.throws('a role that records no payments', $$ select app.bank_receipt_settle(jsonb_build_object('id', (select id from app.bank_receipt where ref = 'm-noref'), 'do', 'record', 'item', 'a'), '54000000-0000-4000-8000-000000000002') $$, 'You do not have access.');
select test.throws('cannot read them either', $$ select app.bank_receipt_list('54000000-0000-4000-8000-000000000002') $$, 'You do not have access.');
select test.throws('a person cannot record more than is owed', $$ select app.bank_receipt_settle(jsonb_build_object('id', (select id from app.bank_receipt where ref = 'm-over'), 'do', 'record', 'item', 'a'), '54000000-0000-4000-8000-000000000001') $$, 'It is more than what is owed.%');
select app.bank_receipt_settle(jsonb_build_object('id', (select id from app.bank_receipt where ref = 'm-noref'), 'do', 'record', 'item', 'a'), '54000000-0000-4000-8000-000000000001');
select test.eq('a person records it', pg_temp.st('m-noref'), 'recorded:a');
select test.eq('its To do closes', (select count(*)::int from app.todo where source = 'bank_receipt:' || (select id from app.bank_receipt where ref = 'm-noref') and done_at is null), 0);
select test.throws('once', $$ select app.bank_receipt_settle(jsonb_build_object('id', (select id from app.bank_receipt where ref = 'm-noref'), 'do', 'ignore', 'note', 'again'), '54000000-0000-4000-8000-000000000001') $$, '%settled already.');
select test.throws('closing one needs a reason', $$ select app.bank_receipt_settle(jsonb_build_object('id', (select id from app.bank_receipt where ref = 'm-two'), 'do', 'ignore'), '54000000-0000-4000-8000-000000000001') $$, 'Write why%');
select app.bank_receipt_settle(jsonb_build_object('id', id, 'do', 'ignore', 'note', 'not ours'), '54000000-0000-4000-8000-000000000001') from app.bank_receipt where status = 'new' and not verified;
select test.eq('the shared To do closes with the last one', (select count(*)::int from app.todo where source = 'bank_receipt:unproven' and done_at is null), 0);
select test.eq('the list shows what waits', jsonb_array_length(app.bank_receipt_list('54000000-0000-4000-8000-000000000001') -> 'waiting'), (select count(*)::int from app.bank_receipt where status = 'new'));
select test.eq('every payment has one receipt at most', (select count(*)::int from (select 1 from app.bank_receipt where payment_ref is not null group by payment_ref having count(*) > 1) x), 0);
select test.ok('browsers reach none of it', not (has_function_privilege('anon', 'app.bank_receipt_take(jsonb)', 'execute') or has_function_privilege('authenticated', 'app.bank_receipt_settle(jsonb,uuid)', 'execute') or has_table_privilege('authenticated', 'app.bank_receipt', 'select')));
select test.ok('the server calls the doors', has_function_privilege('service_role', 'app.bank_receipt_take(jsonb)', 'execute') and has_function_privilege('service_role', 'app.bank_receipt_tick()', 'execute'));

-- up to $1 over, words, the site's AI (REQ-136, reference platform REQ-1468)
truncate app.bank_receipt; delete from app.fx_bank_item; delete from app.fx_bank_pay; delete from app.todo where source like 'bank_receipt:%';
create table app.fx_bank_words (item text, at timestamptz, mine boolean, body text);
grant all on app.fx_bank_words to kit_owner;
create or replace function app._bank_words(p_item text, p_from timestamptz, p_to timestamptz) returns table (at timestamptz, mine boolean, body text) language sql stable set search_path = app, pg_temp as $$ select w.at, w.mine, w.body from app.fx_bank_words w where w.item = p_item and w.at between p_from and p_to $$;
insert into app.fx_bank_item values ('n1', 'KT-2001', array['Mia Stone'], 24960, null), ('n2', 'KT-2002', array['Leo Park'], 24999, null), ('n3', 'KT-2003', array['Leo Park'], 25000, null), ('n4', 'KT-2004', array['Ava Reed'], 30000, null), ('n5', 'KT-2005', array['Max Hill'], 40000, null), ('n6', 'KT-2006', array['Ida Moss'], 51000, null), ('n7', 'KT-2007', array['Ida Vale'], 62000, null);
create function pg_temp.pick(p_ref text, p_item text) returns text language sql as $$ select app._bank_pick(id, p_item, 'their message says they sent it') from app.bank_receipt where ref = p_ref $$;

select test.eq('40 cents over, with the full name', pg_temp.take('n-near', 25000, 'Mia Stone', null, 'NEARAA01'), 'recorded');
select test.eq('only what is owed is recorded', (select amount from app.fx_bank_pay where item = 'n1'), 24960::bigint);
select test.eq('and the rest is kept beside it', (select extra_cents from app.bank_receipt where ref = 'n-near'), 40::bigint);
select pg_temp.take('n-exact', 25000, 'Leo Park', null, 'NEARAA02');
select test.eq('an exact amount wins over a near one', pg_temp.st('n-exact'), 'recorded:n3');
select pg_temp.take('n-dollar', 30101, 'Ava Reed', null, 'NEARAA03');
select test.eq('more than $1 over is never recorded', pg_temp.st('n-dollar'), 'new');
select test.throws('not by the AI either', $$ select pg_temp.pick('n-dollar', 'n4') $$, 'It is more than what is owed.');
insert into app.fx_bank_pay (id, item, number, names, amount, paid_on, bank_ref) values ('typed1', 'n5', 'KT-2005', array['Max Hill'], 39000, (now() at time zone 'America/Toronto')::date - 1, null);
select pg_temp.take('n-typed', 40000, 'Max Hill', 'KT-2005', 'NEARAA04');
select test.ok('a payment of that customer typed by hand around that day stops it', pg_temp.why('n-typed') like '$390.00 on KT-2005 was written down by hand%');
select test.throws('for the AI too', $$ select pg_temp.pick('n-typed', 'n5') $$, '$390.00 on KT-2005 was written down by hand%');
select pg_temp.take('n-wrong', 30000, 'Ava Reed', 'KT-2006', 'NEARAA05');
select test.eq('the number of one order and the name of another it fits', pg_temp.why('n-wrong'), 'The sender is the customer of KT-2004, which this amount fits too.');

select pg_temp.take('n-first', 51000, 'Ida Bank', null, 'NEARAA06');
select test.throws('a shared first name and the amount are not enough', $$ select pg_temp.pick('n-first', 'n6') $$, 'It needs a shared name and the customer''s own words%');
insert into app.fx_bank_words values ('n6', now() - interval '1 hour', true, 'Please send $510 by e-Transfer');
select test.throws('our own words are no proof', $$ select pg_temp.pick('n-first', 'n6') $$, 'It needs a shared name and the customer''s own words%');
insert into app.fx_bank_words values ('n6', now() - interval '1 hour', false, 'I sent 5100 steps. I am at 510 King St');
select test.eq('another number is not the amount', (select quoted from app.bank_receipt r, app._bank_candidates(r) k where r.ref = 'n-first' and k.item = 'n6'), false);
update app.bank_receipt set received_at = now() - interval '5 minutes' where ref = 'n-first';
insert into app.fx_bank_words values ('n6', now() - interval '30 minutes', false, 'Just sent the 510. It is from my mom''s account');
select test.eq('minute 5: the AI is asked, with the orders it may choose from', (select x -> 'orders' -> 0 ->> 'order' from jsonb_array_elements(app.bank_receipt_ai_due()) x), 'KT-2006');
select test.eq('and no To do yet', (select count(*)::int from app.todo where source like 'bank_receipt:%'), 0);
select test.ok('the AI names it, the checks pass', app.bank_receipt_ai_said(jsonb_build_object('id', (select id from app.bank_receipt where ref = 'n-first'), 'order', 'KT-2006', 'why', 'They wrote that they sent 510')));
select test.eq('recorded once', (select status || ' ' || how from app.bank_receipt where ref = 'n-first') || (select count(*) from app.fx_bank_pay where item = 'n6'), 'recorded by the site''s AI1');
select test.ok('it is not asked twice', not app.bank_receipt_ai_said(jsonb_build_object('id', (select id from app.bank_receipt where ref = 'n-first'), 'order', 'KT-2006', 'why', 'They wrote that they sent 510')));

select pg_temp.take('n-guess', 62000, 'Business Inc', null, 'NEARAA07');
update app.bank_receipt set received_at = now() - interval '5 minutes' where ref = 'n-guess';
select test.ok('the amount alone: refused', not app.bank_receipt_ai_said(jsonb_build_object('id', (select id from app.bank_receipt where ref = 'n-guess'), 'order', 'KT-2007', 'why', 'The amount is the same')));
update app.bank_receipt set received_at = now() - interval '12 minutes' where ref = 'n-guess';
select app.bank_receipt_tick();
select test.ok('then a person, with what was found', (select title from app.todo where source = 'bank_receipt:' || (select id from app.bank_receipt where ref = 'n-guess')) like '%KT-2007 looked right to the site''s AI, and was not recorded: It needs a shared name%');
select test.eq('an unproven one is never shown to the AI', (select count(*)::int from (select pg_temp.take('n-fake', 62000, 'Ida Vale', 'KT-2007', 'NEARAA08', '{"verified": false}')) x, jsonb_array_elements(app.bank_receipt_ai_due()) y where y ->> 'code' like '%proven%'), 0);
select test.throws('nor recorded by it', $$ select pg_temp.pick('n-fake', 'n7') $$, 'It is not proven that this email is from Interac.');

insert into app.fx_bank_item values ('n8', 'KT-2008', array['Mia Stone'], 9900, null), ('n9', 'KT-2009', array['Zed Quill'], 9900, null);
insert into app.bank_receipt (ref, amount_cents, sender_name, sent_at, verified, deposited, status, item, payment_ref, how, payer_of, settled_at) values ('n-old', 500, 'Stone Trading Ltd', now() - interval '60 days', true, true, 'recorded', 'x', 'old1', 'by a person', app._bank_name('Mia Stone'), now());
select pg_temp.take('n-payer', 9900, 'Stone Trading Ltd', null, 'NEARAA09');
select test.eq('who paid for one customer before is known, for the exact amount', pg_temp.st('n-payer'), 'recorded:n8');
insert into app.fx_bank_item values ('n10', 'KT-2010', array['Mia Stone'], 8800, null);
insert into app.bank_receipt (ref, amount_cents, sender_name, sent_at, verified, deposited, status, item, payment_ref, how, payer_of, settled_at) values ('n-old2', 500, 'Stone Trading Ltd', now() - interval '50 days', true, true, 'recorded', 'x', 'old2', 'by a person', app._bank_name('Zed Quill'), now());
select pg_temp.take('n-payer2', 8800, 'Stone Trading Ltd', null, 'NEARAA10');
select test.eq('who paid for two customers is not', pg_temp.st('n-payer2'), 'new');

-- found by the money review
insert into app.fx_bank_words values ('n7', now() - interval '10 minutes', false, 'What time do you open tomorrow?');
update app.bank_receipt set asked_at = null where ref = 'n-guess';
select test.throws('the amount and any message of the customer are not enough', $$ select pg_temp.pick('n-guess', 'n7') $$, 'It needs a shared name%');
insert into app.fx_bank_item values ('m1', 'KT-3001', array['Gia Holt'], 50000, array[25000]), ('m2', null, array['Rex Cole'], 71000, null);
select app.bank_receipt_switch(false, '54000000-0000-4000-8000-000000000001');
select pg_temp.take('m-late', 25000, 'Gia Holt', 'KT-3001', 'REVWAA01', jsonb_build_object('sent_at', now() - interval '20 days'));
insert into app.fx_bank_pay (id, item, number, names, amount, paid_on, bank_ref) values ('late1', 'm1', 'KT-3001', array['Gia Holt'], 25000, (now() at time zone 'America/Toronto')::date, null);
select app.bank_receipt_switch(true, '54000000-0000-4000-8000-000000000001');
select app.bank_receipt_tick();
select test.eq('typed by hand weeks later: not recorded a second time', pg_temp.st('m-late'), 'new');
delete from app.fx_bank_pay where id = 'late1';
select app.bank_receipt_tick();
select test.eq('money sent over five days ago goes to a person', pg_temp.st('m-late'), 'new');
select pg_temp.take('m-asked', 9100, 'Una Ross', null, 'REVWAA02');
update app.bank_receipt set asked_at = now() where ref = 'm-asked';
insert into app.fx_bank_item values ('m3', 'KT-3003', array['Una Ross'], 9100, null);
select app.bank_receipt_tick();
select test.eq('an order made after a person was asked does not take it', pg_temp.st('m-asked'), 'new');
insert into app.fx_bank_pay (id, item, number, names, amount, paid_on, bank_ref) values ('acct', null, null, array['Gia Holt'], 24000, (now() at time zone 'America/Toronto')::date, null);
select pg_temp.take('m-acct', 25000, 'Gia Holt', 'KT-3001', 'REVWAA03');
select test.ok('typed by hand with no number: a person', pg_temp.why('m-acct') like '$240.00 was written down by hand%');
select pg_temp.take('m-nonum', 71000, 'Business Inc', 'KT-9999', 'REVWAA04');
select test.throws('an order with no number is checked like any other', $$ select pg_temp.pick('m-nonum', 'm2') $$, 'The message names another number.');
insert into app.fx_bank_item values ('m4', 'KT-3004', array['Pia Lund'], 8300, null);
select pg_temp.take('m-sent1', 8300, 'Pia Lund', 'KT-3004', 'REVWAA05', '{"deposited": false}');
select app.bank_receipt_settle(jsonb_build_object('id', id, 'do', 'ignore', 'note', 'not accepted'), '54000000-0000-4000-8000-000000000001') from app.bank_receipt where ref = 'm-sent1';
select test.eq('closed before it was accepted, accepted after: it counts', pg_temp.take('m-dep1', 8300, 'Pia Lund', 'KT-3004', 'REVWAA05'), 'recorded');
select pg_temp.take('m-two1', 11, 'No One', null, 'REVWAA06'), pg_temp.take('m-two2', 12, 'No One', null, 'REVWAA06');
select test.ok('a reference that is on another receipt is said', pg_temp.why('m-two2') like '%Its bank reference is on another receipt. Look there first.');
update app.bank_receipt set received_at = now() - interval '2 days', asked_at = now() - interval '25 hours' where ref = 'm-asked';
update app.todo set done_at = now() where source = 'bank_receipt:' || (select id from app.bank_receipt where ref = 'm-asked') and done_at is null;
select app.bank_receipt_tick();
select test.eq('a To do closed without settling it comes back the next day', (select count(*)::int from app.todo where done_at is null and source = 'bank_receipt:' || (select id from app.bank_receipt where ref = 'm-asked')), 1);
drop table app.fx_bank_words cascade;
