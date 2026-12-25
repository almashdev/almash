import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRICE_DEFAULTS, pricePair, spendGuard, usdOf } from './spend.ts';

test('usdOf adds in and out per million', () => { assert.equal(usdOf(PRICE_DEFAULTS.text, 30, 4), 0.000014); });
test('pricePair reads "in,out" and refuses anything else', () => {
  assert.deepEqual(pricePair('0.30, 1.20'), [0.3, 1.2]);
  assert.equal(pricePair('free'), null);
  assert.equal(pricePair(undefined), null);
});
test('the guard reads once a minute and an unreadable answer is not stopped', async () => {
  let t = 0, reads = 0, stopped = true;
  const g = spendGuard(async () => { reads++; return { stopped }; }, 60_000, () => t);
  assert.equal(await g(), true); t = 30_000; stopped = false;
  assert.equal(await g(), true); assert.equal(reads, 1);
  t = 61_000;
  assert.equal(await g(), false); assert.equal(reads, 2);
  const bad = spendGuard(async () => { throw new Error('db down'); });
  assert.equal(await bad(), false);
});
