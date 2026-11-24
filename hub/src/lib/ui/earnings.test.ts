import { test } from 'node:test';
import assert from 'node:assert/strict';
import { earningsRange, rangeHref, spark, trend } from './earnings.ts';

const now = new Date('2026-11-24T15:00:00Z'); // a Tuesday in Toronto
test('ranges are Toronto days', () => {
  assert.deepEqual(earningsRange({ range: 'today' }, now), { key: 'today', from: '2026-11-24', to: '2026-11-24' });
  assert.deepEqual(earningsRange({ range: 'week' }, now), { key: 'week', from: '2026-11-23', to: '2026-11-24' });
  assert.deepEqual(earningsRange({}, now), { key: 'month', from: '2026-11-01', to: '2026-11-24' });
  assert.deepEqual(earningsRange({ range: 'custom', from: '2026-11-10', to: '2026-11-01' }, now), { key: 'custom', from: '2026-11-01', to: '2026-11-10' });
  assert.equal(earningsRange({ range: 'custom', from: '2020-01-01', to: '2026-11-01' }, now).from, '2025-09-27');
  assert.equal(earningsRange({ range: 'custom', from: 'nope', to: '2026-11-01' }, now).key, 'month');
});
test('the trend against the period before', () => {
  assert.deepEqual(trend(110, 100), { dir: 'up', text: '+10% on the period before' });
  assert.equal(trend(90, 100)?.dir, 'down');
  assert.equal(trend(5, 0), null);
  assert.equal(trend(5, null), null);
});
test('the sparkline', () => {
  assert.equal(spark([1], 100, 30), null);
  assert.equal(spark([0, 10], 100, 30), 'M0.0 28.0 L100.0 2.0');
  assert.equal(rangeHref('week', 'zillions'), '/money?range=week&business=zillions');
});
