// REQ-112 (reference platform REQ-1309): a pay page opened again later still takes the payment, two payments are never open or
// charged for one link, an old or empty card form says so with one way on, and staff get one To do for each payment.
import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { airwallexAdapter } from './airwallex.ts';
import { airwallexApi, type AirwallexApi } from './airwallex-api.ts';
import { dropInToken, readDropInToken } from './airwallex-token.ts';
import { LOAD_AGAIN, payWithAirwallex, READY_WAIT_MS, type AirwallexLook } from './airwallex-browser.ts';
import { payLinkNow, payLinkTrouble, renewedIntent, type PayLinkFacts, type PaymentsDb } from './flows.ts';
import { cardRefusedAlert, cardTroubleAlert, type CardRefusal } from './refusal.ts';

const START = Date.parse('2026-03-02T15:00:00Z'), MIN = 60_000;
const at = (t: TestContext) => t.mock.timers.enable({ apis: ['Date'], now: START });
interface Raw { id: string; request_id: string; status: string; amount: number; currency: string; client_secret: string; created_at: string; metadata: Record<string, string>; customer_id?: string }
function pretend() {
  const all: Raw[] = [];
  const f = { all, cancelFails: false, beforeCancel: null as ((i: Raw) => void) | null, open: () => all.filter((x) => x.status.startsWith('REQUIRES_')) };
  const find = (id: string) => all.find((x) => x.id === id)!;
  const api = {
    async createIntent(r: Pick<Raw, 'request_id' | 'amount' | 'currency' | 'metadata' | 'customer_id'>) {
      const first = all.find((x) => x.request_id === r.request_id); if (first) return { ...first };
      const i: Raw = { ...r, id: `int_${all.length + 1}`, status: 'REQUIRES_PAYMENT_METHOD', client_secret: 's', created_at: new Date().toISOString() };
      all.push(i); return { ...i };
    },
    async intents() { return { items: all.map((x) => ({ ...x })), has_more: false }; },
    async intent(id: string) { return { ...find(id) }; },
    async cancel(id: string) {
      const i = find(id); f.beforeCancel?.(i);
      if (f.cancelFails || i.status === 'SUCCEEDED') throw new Error('not cancelled');
      i.status = 'CANCELLED'; return { ...i };
    }
  } as unknown as AirwallexApi;
  const p = airwallexAdapter(api, { env: 'demo', descriptor: 'TEST', brand: 'Testbrand', customerPrefix: 'TB' });
  const make = (key = 'payreq:r1', amountCents = 5000) => p.createIntent({ amountCents, customerId: 'cus_1', capture: 'manual', saveCard: true, description: 'Job J-7', metadata: { reference: 'J-7', payment_request_id: 'r1', purpose: 'link_charge' }, idempotencyKey: key });
  return { f, p, make };
}

test('a page opened again hours later has a working form for the same amount, card rules and link, with one payment open', async (t) => {
  at(t); const { f, p, make } = pretend(); const first = await make(); const kept: string[] = [];
  const show = (id: string) => renewedIntent(p, id, 'payreq:r1', async (i) => { kept.push(i.id); });
  t.mock.timers.tick(30 * MIN);
  assert.equal((await show(first.id)).id, first.id); assert.deepEqual(kept, [], 'while the form works nothing changes');
  t.mock.timers.tick(3 * 60 * MIN);
  const next = await show(first.id), token = readDropInToken(next.clientSecret!)!;
  assert.deepEqual([next.id, next.amountCents, next.customerId, next.metadata.reference, token.mode, token.save], ['int_2', 5000, 'cus_1', 'J-7', 'manual', true]);
  assert.deepEqual(kept, ['int_2']); assert.equal(f.open().length, 1);
  const [x, y] = await Promise.all([show(first.id), show(next.id)]);
  assert.deepEqual([x.id, y.id, f.all.length], ['int_2', 'int_2', 2], 'every visit gets the same one');
});

test('a check at the bank left half way runs out too: the next visit can pay', async (t) => {
  at(t); const { f, p, make } = pretend(); const first = await make();
  f.all[0]!.status = 'REQUIRES_CUSTOMER_ACTION'; t.mock.timers.tick(60 * MIN);
  const next = await renewedIntent(p, first.id, 'payreq:r1', async () => undefined);
  assert.ok(next.clientSecret); assert.notEqual(next.id, first.id); assert.equal(f.open().length, 1);
});

test('never a second payment for one that was paid, authorized or is with the bank, also when that happens during the renewal', async (t) => {
  at(t); const { f, p, make } = pretend(); const first = await make(); const no = async () => assert.fail('nothing is attached');
  t.mock.timers.tick(60 * MIN);
  for (const [raw, status] of [['SUCCEEDED', 'succeeded'], ['REQUIRES_CAPTURE', 'requires_capture'], ['PENDING', 'processing']] as const) {
    f.all[0]!.status = raw;
    const i = await renewedIntent(p, first.id, 'payreq:r1', no);
    assert.deepEqual([i.id, i.status, f.all.length], [first.id, status, 1]);
  }
  const other = await make('another-key'); f.all[1]!.status = 'SUCCEEDED';
  assert.equal((await renewedIntent(p, other.id, 'payreq:r2', no)).id, other.id); assert.equal(f.all.length, 2, 'no new one is even asked for');
  f.all[0]!.status = 'REQUIRES_PAYMENT_METHOD'; f.beforeCancel = (i) => { i.status = 'SUCCEEDED'; };
  const i = await renewedIntent(p, first.id, 'payreq:r1', no);
  assert.deepEqual([i.id, i.status, f.all.length], [first.id, 'succeeded', 2]);
});

test('an old payment made under another key: closed before the new one is shown; paid meanwhile it is the answer; not closable, no new form', async (t) => {
  at(t);
  for (const end of ['closed', 'paid', 'stuck'] as const) {
    const { f, p, make } = pretend(); const old = await make('another-key'); t.mock.timers.tick(60 * MIN); const kept: string[] = [];
    if (end === 'paid') f.beforeCancel = (i) => { if (i.id === old.id) i.status = 'SUCCEEDED'; };
    if (end === 'stuck') { const cancel = p.cancelIntent; (p as { cancelIntent: typeof cancel }).cancelIntent = async (id, k) => { if (id === old.id) throw new Error('try later'); return cancel(id, k); }; }
    const go = renewedIntent(p, old.id, 'payreq:r1', async (i) => { kept.push(i.id); });
    if (end === 'closed') { assert.equal((await go).id, 'int_2'); assert.deepEqual([kept, f.open().map((x) => x.id)], [['int_2'], ['int_2']]); }
    if (end === 'paid') { assert.equal((await go).id, old.id); assert.deepEqual([kept, f.open()], [[], []]); }
    if (end === 'stuck') { await assert.rejects(go, /try later/); assert.deepEqual([kept, f.open().map((x) => x.id)], [[], [old.id]]); }
  }
});

test('the link was closed meanwhile: the new payment is closed again', async (t) => {
  at(t); const { f, p, make } = pretend(); const first = await make(); t.mock.timers.tick(60 * MIN);
  await assert.rejects(renewedIntent(p, first.id, 'payreq:r1', async () => { throw new Error('This link is not open any more.'); }), /not open/);
  assert.equal(f.open().length, 0);
});

test('the pay page: a form, a payment settled on the way, a payment being checked, or no form', async (t) => {
  t.mock.method(console, 'error', () => undefined);
  at(t); const { f, p, make } = pretend(); const first = await make();
  let link: PayLinkFacts = { id: 'r1', reference: 'J-7', party_id: null, kind: 'charge', amount_cents: 5000, reason: null, status: 'open', expires_at: '', intent_id: first.id };
  const db = { async rpc(fn: string, a: Record<string, unknown>) { if (fn === 'payreq_attach') { link = { ...link, intent_id: String(a.p_intent) }; return null; } return fn === 'payreq_facts' ? link : null; } } as unknown as PaymentsDb;
  const token = 'a'.repeat(64); let settled = 0;
  const page = (settle: () => Promise<unknown> = async () => { settled++; }) => payLinkNow(p, db, token, link, settle);
  t.mock.timers.tick(60 * MIN);
  const one = await page(); assert.deepEqual([one.intent?.id, link.intent_id, one.checking, settled], ['int_2', 'int_2', false, 0]);
  f.all[1]!.status = 'PENDING';
  assert.deepEqual(await page().then((r) => [r.intent, r.checking, settled]), [null, true, 1]);
  f.all[1]!.status = 'REQUIRES_CAPTURE';
  assert.deepEqual(await page(async () => { throw new Error('database away'); }).then((r) => [r.intent, r.checking]), [null, true], 'not booked yet: no form, never a second payment');
  assert.equal(f.all.length, 2);
  f.all[1]!.status = 'SUCCEEDED';
  assert.deepEqual(await page(async () => { link = { ...link, status: 'paid' }; }).then((r) => [r.facts.status, r.intent, r.checking]), ['paid', null, false]);
  assert.deepEqual(await page().then((r) => [r.intent, r.checking]), [null, false], 'a link that is not open asks nothing');
});

test('Airwallex is really asked each time: a page never works from a remembered answer', async () => {
  const signals: boolean[] = [];
  const f = (async (u: string, init?: RequestInit) => { signals.push(!!init?.signal); return new Response(JSON.stringify(u.endsWith('/login') ? { token: 't' } : { id: 'int_1', status: 'CANCELLED' })); }) as unknown as typeof fetch;
  const api = airwallexApi({ clientId: 'c', apiKey: 'k', env: 'demo' }, f);
  await api.intent('int_1'); await api.intent('int_1');
  assert.deepEqual(signals, [true, true, true], 'the framework only remembers calls with no signal');
});

test('staff: one To do key for each payment, only for a word we know', async (t) => {
  t.mock.method(console, 'error', () => undefined);
  const asked: CardRefusal[] = [];
  const tell = cardRefusedAlert(() => ({ async rpc(_fn: string, a: { p: CardRefusal }) { asked.push(a.p); return { alerted: false }; } }) as unknown as PaymentsDb);
  assert.equal(await cardTroubleAlert(tell, 'empty', { reference: 'J-7', what: 'Deposit' }), true);
  assert.equal(await cardTroubleAlert(tell, 'not_loaded', { reference: 'J-7' }), true);
  for (const bad of ['constructor', 'my card is 4111', null, { toString: () => 'empty' }]) assert.equal(await cardTroubleAlert(tell, bad, { reference: 'J-7' }), false);
  assert.deepEqual(asked.map((r) => [r.key, r.reference]), [['J-7', 'J-7'], ['J-7', 'J-7']]);
  assert.match(asked[0]!.reason, /stayed empty/);
  let status = 'open'; const db = { async rpc() { return { reference: 'J-9', reason: null, status }; } } as unknown as PaymentsDb;
  assert.equal(await payLinkTrouble(db, 'b'.repeat(64), 'empty', tell), true); assert.equal(asked[2]!.key, 'J-9');
  status = 'paid'; assert.equal(await payLinkTrouble(db, 'b'.repeat(64), 'empty', tell), false, 'a payment that is done needs nobody');
  assert.equal(await payLinkTrouble({ async rpc() { throw new Error('away'); } }, 'b'.repeat(64), 'empty', tell), false);
});

// ---- the browser part, on a small stand-in for the page
class Node0 {
  tag: string; kids: Node0[] = []; attrs: Record<string, string> = {}; dataset: Record<string, string> = {}; id = ''; type = ''; own = ''; onclick: (() => void) | null = null; src = ''; nonce = '';
  style: Record<string, string> = {}; onload: (() => void) | null = null; onerror: (() => void) | null = null; parent: Node0 | null = null; on: Record<string, (e: unknown) => void> = {};
  constructor(tag: string) { this.tag = tag; }
  set textContent(s: string) { this.own = s; this.kids = []; }
  get textContent(): string { return this.own + this.kids.map((k) => k.textContent).join(''); }
  setAttribute(k: string, v: string) { this.attrs[k] = v; }
  append(...n: Node0[]) { for (const x of n) { x.parent = this; this.kids.push(x); } }
  appendChild(n: Node0) { this.append(n); if (n.tag === 'script') queueMicrotask(() => { if (blocked) n.onerror?.(); else n.onload?.(); }); }
  remove() { if (this.parent) this.parent.kids = this.parent.kids.filter((x) => x !== this); }
  addEventListener(k: string, h: (e: unknown) => void) { this.on[k] = h; }
  showModal() { /* shown */ } close() { /* closed */ }
  all(tag: string): Node0[] { return this.kids.flatMap((k) => [...(k.tag === tag ? [k] : []), ...k.all(tag)]); }
}
let blocked = false;
function browser(t: TestContext) {
  const body = new Node0('body'), posts: string[] = [], handlers: Record<string, (e: unknown) => void> = {}; let opened = 0;
  const g = globalThis as unknown as Record<string, unknown>, before = { document: g.document, window: g.window, location: g.location };
  t.after(() => { Object.assign(g, before); });
  g.document = { createElement: (x: string) => new Node0(x), querySelector: () => null, head: new Node0('head'), body, addEventListener() { /* none */ }, removeEventListener() { /* none */ } };
  g.window = { AirwallexComponentsSDK: { async init() { return null; }, async createElement() { opened++; return { mount() { /* empty box */ }, on(e: string, h: (ev: unknown) => void) { handlers[e] = h; } }; } } };
  g.location = { pathname: '/pay/x', reload() { /* page */ } };
  t.mock.method(globalThis, 'fetch', async (u: string, i: { body: string }) => { posts.push(`${u} ${i.body}`); return Response.json({ ok: true, id: 'int_1', status: 'requires_capture' }); });
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: START });
  const settle = async () => { for (let n = 0; n < 20; n++) await Promise.resolve(); };
  return { body, posts, handlers, opened: () => opened, settle, dialog: () => body.kids.find((k) => k.tag === 'dialog') };
}
const token = (intent: string, left?: number) => dropInToken({ env: 'demo', intent, secret: 's', currency: 'CAD', mode: 'manual', save: false, customer: null, ...(left === undefined ? {} : { left }) });
const told: string[] = []; let loads = 0;
const look: AirwallexLook = { brand: 'Testbrand', color: '#000000', onTrouble: (w) => { told.push(w); }, reload: () => { loads++; } };

test('a script that does not load is told to staff once a page, however often the person tries', async (t) => {
  const b = browser(t); blocked = true;
  await assert.rejects(payWithAirwallex(token('int_0'), look)); await assert.rejects(payWithAirwallex(token('int_0'), look));
  blocked = false; assert.deepEqual(told, ['not_loaded']); assert.equal(b.dialog(), undefined);
});

test('an old page never opens the box: it says so, and the time runs from when the page first had the form', async (t) => {
  const b = browser(t); const tk = token('int_1', 10 * MIN);
  const first = payWithAirwallex(tk, look); await b.settle();
  assert.equal(b.opened(), 1); b.dialog()!.all('button')[0]!.onclick!();
  assert.deepEqual(await first, { ok: false, error: 'The payment window was closed. Nothing was charged.' });
  t.mock.timers.tick(10 * MIN);
  const late = await payWithAirwallex(tk, look);
  assert.deepEqual([late.ok, late.code, b.opened(), b.dialog()], [false, 'lapsed', 1, undefined]);
  assert.match(late.error!, /Nothing was charged/);
  assert.equal((await payWithAirwallex('not a token', look)).code, 'lapsed');
});

test('an empty box says so after 15 seconds with one button, and staff hear of it once', async (t) => {
  const b = browser(t); told.length = 0;
  for (let n = 0; n < 2; n++) {
    const r = payWithAirwallex(token('int_2'), look); await b.settle();
    t.mock.timers.tick(READY_WAIT_MS - 1); assert.doesNotMatch(b.dialog()!.textContent, /did not open/);
    t.mock.timers.tick(1); assert.match(b.dialog()!.textContent, /did not open\. Nothing was charged/);
    const buttons = b.dialog()!.all('button').filter((x) => x.textContent === LOAD_AGAIN); assert.equal(buttons.length, 1);
    buttons[0]!.onclick!(); assert.equal((await r).code, 'empty');
  }
  assert.deepEqual([told, loads], [['empty'], 2]);
});

test('a form that opens, also late, takes the message away; a declined card is not told to staff; the payment goes on', async (t) => {
  const b = browser(t); told.length = 0;
  const r = payWithAirwallex(token('int_3'), look); await b.settle();
  t.mock.timers.tick(READY_WAIT_MS + 1); b.handlers.ready!({}); assert.doesNotMatch(b.dialog()!.textContent, /did not open/);
  b.handlers.error!({ detail: { error: { code: 'issuer_declined', message: 'The card was declined' } } });
  b.handlers.success!({}); assert.deepEqual(await r, { ok: true, id: 'int_1', status: 'requires_capture' });
  const quick = payWithAirwallex(token('int_4'), look); await b.settle(); b.handlers.ready!({});
  t.mock.timers.tick(60 * MIN); assert.doesNotMatch(b.dialog()!.textContent, /did not open|Loading/);
  b.handlers.error!({ detail: { error: { message: 'client_secret is expired' } } });
  assert.equal((await quick).code, 'lapsed'); assert.deepEqual(told, []);
});
