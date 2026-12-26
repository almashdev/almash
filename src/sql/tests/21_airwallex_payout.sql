-- kit/payments payouts through Airwallex (airwallex-payout.sql.tmpl): approval, one claim, the request id, failure paths.
select test.suite('kit airwallex payout');
insert into app.staff (id, email, name, role, owner) values
  ('00000000-0000-4000-8000-0000000000e1', 'awx-admin@example.test', 'Awx Admin', 'admin', false),
  ('00000000-0000-4000-8000-0000000000e2', 'awx-ops@example.test', 'Awx Ops', 'ops', false);
insert into app.payout (id, party_id, reference, amount_cents, eligible_at) values
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000d1', 'AWX-1', 5000, now() - interval '1 hour'),
  ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-0000000000d2', 'AWX-2', 700, now() - interval '1 hour');
select app.payout_bank_submit('00000000-0000-4000-8000-0000000000d1', '{"account_holder":"Pat Lee","institution_no":"004","transit_no":"12345","account_no":"enc:1234567","account_last4":"4567"}');
set role service_role;
select test.eq('no verified bank: the payout is a manual To do, never an approval', app.payouts_manual_todos(50), 2);
reset role;
select test.eq('the manual To do names the e-Transfer', (select count(*)::int from app.todo where source = 'payout:00000000-0000-4000-8000-0000000000c1'), 1);
select test.throws('an Admin cannot approve before the bank is verified', $$select app.payout_approve('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000000c1')$$, 'no verified');
select test.throws('a non-admin cannot verify a bank account', format($$select app.payout_bank_verify('00000000-0000-4000-8000-0000000000e2', %L)$$, (select id from app.payout_bank)), 'administrators');
select app.payout_bank_verify('00000000-0000-4000-8000-0000000000e1', (select id from app.payout_bank));
select test.throws('a non-admin cannot approve', $$select app.payout_approve('00000000-0000-4000-8000-0000000000e2', '00000000-0000-4000-8000-0000000000c1')$$, 'administrators');
select test.eq('an unapproved payout is never due', (app.payout_awx_due() -> 'send'), '[]'::jsonb);
select test.eq('and never claimed', (app.payout_awx_claim('00000000-0000-4000-8000-0000000000c1') ->> 'reason'), 'Not approved');
select app.payout_approve('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000000c1');
select test.eq('an approved payout is due', (app.payout_awx_due() -> 'send'), '["00000000-0000-4000-8000-0000000000c1"]'::jsonb);
update app.payout_bank set is_current = false;
select test.eq('a bank account changed after approval stops it', (app.payout_awx_claim('00000000-0000-4000-8000-0000000000c1') ->> 'ok')::boolean, false);
update app.payout_bank set is_current = true;
select test.eq('the claim gives the facts and the request id', (app.payout_awx_claim('00000000-0000-4000-8000-0000000000c1') ->> 'request_id'), 'payout_000000000000400080000000000000c1');
select test.eq('a second run cannot claim it', (app.payout_awx_claim('00000000-0000-4000-8000-0000000000c1') ->> 'reason'), 'Another run is sending it');
select test.eq('the transfer is recorded as sent', app.payout_awx_result('00000000-0000-4000-8000-0000000000c1', '{"transfer_id":"tr_awx_1","status":"PROCESSING"}'), 'sent');
update app.payout set checked_at = now() - interval '1 hour' where reference = 'AWX-1';
select test.eq('a sent payout is then read, not sent', (app.payout_awx_due() -> 'check' -> 0 ->> 'transfer_id'), 'tr_awx_1');
select test.eq('PAID keeps it sent', app.payout_awx_result('00000000-0000-4000-8000-0000000000c1', '{"status":"PAID"}'), 'sent');
select test.eq('and records the status', (select awx_status from app.payout where reference = 'AWX-1'), 'PAID');
select test.eq('FAILED after it was sent: back to failed', app.payout_awx_result('00000000-0000-4000-8000-0000000000c1', '{"status":"FAILED","error":"returned"}'), 'failed');
select test.eq('approval gone, a new request id next time', (select (approved_at is null)::text || ' ' || (request_id is null)::text || ' ' || (transfer_id is null)::text from app.payout where reference = 'AWX-1'), 'true true true');
select test.ok('an Admin To do says so', exists (select 1 from app.todo where source like 'payout_failed:00000000-0000-4000-8000-0000000000c1:%'));
-- a payee with a verified bank and a payout waiting: its To do is the approval
select app.payout_bank_submit('00000000-0000-4000-8000-0000000000d2', '{"account_holder":"Sam Roe","institution_no":"003","transit_no":"54321","account_no":"enc:7654321","account_last4":"4321"}');
select app.payout_bank_verify('00000000-0000-4000-8000-0000000000e1', (select id from app.payout_bank where party_id = '00000000-0000-4000-8000-0000000000d2'));
delete from app.todo where source in ('payout:00000000-0000-4000-8000-0000000000c2');
set role service_role; select app.payouts_manual_todos(50); reset role;
select test.eq('the To do for a verified payee is the approval', (select title from app.todo where source = 'payout_approve:00000000-0000-4000-8000-0000000000c2'), 'Approve the payout of $7.00 CAD for AWX-2');
select app.payout_approve('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000000c2');
select test.ok('approving closes that To do', (select done_at is not null from app.todo where source = 'payout_approve:00000000-0000-4000-8000-0000000000c2'));
select app.payout_switch_set('00000000-0000-4000-8000-0000000000e1', false);
select test.eq('switched off: nothing is due', (app.payout_awx_due() -> 'send'), '[]'::jsonb);
select test.eq('and nothing is claimed', (app.payout_awx_claim('00000000-0000-4000-8000-0000000000c2') ->> 'reason'), 'Airwallex payouts are switched off');
select app.payout_switch_set('00000000-0000-4000-8000-0000000000e1', true);
select app.payout_awx_claim('00000000-0000-4000-8000-0000000000c2');
select test.eq('a first refusal that is final fails the payout', app.payout_awx_result('00000000-0000-4000-8000-0000000000c2', '{"error":"bad account","final":true}'), 'failed');
select test.ok('and clears the approval', (select approved_at is null from app.payout where reference = 'AWX-2'));
set role anon;
select test.throws('a browser role cannot approve', $$select app.payout_approve(gen_random_uuid(), gen_random_uuid())$$, 'permission denied');
select test.throws('and cannot read the bank accounts', $$select * from app.payout_bank$$, 'permission denied');
reset role;
