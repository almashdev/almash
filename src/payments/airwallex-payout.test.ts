import { test } from 'node:test';
import assert from 'node:assert/strict';
import { airwallexPayoutsApi, beneficiaryBody, cadWallet, createPayee, fakePayoutsApi, isCompanyName, PAYOUTS_API_VERSION, refusalIsFinal as payoutRefusalIsFinal, runAirwallexPayouts, transferBody, type ClaimAnswer, type PayoutClaim } from './airwallex-payout.ts';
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
  assert.equal(payoutRefusalIsFinal({ status: 400, code: 'duplicate_request' }), false);
  assert.equal(payoutRefusalIsFinal({ status: 401 }), false);
  assert.equal(payoutRefusalIsFinal({ status: 429 }), false);
  assert.equal(payoutRefusalIsFinal({ status: 500 }), false);
});

function scripted(c: ClaimAnswer, due = { on: true, send: ['p1'], check: [] as Array<{ id: string; transfer_id: string }> }) {
  const calls: Array<{ fn: string; args: Record<string, unknown> }> = [];
  const db: PaymentsDb = { async rpc(fn, args = {}) { calls.push({ fn, args }); return (fn === 'payout_awx_due' ? due : fn === 'payout_awx_claim' ? c : fn === 'payout_awx_fit' ? { send: (args.p as { ids: string[] }).ids } : 'ok') as never; } };
  return { db, calls };
}

test('a claimed payout: beneficiary once, one transfer, recorded', async () => {
  const api = fakePayoutsApi();
  const { db, calls } = scripted(claim());
  const out = await runAirwallexPayouts(api, db, { decrypt: async () => '1234567' });
  assert.match(out.sent[0]!, /sent PROCESSING/);
  assert.equal(api.transfers.size, 1);
  assert.deepEqual(calls.map((c) => c.fn), ['payout_awx_due', 'payout_awx_fit', 'payout_awx_claim', 'payout_awx_beneficiary', 'payout_awx_result']);
  assert.equal((calls[4]!.args.p as { transfer_id: string }).transfer_id, 'tr_fake_2');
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
  assert.deepEqual(s.calls[2], { fn: 'payout_awx_fit', args: { p: { ids: [], available_cents: 0 } } }, 'nothing to send: an open wallet To do is over');
  assert.equal((await runAirwallexPayouts(null, s.db, { decrypt: async () => '' })).off, 'No Airwallex key');
});

test('the payee as Airwallex took it: country, bank name, a company by its name', () => {
  const b = beneficiaryBody(claim(), '1234567') as { beneficiary: Record<string, unknown> & { bank_details: Record<string, string> } };
  assert.deepEqual(b.beneficiary.address, { country_code: 'CA' });
  assert.equal(b.beneficiary.entity_type, 'PERSONAL');
  assert.equal(b.beneficiary.bank_details.bank_name, 'Toronto-Dominion Bank');
  const co = beneficiaryBody(claim({ bank: { ...claim().bank, account_holder: 'Example Print Ltd.', institution_no: '999' } }), '1234567') as typeof b;
  assert.equal(co.beneficiary.entity_type, 'COMPANY');
  assert.equal(co.beneficiary.company_name, 'Example Print Ltd.');
  assert.ok(!('first_name' in co.beneficiary));
  assert.equal(co.beneficiary.bank_details.bank_name, 'Canadian financial institution 999');
  assert.equal(isCompanyName('Pat Lincorp'), false);
  assert.throws(() => beneficiaryBody(claim({ bank: { ...claim().bank, transit_no: '1234' } }), '1234567'), /not complete/);
});

test('one routing number only when Airwallex asks for it; nothing else is tried twice', async () => {
  const asks = 'Should be one of the following: [routing_number, biller_id] (field: beneficiary.bank_details.account_routing_type1)';
  const sent: string[] = [];
  const awx = (message: string, status: number) => async (body: Record<string, unknown>) => {
    const d = (body.beneficiary as { bank_details: Record<string, string> }).bank_details;
    sent.push(d.account_routing_type1!);
    if (d.account_routing_type1 === 'routing_number') { assert.equal(d.account_routing_value1, '000412345'); assert.ok(!('account_routing_type2' in d)); return { id: 'ben1' }; }
    throw Object.assign(new Error(message), { status });
  };
  assert.equal(await createPayee(awx(asks, 400), claim(), '1234567'), 'ben1');
  assert.deepEqual(sent, ['institution_number', 'routing_number']);
  await assert.rejects(createPayee(awx(asks, 500), claim(), '1234567'), /routing_number/);
  await assert.rejects(createPayee(awx('This field is required (field: beneficiary.address.city)', 400), claim(), '1234567'), /address.city/);
  assert.equal(sent.length, 4);
});

test('the wallet: the CAD cash row in cents goes to the database, only what it returns is sent, an unreadable wallet stops nothing', async () => {
  assert.equal(cadWallet([{ currency: 'CAD', account_type: 'yield', available_amount: 9 }, { currency: 'USD', available_amount: 5 }, { currency: 'CAD', available_amount: 2 }])?.available_amount, 2);
  const api = fakePayoutsApi(19.99);
  const { db, calls } = scripted(claim());
  const none: PaymentsDb = { async rpc(fn, args) { return (fn === 'payout_awx_fit' ? (await db.rpc(fn, args), { send: [] }) : await db.rpc(fn, args)) as never; } };
  assert.deepEqual((await runAirwallexPayouts(api, none, { decrypt: async () => '1234567' })).sent, []);
  assert.deepEqual(calls.find((c) => c.fn === 'payout_awx_fit')!.args, { p: { ids: ['p1'], available_cents: 1999 } });
  assert.equal(api.transfers.size, 0);
  api.balances = async () => [{ currency: 'USD', available_amount: 50 }];
  const usd = scripted(claim());
  await runAirwallexPayouts(api, { async rpc(fn, args) { const r = await usd.db.rpc(fn, args); return (fn === 'payout_awx_fit' ? { send: [] } : r) as never; } }, { decrypt: async () => '1234567' });
  assert.equal((usd.calls.find((c) => c.fn === 'payout_awx_fit')!.args.p as { available_cents: number }).available_cents, 0, 'a wallet with no CAD row holds no CAD');
  api.balances = async () => { throw new Error('down'); };
  const s = scripted(claim());
  await runAirwallexPayouts(api, s.db, { decrypt: async () => '1234567' });
  assert.equal(api.transfers.size, 1);
  assert.equal(s.calls.some((c) => c.fn === 'payout_awx_fit'), false);
});

test('every payout call names its API version; a refusal keeps the field Airwallex names', async () => {
  const seen: Array<string | undefined> = [];
  const f = (async (url: string, init: RequestInit) => {
    if (url.endsWith('/login')) return new Response(JSON.stringify({ token: 't', expires_at: new Date(Date.now() + 9e5).toISOString() }), { status: 201 });
    seen.push((init.headers as Record<string, string>)['x-api-version']);
    if (url.endsWith('/balances/current')) return new Response('[{"currency":"CAD","available_amount":5}]');
    return new Response(JSON.stringify({ code: 'validation_failed', message: 'This field is required', source: 'beneficiary.address.country_code' }), { status: 400 });
  }) as unknown as typeof fetch;
  const a = airwallexPayoutsApi({ clientId: 'c', apiKey: 'k', env: 'demo' }, f);
  assert.equal((await a.balances()).length, 1);
  await assert.rejects(a.createBeneficiary({}), /This field is required \(field: beneficiary\.address\.country_code\)/);
  assert.deepEqual(seen, [PAYOUTS_API_VERSION, PAYOUTS_API_VERSION]);
});
