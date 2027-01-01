import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readReturn, startUrl, verifierFrom, verifierFresh } from './signin.ts';

test('verifier and start url', () => {
  assert.match(verifierFrom(new Uint8Array(32).map((_, i) => i * 7)), /^[A-Za-z0-9_-]{43}$/);
  assert.throws(() => verifierFrom(new Uint8Array(5)));
  assert.equal(startUrl('https://x.test/', 'a b'), 'https://x.test/sso/start?app=1&challenge=a%20b');
});
test('only the brand address is read, and only clean values', () => {
  const code = 'a'.repeat(43);
  assert.deepEqual(readReturn(`https://x.test/app/staff-callback?code=${code}`, 'https://x.test'), { code });
  assert.equal(readReturn(`https://evil.test/app/staff-callback?code=${code}`, 'https://x.test'), null);
  assert.deepEqual(readReturn('https://x.test/app/staff-callback?code=short', 'https://x.test'), { error: 'token' });
  assert.deepEqual(readReturn('https://x.test/app/staff-callback?error=denied', 'https://x.test'), { error: 'denied' });
});
test('a verifier lives 10 minutes', () => {
  assert.equal(verifierFresh(1000, 1000 + 9 * 60_000), true);
  assert.equal(verifierFresh(1000, 1000 + 11 * 60_000), false);
});
