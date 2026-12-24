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
  const f = { intents, used, confirms, refuse: null as Error | null, opens: 0,
    api: {
      async createIntent(r: Record<string, unknown>) {
        f.opens++;
        if (f.refuse) throw f.refuse;
        if (used.has(String(r.request_id))) throw dup();
        const first = intents.find((x) => x.request_id === r.request_id); if (first) return first;
        const i = { id: `int_${intents.length + 1}`, request_id: String(r.request_id), status: 'REQUIRES_PAYMENT_METHOD', amount: Number(r.amount), currency: 'CAD', client_secret: 's', metadata: r.metadata as Record<string, string>, created_at: new Date().toISOString() } as AwxIntent;
        intents.push(i); return i;
      },
      async intents() { return { items: intents, has_more: false }; },
      async intent(id: string) { return intents.find((x) => x.id === id)!; },
      async cancel(id: string) { const i = intents.find((x) => x.id === id)!; if (i.status === 'SUCCEEDED') throw new AirwallexError(400, 'invalid_status_for_operation', 'paid'); i.status = 'CANCELLED'; return i; },
      async confirm(id: string, r: Record<string, unknown>) { confirms.push(r); const i = intents.find((x) => x.id === id)!; i.status = 'SUCCEEDED'; i.captured_amount = i.amount; return i; },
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
