import { test } from 'node:test';
import assert from 'node:assert/strict';
import { change, choose, cleared, hrefOf, inUse, live, pageList, readState, toggle, untoldLine, without, type Filter } from './logic.ts';

const F: Filter[] = [
  { kind: 'one', key: 'type', label: 'What', any: 'Everything', lead: true, options: [{ value: 'boat', label: 'Boats' }] },
  { kind: 'many', key: 'home', label: 'Type of place', untold: 3, options: [{ value: 'condo', label: 'Condo' }, { value: 'house', label: 'House' }] },
  { kind: 'range', key: 'price', keys: ['min', 'max'], label: 'Price', labels: ['Lowest', 'Highest'] }
];
test('an address is read: known keys only, repeated keys join, a bad page is dropped', () => {
  assert.deepEqual(readState(['type', 'home'], new URLSearchParams('type=boat&home=condo&home=house&x=1&page=abc')), { type: 'boat', home: 'condo,house' });
  assert.deepEqual(readState(['home'], { home: 'condo,house', page: '3' }), { home: 'condo,house', page: '3' });
  assert.deepEqual(readState([], { page: '1' }), {});
});
test('a change starts at page one, an empty value leaves the address', () => {
  assert.deepEqual(change({ type: 'boat', page: '4' }, { type: '' }), {});
  assert.deepEqual(change({ type: 'boat' }, { page: '2' }), { type: 'boat', page: '2' });
  assert.equal(hrefOf('/book', toggle({ home: 'condo' }, 'home', 'house')), '/book?home=condo,house');
  assert.equal(hrefOf('/book', toggle({ home: 'condo' }, 'home', 'condo')), '/book');
});
test('the filters in use can go one at a time, with their "not told" places', () => {
  const s = { type: 'boat', home: 'condo', max: '200', open: 'home', sort: 'low' };
  const u = inUse(F, s);
  assert.deepEqual(u.map((x) => x.label), ['What: Boats', 'Condo', 'Price: up to 200']);
  assert.deepEqual(u[1]!.next, { type: 'boat', max: '200', sort: 'low' });
  assert.deepEqual(without(F[2]!, s), { type: 'boat', home: 'condo', open: 'home', sort: 'low' });
  assert.deepEqual(cleared(s), { sort: 'low' });
});
test('a new category drops what only the old one had', () => {
  const f = { kind: 'one' as const, key: 'type', label: 'What', any: 'Everything', options: [], resets: ['home', 'open'] };
  assert.deepEqual(choose(f, { type: 'stay', home: 'condo', open: 'home', guests: '4', page: '2' }, 'car'), { type: 'car', guests: '4' });
});
test('page links keep the ends and the neighbours', () => {
  assert.deepEqual(pageList(1, 1), [1]);
  assert.deepEqual(pageList(6, 20), [1, 0, 5, 6, 7, 0, 20]);
});
test('a choice with nothing behind it is hidden unless chosen; words for the ones that never said', () => {
  assert.deepEqual(live([{ value: 'a', label: 'A', n: 0 }, { value: 'b', label: 'B', n: 2 }], []).map((o) => o.value), ['b']);
  assert.deepEqual(live([{ value: 'a', label: 'A', n: 0 }], ['a']).length, 1);
  assert.equal(untoldLine(1, false), '1 has not told us');
  assert.equal(untoldLine(1200, true), 'Also show the 1,200 that have not told us');
});
