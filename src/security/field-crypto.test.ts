import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decryptField, encryptField, fieldKeysFromEnv, last4 } from './field-crypto.ts';

const k1 = Buffer.alloc(32, 1).toString('base64'), k2 = Buffer.alloc(32, 2).toString('base64');

test('a value round-trips, is never the clear text, and differs each time', async () => {
  const k = fieldKeysFromEnv({ FIELD_KEY_1: k1 });
  const a = await encryptField('1234567', k), b = await encryptField('1234567', k);
  assert.notEqual(a, b);
  assert.ok(!a.includes('1234567'));
  assert.equal(await decryptField(a, k), '1234567');
});

test('a new key encrypts new values while old ones still open', async () => {
  const old = await encryptField('7654321', fieldKeysFromEnv({ FIELD_KEY_1: k1 }));
  const both = fieldKeysFromEnv({ FIELD_KEY_1: k1, FIELD_KEY_2: k2 });
  assert.equal(both.current, 2);
  assert.match(await encryptField('x', both), /^v2\./);
  assert.equal(await decryptField(old, both), '7654321');
});

test('wrong key, changed value, no key and a bad key are refused', async () => {
  const k = fieldKeysFromEnv({ FIELD_KEY_1: k1 });
  const v = await encryptField('1234567', k);
  await assert.rejects(decryptField(v, fieldKeysFromEnv({ FIELD_KEY_1: k2 })), /cannot be decrypted/);
  await assert.rejects(decryptField(v.slice(0, -2) + 'AA', k), /cannot be decrypted/);
  await assert.rejects(decryptField('plain', k), /Not an encrypted/);
  assert.throws(() => fieldKeysFromEnv({}), /No FIELD_KEY/);
  await assert.rejects(encryptField('x', { current: 1, keys: { 1: 'c2hvcnQ=' } }), /32 bytes/);
});

test('last4', () => { assert.equal(last4('12-34 5678'), '5678'); });
