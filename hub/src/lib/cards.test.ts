import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardRows } from './server/cards-rows.ts';

test('only numbers, short words and yes or no are shown, money in dollars', () => {
  const rows = cardRows({ brand: 'x', as_of: 'now', orders_open: 3, revenue_cents_30d: 123456, live: true, note: '<b>x</b>', nested: { a: 1 }, list: [1], 'Bad Key': 5, name: 'Fine' });
  assert.deepEqual(rows, [['Orders open', '3'], ['Revenue 30d', '$1,234.56'], ['Live', 'yes'], ['Name', 'Fine']]);
});
test('a non-object answer shows nothing, and at most 30 rows', () => {
  assert.deepEqual(cardRows('x'), []); assert.deepEqual(cardRows([1]), []);
  assert.equal(cardRows(Object.fromEntries(Array.from({ length: 50 }, (_, i) => [`k${i}`, i]))).length, 30);
});
