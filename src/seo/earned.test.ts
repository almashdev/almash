import { test } from 'node:test';
import assert from 'node:assert/strict';
import { earnedPages, isEarned } from './earned.ts';

test('a click, or 5 showings at place 20 or better, earns a page', () => {
  assert.equal(isEarned({ clicks: 1, impressions: 1, position: 80 }), true);
  assert.equal(isEarned({ clicks: 0, impressions: 5, position: 20 }), true);
  assert.equal(isEarned({ clicks: 0, impressions: 4, position: 2 }), false);
  assert.equal(isEarned({ clicks: 0, impressions: 900, position: 20.1 }), false);
  assert.equal(isEarned({ clicks: 0, impressions: 9, position: null }), false);
});

test('the list is read once for many pages, again after its time, and a failed read keeps the last good list', async () => {
  let t = 0, reads = 0, fail = false;
  const e = earnedPages({ now: () => t, ttlMs: 60_000, load: async () => { reads++; if (fail) throw new Error('down'); return ['/a', '/b']; } });
  assert.deepEqual(await Promise.all([e.has('/a'), e.has('/b'), e.has('/c')]), [true, true, false]);
  assert.equal(reads, 1);
  t = 61_000; fail = true;
  assert.equal(await e.has('/a'), true);
  assert.equal(reads, 2);
  t = 62_000; await e.has('/a'); assert.equal(reads, 2);
  t = 92_000; fail = false; assert.deepEqual(await e.list(), ['/a', '/b']); assert.equal(reads, 3);
});

test('a first read that fails keeps nothing in and breaks no page', async () => {
  const e = earnedPages({ load: async () => { throw new Error('down'); } });
  assert.equal(await e.has('/a'), false);
});
