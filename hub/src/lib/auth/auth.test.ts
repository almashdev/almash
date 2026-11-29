import { test } from 'node:test';
import assert from 'node:assert/strict';
import { codeForStep, decodeB32, matchStep, newSecret, otpauthUri, stepAt } from './totp.ts';
import { hashPassword, newSetupPassword, verifyPassword } from './password.ts';
import { hashRecovery, newRecoveryCodes } from './recovery.ts';
import { readSid, signSid } from './cookie.ts';
import { open, parseKey, seal } from '../crypto/enc.ts';

test('TOTP: the RFC 6238 SHA-1 test vector', () => {
  const key = Buffer.from('12345678901234567890');
  assert.equal(codeForStep(key, Math.floor(59 / 30), 8), '94287082');
  assert.equal(codeForStep(key, Math.floor(1111111109 / 30), 8), '07081804');
  assert.equal(codeForStep(key, Math.floor(1234567890 / 30), 8), '89005924');
});
test('TOTP: base32 secrets round trip and match now or one step either side, never two', () => {
  const s = newSecret();
  assert.equal(s.length, 32);
  assert.equal(decodeB32(s).length, 20);
  const t = 1_794_500_100_000; const key = decodeB32(s);
  assert.equal(matchStep(s, codeForStep(key, stepAt(t)), t), stepAt(t));
  assert.equal(matchStep(s, codeForStep(key, stepAt(t) - 1), t), stepAt(t) - 1);
  assert.equal(matchStep(s, codeForStep(key, stepAt(t) + 1), t), stepAt(t) + 1);
  const two = codeForStep(key, stepAt(t) - 2);
  if (![0, -1, 1].some((k) => codeForStep(key, stepAt(t) + k) === two)) assert.equal(matchStep(s, two, t), null);
  assert.equal(matchStep(s, 'abcdef', t), null);
  assert.match(otpauthUri(s, 'pat@example.test'), /^otpauth:\/\/totp\/Almash%3Apat%40example\.test\?secret=[A-Z2-7]{32}&issuer=Almash/);
});
test('passwords: scrypt N=2^15 with a salt per hash', async () => {
  const h = await hashPassword('correct horse battery staple');
  assert.match(h, /^scrypt\$32768\$8\$1\$/);
  assert.notEqual(h, await hashPassword('correct horse battery staple'));
  assert.equal(await verifyPassword('correct horse battery staple', h), true);
  assert.equal(await verifyPassword('correct horse battery stapler', h), false);
  assert.equal(await verifyPassword('x', 'not-a-hash'), false);
  assert.match(newSetupPassword(), /^[A-Za-z0-9]{4}(-[A-Za-z0-9]{4}){3}$/);
});
test('recovery codes: ten distinct, hashed without case or dashes', () => {
  const c = newRecoveryCodes();
  assert.equal(new Set(c).size, 10);
  assert.equal(hashRecovery(c[0]!), hashRecovery(c[0]!.toUpperCase().replace('-', ' ')));
  assert.match(hashRecovery(c[0]!), /^[0-9a-f]{64}$/);
});
test('session cookie: a signed session id; altered or unsigned values are refused', () => {
  const sid = '9a41aa00-0000-4000-8000-000000000002';
  const v = signSid('secret-1', sid);
  assert.equal(readSid('secret-1', v), sid);
  assert.equal(readSid('secret-2', v), null);
  assert.equal(readSid('secret-1', sid), null);
  assert.equal(readSid('secret-1', v.replace('9a41', '9a42')), null);
  assert.equal(readSid('', v), null);
});
test('sealed secrets: AES-256-GCM, tamper evident, key must be 32 bytes', () => {
  const key = parseKey(Buffer.alloc(32, 7).toString('base64'));
  const s = seal(key, 'JBSWY3DPEHPK3PXP', 'totp');
  assert.equal(open(key, s, 'totp').toString(), 'JBSWY3DPEHPK3PXP');
  assert.throws(() => open(key, s, 'other-purpose'));
  const t = Buffer.from(s); t[t.length - 1]! ^= 1; assert.throws(() => open(key, t, 'totp'));
  assert.throws(() => parseKey('short'));
  assert.throws(() => parseKey(undefined));
});
