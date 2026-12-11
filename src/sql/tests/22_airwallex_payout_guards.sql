-- kit airwallex-payout-guards.sql.tmpl: one payout never has two ways out at once.
select test.suite('kit airwallex payout guards');
insert into app.payout (id, party_id, reference, amount_cents, eligible_at) values
  ('00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000f9', 'GRD-1', 900, now() - interval '1 hour'),
  ('00000000-0000-4000-8000-0000000000f2', '00000000-0000-4000-8000-0000000000f9', 'GRD-2', 800, now() - interval '1 hour');
select app.payout_bank_submit('00000000-0000-4000-8000-0000000000f9', '{"account_holder":"Kim Doe","institution_no":"002","transit_no":"11111","account_no":"enc:1111111","account_last4":"1111"}');
select app.payout_bank_verify('00000000-0000-4000-8000-0000000000e1', (select id from app.payout_bank where party_id = '00000000-0000-4000-8000-0000000000f9' and is_current));
-- a hand To do came first (switch off when the job ran), then the payout was approved
insert into app.todo (title, source) values ('Pay out GRD-1 by hand', 'payout:00000000-0000-4000-8000-0000000000f1');
select app.payout_approve('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000000f1');
select test.ok('approving retires the hand To do without recording a hand payment', exists (select 1 from app.todo where source = 'payout_airwallex:00000000-0000-4000-8000-0000000000f1' and done_at is not null)
  and (select status = 'pending' from app.payout where id = '00000000-0000-4000-8000-0000000000f1'));
insert into app.todo (title, source) values ('Pay out GRD-1 by hand again', 'payout:00000000-0000-4000-8000-0000000000f1');
select test.eq('an open hand To do stops the claim', app.payout_awx_claim('00000000-0000-4000-8000-0000000000f1') ->> 'reason', 'A hand payment To do is open for it');
delete from app.todo where source = 'payout:00000000-0000-4000-8000-0000000000f1';
-- a new bank account takes the approval off
select app.payout_approve('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000000f2');
select app.payout_bank_submit('00000000-0000-4000-8000-0000000000f9', '{"account_holder":"Kim Doe","institution_no":"002","transit_no":"22222","account_no":"enc:2222222","account_last4":"2222"}');
select test.ok('a new bank account clears approvals on the old one', (select bool_and(approved_at is null and bank_id is null) from app.payout where party_id = '00000000-0000-4000-8000-0000000000f9'));
-- no key
update app.payout_switch set on_ = true where one;
set role service_role; select app.payout_awx_no_key(); reset role;
select test.ok('no key: the switch goes off, logged', not (select on_ from app.payout_switch) and exists (select 1 from app.audit_log where action = 'payout.switch' and detail ->> 'why' = 'no key'));
update app.payout_switch set on_ = true where one;
