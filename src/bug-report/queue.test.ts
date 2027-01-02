import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Outbox, Refused, type Finisher, type Result, type Sender } from '../uploads/core.ts';
import { BUG_REPORT, BUG_SHOT, bugBody, bugGroup, bugQueue, bugSend, type BugArgs } from './queue.ts';
import { bugId, createBugReportRoute, storedShots } from './route.ts';

const store = { claim: async () => [], put: async () => {}, del: async () => {}, wipe: async () => {} };
const later = () => new Promise((ok) => setTimeout(ok, 0));
const SAMPLE = '0f8fad5b-d9cb-469f-a165-70867728950e', PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4, 5, 6, 7, 8]);
const png = () => new Blob([PNG], { type: 'image/png' });
const report = { happened: 'The save button does nothing when I press it twice.', severity: 'annoying', portal: 'staff', page: '/staff/leads' };

test('without the two names, or with nobody signed in, the pictures go with the report as before', async () => {
  const send: Sender = async () => ({}), finish: Finisher = async () => {};
  assert.equal(bugQueue(undefined), null);
  const other = new Outbox({ senders: { photo: send }, finishers: { checkin: finish } }, { store }), half = new Outbox({ senders: { [BUG_SHOT]: send } }, { store }), whole = new Outbox({ senders: { [BUG_SHOT]: send }, finishers: { [BUG_REPORT]: finish } }, { store });
  for (const b of [other, half]) { await b.setUser('staff-1'); assert.equal(bugQueue(b), null); }
  assert.equal(bugQueue(whole), null, 'nobody is signed in to the queue');
  await whole.setUser('staff-1');
  assert.equal(bugQueue(whole), whole);
});

test('a report waits for its pictures, and stops at one that was refused', async () => {
  const saved: Array<[unknown, Result[]]> = [];
  let arrive: Array<() => void> = [];
  const box = new Outbox({ senders: { [BUG_SHOT]: (job) => new Promise((ok, no) => { arrive.push(() => (job.name === 'bad' ? no(new Refused('No.')) : ok({ shot: { path: job.name } }))); }) }, finishers: { [BUG_REPORT]: async (a, r) => { saved.push([a, r]); } } }, { store });
  await box.setUser('staff-1');
  const g = bugGroup(SAMPLE), add = (name: string) => box.add({ group: g, file: png(), name, sender: BUG_SHOT, args: { group: SAMPLE, kind: 'upload' } });
  assert.equal(bugSend(box, g), 'now', 'no pictures at all');
  add('a'); const bad = add('bad')!;
  await later();
  assert.equal(bugSend(box, g), 'later');
  arrive.forEach((f) => f()); arrive = []; await later(); await later();
  assert.equal(bugSend(box, g), 'stuck');
  box.remove(bad); add('b'); await later();
  box.finishWhenSent({ group: g, kind: BUG_REPORT, args: { ...report, group: SAMPLE }, label: 'Your bug report', href: '/staff/bug-reports' });
  assert.equal(saved.length, 0);
  arrive.forEach((f) => f()); await later(); await later(); await later();
  assert.deepEqual(saved.map(([, r]) => r.map((x) => (x.shot as { path: string }).path)), [['a', 'b']]);
  assert.equal(box.jobs.length, 0);
});

test('the route: one form as always, or pictures first, each person in their own folder, a retry once', async () => {
  const files = new Map<string, number>(), made: Array<Record<string, unknown>> = [], keys = new Map<string, unknown>();
  let who = 'staff-1', refuse = false;
  const rpc = async <T,>(fn: string, a: Record<string, unknown>) => {
    const k = `${a.p_owner} ${a.p_place} ${a.p_key}`;
    if (fn === 'upload_claim') return (keys.has(k) ? { state: 'done', answer: keys.get(k) } : { state: 'new', try: 1 }) as T;
    if (fn === 'upload_done') keys.set(k, a.p_answer);
    return a.p_answer as T;
  };
  const deps = { staff: async () => ({ id: who }), origin: 'https://site.test', portals: ['staff'], put: async (p: string, b: Uint8Array) => { files.set(p, b.length); },
    create: async (_: { id: string }, r: object) => { if (refuse) return { ok: false as const, message: 'That is 20 bug reports today.' }; made.push(r as Record<string, unknown>); return { ok: true as const, number: `BR-${made.length}` }; } };
  const POST = createBugReportRoute({ ...deps, rpc });
  const call = async (f: Record<string, string | Blob>, key?: string, to = POST) => { const fd = new FormData(); for (const [k, v] of Object.entries(f)) fd.append(k, v as string); const r = await to(new Request('https://site.test/api/bug-report', { method: 'POST', body: fd, headers: key ? { 'idempotency-key': key } : {} })); return { status: r.status, body: (await r.json()) as { ok: boolean; message?: string; data?: Result } }; };
  // as always
  assert.deepEqual((await call({ report: JSON.stringify({ ...report, auto_shot: true }), shot: png() })).body, { ok: true, data: { number: 'BR-1' } });
  assert.deepEqual((made[0]!.screenshots as Array<{ kind: string }>).map((s) => s.kind), ['auto']);
  assert.equal((await call({ shot: png(), group: SAMPLE }, SAMPLE, createBugReportRoute(deps))).status, 400, 'a brand without the queue');
  // pictures first: the same picture sent again is stored once
  const one = '1f8fad5b-d9cb-469f-a165-70867728950e', first = await call({ shot: png(), group: SAMPLE, kind: 'auto' }, one);
  assert.deepEqual((await call({ shot: png(), group: SAMPLE, kind: 'auto' }, one)).body, first.body);
  assert.equal(files.size, 2);
  assert.equal((await call({ shot: new Blob(['<svg/>'], { type: 'image/png' }), group: SAMPLE }, '2f8fad5b-d9cb-469f-a165-70867728950e')).status, 400);
  const args: BugArgs = { ...report, group: SAMPLE }, body = { report: JSON.stringify(bugBody(args, [first.body.data!])) };
  refuse = true; assert.deepEqual([(await call(body)).status, made.length], [422, 1]);
  refuse = false;
  assert.deepEqual([(await call(body)).body.data, (await call(body)).body.data, made.length], [{ number: 'BR-2' }, { number: 'BR-2' }, 2]);
  assert.equal(made[1]!.id, bugId('staff-1', SAMPLE));
  assert.match((made[1]!.screenshots as Array<{ path: string }>)[0]!.path, new RegExp(`^bug-reports/${made[1]!.id}/[0-9a-f-]{36}\\.png$`));
  // the database's own refusal is final and in its words, any other error is tried again; only the pictures of this form go
  const dropped: string[] = [], failing = (code: string, message: string) => createBugReportRoute({ ...deps, rpc, drop: async (p) => { dropped.push(p); }, create: async () => { throw Object.assign(new Error(message), { code }); } });
  const form = () => ({ report: JSON.stringify({ ...report, group: '3f8fad5b-d9cb-469f-a165-70867728950e', stored: [first.body.data!.shot] }), shot: png() }), before = new Set(files.keys());
  const full = await call(form(), undefined, failing('54000', 'That is 20 bug reports today'));
  assert.deepEqual([full.status, full.body.message, dropped], [422, 'That is 20 bug reports today', [...files.keys()].filter((p) => !before.has(p))]);
  assert.equal((await call(form(), undefined, failing('22023', 'Choose how bad it is'))).status, 422);
  assert.deepEqual([(await call(form(), undefined, failing('53300', 'too many connections'))).status, (await call(form(), undefined, failing('22023', 'invalid input value for enum x'))).status, dropped.length], [503, 503, 2]);
  // another person naming the same pictures gets none of them
  who = 'staff-2'; await call(body);
  assert.deepEqual(made[2]!.screenshots, []);
  assert.deepEqual(storedShots('x', 'nothing'), []);
});
