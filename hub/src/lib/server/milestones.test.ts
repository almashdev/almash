import assert from 'node:assert/strict';
import { test } from 'node:test';
import { requestsToday, saveEach } from './milestones.ts';
import type { BizResult } from './bizclient.ts';

const ok = (data: unknown, next_cursor: string | null = null): BizResult => ({ ok: true, status: 200, data, next_cursor, as_of: null });
const no = (status: number, code: string): BizResult => ({ ok: false, status, code, message: code });
const now = new Date('2027-03-02T20:00:00Z');   // 3 pm in Toronto
const order = (placed_at: string, kind = 'booking', status = 'requested') => ({ placed_at, kind, status });

test('requests are the orders placed today in Toronto, without unpaid checkouts', async () => {
  const asked: string[] = [];
  const n = await requestsToday(async (p) => { asked.push(p); return p.includes('cursor')
    ? ok([order('2027-03-02T05:00:00Z'), order('2027-03-02T04:59:00Z')], 'more')
    : ok([order('2027-03-02T19:00:00Z'), order('2027-03-02T18:00:00Z', 'order', 'new'), order('2027-03-02T17:00:00Z', 'order', 'paid')], 'next page'); }, now);
  assert.equal(n, 3);
  assert.deepEqual(asked, ['/orders?limit=200', '/orders?limit=200&cursor=next%20page']);   // the earlier day ends the reading
});

test('no list is none, and no answer is unknown', async () => {
  assert.equal(await requestsToday(async () => no(404, 'not_supported'), now), 0);
  assert.equal(await requestsToday(async () => no(0, 'timeout'), now), null);
});

test('a source that fails never stops the others', async () => {
  const kept: string[] = [];
  await saveEach([['bad', async () => { throw new Error('no key'); }], ['good', async () => ({ live: 1, requests: 2 })]], async (s) => { kept.push(s); });
  assert.deepEqual(kept, ['good']);
});
