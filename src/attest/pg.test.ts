import test from 'node:test';
import assert from 'node:assert/strict';
import { attestRequired, pgKeyStore } from './pg.ts';
test('attestRequired fails closed', () => {
  assert.equal(attestRequired('auto', undefined), true);
  assert.equal(attestRequired('auto', 'prod0'), true);
  assert.equal(attestRequired('auto', 'staging'), false);
  assert.equal(attestRequired('on', 'test'), true);
  assert.equal(attestRequired('off', 'production'), false);
});
test('pgKeyStore maps rows and a refused bump', async () => {
  const calls: string[] = [];
  const s = pgKeyStore(async <T,>(fn: string) => { calls.push(fn); return (fn === 'attest_key_get' ? { public_key: 'P', counter: '3' } : fn === 'attest_key_bump' ? false : true) as T; });
  assert.deepEqual(await s.get('k'), { publicKeyPem: 'P', counter: 3 });
  await assert.rejects(s.setCounter('k', 2), /did not rise/);
  assert.equal(await s.firstUse('x'), true);
});
