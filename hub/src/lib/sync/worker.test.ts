import { test } from 'node:test';
import assert from 'node:assert/strict';
import { minusDays, pathFor, syncOnce, type Got, type SyncDeps } from './worker.ts';

function deps(answers: Record<string, Got | (() => Promise<Got>)>, plan: SyncDeps extends { plan: () => Promise<infer P> } ? P : never) {
  const log: string[] = [];
  const d: SyncDeps = {
    plan: async () => plan,
    get: async (b, p) => { log.push(`get ${b} ${p}`); const a = answers[`${b} ${p.split('?')[0]}`]; return typeof a === 'function' ? a() : a ?? { ok: false, code: 'http_404', message: 'no' }; },
    apply: {
      changes: async (b, _d, c) => { log.push(`changes ${b} ${c}`); },
      money: async (b) => { log.push(`money ${b}`); },
      meta: async (b) => { log.push(`meta ${b}`); },
      customers: async (b, _r, c) => { log.push(`customers ${b} ${c}`); }
    },
    failed: async (b, s, e) => { log.push(`failed ${b} ${s} ${e}`); },
    today: () => '2026-11-12'
  };
  return { d, log };
}

test('paths: cursor passed on, money for the last 3 days, customers 200 at a time', () => {
  const item = { business: 'zillions', streams: [], cursor: 'c 1', customers_cursor: null };
  assert.equal(pathFor('changes', item, '2026-11-12'), '/changes?cursor=c+1');
  assert.equal(pathFor('changes', { ...item, cursor: null }, '2026-11-12'), '/changes');
  assert.equal(pathFor('money', item, '2026-11-12'), '/money/days?from=2026-11-09&to=2026-11-12');
  assert.equal(pathFor('customers', item, '2026-11-12'), '/customers/changes?limit=200');
  assert.equal(minusDays('2026-03-09', 1), '2026-03-08');
});

test('every business in parallel; one stopped business only records its failure', async () => {
  let release!: () => void;
  const slow = new Promise<void>((r) => { release = r; });
  const { d, log } = deps({
    'zillions /changes': async () => { await slow; return { ok: false, code: 'timeout', message: 'The business did not answer within 3 seconds.' }; },
    'cleanguys /changes': { ok: true, data: { todos: [] }, next_cursor: 'k2' },
    'cleanguys /meta': { ok: true, data: { roles: [] }, next_cursor: null }
  }, [
    { business: 'zillions', streams: ['changes'], cursor: null, customers_cursor: null },
    { business: 'cleanguys', streams: ['changes', 'meta'], cursor: 'k1', customers_cursor: null }
  ]);
  const p = syncOnce(d);
  await new Promise((r) => setTimeout(r, 10));
  assert.ok(log.includes('changes cleanguys k2'), 'cleanguys finished while zillions was still waiting');
  release();
  const s = await p;
  assert.deepEqual(s, [{ business: 'zillions', ok: [], failed: ['changes'] }, { business: 'cleanguys', ok: ['changes', 'meta'], failed: [] }]);
  assert.ok(log.some((l) => l.startsWith('failed zillions changes timeout')));
});

test('an error while applying is recorded as a failure of that stream, the next stream still runs', async () => {
  const { d, log } = deps({ 'ejar /money/days': { ok: true, data: [], next_cursor: null }, 'ejar /meta': { ok: true, data: {}, next_cursor: null } },
    [{ business: 'ejar', streams: ['money', 'meta'], cursor: null, customers_cursor: null }]);
  d.apply.money = async () => { throw new Error('invalid input syntax for type date'); };
  const s = await syncOnce(d);
  assert.deepEqual(s, [{ business: 'ejar', ok: ['meta'], failed: ['money'] }]);
  assert.ok(log.includes('failed ejar money apply: invalid input syntax for type date'));
});
