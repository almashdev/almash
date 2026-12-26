import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSchema } from './schema.ts';
import { health, healthResponse } from './health.ts';
import { due, tick } from './tick.ts';
import { LastGood } from './last-good.ts';

test('schema marker: behind, ahead, unknown, equal', () => {
  assert.equal(checkSchema(10, 10).ok, true); assert.equal((checkSchema(10, 9) as { reason: string }).reason, 'behind'); assert.equal((checkSchema(10, 11) as { reason: string }).reason, 'ahead'); assert.equal((checkSchema(10, null) as { reason: string }).reason, 'unknown');
});
test('health: 503 when a critical check fails or hangs, no error text leaks', async () => {
  const ok = await healthResponse([{ name: 'db', run: async () => true }], '1.2.3'); assert.equal(ok.status, 200);
  const bad = await health([{ name: 'db', run: async () => { throw new Error('password=hunter2 at db.internal'); } }, { name: 'mail', critical: false, run: async () => false }]);
  assert.equal(bad.ok, false); assert.ok(!JSON.stringify(bad).includes('hunter2'));
  const hang = await health([{ name: 'slow', run: () => new Promise(() => {}) }], undefined, 20); assert.equal(hang.ok, false);
  assert.equal((await health([{ name: 'mail', critical: false, run: async () => false }])).ok, true);
});
test('tick: cadence, daily time with offset, weekdays; one failure does not stop the rest', async () => {
  const t = Date.UTC(2026, 10, 12, 13, 5);   // Thursday 08:05 at UTC-5
  assert.equal(due({ every: 5 }, t), true); assert.equal(due({ every: 7 }, t), false); assert.equal(due({ dailyAt: '08:05' }, t, -300), true); assert.equal(due({ dailyAt: '08:05' }, t), false);
  assert.equal(due({ every: 1, weekdays: [1, 2] }, t), false);
  const ran: string[] = [];
  const r = await tick([{ name: 'a', every: 1, run: async () => { throw new TypeError('fetch failed: https://u:hunter2@mail.example.test/v1?key=abc for a@b.test, token=xyz'); } }, { name: 'b', every: 1, run: async () => { ran.push('b'); } }, { name: 'c', dailyAt: '23:00', run: async () => { ran.push('c'); } }], new Date(t));
  assert.deepEqual(r.map((x) => [x.name, x.ok, x.error]), [['a', false, 'TypeError: fetch failed: [email]/v1?[query] for [email], token=[hidden]'], ['b', true, undefined]]); assert.deepEqual(ran, ['b']);
});
test('last good: fresh when it works, stale copy when it fails, nothing after the max age', async () => {
  const l = new LastGood<number>(1000);
  assert.deepEqual(await l.get('k', async () => 1, 0), { data: 1, asOf: 0, stale: false });
  assert.deepEqual(await l.get('k', async () => { throw new Error('x'); }, 500), { data: 1, asOf: 0, stale: true });
  assert.equal(await l.get('k', async () => { throw new Error('x'); }, 5000), null);
});

test('tick: the jobs of every N minutes spread over the minutes, once a period each; a set time stays (REQ-112)', async () => {
  const { spreadOf } = await import('./tick.ts');
  const t = Date.UTC(2026, 11, 26, 0, 0), jobs = ['a', 'b', 'c', 'd'].map((n) => `${n}-job`);
  for (const every of [5, 15, 60, 1440]) for (const j of jobs) {
    const s = spreadOf(j, every, 'ajar'); assert.ok(s >= 0 && s < Math.min(every, 60));
    let n = 0; for (let m = 0; m < every * 2; m++) if (due({ every }, t + m * 60_000, 0, s)) n++;
    assert.equal(n, 2, `${j} every ${every}`);
  }
  const at = ['ajar', 'boook', 'zillions', 'cleanguys', 'hub'].map((b) => spreadOf('outbox', 15, b)); assert.ok(new Set(at).size >= 3, String(at));
  assert.equal(spreadOf('x', 1, 'ajar'), 0);
  const r = await tick([{ name: 'daily', dailyAt: '00:00', run: async () => 0 }, { name: 'each', every: 1, run: async () => 0 }], new Date(t), 0, 'ajar');
  assert.deepEqual(r.map((x) => x.name), ['daily', 'each']);
});
