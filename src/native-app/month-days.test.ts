import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayWords, iso, moveMonth, readDay, weeksOf } from './month-days.ts';

test('a month has every day once, under its weekday', () => {
  const w = weeksOf(2027, 1);   // 1 January 2027 is a Friday
  assert.deepEqual(w[0], [null, null, null, null, null, 1, 2]);
  assert.deepEqual(w.flat().filter(Boolean), Array.from({ length: 31 }, (_, i) => i + 1));
  assert.ok(w.every((r) => r.length === 7));
  assert.equal(weeksOf(2026, 2).length, 4);   // starts on a Sunday, 28 days
  assert.equal(weeksOf(2028, 2).flat().filter(Boolean).length, 29);
});
test('months turn the year, both ways', () => {
  assert.deepEqual([moveMonth(2026, 12, 1), moveMonth(2027, 1, -1), moveMonth(2026, 6, -12)], [[2027, 1], [2026, 12], [2025, 6]]);
});
test('only a real date is read; other words stay as typed', () => {
  assert.deepEqual(readDay('2027-01-09'), [2027, 1, 9]);
  assert.deepEqual([readDay('2026-02-30'), readDay('2026-13-01'), readDay('9 January'), readDay('')], [null, null, null, null]);
  assert.deepEqual([dayWords('2027-01-09'), dayWords('soon'), iso(2027, 1, 9)], ['January 9, 2027', 'soon', '2027-01-09']);
});
