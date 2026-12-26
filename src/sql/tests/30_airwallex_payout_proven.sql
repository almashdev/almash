-- kit airwallex-payout-proven.sql.tmpl: the wallet pays what fits, a stuck payout is told, To dos close themselves.
select test.suite('kit airwallex payout proven');
update app.payout_switch set on_ = true where one;
select app.payout_bank_submit('00000000-0000-4000-8000-0000000003a9', '{"account_holder":"Lee Park","institution_no":"002","transit_no":"11111","account_no":"enc:1111111","account_last4":"1111"}');
select app.payout_bank_verify('00000000-0000-4000-8000-0000000000e1', (select id from app.payout_bank where party_id = '00000000-0000-4000-8000-0000000003a9' and is_current));
insert into app.payout (id, party_id, reference, amount_cents, eligible_at) values
  ('00000000-0000-4000-8000-0000000003a1', '00000000-0000-4000-8000-0000000003a9', 'FIT-1', 1300000, now() - interval '1 hour'),
  ('00000000-0000-4000-8000-0000000003a2', '00000000-0000-4000-8000-0000000003a9', 'FIT-2', 36600, now() - interval '1 hour'),
  ('00000000-0000-4000-8000-0000000003a3', '00000000-0000-4000-8000-0000000003a9', 'FIT-3', 20000, now() - interval '1 hour');
update app.payout set approved_by = '00000000-0000-4000-8000-0000000000e1', approved_at = now(), bank_id = app.payout_bank_of(party_id) where party_id = '00000000-0000-4000-8000-0000000003a9' and reference like 'FIT-%';
create temp table fit (k text, v jsonb); grant all on fit to service_role;
set role service_role;
insert into fit values ('short', app.payout_awx_fit('{"available_cents":40000,"ids":["00000000-0000-4000-8000-0000000003a1","00000000-0000-4000-8000-0000000003a2","00000000-0000-4000-8000-0000000003a3"]}'));
insert into fit values ('again', app.payout_awx_fit('{"available_cents":3400,"ids":["00000000-0000-4000-8000-0000000003a1","00000000-0000-4000-8000-0000000003a3"]}'));
reset role;
select test.eq('only what fits goes, in order', (select v -> 'send' from fit where k = 'short'), '["00000000-0000-4000-8000-0000000003a2"]'::jsonb);
select test.eq('the rest waits', (select v ->> 'waiting_cents' from fit where k = 'short'), '1320000');
select test.eq('one To do, with the amount still missing', (select string_agg(title, '|') from app.todo where source = 'payout_wallet' and done_at is null),
  'Add $13166.00 CAD to the Airwallex wallet: 2 approved payouts wait. Then they go by themselves.');
update app.payout set request_id = 'tried_before' where id = '00000000-0000-4000-8000-0000000003a3';
select test.eq('one that may already be at Airwallex always goes on', app.payout_awx_fit('{"available_cents":0,"ids":["00000000-0000-4000-8000-0000000003a3"]}') ->> 'waiting', '0');
select test.ok('nothing waits: the wallet To do is over', not exists (select 1 from app.todo where source = 'payout_wallet' and done_at is null));
select app.payout_awx_fit('{"available_cents":0,"ids":["00000000-0000-4000-8000-0000000003a1"]}');
select test.eq('at most one new wallet To do a day', (select count(*)::int from app.todo where source = 'payout_wallet'), 1);
select app.payout_awx_fit('{"ids":[]}');
select test.throws('no wallet amount sends nothing', $$select app.payout_awx_fit('{"ids":["00000000-0000-4000-8000-0000000003a1"]}')$$, 'No wallet amount');

insert into app.payout (id, party_id, reference, amount_cents, eligible_at) values ('00000000-0000-4000-8000-0000000003a5', '00000000-0000-4000-8000-0000000003a9', 'FIT-5', 500, now() - interval '1 hour');
-- held before anyone approved it, then released: asked again
select app.payouts_manual_todos();
select app.payout_hold('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000003a5', true, 'check');
select test.ok('held: no To do asks for an approval', not exists (select 1 from app.todo where source = 'payout_approve:00000000-0000-4000-8000-0000000003a5' and done_at is null));
select app.payout_hold('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000003a5', false);
select app.payouts_manual_todos();
select test.eq('released: it asks for an approval again', (select count(*)::int from app.todo where source = 'payout_approve:00000000-0000-4000-8000-0000000003a5' and done_at is null), 1);
select app.payout_approve('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000003a5');

-- a payout whose payment was refunded after the approval
insert into app.payment (id, reference, kind, status, amount_cents, captured_cents, refunded_cents) values ('00000000-0000-4000-8000-0000000003b1', 'FIT-4', 'charge', 'succeeded', 500, 500, 500);
insert into app.payout (id, party_id, reference, amount_cents, eligible_at, source_payment) values ('00000000-0000-4000-8000-0000000003a4', '00000000-0000-4000-8000-0000000003a9', 'FIT-4', 500, now() - interval '1 hour', '00000000-0000-4000-8000-0000000003b1');
select app.payout_approve('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000003a4');
select app.payout_awx_claim('00000000-0000-4000-8000-0000000003a4');
select test.ok('a refund behind it stops the send', app.payout_awx_claim('00000000-0000-4000-8000-0000000003a4') ->> 'reason' like 'The payment behind it%');
select test.eq('and tells the Admins once', (select count(*)::int from app.todo where source = 'payout_failed:00000000-0000-4000-8000-0000000003a4:payment' and done_at is null), 1);
select test.eq('a payout the claim refuses reserves no money: the next one still goes', app.payout_awx_fit('{"available_cents":500,"ids":["00000000-0000-4000-8000-0000000003a4","00000000-0000-4000-8000-0000000003a5"]}') ->> 'waiting', '0');
update app.payout set status = 'canceled' where id = '00000000-0000-4000-8000-0000000003a4';
select test.ok('canceled: its To do closes', not exists (select 1 from app.todo where source like 'payout_failed:00000000-0000-4000-8000-0000000003a4:%' and done_at is null));

-- refused, fixed, sent: the To do stays until Airwallex says PAID
select app.payout_approve('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000003a2');
select app.payout_awx_claim('00000000-0000-4000-8000-0000000003a2');
select app.payout_awx_result('00000000-0000-4000-8000-0000000003a2', '{"error":"This field is required (field: beneficiary.address.country_code)","final":true}');
select test.ok('a refusal is told with the field Airwallex names', exists (select 1 from app.todo where source like 'payout_failed:00000000-0000-4000-8000-0000000003a2:%' and title like '%country_code%' and done_at is null));
update app.payout set status = 'sent', transfer_id = 'tr_proven_2', sent_at = now() where id = '00000000-0000-4000-8000-0000000003a2';
select test.ok('sent is not paid: the To do stays', exists (select 1 from app.todo where source like 'payout_failed:00000000-0000-4000-8000-0000000003a2:%' and done_at is null));
select app.payout_awx_result('00000000-0000-4000-8000-0000000003a2', '{"status":"PAID"}');
select test.ok('paid: the To do closes', not exists (select 1 from app.todo where source like 'payout_failed:00000000-0000-4000-8000-0000000003a2:%' and done_at is null));
-- tried, the answer lost, held, released: Airwallex is asked first
select test.eq('a first try looks nothing up', app.payout_awx_claim('00000000-0000-4000-8000-0000000003a5') ->> 'recover', 'false');
select app.payout_awx_result('00000000-0000-4000-8000-0000000003a5', '{"error":"fetch failed","final":false}');
select app.payout_hold('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000003a5', true, 'check');
select app.payout_hold('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000003a5', false);
select app.payout_approve('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000003a5');
update app.payout set eligible_at = now() - interval '1 minute' where id = '00000000-0000-4000-8000-0000000003a5';
select test.eq('after a release the tried payout is looked up', app.payout_awx_claim('00000000-0000-4000-8000-0000000003a5') ->> 'recover', 'true');
-- the transfer failed at Airwallex: the next one has its own request id
select app.payout_awx_result('00000000-0000-4000-8000-0000000003a5', '{"transfer_id":"tr_proven_5","status":"PROCESSING"}');
select app.payout_awx_result('00000000-0000-4000-8000-0000000003a5', '{"status":"FAILED"}');
select app.payout_hold('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000003a5', false);
select app.payout_approve('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000003a5');
create temp table again as select app.payout_awx_claim('00000000-0000-4000-8000-0000000003a5') v;
select test.ok('a failed transfer is sent again under a new request id', (select v ->> 'request_id' = 'payout_000000000000400080000000000003a5_1' and v ->> 'recover' = 'false' from again));
-- the answer is lost and the switch goes off: never asked for by hand, told once
select app.payout_awx_result('00000000-0000-4000-8000-0000000003a5', '{"error":"fetch failed","final":false}');
update app.payout set eligible_at = now() - interval '1 minute' where id = '00000000-0000-4000-8000-0000000003a5';
update app.todo set done_at = now() - interval '2 days' where source like 'payout_failed:%';
create function pg_temp.open_todos() returns text language sql as $$ select coalesce(string_agg(split_part(source, ':', 1) || ':' || split_part(source, ':', 3), ',' order by source), '') from app.todo where source like '%:00000000-0000-4000-8000-0000000003a5%' and done_at is null $$;
select app.payout_switch_set('00000000-0000-4000-8000-0000000000e1', false);
select app.payouts_manual_todos(); select app.payouts_manual_todos();
select test.eq('a tried payout with the switch off: one To do, never pay by hand', pg_temp.open_todos(), 'payout_failed:unsure');
select app.payout_switch_set('00000000-0000-4000-8000-0000000000e1', true);
-- a run that died on the last try
update app.todo set done_at = now() - interval '2 days' where source like 'payout_failed:%';
update app.payout set status = 'sending', attempts = 5, claimed_at = now() - interval '2 hours' where id = '00000000-0000-4000-8000-0000000003a5';
select app.payouts_manual_todos(); select app.payouts_manual_todos();
select test.eq('a run that died on its last try fails and is told once, with no approval To do', (select status from app.payout where id = '00000000-0000-4000-8000-0000000003a5') || ' ' || pg_temp.open_todos(), 'failed payout_failed:unsure');
-- sent, and never paid
update app.todo set done_at = now() - interval '2 days' where source like 'payout_failed:%';
update app.payout set status = 'sent', transfer_id = 'tr_proven_6', sent_at = now() - interval '1 day', awx_status = 'APPROVAL_REJECTED' where id = '00000000-0000-4000-8000-0000000003a5';
select app.payouts_manual_todos();
select test.eq('a transfer Airwallex did not approve is told', pg_temp.open_todos(), 'payout_failed:unpaid');
update app.payout set awx_status = 'PROCESSING', checked_at = null, sent_at = now() - interval '11 days' where id = '00000000-0000-4000-8000-0000000003a5';
select test.ok('an unpaid one is still looked up after ten days', app.payout_awx_due() -> 'check' @> '[{"transfer_id":"tr_proven_6"}]');
select app.payout_awx_result('00000000-0000-4000-8000-0000000003a5', '{"status":"PAID"}');
select test.eq('paid: nothing is open', pg_temp.open_todos(), '');
delete from app.payout where party_id = '00000000-0000-4000-8000-0000000003a9';
delete from app.todo where source = 'payout_wallet' or source like 'payout_failed:%';
