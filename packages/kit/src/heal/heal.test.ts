import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crawlerVerdict, tickWithHeal } from './index.ts';

test('the tick reports, runs a rerun once, then heals', async () => {
  const ran: string[] = []; const reports: string[][] = []; const plans: string[][] = []; let healed = 0;
  const jobs = [{ name: 'a', every: 1, run: async () => { ran.push('a'); } }, { name: 'b', every: 60, run: async () => { ran.push('b'); } }];
  const now = new Date('2026-11-27T10:01:00Z');
  const out = await tickWithHeal(jobs, { report: async (r, plan) => { plans.push(plan); reports.push(r.map((x) => x.name)); return reports.length === 1 ? ['b'] : []; }, heal: async () => { healed++; } }, now, 0, undefined, jobs);
  assert.deepEqual(ran, ['a', 'b']);
  assert.deepEqual(reports, [['a'], ['b']]);
  assert.deepEqual(plans, [['a', 'b'], ['a', 'b']]); // every job, also one that was not due
  assert.equal(healed, 1);
  assert.equal(out.at(-1)?.name, 'heal');
});

test('a run of one job sends the full plan, or none: the failures of the others stay', async () => {
  const jobs = ['a', 'b'].map((name) => ({ name, run: async () => {} })), plans: string[][] = [];
  const db = { report: async (_: unknown, plan: string[]) => { plans.push(plan); return []; }, heal: async () => {} };
  await tickWithHeal(jobs.slice(0, 1), db);
  await tickWithHeal(jobs.slice(0, 1), db, new Date(), 0, undefined, jobs);
  assert.deepEqual(plans, [[], ['a', 'b']]);
});

test('a failing engine never stops the tick', async () => {
  const out = await tickWithHeal([{ name: 'a', run: async () => {} }], { report: async () => { throw new TypeError('db down'); }, heal: async () => {} });
  assert.deepEqual(out.map((r) => [r.name, r.ok]), [['a', true], ['heal', false]]);
});

test('the crawler line says quiet, well or how many failed', () => {
  const none = { last_minute: null, day: [], days: [], failing: [] };
  assert.match(crawlerVerdict(none), /^No crawler visit/);
  const ok = { ...none, day: [{ engine: 'google' as const, hits: 90, e5xx: 0, down: 0, app: 0, slow: 0, avg_ms: 50 }] };
  assert.equal(crawlerVerdict(ok), '90 crawler visits in the last 24 hours, no server error, none slow.');
  const bad = { ...none, day: [{ engine: 'google' as const, hits: 90, e5xx: 1, down: 1, app: 0, slow: 2, avg_ms: 50 }, { engine: 'bing' as const, hits: 10, e5xx: 2, down: 0, app: 2, slow: 0, avg_ms: 80 }] };
  assert.equal(crawlerVerdict(bad), '100 crawler visits in the last 24 hours: 3 server errors, 2 slow answers (5 seconds or more).');
});

test('a daily job that lost its minute runs at the next tick, once, also after a restart', async () => {
  const last = Symbol.for('almash.kit.last-tick'), g = globalThis as unknown as Record<symbol, number | undefined>;
  const ran: string[] = [], at = (t: string) => new Date(`2027-01-02T${t}Z`);
  const job = (name: string, o: object) => ({ name, run: async () => { ran.push(name); }, ...o });
  const jobs = [job('day', { every: 1440 }), job('hour', { every: 60 }), job('nine', { dailyAt: '09:00' }), job('minute', {})];
  const db = { report: async () => [], heal: async () => {} };
  const go = async (t: string, d: object = {}) => { ran.length = 0; await tickWithHeal(jobs, { ...db, ...d }, at(t)); return ran.join(' '); };
  g[last] = undefined; assert.equal(await go('08:59:00'), 'minute');
  assert.equal(await go('09:03:10'), 'nine minute'); // a slow tick took 9:00 to 9:02
  assert.equal(await go('09:04:00'), 'minute');
  g[last] = undefined; assert.equal(await go('09:02:00', { lastTick: async () => at('08:58:59').toISOString() }), 'nine minute'); // a release
  assert.equal(await go('09:03:00', { lastTick: async () => { throw new Error('asked once only'); } }), 'minute');
  g[last] = undefined; assert.equal(await go('09:02:00', { lastTick: async () => at('09:00:30').toISOString() }), 'minute'); // it ran before the release
  g[last] = undefined; assert.equal(await go('09:02:00', { lastTick: async () => { throw new Error('down'); } }), 'minute');
  g[last] = at('02:00:00').getTime(); assert.equal(await go('20:00:00'), 'hour minute'); // never this morning's job in the evening
  g[last] = at('08:59:00').getTime(); ran.length = 0; await tickWithHeal(jobs.slice(0, 1), db, at('09:02:00')); // one job by hand
  assert.equal(await go('09:02:30'), 'nine minute');
  g[last] = undefined;
});
