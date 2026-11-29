import { test } from 'node:test';
import assert from 'node:assert/strict';
import { signRequest, verifyRequest, type KeyInfo } from './sign.ts';

// Section 7.1 and its Done-when: unsigned 401, a 6-minute-old timestamp 401, another business's key 401, both key ids
// during a rotation, fail closed without a secret.
const NOW = 1_794_500_100;
const keys: Record<string, KeyInfo> = {
  'zillions-to-hub-2026a': { secret: Buffer.alloc(32, 1), business: 'zillions', direction: 'biz_to_hub' },
  'zillions-to-hub-2026b': { secret: Buffer.alloc(32, 2), business: 'zillions', direction: 'biz_to_hub' },
  'cleanguys-to-hub-2026a': { secret: Buffer.alloc(32, 3), business: 'cleanguys', direction: 'biz_to_hub' },
  'hub-to-zillions-2026a': { secret: Buffer.alloc(32, 4), business: 'zillions', direction: 'hub_to_biz' }
};
const lookup = async (id: string) => keys[id] ?? null;
const body = JSON.stringify({ code: 'abc' });
const path = '/internal/v1/sso/exchange';

function check(h: Record<string, string>, over: { body?: string; path?: string; method?: string; now?: number; direction?: KeyInfo['direction']; lookup?: typeof lookup } = {}) {
  return verifyRequest({ get: (n) => h[n] ?? null, method: over.method ?? 'POST', pathAndQuery: over.path ?? path, body: over.body ?? body,
    now: over.now ?? NOW, direction: over.direction ?? 'biz_to_hub', lookup: over.lookup ?? lookup });
}
const signed = (keyId = 'zillions-to-hub-2026a', now = NOW) => signRequest({ keyId, secret: keys[keyId]!.secret, method: 'POST', pathAndQuery: path, body, now });

test('a signed request verifies and names the business of its key', async () => {
  const r = await check(signed());
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.business, 'zillions');
});
test('an unsigned request gets 401', async () => {
  assert.deepEqual(await check({}), { ok: false, status: 401, code: 'unsigned' });
});
test('a 6-minute-old timestamp gets 401; 5 minutes either way is fine', async () => {
  assert.equal((await check(signed(undefined, NOW - 360))).ok, false);
  assert.equal((await check(signed(undefined, NOW + 360))).ok, false);
  assert.equal((await check(signed(undefined, NOW - 299))).ok, true);
});
test('changing the body, path or method breaks the signature', async () => {
  assert.equal((await check(signed(), { body: '{"code":"abd"}' })).ok, false);
  assert.equal((await check(signed(), { path: '/internal/v1/sso/check' })).ok, false);
  assert.equal((await check(signed(), { method: 'PUT' })).ok, false);
});
test('another business signing with its own key cannot pose as Zillions (the key names the business)', async () => {
  const h = signed('cleanguys-to-hub-2026a');
  const r = await check(h);
  assert.equal(r.ok && r.business, 'cleanguys');
  // and a forged key id with another secret fails
  const forged = { ...h, 'x-almash-key': 'zillions-to-hub-2026a' };
  assert.deepEqual(await check(forged), { ok: false, status: 401, code: 'bad_signature' });
});
test('a key of the other direction is refused (the hub key cannot call the hub)', async () => {
  const h = signRequest({ keyId: 'hub-to-zillions-2026a', secret: keys['hub-to-zillions-2026a']!.secret, method: 'POST', pathAndQuery: path, body, now: NOW });
  assert.deepEqual(await check(h), { ok: false, status: 401, code: 'unknown_key' });
});
test('during a rotation both key ids are accepted', async () => {
  assert.equal((await check(signed('zillions-to-hub-2026a'))).ok, true);
  assert.equal((await check(signed('zillions-to-hub-2026b'))).ok, true);
});
test('fails closed when the secret is missing or the lookup fails', async () => {
  assert.equal((await check(signed(), { lookup: async () => null })).ok, false);
  assert.equal((await check(signed(), { lookup: async () => ({ secret: Buffer.alloc(0), business: 'zillions', direction: 'biz_to_hub' }) })).ok, false);
  assert.equal((await check(signed(), { lookup: async () => { throw new Error('db down'); } })).ok, false);
});
test('the actor header and request id are carried', async () => {
  const h = signRequest({ keyId: 'zillions-to-hub-2026a', secret: keys['zillions-to-hub-2026a']!.secret, method: 'GET', pathAndQuery: '/x', now: NOW, actor: 'a.b.c', requestId: 'r-1' });
  const r = await check(h, { method: 'GET', path: '/x', body: '' });
  assert.equal(r.ok && r.actor, 'a.b.c');
  assert.equal(r.ok && r.requestId, 'r-1');
});
