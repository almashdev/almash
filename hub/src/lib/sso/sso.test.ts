import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, generateKeyPairSync } from 'node:crypto';
import { b64u } from '../crypto/enc.ts';
import { decodeJws, generateSigningKey, privateKeyFromPkcs8, publicKeyFromJwk, signEdDSA } from './jws.ts';
import { issueActor, issueAssertion, type Signer } from './issue.ts';
import { HubKeySet, verifyActor, verifyAssertion, type VerifyOptions } from './verify.ts';
import { HUB_ISSUER, TYP_SSO, type ExchangeClaims } from './claims.ts';

// The Done-when list of spec 6.6 for tokens: a token for another business, HS256, a replayed jti, an expired exp, a
// wrong nonce and aal1 are all refused; plus kid handling, tampering and the role check.

const k1 = generateSigningKey();
const k2 = generateSigningKey();
const signer: Signer = { kid: 'hub-2026-11', key: privateKeyFromPkcs8(k1.privatePkcs8) };
const NOW = 1_794_500_100;

function keySet(keys = [{ ...k1.publicJwk, kid: 'hub-2026-11', alg: 'EdDSA' }], counter = { n: 0 }) {
  return new HubKeySet(async () => { counter.n++; return { keys }; });
}
const claims = (over: Partial<ExchangeClaims> = {}): ExchangeClaims => ({
  aud: 'zillions', sub: '5d0c1f6e-0000-4000-8000-000000000001', sid: '9a41aa00-0000-4000-8000-000000000002', email: 'pat@example.test',
  name: 'Pat Example', role: 'finance', functions: ['refunds'], owner: false, aal: 'aal2', sfa: NOW - 60, mv: 7, nonce: 'n-0123456789abcdef', ...over
});
function opts(over: Partial<VerifyOptions> = {}): VerifyOptions {
  const seen = new Set<string>();
  return {
    keys: keySet(), biz: 'zillions', nonce: 'n-0123456789abcdef', roles: ['admin', 'finance', 'support'], now: NOW,
    markJti: async (j) => (seen.has(j) ? false : (seen.add(j), true)), ...over
  };
}
const issue = (over: Partial<ExchangeClaims> = {}, now = NOW) => issueAssertion(claims(over), signer, { now: now * 1000 });

test('a good assertion verifies and carries the claims of 6.4', async () => {
  const t = issue();
  const d = decodeJws(t)!;
  assert.deepEqual(d.header, { alg: 'EdDSA', typ: TYP_SSO, kid: 'hub-2026-11' });
  assert.equal(d.payload.exp as number - (d.payload.iat as number), 300);
  assert.equal(d.payload.iss, HUB_ISSUER);
  const r = await verifyAssertion(t, opts());
  assert.equal(r.ok, true);
  if (r.ok) { assert.equal(r.claims.role, 'finance'); assert.equal(r.claims.mv, 7); assert.equal(r.claims.jti.length, 22); }
});

test('a token for aud cleanguys presented to Zillions is refused', async () => {
  assert.deepEqual(await verifyAssertion(issue({ aud: 'cleanguys' }), opts()), { ok: false, reason: 'bad_aud' });
});

test('alg HS256 is refused before any key lookup', async () => {
  const counter = { n: 0 };
  const header = b64u(JSON.stringify({ alg: 'HS256', typ: TYP_SSO, kid: 'hub-2026-11' }));
  const body = b64u(JSON.stringify({ ...claims(), iss: HUB_ISSUER, iat: NOW, exp: NOW + 300, jti: 'x' }));
  // signed with the public key bytes as an HMAC secret: the classic confusion attack
  const sig = b64u(createHmac('sha256', Buffer.from(k1.publicJwk.x!, 'base64url')).update(`${header}.${body}`).digest());
  assert.deepEqual(await verifyAssertion(`${header}.${body}.${sig}`, opts({ keys: keySet(undefined, counter) })), { ok: false, reason: 'bad_alg' });
  assert.equal(counter.n, 0, 'the key set was not fetched');
});

test('alg none and a wrong typ are refused', async () => {
  const body = b64u(JSON.stringify(claims()));
  assert.equal((await verifyAssertion(`${b64u('{"alg":"none","typ":"almash-sso+jwt"}')}.${body}.AAAA`, opts())).ok, false);
  const actor = issueActor({ sub: 's', sid: 'x', role: 'finance', aud: 'zillions', aal: 'aal2' }, signer, { now: NOW * 1000 });
  assert.deepEqual(await verifyAssertion(actor, opts()), { ok: false, reason: 'bad_typ' });
});

test('a replayed jti is refused', async () => {
  const o = opts(); const t = issue();
  assert.equal((await verifyAssertion(t, o)).ok, true);
  assert.deepEqual(await verifyAssertion(t, o), { ok: false, reason: 'replayed' });
});

test('an expired exp is refused (30 seconds of skew allowed)', async () => {
  const t = issue({}, NOW - 300);
  assert.equal((await verifyAssertion(t, opts({ now: NOW + 29 }))).ok, true);
  assert.deepEqual(await verifyAssertion(issue({}, NOW - 300), opts({ now: NOW + 30 })), { ok: false, reason: 'expired' });
  assert.deepEqual(await verifyAssertion(issue({}, NOW - 3600), opts()), { ok: false, reason: 'expired' });
});

test('an iat in the future beyond the skew is refused', async () => {
  assert.deepEqual(await verifyAssertion(issue({}, NOW + 120), opts()), { ok: false, reason: 'not_yet_valid' });
});

test('a wrong nonce is refused, and so is an empty one', async () => {
  assert.deepEqual(await verifyAssertion(issue(), opts({ nonce: 'n-other-browser-000' })), { ok: false, reason: 'bad_nonce' });
  assert.deepEqual(await verifyAssertion(issue(), opts({ nonce: '' })), { ok: false, reason: 'bad_nonce' });
});

test('aal1 is refused', async () => {
  assert.deepEqual(await verifyAssertion(issue({ aal: 'aal1' }), opts()), { ok: false, reason: 'not_aal2' });
});

test('a role this business does not know means no access, not a default role', async () => {
  assert.deepEqual(await verifyAssertion(issue({ role: 'superuser' }), opts()), { ok: false, reason: 'unknown_role' });
});

test('a wrong issuer is refused', async () => {
  const t = issueAssertion(claims(), signer, { now: NOW * 1000, iss: 'https://hub.evil.example.test' });
  assert.deepEqual(await verifyAssertion(t, opts()), { ok: false, reason: 'bad_iss' });
});

test('a tampered payload fails the signature', async () => {
  const [h, , s] = issue().split('.');
  const forged = b64u(JSON.stringify({ ...claims({ role: 'admin' }), iss: HUB_ISSUER, iat: NOW, exp: NOW + 300, jti: 'abcdefghijklmnop' }));
  assert.deepEqual(await verifyAssertion(`${h}.${forged}.${s}`, opts()), { ok: false, reason: 'bad_signature' });
});

test('a token signed by a key the hub does not publish is refused', async () => {
  const other: Signer = { kid: 'hub-2026-11', key: privateKeyFromPkcs8(k2.privatePkcs8) };
  assert.deepEqual(await verifyAssertion(issueAssertion(claims(), other, { now: NOW * 1000 }), opts()), { ok: false, reason: 'bad_signature' });
});

test('an unknown kid refetches the key set once, then refuses', async () => {
  const counter = { n: 0 };
  const ks = keySet(undefined, counter);
  const t = issueAssertion(claims(), { kid: 'hub-unknown', key: signer.key }, { now: NOW * 1000 });
  assert.deepEqual(await verifyAssertion(t, opts({ keys: ks })), { ok: false, reason: 'unknown_kid' });
  assert.equal(counter.n, 2, 'one load, one refetch');
});

test('rotation: a new kid published after the cache was filled is found by the one refetch', async () => {
  let keys = [{ ...k1.publicJwk, kid: 'hub-2026-11' }];
  const ks = new HubKeySet(async () => ({ keys }));
  assert.equal((await verifyAssertion(issue(), opts({ keys: ks }))).ok, true);
  keys = [...keys, { ...k2.publicJwk, kid: 'hub-2027-02' }];
  const t2 = issueAssertion(claims(), { kid: 'hub-2027-02', key: privateKeyFromPkcs8(k2.privatePkcs8) }, { now: NOW * 1000 });
  assert.equal((await verifyAssertion(t2, opts({ keys: ks }))).ok, true);
});

test('the key set is cached 10 minutes', async () => {
  let clock = 0; const counter = { n: 0 };
  const ks = new HubKeySet(async () => { counter.n++; return { keys: [{ ...k1.publicJwk, kid: 'a' }] }; }, 600_000, () => clock);
  await ks.key('a'); await ks.key('a'); assert.equal(counter.n, 1);
  clock = 600_001; await ks.key('a'); assert.equal(counter.n, 2);
});

test('a JWK with a private part, or not Ed25519, is never used as a key', () => {
  assert.equal(publicKeyFromJwk({ ...k1.publicJwk, d: 'AAAA' }), null);
  assert.equal(publicKeyFromJwk({ kty: 'RSA', x: 'AAAA' }), null);
  const ec = generateKeyPairSync('ec', { namedCurve: 'P-256' }).publicKey.export({ format: 'jwk' }) as { kty: string; crv: string; x: string };
  assert.equal(publicKeyFromJwk(ec), null);
});

test('a token longer than the payload allows, or the wrong shape, is malformed', async () => {
  assert.deepEqual(await verifyAssertion('a.b', opts()), { ok: false, reason: 'malformed' });
  assert.deepEqual(await verifyAssertion('x'.repeat(9000), opts()), { ok: false, reason: 'malformed' });
});

test('a token living longer than 5 minutes is refused even when signed by the hub key', async () => {
  const p = { ...claims(), iss: HUB_ISSUER, iat: NOW, exp: NOW + 3600, jti: 'abcdefghijklmnop' };
  const t = signEdDSA({ alg: 'EdDSA', typ: TYP_SSO, kid: 'hub-2026-11' }, p, signer.key);
  assert.deepEqual(await verifyAssertion(t, opts()), { ok: false, reason: 'bad_claims' });
});

test('actor tokens: 60 seconds, one business, aal2', async () => {
  const a = issueActor({ sub: 's1', sid: 'sid1', role: 'finance', aud: 'zillions', aal: 'aal2' }, signer, { now: NOW * 1000 });
  assert.equal((await verifyActor(a, { keys: keySet(), biz: 'zillions', now: NOW + 30 })).ok, true);
  assert.deepEqual(await verifyActor(a, { keys: keySet(), biz: 'cleanguys', now: NOW }), { ok: false, reason: 'bad_aud' });
  assert.deepEqual(await verifyActor(a, { keys: keySet(), biz: 'zillions', now: NOW + 91 }), { ok: false, reason: 'expired' });
  assert.deepEqual(await verifyActor(issue(), { keys: keySet(), biz: 'zillions', now: NOW }), { ok: false, reason: 'bad_typ' });
});
