-- kit: the six misses (REQ-143) that live in the database: they wrote again, an automatic text is no answer, the money of their own order,
-- the people who wait near the spend limit, and one refund asked once. (Our own outgoing call: src/comms/quo.test.ts.)
select test.suite('kit six misses');
delete from app.agent_item; delete from app.todo where source like 'agent_handback:%'; delete from app.agent_role; delete from app.agent_person_only;
create table app.an_chat (id text primary key, waits_from bigint, said text[] not null, sent text[] not null default '{}');
create table app.an_order (id text primary key, total_cents int not null, paid_cents int not null);
grant all on app.an_chat, app.an_order to kit_owner;
create or replace function app._agent_own(p_staff uuid, p_name text, p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  case p_name
    when 'read' then return (select jsonb_build_object('id', c.id, 'messages', (select jsonb_agg(jsonb_build_object('sender', 'visitor', 'body', x)) from unnest(c.said) x) || coalesce((select jsonb_agg(jsonb_build_object('sender', 'staff', 'body', x)) from unnest(c.sent) x), '[]')) from app.an_chat c where c.id = p ->> 'id');
    when 'facts' then return jsonb_build_object('text', 'A visit costs $90. The deposit is $200 and the balance is due when the job is done.');
    when 'order' then return (select jsonb_build_object('id', o.id, 'total_cents', o.total_cents, 'paid_cents', o.paid_cents, 'balance_cents', o.total_cents - o.paid_cents) from app.an_order o where o.id = p ->> 'id');
    when 'prices' then return jsonb_build_object('id', p ->> 'id', 'price_cents', 40000);
    when 'write' then update app.an_chat set waits_from = null, sent = sent || (p ->> 'text') where id = p ->> 'id'; return jsonb_build_object('ok', true);
    else raise exception 'That action is not available.' using errcode = '42883';
  end case;
end $$;
create or replace function app._agent_work(p_role text) returns table (source text, ref text, kind text, title text, detail text, priority integer) language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select 'inbox', 'chat:' || c.id || '@' || c.waits_from, 'chat', 'Chat ' || c.id || ' waits', 'Open it with read, id ' || c.id, 4 from app.an_chat c where p_role = 'sales' and c.waits_from is not null $$;
create or replace function app._agent_trained(p_role text) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select true $$;
select app._agent_seed(jsonb_build_object('business', 'Kit', 'rules', 'Be kind.', 'roles', jsonb_build_array(jsonb_build_object('role', 'sales', 'label', 'Sales', 'brief', repeat('Answer the lead. ', 5), 'tools', '[
  {"tool": "read", "call": "own_read", "name": "read", "about": "Reads the chat", "params": {"id": {}}, "required": ["id"], "tag": "chat"},
  {"tool": "facts", "call": "own_read", "name": "facts", "about": "Our facts", "tag": "facts"},
  {"tool": "order", "call": "own_read", "name": "order", "about": "Their order", "params": {"id": {}}, "required": ["id"], "tag": "order"},
  {"tool": "prices", "call": "own_read", "name": "prices", "about": "The price list", "params": {"id": {}}, "required": ["id"], "tag": "prices"},
  {"tool": "chat_reply", "call": "own_do", "name": "write", "about": "Answers the chat", "params": {"id": {}, "text": {}}, "required": ["id", "text"], "needs": ["chat"], "body_key": "text", "target_key": "id"}]'::jsonb))));
select app._agent_setup_make(jsonb_build_object('sales', repeat('d', 64)));
select app._agent_switch('sales', true);
create function pg_temp.op(p_op text, p jsonb default '{}') returns jsonb language sql as $$ select app.agent_op(repeat('d', 64), p_op, p) $$;
create function pg_temp.sweep() returns text language plpgsql as $$ begin update app.agent_setting set swept_at = null; return pg_temp.op('sweep') ->> 'queued'; end $$;
create function pg_temp.at(p_chat text) returns text language sql as $$
  update app.agent_item set status = 'running', claimed_at = now(), attempts = 1 where split_part(source_ref, '@', 1) = 'chat:' || p_chat and status = 'queued' returning id::text $$;
create function pg_temp.do_(p_id text, t text, p jsonb default '{}', c boolean default false) returns jsonb language sql volatile as $$ select pg_temp.op('call', jsonb_build_object('id', p_id, 'tool', t, 'args', p, 'confirm', c)) $$;
create function pg_temp.say(p_id text, p_chat text, p_text text) returns jsonb language plpgsql as $$ begin
  perform pg_temp.do_(p_id, 'chat_reply', jsonb_build_object('id', p_chat, 'text', p_text)); return pg_temp.do_(p_id, 'chat_reply', jsonb_build_object('id', p_chat, 'text', p_text), true); end $$;

-- 1. they write again while the agent works
insert into app.an_chat values ('w1', 100, '{Do you work on Sunday?}'), ('w2', 200, '{Thanks!}');
select pg_temp.sweep();
create temp table it as select 'w1' as n, pg_temp.at('w1') as id union all select 'w2', pg_temp.at('w2');
select pg_temp.do_(id, 'read', jsonb_build_object('id', n)) from it;
update app.an_chat set said = said || 'And do you bring ladders?'::text where id = 'w1';
select test.ok('an answer that misses their last message is refused', pg_temp.say(id, 'w1', 'Yes, we work on Sunday.') ->> 'message' like 'They wrote again%') from it where n = 'w1';
select test.eq('nothing went out', (select cardinality(sent) from app.an_chat where id = 'w1'), 0);
select pg_temp.do_(id, 'read', '{"id": "w1"}') from it where n = 'w1';
select test.eq('read again, the whole answer goes', pg_temp.say(id, 'w1', 'Yes, we work on Sunday and bring our own ladders.') #>> '{result,ok}', 'true') from it where n = 'w1';
select test.eq('and it is done', pg_temp.op('finish', jsonb_build_object('id', id, 'result', 'done', 'summary', 'x', 'customer', 'answered')) ->> 'status', 'done') from it where n = 'w1';
update app.an_chat set waits_from = 101, said = said || 'Great, and parking?'::text where id = 'w1';
select test.eq('who writes right after our answer is queued again', pg_temp.sweep(), '1');
-- "they only said thanks", then more
update app.an_chat set said = said || 'What does a visit cost?'::text where id = 'w2';
select test.eq('more words before it closed: back to the queue', pg_temp.op('finish', jsonb_build_object('id', id, 'result', 'done', 'summary', 'x', 'customer', 'no_answer_needed')) ->> 'status', 'queued') from it where n = 'w2';
select pg_temp.at('w2');
select test.eq('closed again without looking: it is not opened for the same words', pg_temp.op('finish', jsonb_build_object('id', id, 'result', 'done', 'summary', 'x', 'customer', 'no_answer_needed')) ->> 'status', 'done') from it where n = 'w2';
update app.an_chat set said = said || 'Are you there?'::text where id = 'w2';
select pg_temp.sweep();
select pg_temp.at('w2');
select test.ok('what was read before counts no more', pg_temp.do_(id, 'chat_reply', '{"id": "w2", "text": "Yes, tell me your day."}') ->> 'message' like 'Check our records first%' or pg_temp.do_(id, 'chat_reply', '{"id": "w2", "text": "Yes, tell me your day."}') ->> 'message' like '%have not opened%') from it where n = 'w2';
select pg_temp.do_(id, 'read', '{"id": "w2"}') from it where n = 'w2';
select test.eq('nothing new: closed', pg_temp.op('finish', jsonb_build_object('id', id, 'result', 'done', 'summary', 'x', 'customer', 'no_answer_needed')) ->> 'status', 'done') from it where n = 'w2';
select pg_temp.sweep();
select test.eq('it stays closed', (select status from app.agent_item where id::text = (select id from it where n = 'w2')), 'done');
update app.an_chat set said = said || 'Hello?'::text where id = 'w2';
select pg_temp.sweep();
select test.eq('more words later, on the same wait: open again', (select status from app.agent_item where id::text = (select id from it where n = 'w2')), 'queued');

-- 2. an automatic text, or "a person will reply", is no answer
insert into app.an_chat values ('p1', 300, '{Can you come at 6?}'); select pg_temp.sweep();
create temp table p1 as select pg_temp.at('p1') as id;
select pg_temp.do_(id, 'read', '{"id": "p1"}') from p1;
select pg_temp.say(id, 'p1', 'Thank you. I passed this on and a person will reply to you.') from p1;
select test.eq('"a person will reply" leaves it with a person', pg_temp.op('finish', jsonb_build_object('id', id, 'result', 'done', 'summary', 'x', 'customer', 'answered')) ->> 'status', 'handed_back') from p1;
select test.eq('with a To do that stays', (select count(*) from app.todo where source = 'agent_handback:sales:chat:p1' and done_at is null), 1::bigint);

-- 3. the money of their own order
insert into app.an_order values ('o1', 45000, 10000), ('o2', 30000, 30000), ('o3', 45000, 0);
insert into app.an_chat values ('m1', 400, '{What do I still owe?}'), ('m2', 500, '{Am I all paid up?}'), ('m3', 600, '{How much is it?}'); select pg_temp.sweep();
create temp table mo as select n, pg_temp.at(n) as id from unnest(array['m1', 'm2', 'm3']) n;
create function pg_temp.why(p_n text, p_text text) returns text language sql as $$ select app._agent_text_error(id::uuid, p_text) from mo where n = p_n $$;
select pg_temp.do_(id, 'read', jsonb_build_object('id', n)), pg_temp.do_(id, 'facts'), pg_temp.do_(id, 'prices', '{"id": "a"}') from mo;
select test.ok('no word about what is paid without their order: ' || x, pg_temp.why('m1', x) like 'Open their order%') from unnest(array['You have paid in full.', 'Nothing is left to pay.', 'We received your deposit.', 'You still owe the rest.', 'We have not received your payment yet.']) x;
select test.ok('a rule of ours needs none: ' || x, pg_temp.why('m3', x) is null) from unnest(array['A visit costs $90.', 'The deposit is $200.', 'The balance is due when the job is done.', 'Once you have paid, we book the day.', 'The balance is paid in cash.', 'It is all settled, see you Sunday.', 'We do not ask to be paid up front.', 'Cleaners are not paid by you, we pay them.', 'You do not need to have paid to ask for a quote.', 'The price is $400.']) x;
select pg_temp.do_(id, 'order', jsonb_build_object('id', case n when 'm1' then 'o1' else 'o2' end)) from mo where n <> 'm3';
select test.ok('refused, their order says otherwise: ' || x, pg_temp.why('m1', x) is not null) from unnest(array['Your total is $400.', 'Your deposit is $200.', 'Your booking is $90.', 'The amount due is $90.', 'Total: $90.', 'Your next payment is $90.', 'The other amount due is $90.', 'Your total is approx. $90.', 'You are paid in full.', 'Nothing is left to pay.', 'You owe $450.50.']) x;
select test.ok('fine: ' || x, pg_temp.why('m1', x) is null) from unnest(array['Your total is $450.', 'You paid $100 and $350 is left to pay.', 'You still owe $350.', 'Your order is not fully paid yet.', 'You have not paid in full.', 'The deposit is $200 for a new booking.', 'The price of a second visit is $90.', 'We received your payment of $100.', 'A second visit costs $90.']) x;
select test.ok('a paid order owes nothing', pg_temp.why('m2', 'Your balance is still outstanding.') like 'Their record shows nothing left%');
select test.ok('and says so', pg_temp.why('m2', 'Your order of $300 is fully paid.') is null);
select pg_temp.do_(id, 'order', '{"id": "o3"}') from mo where n = 'm3';
select test.ok('nothing came in yet: ' || x, (select app._agent_money_error(id::uuid, x) from mo where n = 'm3') like 'Their record shows no payment%') from unnest(array['We received your payment.', 'We got your deposit.', 'You have paid $300.']) x;
update app.agent_call c set owes = '{}', paid = array[1, 0]::numeric[] from mo where c.item_id = mo.id::uuid and mo.n = 'm3' and c.owes is not null;
select test.ok('the deposit is in, the rest is not: ' || x, (select app._agent_money_error(id::uuid, x) from mo where n = 'm3') like 'Their record shows money still to pay%') from unnest(array['You are paid in full.', 'Nothing is left to pay.', 'Your balance is paid.']) x;
select test.ok('the deposit is in, the rest is not, true: ' || x, (select app._agent_money_error(id::uuid, x) from mo where n = 'm3') is null) from unnest(array['Your deposit is paid.', 'We got your deposit.', 'You still owe the rest.']) x;
select test.eq('a record with a total and what was paid owes the rest', app._agent_owes('{"total_cents": 30000, "paid_cents": 0}', 'owes'), array[300]::numeric[]);
select test.eq('a plain "no" is not paid', app._agent_owes('{"paid": false}', 'paid'), array[0]::numeric[]);
select test.ok('a price list is nobody''s order', app._agent_owes('{"price_cents": 9000, "total_cents": 9000}', 'owes') is null);
select test.eq('messages by another name of the side', split_part(app._agent_theirs('{"messages": [{"sender_type": "guest", "author": "Ana", "body": "Hi"}, {"sender_type": "staff", "body": "Hello"}]}'), ':', 1), '1');
select test.ok('the website''s AI never says it', app.site_words_error('Your deposit has been paid in full.') is not null and app.site_words_error('You pay a deposit when you book.') is null);

-- 4. near the spend limit
delete from app.agent_item;
insert into app.agent_item (role, source, source_ref, title, priority, status) values ('sales', 'routine', 'r1', 'Daily check', 1, 'queued'), ('sales', 'todo', 't1', 'To do', 1, 'queued'), ('sales', 'inbox', 'chat:z1@1', 'They wait', 4, 'queued'), ('sales', 'inbox', 'chat:z2@1', 'They wait too', 5, 'queued');
select test.eq('only who waits is taken, whatever its priority', pg_temp.op('next', '{"waiting": true}') #>> '{item,title}', 'They wait');
select test.eq('and the next one', pg_temp.op('next', '{"waiting": true}') #>> '{item,title}', 'They wait too');
select test.ok('then nothing else', pg_temp.op('next', '{"waiting": true}') -> 'item' = 'null'::jsonb);
select test.eq('the rest runs when there is room', pg_temp.op('next', '{"max_priority": 2}') #>> '{item,source}', 'routine');
drop table app.an_chat, app.an_order;

-- 5. one refund, asked once (both kinds of table the businesses have)
create table app.refund_ask (id uuid primary key default gen_random_uuid(), booking_id uuid, payment_id uuid, amount_cents int not null, asked_by uuid, status text not null default 'waiting' check (status in ('waiting', 'approved', 'declined', 'done', 'failed')), decided_at timestamptz, created_at timestamptz not null default now());
\ir ../refund-once.sql.tmpl
create function pg_temp.ask(p_pay int, p_cents int, p_status text default 'waiting', p_by uuid default gen_random_uuid()) returns text language plpgsql as $$
begin insert into app.refund_ask (payment_id, amount_cents, asked_by, status) values (('00000000-0000-0000-0000-00000000000' || p_pay)::uuid, p_cents, p_by, p_status); return 'ok'; exception when others then return sqlerrm; end $$;
select test.eq('the first ask', pg_temp.ask(1, 5000), 'ok');
select test.ok('the same one again waits already', pg_temp.ask(1, 5000) like '%already asked for%');
select test.eq('another amount', pg_temp.ask(1, 2000), 'ok');
select test.eq('another payment', pg_temp.ask(2, 5000), 'ok');
select test.eq('what rules give back is left alone', pg_temp.ask(1, 5000, 'waiting', null), 'ok');
update app.refund_ask set status = 'approved', decided_at = now() - interval '2 hours' where amount_cents = 5000;
select test.ok('approved and on its way', pg_temp.ask(1, 5000) like '%on its way%');
update app.refund_ask set status = 'done', decided_at = now() where amount_cents = 5000;
select test.ok('sent a moment ago', pg_temp.ask(1, 5000) like '%a moment ago%');
update app.refund_ask set decided_at = now() - interval '11 minutes' where amount_cents = 5000;
select test.eq('ten minutes later it is a new one', pg_temp.ask(1, 5000), 'ok');
update app.refund_ask set status = 'declined' where amount_cents = 5000;
select test.eq('after a no it may be asked again', pg_temp.ask(1, 5000), 'ok');
alter table app.refund_ask add column price_credit boolean not null default false;
insert into app.refund_ask (payment_id, amount_cents, asked_by, price_credit) values ('00000000-0000-0000-0000-000000000003', 7000, gen_random_uuid(), true);
select test.eq('what a lower price gives back does not stop a refund a person asks for', pg_temp.ask(3, 7000), 'ok');
insert into app.refund_ask (payment_id, amount_cents, asked_by, price_credit) values ('00000000-0000-0000-0000-000000000003', 7000, gen_random_uuid(), true);
select test.eq('and is not stopped by one', (select count(*) from app.refund_ask where amount_cents = 7000), 3::bigint);
drop table app.refund_ask; drop function app._refund_once();
