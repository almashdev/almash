import { createUnsent } from './app.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AGAIN, CALL_TAPS, callTap, cleanContact, contactFrom, formatPhone, gateTotals, gateWords, heldLine, LOST, nextLine, RESULTS, phoneOf, photoLocked, sourceWords } from './model.ts';
import { createLeadsRoute, leadOp, type LeadsDeps } from './server.ts';

test('only a complete contact is kept', () => {
  assert.deepEqual(cleanContact({ name: ' Ann  Lee ', email: 'Ann@Example.test', phone: '(555) 010-0134' }), { name: 'Ann Lee', email: 'ann@example.test', phone: '+15550100134' });
  assert.deepEqual(cleanContact({ name: 'A', email: 'ann@', phone: '555 010' }), {});
  assert.deepEqual(cleanContact({ name: 'see https://x.test' }), {});
  assert.equal(phoneOf('1111111111'), undefined);
  assert.equal(phoneOf('+44 20 7946 0000'), '+442079460000');
  const f: Record<string, string> = { first: 'Ann', last: 'Lee', mail: 'a@example.test' };
  assert.deepEqual(contactFrom((k) => f[k], { name: ['first', 'last'], email: 'mail' }), { name: 'Ann Lee', email: 'a@example.test' });
});
test('a number is written the way people read it', () => {
  assert.equal(formatPhone('1555010'), '(155) 501-0'); assert.equal(formatPhone('15550100134'), '(555) 010-0134'); assert.equal(formatPhone('+44 20x'), '+44 20'); assert.equal(formatPhone(''), '');
});
test('the box starts after the free photos and never on an item with only those', () => {
  const r = { photos: true, dates: false, free: 4, skip: true };
  assert.deepEqual([0, 3, 4, 7].map((i) => photoLocked(i, 8, r)), [false, false, true, true]);
  assert.equal(photoLocked(3, 4, r), false); assert.equal(photoLocked(6, 8, { ...r, photos: false }), false); assert.equal(photoLocked(0, 3, { ...r, free: 0 }), false);
});
test('words: the source, who holds it, what is next, the brand in the offers line', () => {
  assert.equal(sourceWords({ source: 'unfinished_form', form: 'signup' }, { signup: 'Create an account' }), 'Create an account, not sent');
  assert.equal(sourceWords({ source: 'phone_box', form: 'photo_box' }), 'Phone box on the photos'); assert.equal(sourceWords({ source: 'website', form: 'contact' }), 'Contact form'); assert.equal(sourceWords({ source: 'newsletter', form: 'contact' }), 'Contact form, Newsletter');
  const now = Date.parse('2026-12-25T12:00:00Z');
  assert.equal(heldLine({ owner: null }, now), 'Free to take'); assert.equal(heldLine({ owner: 'Sam', claim_until: '2026-12-25T12:09:00Z' }, now), 'Sam, 9 min left to make contact');
  assert.equal(nextLine({ follow_up_at: '2026-12-25T11:00:00Z' }, now), 'Contact them now'); assert.equal(nextLine({ follow_up_at: '2026-12-25T11:00:00Z', status: 'won' }, now), null);
  assert.match(gateWords('Shop A').offers, /Shop A/);
  assert.deepEqual(gateTotals([{ day: 'a', gate: 'photos', shown: 3, given: 1, skipped: 1, closed: 1 }, { day: 'b', gate: 'photos', shown: 2, given: 1, skipped: 0, closed: 0 }]), { shown: 5, given: 2, skipped: 1, closed: 1 });
});

const MARK = '00000000-0000-4000-8000-000000000001';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36';
function route(over: Partial<LeadsDeps> = {}) {
  const calls: Array<[string, Record<string, unknown>]> = [], told: string[] = [];
  const r = createLeadsRoute({ rpc: async <T,>(n: string, p: Record<string, unknown>) => { calls.push([n, p]); return { id: 'l1', new: true } as T; }, forms: { contact: { finish: true }, shop: { finish: false } }, visitor: async () => 'v1', account: async () => null, limit: async () => true, onLead: async (id, f) => { told.push(`${id}:${f}`); }, ...over });
  const send = (body: unknown, h: Record<string, string> = {}) => r.POST(new Request('https://a.test/api/leads', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { 'user-agent': UA, 'sec-fetch-site': 'same-origin', ...h } }));
  return { r, calls, told, send };
}
test('the route keeps the contact and nothing else that was typed', async () => {
  const { calls, send } = route();
  assert.equal((await send({ op: 'typed', mark: MARK, form: 'contact', page: '/contact?x=1', name: 'Ann Lee', email: 'ann@example.test', message: 'secret', phone: '55' })).status, 204);
  assert.deepEqual(calls, [['lead_typed', { browser: MARK, visitor: 'v1', account_id: null, form: 'contact', about: '/contact', finish: true, name: 'Ann Lee', email: 'ann@example.test' }]]);
  await send({ op: 'typed', mark: MARK, form: 'shop', email: 's@example.test' }); assert.equal(calls[1]![1].finish, false);
});
test('another site, a robot, an unknown form, no mark, staff and a person past the limit write nothing', async () => {
  const typed = { op: 'typed', mark: MARK, form: 'contact', email: 'ann@example.test' };
  const { calls, send } = route();
  assert.equal((await send(typed, { 'sec-fetch-site': 'cross-site' })).status, 403);
  assert.equal((await send(typed, { 'user-agent': 'curl/8.0' })).status, 204);
  await send({ ...typed, form: 'toString' }); await send({ ...typed, mark: 'x' }); assert.equal((await send('{')).status, 400); assert.equal((await send('x'.repeat(5000))).status, 400);
  assert.equal(calls.length, 0);
  for (const over of [{ staff: async () => true }, { limit: async () => false }]) { const x = route(over); await x.send(typed); assert.equal(x.calls.length, 0); }
});
test('the phone box: a real number is a lead and the team is told; offers only when ticked', async () => {
  const { calls, told, send } = route();
  assert.equal((await send({ op: 'phone', mark: MARK, kind: 'photos', phone: '555', page: '/listing/a' })).status, 400);
  assert.deepEqual(await (await send({ op: 'phone', mark: MARK, kind: 'photos', phone: '(555) 010-0134', offers: 'yes', page: '/listing/a' })).json(), { ok: true });
  assert.deepEqual([calls[0]![0], calls[0]![1].phone, calls[0]![1].offers, calls[0]![1].about], ['lead_phone', '+15550100134', false, '/listing/a']);
  assert.deepEqual(told, ['l1:photo_box']);
  const limited = route({ limit: async () => false }); assert.equal((await limited.send({ op: 'phone', mark: MARK, kind: 'photos', phone: '(555) 010-0134' })).status, 429);
  const gone = route({}); await gone.send({ op: 'forget', mark: MARK });
  assert.deepEqual(gone.calls, [['lead_forget', { browser: MARK }]]);
  const broken = route({ rpc: async () => { throw new Error('down'); } }); assert.equal((await broken.send({ op: 'phone', mark: MARK, kind: 'photos', phone: '(555) 010-0134' })).status, 503);
});
test('a signed-in person is never asked', async () => {
  const get = async (o: Partial<LeadsDeps>) => (await route(o).r.GET(new Request('https://a.test/api/leads'))).json();
  assert.deepEqual(await get({ account: async () => 'a1' }), { pass: true }); assert.deepEqual(await get({}), { pass: false }); assert.deepEqual(await get({ account: async () => { throw new Error('down'); } }), { pass: false });
});

test('a call in one tap', () => {
  for (const t of CALL_TAPS) {
    assert.ok(RESULTS.some(([k]) => k === t.result)); assert.ok(AGAIN.some(([k]) => k === t.again)); assert.equal(t.result === 'lost', LOST.some(([k]) => k === t.lost_why));
  }
  const id = '00000000-0000-4000-8000-000000000001', f = new Map([['id', id], ['tap', 'no_answer'], ['note', ' Rings out ']]);
  assert.deepEqual(callTap(f), { id, how: 'call', result: 'no_answer', again: '240', lost_why: '', note: 'Rings out' });
  assert.equal(callTap(new Map([['id', id], ['tap', 'won']])), null);
  assert.equal(callTap(new Map([['id', 'x'], ['tap', 'reached']])), null);
});

test('a form in a phone app: only a complete contact is saved, in order, and never against the person\'s choice', async () => {
  const kept: { mark: string | null } = { mark: null }, out: Array<Record<string, unknown>> = [];
  let ok = true;
  const u = createUnsent({ read: async () => kept.mark, keep: async (m) => { kept.mark = m; }, id: () => MARK_APP, allowed: () => ok,
    post: async (b) => { await new Promise((r) => setTimeout(r, b.op === 'typed' ? 20 : 0)); out.push(b); } });
  await u.sent('contact'); await u.typed('contact', '/contact', { name: 'Ana Test', email: 'ana@' });
  assert.deepEqual([out.length, kept.mark], [0, null]);   // nothing complete: no mark, no call
  void u.typed('contact', '/contact', { name: 'Ana Test', email: 'Ana@Example.com' }); await u.sent('contact');
  assert.deepEqual(out, [{ mark: MARK_APP, op: 'typed', form: 'contact', about: '/contact', name: 'Ana Test', email: 'ana@example.com' }, { mark: MARK_APP, op: 'sent', form: 'contact' }]);
  ok = false; await u.typed('contact', null, { email: 'ana@example.com' }); await u.forget();
  assert.deepEqual(out.slice(2), [{ mark: MARK_APP, op: 'forget' }]);
});
const MARK_APP = '0f8fad5b-d9cb-469f-a165-70867728950e';

test('a site\u2019s public item page keeps its id; every other path has it masked', async () => {
  const id = 'ef2e4cf1-2b97-494d-ad20-33481bf3dc1e', seen: unknown[] = [];
  const d = { rpc: async (_n: string, p: Record<string, unknown>) => { seen.push(p.about); return { ok: true }; }, forms: {}, visitor: async () => 'v', account: async () => null, limit: async () => true, publicPage: /^\/ask\/[0-9a-f-]{36}$/ } as unknown as LeadsDeps;
  for (const about of [`/ask/${id}`, `/pay/${id}`]) await leadOp(d, { mark: id, op: 'look', about });
  assert.deepEqual(seen, [`/ask/${id}`, '/pay/private']);
});
