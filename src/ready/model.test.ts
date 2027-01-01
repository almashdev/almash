import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readyRefusal, readyState, type ReadyLine } from './model.ts';

const L = (key: string, done: boolean, more: Partial<ReadyLine> = {}): ReadyLine => ({ key, label: key, done, ...more });

test('good to go only when nothing that is needed is missing', () => {
  const good = readyState([L('Signed', true), L('Photo', false, { optional: true })], 'the pickup');
  assert.deepEqual([good.good, good.title, good.line, good.extra.length], [true, 'Good to go', 'Everything is ready for the pickup.', 1]);
  const one = readyState([L('Signed', false), L('Paid', true)], 'the pickup');
  assert.deepEqual([one.good, one.title, one.line], [false, 'Not yet', 'One thing is left before the pickup.']);
  assert.equal(readyState([L('a', false), L('b', false)], 'check-in').line, '2 things are left before check-in.');
});
test('a refused start names what is missing', () => {
  assert.equal(readyRefusal([L('Signed', false), L('Paid', false), L('Tip', false, { optional: true })], 'the pickup'), '2 things are left before the pickup. Signed, Paid.');
  assert.equal(readyRefusal([L('Signed', true)], 'the pickup'), null);
});
