import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadCoins, parseCoins, createCoins } from './index.ts';

test('parses rows and names the known networks', () => {
  const rows = parseCoins('foo\tFoo Coin\tFOO\t1,137,99999\nbitcoin\tBitcoin\tBTC\t\n');
  assert.deepEqual(rows[0], { slug: 'foo', name: 'Foo Coin', symbol: 'FOO', networks: ['Ethereum', 'Polygon'] });
  assert.deepEqual(rows[1]!.networks, []);
});
test('lookup rejects a bad slug', () => {
  const s = createCoins(parseCoins('foo\tFoo\tFOO\t\n'));
  assert.equal(s.bySlug('foo')?.name, 'Foo');
  assert.equal(s.bySlug('../x'), null);
});
test('the shipped list is large, unique and clean', () => {
  const s = loadCoins(); const all = s.all();
  assert.ok(all.length > 5000);
  assert.equal(new Set(all.map((c) => c.slug)).size, all.length);
  assert.ok(s.bySlug('bitcoin') && s.bySlug('ethereum'));
  for (const c of all) assert.match(c.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/);
});
