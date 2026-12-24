import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createResolver, HOST_RE, readRegistry } from './server.mjs';

const reg = { brands: [{ slug: 'one', domain: 'one.test' }, { slug: 'two', domain: 'two.test' }, { slug: 'three', domain: 'three.test' }], domains: ['one.test', 'two.test', 'three.test', 'hub.test'] };
function setup(claims) {
  const s = { t: 1_000_000, asked: [], logs: [], claims };
  s.resolve = createResolver({ registry: () => reg, now: () => s.t, log: (l) => s.logs.push(l), ask: async (slug, host) => { s.asked.push(`${slug} ${host}`); const c = s.claims[slug]; return c === null ? null : (c ?? []).includes(host); } });
  return s;
}
const why = async (s, h) => { const r = await s.resolve(h); return r.slug ?? r.why; };

test('the real registry: eight businesses, the hub is not one', () => {
  const r = readRegistry(readFileSync(new URL('../businesses.conf', import.meta.url), 'utf8'));
  assert.ok(r.brands.length >= 8 && r.brands.every((b) => b.slug !== 'hub' && HOST_RE.test(b.domain)));
});
test('the one business that claims a host gets it, asked once a minute', async () => {
  const s = setup({ one: ['shop.example.test'] });
  assert.equal(await why(s, 'Shop.Example.Test.'), 'one'); assert.equal(s.asked.length, 3);
  await why(s, 'shop.example.test'); assert.equal(s.asked.length, 3);
  s.t += 61_000; s.claims = {}; assert.equal(await why(s, 'shop.example.test'), 'unknown');
});
test('two at once ask once', async () => { const s = setup({ one: ['a.example.test'] }); await Promise.all([s.resolve('a.example.test'), s.resolve('a.example.test')]); assert.equal(s.asked.length, 3); });
test('claimed twice is refused and logged', async () => {
  const s = setup({ one: ['x.example.test'], two: ['x.example.test'] });
  assert.equal(await why(s, 'x.example.test'), 'conflict'); assert.deepEqual(s.logs[0].claimed_by, ['one', 'two']);
});
test('a name under a business\'s domain is asked of that business alone', async () => {
  const s = setup({ one: ['a.two.test', 'x.hub.test'], two: ['b.two.test'] });
  assert.deepEqual([await why(s, 'a.two.test'), await why(s, 'b.two.test'), await why(s, 'x.hub.test')], ['unknown', 'two', 'unknown']);
  assert.deepEqual(s.asked, ['two a.two.test', 'two b.two.test']);
});
test('a business that is down blocks nobody and keeps its hosts for ten minutes', async () => {
  const s = setup({ one: ['a.example.test'], two: ['b.example.test'] });
  await why(s, 'a.example.test'); s.claims.one = null; s.t += 61_000;
  assert.equal(await why(s, 'b.example.test'), 'two');
  assert.equal(await why(s, 'a.example.test'), 'one');
  assert.equal(await why(s, 'new.example.test'), 'unsure', 'not a no');
  for (let i = 0; i < 11; i++) { s.t += 60_000; await why(s, 'a.example.test'); }
  assert.equal(await why(s, 'a.example.test'), 'unsure');
  s.claims.one = ['a.example.test']; assert.equal(await why(s, 'a.example.test'), 'one', 'back at once');
});
test('what is no public host name is never asked', async () => {
  const s = setup({});
  for (const h of [null, '', 'localhost', '10.0.0.1', 'a..b.test', '-a.test', 'a.test/../x', 'one-web:3000', `${'a'.repeat(260)}.test`, '*.one.test']) assert.equal(await why(s, h), 'unknown');
  assert.equal(s.asked.length, 0);
});
