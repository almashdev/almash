import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Ask, TickResult } from '../../../../packages/kit/src/blog/index.ts';
import { writeNote } from './write.ts';

// The notes job records what the write really did, and asks no model once the day's tries are used.
async function go(o: { claim?: boolean; asks?: number; end: TickResult['write'] }) {
  const seen = { claims: 0, asked: 0, records: [] as Array<[boolean, string | null]> };
  const ask: Ask = async () => { seen.asked++; return { ok: true, json: {} }; };
  await writeNote({
    run: async (a) => { for (let i = 0; i < (o.asks ?? 0); i++) await a('s', 'u'); return { seeded: 0, write: o.end }; },
    ask,
    claim: async () => { seen.claims++; return o.claim ?? true; },
    record: async (ok, error) => { seen.records.push([ok, error]); }
  });
  return seen;
}

test('a failed write is recorded as an error, and three model calls are one try', async () => {
  const s = await go({ asks: 3, end: { done: 'failed', topicId: 't', problems: ['too short'] } });
  assert.deepEqual(s.records, [[false, 'the post did not pass the checks: too short']]);
  assert.equal(s.claims, 1);
  assert.equal(s.asked, 3);
});
test('a published post is recorded as ok', async () => {
  const s = await go({ asks: 1, end: { done: 'published', post: {} as never, attempts: 1 } });
  assert.deepEqual(s.records, [[true, null]]);
});
test('a run that broke is recorded as an error', async () => {
  const s = await go({ end: { done: 'error', message: 'database down' } });
  assert.deepEqual(s.records, [[false, 'database down']]);
});
test('nothing due takes no try and records nothing', async () => {
  const s = await go({ end: { done: 'waiting', reason: 'cadence' } });
  assert.equal(s.claims, 0);
  assert.deepEqual(s.records, []);
});
test('with no try left the model is not asked and nothing is recorded', async () => {
  const s = await go({ claim: false, asks: 1, end: { done: 'failed', topicId: 't', problems: [] } });
  assert.equal(s.asked, 0);
  assert.deepEqual(s.records, []);
});
