import { test } from 'node:test';
import assert from 'node:assert/strict';
import { beneficiaryBody, fakePayoutsApi, refusalIsFinal as payoutRefusalIsFinal, runAirwallexPayouts, transferBody, type ClaimAnswer, type PayoutClaim } from './airwallex-payout.ts';
import type { PaymentsDb } from './flows.ts';

const claim = (o: Partial<PayoutClaim> = {}, acct = 'enc'): PayoutClaim => ({ ok: true, payout_id: 'p1', request_id: 'payout_p1', recover: false, amount_cents: 12345, currency: 'cad', reference: 'PAYOUT P1', party_id: 'x',
  bank: { id: 'b1', account_holder: 'Pat Lee', institution_no: '004', transit_no: '12345', account_no: acct, account_last4: '4567', beneficiary_id: null }, ...o });

test('the beneficiary and the transfer bodies', () => {
  const b = beneficiaryBody(claim(), '1234-567') as { beneficiary: { first_name: string; bank_details: Record<string, string> } };
  assert.equal(b.beneficiary.first_name, 'Pat');
  assert.equal(b.beneficiary.bank_details.account_number, '1234567');
  assert.equal(b.beneficiary.bank_details.account_routing_value1, '004');
  assert.throws(() => beneficiaryBody(claim(), '12'), /7 to 21/);
  const t = transferBody(claim(), 'ben_1');
  assert.equal(t.transfer_amount, '123.45');
  assert.equal(t.request_id, 'payout_p1');
  assert.throws(() => transferBody(claim({ amount_cents: 0 }), 'b'), /No amount/);
});

test('which refusals are final', () => {
  assert.equal(payoutRefusalIsFinal({ status: 400 }), true);
  assert.equal(payoutRefusalIsFinal({ status: 400, code: 'request_id_duplicate' }), false);
  assert.equal(payoutRefusalIsFinal({ status: 401 }), false);
  assert.equal(payoutRefusalIsFinal({ status: 429 }), false);
  assert.equal(payoutRefusalIsFinal({ status: 500 }), false);
});

function scripted(c: ClaimAnswer, due = { on: true, send: ['p1'], check: [] as Array<{ id: string; transfer_id: string }> }) {
  const calls: Array<{ fn: string; args: Record<string, unknown> }> = [];
  const db: PaymentsDb = { async rpc(fn, args = {}) { calls.push({ fn, args }); return (fn === 'payout_awx_due' ? due : fn === 'payout_awx_claim' ? c : 'ok') as never; } };
  return { db, calls };
}

test('a claimed payout: beneficiary once, one transfer, recorded', async () => {
  const api = fakePayoutsApi();
  const { db, calls } = scripted(claim());
  const out = await runAirwallexPayouts(api, db, { decrypt: async () => '1234567' });
  assert.match(out.sent[0]!, /sent PROCESSING/);
  assert.equal(api.transfers.size, 1);
  assert.deepEqual(calls.map((c) => c.fn), ['payout_awx_due', 'payout_awx_claim', 'payout_awx_beneficiary', 'payout_awx_result']);
  assert.equal((calls[3]!.args.p as { transfer_id: string }).transfer_id, 'tr_fake_2');
});

test('a retry after a lost answer finds the transfer by its request id and makes no second one', async () => {
  const api = fakePayoutsApi();
  await runAirwallexPayouts(api, scripted(claim()).db, { decrypt: async () => '1234567' });
  const again = scripted(claim({ recover: true }));
  const out = await runAirwallexPayouts(api, again.db, { decrypt: async () => '1234567' });
  assert.match(out.sent[0]!, /recovered/);
  assert.equal(api.transfers.size, 1);
  assert.equal(again.calls.some((c) => c.fn === 'payout_awx_beneficiary'), false);
});

test('a refused claim sends nothing; a refused account is a final answer on the first try', async () => {
  const api = fakePayoutsApi();
  const no = scripted({ ok: false, reason: 'Not approved' });
  assert.match((await runAirwallexPayouts(api, no.db, { decrypt: async () => '1' })).sent[0]!, /skipped: Not approved/);
  assert.equal(api.transfers.size, 0);
  const bad = scripted(claim());
  await runAirwallexPayouts(api, bad.db, { decrypt: async () => '12340000' });
  const r = bad.calls.find((c) => c.fn === 'payout_awx_result')!;
  assert.equal((r.args.p as { final: boolean }).final, true);
  assert.equal(api.transfers.size, 0);
});

test('sent transfers are read: PAID and FAILED reach the database', async () => {
  const api = fakePayoutsApi();
  await runAirwallexPayouts(api, scripted(claim()).db, { decrypt: async () => '12345671111' });
  const id = [...api.transfers.keys()][0]!;
  const s = scripted(claim(), { on: true, send: [], check: [{ id: 'p1', transfer_id: id }] });
  const out = await runAirwallexPayouts(api, s.db, { decrypt: async () => '' });
  assert.equal(out.checked, 1);
  assert.equal((s.calls[1]!.args.p as { status: string }).status, 'FAILED');
  assert.equal((await runAirwallexPayouts(null, s.db, { decrypt: async () => '' })).off, 'No Airwallex key');
});
