import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInternalHandler, ApiFailure, healthPayload, MemoryIdempotency, once, type Route } from './handler.ts';
import { signRequest, verifySignature, SKEW_S } from './sign.ts';
import { decodeCursor, encodeCursor, page, parseLimit, plainSentence } from './envelope.ts';
import { checkShape, CUSTOMER, ORDER } from './schemas.ts';
import { runConformance, report } from './conformance.ts';
import { parseStaffSync, staffCalls, staffRoutes } from './staff-routes.ts';
import { FakeHub } from '../sso/fake-hub.ts';
import { HubKeys } from '../sso/verify.ts';

const SECRET = 's'.repeat(40), OTHER = 'o'.repeat(40);

test('signing: a good request verifies; stale, tampered, unknown key and missing secret fail closed', () => {
  const body = JSON.stringify({ a: 1 });
  const h = signRequest({ keyId: 'hub-to-x-2026a', secret: SECRET, method: 'POST', pathAndQuery: '/internal/v1/actions?x=1', body, now: 1_000_000_000_000 });
  const v = (over: Partial<Parameters<typeof verifySignature>[0]> = {}) => verifySignature({ headers: (n) => h[n], method: 'POST', pathAndQuery: '/internal/v1/actions?x=1', body, keys: { 'hub-to-x-2026a': SECRET }, now: 1_000_000_000_000, ...over });
  assert.deepEqual(v(), { ok: true, keyId: 'hub-to-x-2026a' });
  assert.equal(v({ body: body + ' ' }).ok, false, 'body tampered');
  assert.equal(v({ pathAndQuery: '/internal/v1/actions?x=2' }).ok, false, 'query tampered');
  assert.equal(v({ method: 'GET' }).ok, false, 'method tampered');
  assert.deepEqual(v({ now: 1_000_000_000_000 + (SKEW_S + 1) * 1000 }), { ok: false, reason: 'stale_timestamp' });
  assert.deepEqual(v({ keys: { 'hub-to-x-2026a': OTHER } }), { ok: false, reason: 'bad_signature' });
  assert.deepEqual(v({ keys: {} }), { ok: false, reason: 'unknown_key' });
  assert.deepEqual(v({ keys: { 'hub-to-x-2026a': undefined } }), { ok: false, reason: 'no_secret' }, 'fails closed');
  assert.deepEqual(v({ keys: { 'hub-to-x-2026a': '' } }), { ok: false, reason: 'no_secret' });
  assert.equal(v({ keys: { 'hub-to-x-2026a': SECRET, 'hub-to-x-2026b': OTHER } }).ok, true, 'two key ids during a rotation');
  assert.equal(v({ keys: { ['__proto__']: 'x' } as never }).ok, false);
});

test('envelope helpers', () => {
  assert.equal(parseLimit(null), 50); assert.equal(parseLimit('10'), 10); assert.equal(parseLimit('9999'), 200); assert.equal(parseLimit('-3'), 50); assert.equal(parseLimit('abc'), 50);
  const c = encodeCursor({ t: '2026-01-01', id: 'a' });
  assert.deepEqual(decodeCursor(c), { t: '2026-01-01', id: 'a' }); assert.equal(decodeCursor('%%%'), null);
  const p = page([1, 2, 3], 2, (n) => ({ n })); assert.deepEqual(p.rows, [1, 2]); assert.deepEqual(decodeCursor(p.next), { n: 2 });
  assert.equal(page([1], 2, (n) => n).next, null);
  assert.equal(plainSentence('Order paid'), true); assert.equal(plainSentence('Refund for a@b.test'), false); assert.equal(plainSentence('Call 416 555 0142'), false);
});

test('schemas flag a missing field, a wrong kind and a non-integer cents value', () => {
  const ok = { id: '1', kind: 'order', number: 'Z-1', status: 'paid', status_group: 'done', placed_at: '2026-11-01T10:00:00Z', starts_at: null, ends_at: null, customer_id: null, customer_name: null, total_cents: 100, paid_cents: 100, balance_cents: 0, currency: 'CAD', assignee_staff_id: null, url: null };
  assert.deepEqual(checkShape(ok, ORDER), []);
  assert.ok(checkShape({ ...ok, total_cents: 10.5 }, ORDER).some((p) => /integer/.test(p)));
  assert.ok(checkShape({ ...ok, placed_at: 'yesterday' }, ORDER).length);
  const { id: _id, ...noId } = ok; assert.ok(checkShape(noId, ORDER).some((p) => /id: missing/.test(p)));
});

test('a customer may carry the company they call for; a business that does not send it still conforms', () => {
  const c = { id: '1', kind: 'client', name: 'Robin Sample', since: null, orders_count: 0, lifetime_cents: 0, currency: 'CAD', last_order_at: null, open_orders: 0, consent: {}, flags: [], url: null };
  assert.deepEqual([checkShape(c, CUSTOMER), checkShape({ ...c, company: null }, CUSTOMER), checkShape({ ...c, company: 'Example Property Ltd' }, CUSTOMER)], [[], [], []]);
  assert.ok(checkShape({ ...c, company: 7 }, CUSTOMER).length);
});

test('idempotency: the same key runs once', async () => {
  const store = new MemoryIdempotency(); let runs = 0;
  const a = await once(store, 'k1', async () => ({ n: ++runs })), b = await once(store, 'k1', async () => ({ n: ++runs }));
  assert.deepEqual(a, b); assert.equal(runs, 1);
  await assert.rejects(() => once(store, null, async () => 1), ApiFailure);
});

test('a handler built on the kit passes the conformance test', async () => {
  const hub = await FakeHub.create();
  const server = await hub.listen({ staff: { id: 'u', email: 'a@example.test', name: 'A', role: 'finance' }, redirects: {} });
  try {
    const row = { id: '1', created_at: '2026-11-01T10:00:00Z', status: 'new', source: 'form', name: 'A', has_email: true, has_phone: false, assignee_staff_id: null, last_contact_at: null, next_step: null, value_cents: null, currency: 'CAD', customer_id: null, url: null };
    const list = (rows: unknown[]): Route => ({ async handle(ctx) { const from = ctx.cursor ? ctx.limit : 0; const all = rows.slice(from, from + ctx.limit + 1); const keep = all.slice(0, ctx.limit); return { data: keep, next_cursor: all.length > ctx.limit ? 'next' : null }; } });
    const days = [{ day: '2026-11-01', currency: 'CAD', gross_cents: 100, refunds_cents: 0, fees_cents: 3, net_cents: 97, payouts_cents: 0, outstanding_cents: 0, orders_count: 1, average_order_cents: 100, by_method: { card: 100 } }];
    const staff = new Map<string, string>(), mv = new Map<string, number>(), ended: string[] = [];
    const people: Route = { handle: async () => ({ data: [...staff].map(([staff_id, role]) => ({ staff_id, role, functions: [], last_active_at: null, open_todos: 0, on_shift: false })) }) };
    const internal = createInternalHandler({
      slug: 'zillions', schemaMarker: '0007', keys: { 'hub-to-zillions-2026a': SECRET }, hubKeys: new HubKeys(server.url),
      routes: {
        'GET /health': { handle: async () => ({ data: healthPayload({ slug: 'zillions', version: 'abc', schema: '0007', dbSchema: '0007' }) }) },
        'GET /meta': { handle: async () => ({ data: { biz: 'zillions', name: 'Zillions', roles: [{ role: 'admin' }, { role: 'sales' }], order_kinds: ['order'], lead_statuses: ['new'], order_statuses: ['paid'], actions: [], metrics: [] } }) },
        'GET /changes': { handle: async () => ({ data: { todos: [], alerts: [], activity: [], counts: { open_todos: 0 } } }) },
        'GET /todos': list([]), 'GET /alerts': list([]), 'GET /activity': list([]), 'GET /orders': list([]), 'GET /staff': people,
        'GET /leads': list([row, { ...row, id: '2' }]),
        'GET /money/summary': { actor: true, roles: ['finance', 'admin'], handle: async () => ({ data: { ...days[0], day: undefined } }) },
        'GET /money/days': { handle: async () => ({ data: days }) },
        'GET /customers/changes': { handle: async () => ({ data: [] }) },
        ...staffRoutes({
          mv: async (id) => mv.get(id) ?? null,
          save: async (p) => { mv.set(p.staff_id, p.mv!); if (p.status === 'active') staff.set(p.staff_id, p.role!); else staff.delete(p.staff_id); },
          endPerson: async (id, before) => { ended.push(before ? `${id} before ${before.toISOString()}` : id); }, endSession: async (sid) => { ended.push(sid); }
        }),
        'POST /actions': { actor: true, handle: async (ctx) => { if (!ctx.idempotencyKey) throw new ApiFailure(400, 'idempotency_key_required', 'Idempotency-Key header is required.'); return { data: { ok: true } }; } }
      }
    });
    const money = await hub.actor({ aud: 'zillions', staffId: 'u1', role: 'finance' });
    const noMoney = await hub.actor({ aud: 'zillions', staffId: 'u2', role: 'support' });
    const checks = await runConformance({ fetcher: internal, key: { id: 'hub-to-zillions-2026a', secret: SECRET }, otherKey: { id: 'hub-to-cleanguys-2026a', secret: OTHER }, actors: { money, noMoney } });
    const r = report(checks);
    assert.equal(r.failed, 0, r.text);
    assert.ok(r.passed > 30);
    assert.ok(ended.length >= 2, 'the sessions of who left end with them, also when only the sync arrives');
    const say = async (c: { path: string; body: unknown }) => { const path = `/internal/v1${c.path}`, text = JSON.stringify(c.body); return (await internal(new Request(`http://x${path}`, { method: 'POST', body: text, headers: { 'content-type': 'application/json', ...signRequest({ keyId: 'hub-to-zillions-2026a', secret: SECRET, method: 'POST', pathAndQuery: path, body: text }) } }))).status; };
    const robin = { staff_id: '22222222-2222-4222-8222-222222222222', email: 'r@example.test', name: 'Robin', role: 'sales', mv: 9, status: 'active' as const };
    const calls = staffCalls(robin, { before: '2026-11-01T10:00:00.5Z' });
    assert.deepEqual(calls.map((c) => c.path), ['/staff/revoke', '/staff/sync']);
    for (const c of calls) assert.equal(await say(c), 200);
    assert.equal(ended.at(-1), `${robin.staff_id} before 2026-11-01T10:00:00.500Z`, 'a new authenticator ends what is from before it');
    const n = ended.length;
    for (const c of staffCalls({ ...robin, mv: 8, status: 'ended' }).slice(0, 1)) assert.equal(await say(c), 200);
    assert.ok(staff.has(robin.staff_id) && ended.length === n, 'an older message changes nothing');
    staff.delete(robin.staff_id);
    // a business that answers 200 and does nothing, or that misses a route, is found out
    const swap = (path: string, answer: () => Response) => async (req: Request) => (new URL(req.url).pathname.endsWith(path) ? answer() : internal(req));
    const failing = async (fetcher: (r: Request) => Promise<Response>, staffId?: string) => (mv.clear(), await runConformance({ fetcher, key: { id: 'hub-to-zillions-2026a', secret: SECRET }, actors: { money, noMoney }, staffId })).filter((c) => !c.ok).map((c) => c.name);
    const KNOWN = '11111111-1111-4111-8111-111111111111'; staff.set(KNOWN, 'sales');
    assert.deepEqual(await failing(internal, KNOWN), []);
    assert.equal(staff.get(KNOWN), 'sales', 'let back in with the role they had');
    assert.deepEqual(await failing(swap('/staff/sync', () => Response.json({ data: { ok: true } })), KNOWN), ['a person who left is off GET /staff at once', 'an older message (a lower mv) does not bring them back', 'POST /staff/sync refuses a message it cannot read']);
    assert.ok((await failing(swap('/staff/sync', () => Response.json({ error: { code: 'not_found' } }, { status: 404 })))).includes('POST /staff/sync takes one flat person'));
    assert.ok((await failing(swap('/staff/revoke', () => Response.json({ error: { code: 'bad_request' } }, { status: 400 })))).includes('POST /staff/sync and /staff/revoke take a person who left, by staff_id'));
    // the live map is optional: missing passes, a wrong shape or an email in it does not
    const withMap = (data: unknown) => async (req: Request) => (new URL(req.url).pathname.endsWith('/live-map') ? Response.json({ data, next_cursor: null, as_of: '2026-11-01T10:00:00Z' }) : internal(req));
    const ran = async (data: unknown) => (mv.clear(), await runConformance({ fetcher: withMap(data), key: { id: 'hub-to-zillions-2026a', secret: SECRET }, actors: { money, noMoney } })).filter((c) => !c.ok).map((c) => c.name);
    const map = { at: '2026-11-01T10:00:00Z', stale: false, live_now: 0, today: 0, days: [], pins: [] as unknown[], unplaced: 0 };
    assert.deepEqual(await ran(map), []);
    assert.deepEqual(await ran({ ...map, pins: [{ title: 'a@example.test' }] }), ['live-map carries no email address']);
    assert.deepEqual(await ran({ rows: [] }).then((x) => x[0]), 'live-map has the documented fields');
    // what was agreed in a call: this handler has no such route (passes); one that takes anything, or anybody, does not
    const withSteps = (route: Route) => { const own = createInternalHandler({ slug: 'zillions', schemaMarker: '7', keys: { 'hub-to-zillions-2026a': SECRET }, hubKeys: new HubKeys(server.url), routes: { 'POST /calls/steps': route } });
      return async (req: Request) => (new URL(req.url).pathname.endsWith('/calls/steps') ? own(req) : internal(req)); };
    const steps = async (route: Route) => (mv.clear(), await runConformance({ fetcher: withSteps(route), key: { id: 'hub-to-zillions-2026a', secret: SECRET }, actors: { money, noMoney } })).filter((c) => !c.ok).map((c) => c.name);
    assert.deepEqual(await steps(callStepsRoute(async () => ({ taken: false, why: 'unknown' }))), []);
    assert.deepEqual(await steps(callStepsRoute(null)), []);
    assert.deepEqual(await steps(callStepsRoute(async () => ({ taken: true, item: 'AG-1' }))), ['calls.steps takes nothing for a number nobody has']);
    assert.deepEqual(await steps({ handle: async () => ({ data: { taken: false, why: null } }) }), ['POST /calls/steps refuses a number that is not in E.164 form']);
    // an actor minted for another business is refused
    const wrong = await hub.actor({ aud: 'cleanguys', staffId: 'u1', role: 'finance' });
    const res = await internal(new Request('http://x/internal/v1/money/summary', { headers: signRequest({ keyId: 'hub-to-zillions-2026a', secret: SECRET, method: 'GET', pathAndQuery: '/internal/v1/money/summary', actor: wrong }) }));
    assert.equal(res.status, 401);
  } finally { await server.close(); }
});

test('the staff sync reads one flat person, a list, and { staff: [...] }; one it cannot read refuses the whole call', () => {
  const p = { staff_id: '11111111-1111-4111-8111-11111111111A', email: 'Robin@Example.test', name: ' Robin ', role: 'sales', functions: ['refunds'], mv: 3, status: 'active' };
  const read = { ...p, staff_id: p.staff_id.toLowerCase(), email: 'robin@example.test', name: 'Robin' };
  assert.deepEqual([parseStaffSync(p), parseStaffSync([p]), parseStaffSync({ staff: [p] })], [[read], [read], [read]]);
  for (const body of [null, {}, [], { ...p, status: undefined }, { ...p, staff_id: 'x' }, [p, { ...p, status: 'gone' }]]) assert.throws(() => parseStaffSync(body), ApiFailure);
});

test('a rate limit of 600 a minute per key answers 429 with retry-after', async () => {
  const hub = await FakeHub.create();
  const server = await hub.listen({ staff: { id: 'u', email: 'a@example.test', name: 'A', role: 'x' }, redirects: {} });
  try {
    const internal = createInternalHandler({ slug: 'z', schemaMarker: '1', keys: { k: SECRET }, hubKeys: new HubKeys(server.url), rateLimitPerMinute: 3, routes: { 'GET /health': { handle: async () => ({ data: {} }) } } });
    const go = () => internal(new Request('http://x/internal/v1/health', { headers: signRequest({ keyId: 'k', secret: SECRET, method: 'GET', pathAndQuery: '/internal/v1/health' }) }));
    const codes = []; for (let i = 0; i < 5; i++) codes.push((await go()).status);
    assert.deepEqual(codes, [200, 200, 200, 429, 429]);
    const r = await go(); assert.ok(Number(r.headers.get('retry-after')) >= 1);
  } finally { await server.close(); }
});

import { callStepsRoute, parseCallSteps } from './call-steps.ts';
test('the steps of a call: only the steps and a short summary are kept', () => {
  const b = { event_id: '11111111-1111-4111-8111-111111111111', phone: '+15550100001', ended_at: '2027-01-02T15:00:00Z', summary: ' They want\n Friday. ', steps: ['Send the price.', '', 7, 'x'.repeat(900)], transcript: ['secret'], recordings: ['https://x'] };
  assert.deepEqual(parseCallSteps(b), { event_id: b.event_id, phone: b.phone, ended_at: '2027-01-02T15:00:00.000Z', summary: 'They want Friday.', steps: ['Send the price.', 'x'.repeat(200)] });
  for (const x of [null, [], { ...b, event_id: 'x' }, { ...b, phone: '555' }, { ...b, ended_at: 'soon' }, { ...b, summary: '', steps: [] }]) assert.throws(() => parseCallSteps(x));
});

import { parseApprovalAction, parseDoorCall, bridgeFailure } from './bridge.ts';
test('hub bridge: approval actions parse, a decline needs a reason', () => {
  assert.equal(parseApprovalAction({ action: 'todo.close' }), null);
  assert.deepEqual(parseApprovalAction({ action: 'approval.approve', target: { id: 'social_post:abc-1' } }), { id: 'social_post:abc-1', approve: true, reason: null });
  assert.throws(() => parseApprovalAction({ action: 'approval.decline', target: { id: 'review:1' } }), /why/);
  assert.equal(parseApprovalAction({ action: 'approval.decline', target: { id: 'review:1' }, reason: ' Off brand ' })?.reason, 'Off brand');
  assert.throws(() => parseApprovalAction({ action: 'approval.approve', target: { id: "x'; drop" } }));
  assert.throws(() => parseApprovalAction({ action: 'approval.approve', target: { id: 'refund:1' } }), /business portal/);
});
test('hub bridge: door calls are checked and private params dropped', () => {
  assert.deepEqual(parseDoorCall({ call: 'staff_read', name: 'visitors', params: { _via: 'x', q: 1 } }), { call: 'staff_read', name: 'visitors', params: { q: 1 } });
  assert.throws(() => parseDoorCall({ call: 'root', name: 'x' }));
  assert.throws(() => parseDoorCall({ call: 'staff_do', name: 'Bad-Name' }));
});
test('hub bridge: refusals map to API errors', () => {
  assert.equal(bridgeFailure('P0003', 'm').status, 409);
  assert.equal(bridgeFailure('42501', 'm').status, 403);
  assert.equal(bridgeFailure('42883', 'm').code, 'not_supported');
});
