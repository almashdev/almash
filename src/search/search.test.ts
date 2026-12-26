// Kit search ranking.   npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { norm, rankItems, checkItems, addRecent, readRecent, type Item } from './rank.ts';

const GROUPS = { portals: 'Sign in', pages: 'Pages', products: 'Products' };
const ALL: Item[] = [
  { t: 'Sign in', s: 'Any portal', h: '/sign-in', g: 'portals', w: 'login log in account password' },
  { t: 'Partner portal sign in', h: '/partner', g: 'portals', w: 'partner login' },
  { t: 'How it works', s: 'Steps from request to payment', h: '/how-it-works', g: 'pages', w: 'process steps' },
  { t: 'Contact us', h: '/contact', g: 'pages', w: 'phone email help' },
  { t: 'Blue Widget', s: 'Large · Matte', h: '/products/blue-widget', g: 'products', w: 'gadget' }
];

test('sign-in words find portals first', () => {
  assert.equal(rankItems(ALL, 'login')[0]!.g, 'portals');
  assert.equal(rankItems(ALL, 'partner portal')[0]!.h, '/partner');
});

test('title start beats a later word; with no full match, the ones that match some words follow', () => {
  assert.equal(rankItems(ALL, 'blue')[0]!.h, '/products/blue-widget');
  assert.deepEqual(rankItems(ALL, 'blue contact').map((x) => x.h).sort(), ['/contact', '/products/blue-widget']);
  assert.deepEqual(rankItems(ALL, 'zebra piano'), []);
  assert.equal(rankItems(ALL, 'blue gadget phone')[0]!.h, '/products/blue-widget');
  assert.ok(rankItems(ALL, 'gadget').length === 1);
});

test('accents, case and spaces do not matter; blank finds nothing', () => {
  assert.equal(norm('Crédit  CARD!'), 'credit card');
  assert.equal(rankItems(ALL, 'CONTACT')[0]!.h, '/contact');
  assert.deepEqual(rankItems(ALL, '   '), []);
});

test('max limits the answer', () => {
  assert.equal(rankItems(ALL, 'o', 2).length, 2);
});

test('checkItems flags bad paths, unknown groups and repeats', () => {
  assert.deepEqual(checkItems(ALL, GROUPS), []);
  const bad = checkItems([ALL[0]!, ALL[0]!, { t: 'x', h: '//evil.test', g: 'nope' }], GROUPS);
  
  assert.ok(bad.some((b) => b.startsWith('twice')) && bad.some((b) => b.includes('not a local path')) && bad.some((b) => b.includes('unknown group')));
});

// REQ-131: recent picks, newest first, five at most, same-site paths only.
test('REQ-131: recent picks', () => {
  let list = readRecent(null);
  for (const n of [1, 2, 3, 4, 5, 6, 3]) list = addRecent(list, { label: `P${n}`, href: `/p${n}` });
  assert.deepEqual(list.map((r) => r.href), ['/p3', '/p6', '/p5', '/p4', '/p2']);
  assert.deepEqual(readRecent('[{"label":"x","href":"//evil.example"}]'), []);
});
