import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bucketLabel, gameName, niceMax, rangeOf, share } from './model.ts';

test('lead dashboard: ranges, bar labels, shares and the top of the chart', () => {
  assert.deepEqual(['7', 'all', 'x', undefined].map(rangeOf), ['7', 'all', '30', '30']);
  assert.deepEqual([bucketLabel('2026-12-03T14:00', 'hour'), bucketLabel('2026-12-03T00:00', 'hour'), bucketLabel('2026-12-03T00:00', 'day'), bucketLabel('2026-12-01T00:00', 'month')], ['2 pm', '12 am', 'Dec 3', 'Dec 2026']);
  assert.deepEqual([share(1, 8), share(1, 0)], ['13%', '0%']);
  assert.deepEqual([gameName('memory_match'), gameName('jar'), gameName(null)], ['Memory match', 'Jar', 'Game']);
  for (const n of [0, 3, 5, 9, 11, 47, 81, 100, 999]) { const m = niceMax(n); assert.ok(m >= n && m % 4 === 0 && m <= Math.max(4, n * 3), `${n} -> ${m}`); }
});
