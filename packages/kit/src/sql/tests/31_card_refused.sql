-- kit card-refused: a payment the processor refused to open is one urgent alert and one To do each 30 minutes, closed when it is paid.
select test.suite('kit card refused');
insert into app.staff (id, email, name, role, owner, active) values
  ('00000000-0000-4000-8000-0000000c0001', 'cr-owner@example.test', 'Owner', 'admin', true, true), ('00000000-0000-4000-8000-0000000c0002', 'cr-fin@example.test', 'Fin', 'finance', false, true),
  ('00000000-0000-4000-8000-0000000c0003', 'cr-sales@example.test', 'Sales', 'sales', false, true), ('00000000-0000-4000-8000-0000000c0004', 'cr-gone@example.test', 'Gone', 'admin', false, false);
create temp table t0 as select '2026-03-02T10:00:00Z'::timestamptz as at;
grant select on t0 to service_role;
set role service_role;
create temp table cr as select app.card_payment_refused('{"key": "J-7", "reference": "J-7", "what": "Job J-7", "reason": "400 resource_not_found: no such customer", "url": "/staff/jobs/7"}', (select at from t0)) as v;
select test.eq('the first refusal alerts', (select v ->> 'alerted' from cr), 'true');
select test.eq('the email words carry the reference', (select v ->> 'title' from cr), 'J-7: the customer cannot pay by card');
select test.ok('the email goes to active Admins only', (select v -> 'to' ? 'cr-owner@example.test' and not v -> 'to' ? 'cr-fin@example.test' and not v -> 'to' ? 'cr-gone@example.test' from cr));
select test.eq('a second try inside 30 minutes is quiet', app.card_payment_refused('{"key": "J-7", "reference": "J-7", "reason": "again"}', (select at + interval '29 minutes' from t0)) ->> 'alerted', 'false');
select test.eq('another reference is not held back', app.card_payment_refused('{"key": "J-8", "reference": "J-8", "reason": "x", "url": "https://evil.example.test"}', (select at from t0)) ->> 'url', '/staff');
reset role;
select test.eq('an urgent alert to the owner and Finance, none to Sales or a person who left',
  (select string_agg(s.name, ',' order by s.name) from app.alert a join app.staff s on s.id = a.staff_id where a.code = 'card_payment_refused' and a.title like 'J-7:%' and a.tier = 'urgent' and s.email like 'cr-%'), 'Fin,Owner');
select test.ok('the alert says why', (select bool_and(body like '%resource_not_found%') from app.alert where code = 'card_payment_refused' and title like 'J-7:%'));
select test.eq('one urgent To do', (select count(*)::int || ':' || min(priority) from app.todo where source = 'card_refused:J-7' and done_at is null), '1:1');
set role service_role;
select test.eq('after 30 minutes it alerts again', app.card_payment_refused('{"key": "J-7", "reference": "J-7", "reason": "still"}', (select at + interval '31 minutes' from t0)) ->> 'alerted', 'true');
reset role;
select test.eq('the open To do is not doubled', (select count(*)::int from app.todo where source = 'card_refused:J-7' and done_at is null), 1);
insert into app.payment (reference, kind, status, amount_cents) values ('J-7', 'charge', 'pending', 5000);
select test.eq('a payment that is only asked closes nothing', (select count(*)::int from app.todo where source = 'card_refused:J-7' and done_at is null), 1);
insert into app.payment (reference, kind, status, amount_cents) values ('J-7', 'setup', 'succeeded', 0), ('J-7', 'charge', 'authorized', 4000);
insert into app.payment (reference, kind, status, amount_cents, off_session) values ('J-7', 'hold', 'authorized', 9000, true);
update app.payment set status = 'succeeded', captured_cents = 9000 where reference = 'J-7' and kind = 'hold';
select test.eq('a saved card, a charge not taken yet and a hold on the saved card close nothing', (select count(*)::int from app.todo where source = 'card_refused:J-7' and done_at is null), 1);
update app.payment set status = 'succeeded', captured_cents = 5000 where reference = 'J-7' and amount_cents = 5000;
select test.eq('the paid payment closes the To do', (select count(*)::int from app.todo where source = 'card_refused:J-7' and done_at is null), 0);
select app.card_payment_refused('{"key": "J-7", "reference": "J-7", "reason": "the balance"}');
update app.payment set status = 'succeeded' where reference = 'J-7' and amount_cents = 5000;
select test.eq('an earlier payment recorded again does not close a later refusal', (select count(*)::int from app.todo where source = 'card_refused:J-7' and done_at is null), 1);
insert into app.payment (reference, kind, status, amount_cents) values ('J-7', 'hold', 'authorized', 100);
select test.eq('a hold the customer placed closes it', (select count(*)::int from app.todo where source = 'card_refused:J-7' and done_at is null), 0);
select test.eq('another reference stays open', (select count(*)::int from app.todo where source = 'card_refused:J-8' and done_at is null), 1);
select test.eq('the email is not held for the daily one', (select mode from app.admin_email_rule where template = 'card_payment_refused'), 'now');
set role anon;
select test.throws('a visitor cannot raise the alert', $$select app.card_payment_refused('{"key": "x"}')$$, 'permission denied');
reset role;
delete from app.payment where reference = 'J-7';
delete from app.alert where code = 'card_payment_refused';
delete from app.todo where source like 'card_refused:%';
delete from app.staff where email like 'cr-%';
