import test from 'node:test';
import assert from 'node:assert/strict';
import { fit as fits, match, plain, stand, step, type Choice } from './match.ts';

const list = (...l: string[]): Choice[] => l.map((label, at) => ({ at, label, group: '', off: false }));
const names = (c: Choice[]) => c.map((x) => x.label);

test('accents, capitals and signs do not matter', () => {
  assert.equal(plain('  Québec, City '), 'quebec city');
  assert.deepEqual(names(match(list('Montréal', 'Toronto'), 'montreal')), ['Montréal']);
});
test('words in any order, the best fit first, equal fits in the page\'s order', () => {
  const all = list('North York, Toronto', 'York', 'Toronto', 'East York', 'New Yorkville');
  assert.deepEqual(names(match(all, 'york')), ['York', 'North York, Toronto', 'East York', 'New Yorkville']);
  assert.deepEqual(names(match(all, 'toronto north')), ['North York, Toronto']);
  assert.deepEqual(names(match(all, '')), names(all));
  assert.deepEqual(match(all, 'zzz'), []);
});
test('a full stop or an apostrophe does not hide a place', () => {
  assert.deepEqual(names(match(list('St. John\'s', 'Paris'), 'st johns')), ['St. John\'s']);
});
test('a group name, other words and a missing space find it too', () => {
  const all: Choice[] = [{ at: 0, label: 'Drill', group: 'Tools', off: false }, { at: 1, label: 'T-shirt', group: '', off: false, words: 'tee' }];
  assert.deepEqual(names(match(all, 'tools')), ['Drill']);
  assert.deepEqual(names(match(all, 'tee')), ['T-shirt']);
  assert.deepEqual(names(match(all, 'tshirt')), ['T-shirt']);
});
test('the arrow keys pass over a choice that is off and stop at the ends', () => {
  const all = list('a', 'b', 'c').map((c) => ({ ...c, off: c.label === 'b' }));
  assert.equal(step(all, 0, 1), 2);
  assert.equal(step(all, 2, 1), 2);
  assert.equal(step(all, -1, 1), 0);
  assert.equal(step(all.map((c) => ({ ...c, off: true })), 0, 1), -1);
});
test('the panel stays on the screen and opens upward near the bottom', () => {
  const view = { w: 1000, h: 800 };
  assert.deepEqual(stand({ top: 100, bottom: 140, left: 20, width: 300 }, view, { h: 360 }), { left: 20, width: 300, maxHeight: 360, top: 144, bottom: null });
  const low = stand({ top: 700, bottom: 740, left: 900, width: 90 }, view, { h: 360 });
  assert.equal(low.top, null); assert.equal(low.bottom, 104); assert.equal(low.left + low.width, 992);
});
test('rows of an app are searched by the same rules', () => {
  assert.deepEqual(fits([['QC', 'Québec'], ['ON', 'Ontario']] as const, 'quebec', ([, l]) => l), [['QC', 'Québec']]);
});
