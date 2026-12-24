// REQ-112 (reference platform REQ-1271, REQ-1290): a payment that will not open is told to staff and never left stuck, and a
// changed amount or a used request id never leads to a second charge.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { airwallexAdapter } from './airwallex.ts';
import { AirwallexError, requestId, type AirwallexApi, type AwxIntent } from './airwallex-api.ts';
import { cardFormFault } from './card-form.ts';
import { ensureCustomer, type PaymentsDb } from './flows.ts';
import { cardRefusedAlert, payRefusal, type CardRefusal } from './refusal.ts';
import type { PaymentsAdapter } from './adapter.ts';

const dup = () => new AirwallexError(400, 'duplicate_request', 'The request id has been used');
function fake() {
  const intents: AwxIntent[] = [];
  const used = new Set<string>(); // refused once: Airwallex answers duplicate_request ever after
  const confirms: Record<string, unknown>[] = [];
  const f = { intents, used, confirms, refuse: null as Error | null, opens: 0, answer: 'first' as 'first' | 'duplicate', cancelFails: false, confirmLost: false,
    /** how many of the oldest payments the list does not show yet */ hide: 0,
    api: {
      async createIntent(r: Record<string, unknown>) {
        f.opens++;
        if (f.refuse) throw f.refuse;
        if (used.has(String(r.request_id))) throw dup();
        const first = intents.find((x) => x.request_id === r.request_id); if (first && f.answer === 'duplicate') throw dup(); if (first) return { ...first, status: 'REQUIRES_PAYMENT_METHOD' };
        const i = { id: `int_${intents.length + 1}`, request_id: String(r.request_id), status: 'REQUIRES_PAYMENT_METHOD', amount: Number(r.amount), currency: 'CAD', client_secret: 's', metadata: r.metadata as Record<string, string>, created_at: new Date().toISOString() } as AwxIntent;
        intents.push(i); return i;
      },
      async intents() { return { items: intents.slice(f.hide), has_more: false }; },
      async intent(id: string) { return { ...intents.find((x) => x.id === id)! }; },
      async cancel(id: string) { if (f.cancelFails) throw new AirwallexError(503, null, 'try later'); const i = intents.find((x) => x.id === id)!; if (i.status === 'SUCCEEDED') throw new AirwallexError(400, 'invalid_status_for_operation', 'paid'); i.status = 'CANCELLED'; return i; },
      async confirm(id: string, r: Record<string, unknown>) { confirms.push(r); const i = intents.find((x) => x.id === id)!; i.status = 'SUCCEEDED'; i.captured_amount = i.amount; if (f.confirmLost) throw dup(); return i; },
      async findCustomer() { return null; },
      async createCustomer() { if (f.refuse) throw f.refuse; return { id: 'cus_1' }; }
    } as unknown as AirwallexApi };
  return f;
}
const opts = { descriptor: 'TEST', brand: 'Testbrand', customerPrefix: 'TB', env: 'demo' as const };
const pay = { customerId: '', description: 'Job J-7', metadata: { reference: 'J-7' }, idempotencyKey: 'k1' };
const saved = { customerId: 'cus_1', paymentMethodId: 'cst_1', description: 'Job J-7', metadata: { reference: 'J-7' }, idempotencyKey: 'c1' };

test('a refused payment tells staff the reference and the reason with no ids, and the customer still gets the error', async () => {
  const f = fake(); const told: CardRefusal[] = [];
  const a = airwallexAdapter(f.api, { ...opts, onRefused: async (r) => { told.push(r); throw new Error('the alert failed too'); } });
  f.refuse = new AirwallexError(400, 'resource_not_found', 'Customer cus_abc123 of kim@example.test not found');
  await assert.rejects(a.createIntent({ ...pay, amountCents: 5000 }), /not found/);
  assert.deepEqual(told, [{ key: 'J-7', reference: 'J-7', what: 'Job J-7', reason: '400 resource_not_found: Customer cus_*** of [email] not found' }]);
  await assert.rejects(a.createCustomer({ email: 'kim@example.test', name: 'Kim', partyId: 'p1', idempotencyKey: 'x' }));
  assert.equal(told[1]!.key, 'p1');
  await assert.rejects(a.chargeOffSession({ ...saved, amountCents: 5000 }));
  assert.equal(told.length, 2, 'a saved-card charge answers its caller instead');
});

test('a used request id: its payment is handed back; with none, a page payment opens under the next id and a saved-card charge never does', async () => {
  const f = fake(); const a = airwallexAdapter(f.api, opts);
  const first = await a.createIntent({ ...pay, amountCents: 5000 });
  f.used.add(await requestId('k1'));
  assert.equal((await a.createIntent({ ...pay, amountCents: 5000 })).id, first.id);
  f.used.add(await requestId('k2'));
  const next = await a.createIntent({ ...pay, amountCents: 5000, idempotencyKey: 'k2' });
  assert.notEqual(next.id, first.id); assert.ok(next.clientSecret);
  assert.equal((await a.createIntent({ ...pay, amountCents: 5000, idempotencyKey: 'k2' })).id, next.id, 'asked again: the same payment');
  f.used.add(await requestId('c1')); const n = f.intents.length;
  await assert.rejects(a.chargeOffSession({ ...saved, amountCents: 5000 }), /used/);
  assert.equal(f.intents.length, n); assert.equal(f.confirms.length, 0);
});

test('a cancelled payment is never handed to a form: one new payment follows it, the same for every caller at any time', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-03-02T10:00:00Z') });
  // both answers Airwallex gives to a used request id: the first payment as it was then, and duplicate_request
  for (const answer of ['first', 'duplicate'] as const) {
    const f = fake(); f.answer = answer; const a = airwallexAdapter(f.api, opts);
    const ask = (amountCents = 5000) => a.createIntent({ ...pay, amountCents });
    const live = () => f.intents.filter((x) => x.status === 'REQUIRES_PAYMENT_METHOD').length;
    const first = await ask();
    t.mock.timers.tick(55 * 60_000);
    const second = await ask();
    assert.notEqual(second.id, first.id); assert.ok(second.clientSecret); assert.equal(live(), 1);
    t.mock.timers.tick(45 * 60_000);
    assert.equal((await ask()).id, second.id, 'still open later: the same payment, not another');
    t.mock.timers.tick(10 * 60_000);
    const [x, y] = await Promise.all([ask(), ask()]);
    assert.equal(x.id, y.id); assert.notEqual(x.id, second.id); assert.ok(x.clientSecret); assert.equal(live(), 1);
    // the amount goes up and back: one open payment each time, never the cancelled one of that amount
    assert.equal((await ask(6000)).amountCents, 6000); assert.equal(live(), 1);
    const back = await ask(); assert.equal(back.amountCents, 5000); assert.ok(back.clientSecret); assert.equal(live(), 1);
    // paid on the renewed payment: every later ask answers with it
    f.intents.find((i) => i.id === back.id)!.status = 'SUCCEEDED';
    t.mock.timers.tick(24 * 3_600_000);
    assert.deepEqual([(await ask()).id, (await ask(7000)).id, live()], [back.id, back.id, 0]);
  }
});

test('an old payment that was authorized meanwhile is kept, and one that cannot be cancelled stops the new one', async () => {
  const f = fake(); const a = airwallexAdapter(f.api, opts);
  const hold = await a.createIntent({ ...pay, amountCents: 5000, capture: 'manual' });
  f.intents[0]!.status = 'REQUIRES_CAPTURE';
  const kept = await a.createIntent({ ...pay, amountCents: 6000, capture: 'manual' });
  assert.deepEqual([kept.id, kept.status, f.intents.length], [hold.id, 'requires_capture', 1]);
  await a.createIntent({ ...pay, amountCents: 5000, idempotencyKey: 'k9' });
  f.cancelFails = true;
  await assert.rejects(a.createIntent({ ...pay, amountCents: 6000, idempotencyKey: 'k9' }), /try later/);
  assert.equal(f.intents.length, 2);
  f.cancelFails = false;
  assert.equal((await a.createIntent({ ...pay, amountCents: 6000, idempotencyKey: 'k9' })).amountCents, 6000, 'the next try cancels it');
});

test('two payments a late list let through: one is closed and the other is the answer', async () => {
  const f = fake(); f.answer = 'duplicate'; const a = airwallexAdapter(f.api, opts);
  await a.createIntent({ ...pay, amountCents: 5000 });
  f.hide = 1;
  const other = await a.createIntent({ ...pay, amountCents: 5000 });
  assert.equal(f.intents.length, 2);
  f.hide = 0;
  assert.equal((await a.createIntent({ ...pay, amountCents: 5000 })).id, other.id);
  assert.deepEqual(f.intents.map((i) => i.status), ['CANCELLED', 'REQUIRES_PAYMENT_METHOD']);
});

test('an earlier payment that shows up while the next one opens is kept, and the next one is closed', async () => {
  const f = fake(); f.answer = 'duplicate'; const a = airwallexAdapter(f.api, opts);
  const first = await a.createIntent({ ...pay, amountCents: 5000 });
  f.hide = 1;
  const open = f.api.createIntent.bind(f.api);
  f.api.createIntent = async (r) => { const i = await open(r); f.hide = 0; return i; };
  assert.equal((await a.createIntent({ ...pay, amountCents: 5000 })).id, first.id);
  assert.deepEqual(f.intents.map((i) => i.status), ['REQUIRES_PAYMENT_METHOD', 'CANCELLED']);
});

test('a saved-card charge that went through and is asked again reads as paid, not as declined', async () => {
  const f = fake(); const a = airwallexAdapter(f.api, opts);
  f.confirmLost = true;
  assert.equal((await a.chargeOffSession({ ...saved, amountCents: 5000 })).status, 'succeeded');
  assert.equal(f.confirms.length, 1);
});

test('a changed amount is a new payment with the old one cancelled; one paid meanwhile is the answer; a saved-card charge refuses', async () => {
  const f = fake(); const a = airwallexAdapter(f.api, opts);
  const one = await a.createIntent({ ...pay, amountCents: 5000 });
  const two = await a.createIntent({ ...pay, amountCents: 6000 });
  assert.notEqual(two.id, one.id); assert.equal(two.amountCents, 6000);
  assert.equal(f.intents[0]!.status, 'CANCELLED');
  assert.equal((await a.createIntent({ ...pay, amountCents: 6000 })).id, two.id);
  const p = await a.createIntent({ ...pay, amountCents: 5000, idempotencyKey: 'k3' });
  f.intents.find((x) => x.id === p.id)!.status = 'SUCCEEDED';
  assert.equal((await a.createIntent({ ...pay, amountCents: 6000, idempotencyKey: 'k3' })).id, p.id, 'never a second charge');
  await a.chargeOffSession({ ...saved, amountCents: 5000 });
  assert.deepEqual([f.confirms[0]!.payment_consent_id, f.confirms[0]!.payment_consent_reference], ['cst_1', { id: 'cst_1' }]);
  await assert.rejects(a.chargeOffSession({ ...saved, amountCents: 7000 }), /another amount/);
  assert.equal(f.confirms.length, 1);
});

test('on Airwallex the customer id on file is never trusted; elsewhere it is', async () => {
  const sets: unknown[] = [];
  const db = { async rpc(fn: string, a: unknown) { sets.push([fn, a]); return null; } } as unknown as PaymentsDb;
  const p = (name: string) => ({ name, async createCustomer() { return { id: 'cus_new' }; } }) as unknown as PaymentsAdapter;
  const party = { id: 'p1', email: 'kim@example.test', name: 'Kim' };
  assert.equal(await ensureCustomer(p('airwallex'), db, party, 'cus_old'), 'cus_new'); assert.equal(sets.length, 1);
  assert.equal(await ensureCustomer(p('airwallex'), db, party, 'cus_new'), 'cus_new'); assert.equal(sets.length, 1, 'an id that is right is not written again');
  assert.equal(await ensureCustomer(p('stripe'), db, party, 'cus_old'), 'cus_old');
});

test('the staff alert: the email goes out only when the database says so; a database without the function changes nothing', async (t) => {
  t.mock.method(console, 'error', () => undefined);
  const r: CardRefusal = { key: 'J-7', reference: 'J-7', what: 'Job', reason: 'x' };
  const mails: string[] = []; const asked: unknown[] = []; let answer: unknown = { alerted: true, title: 'T', detail: 'D', url: '/staff/jobs/J-7', to: ['admin@example.test'] };
  const db = async () => ({ async rpc(fn: string, a: unknown) { asked.push([fn, a]); if (answer instanceof Error) throw answer; return answer; } }) as unknown as PaymentsDb;
  const alert = cardRefusedAlert(db, { url: (x) => `/staff/jobs/${x.reference}`, email: async (n) => { mails.push(n.title); } });
  await alert(r); assert.deepEqual(mails, ['T']);
  assert.deepEqual(asked[0], ['card_payment_refused', { p: { ...r, url: '/staff/jobs/J-7' } }]);
  answer = { alerted: false }; await alert(r);
  answer = new Error('function app.card_payment_refused does not exist'); await alert(r);
  assert.equal(mails.length, 1);
  assert.equal(payRefusal({ message: 'card 4111111111111111' }), 'card ***');
});

test('a card form report: a form that failed is one, a decline or a mistyped card is not', () => {
  assert.equal(cardFormFault('did not load', new Error('the script was blocked or offline')), 'card form: did not load: the script was blocked or offline');
  assert.match(cardFormFault('the secure form gave an error', { error: { code: 'validation_error', message: 'client_secret of int_abc is expired' } })!, /int_\*\*\* is expired/);
  for (const d of [{ code: 'issuer_declined', message: 'The card was declined' }, { code: 'invalid_card_number', message: 'Invalid card number' }, { message: 'Card expired' }, { message: 'Insufficient funds' }]) assert.equal(cardFormFault('x', { error: d }), null);
});
