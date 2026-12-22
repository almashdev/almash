import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign, createPublicKey } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { decodeCbor } from './cbor.ts';
import { makeChallenge, readChallenge, bodyHash, clientDataFor, register, checkRequest, verifyAssertion, verifyAttestation, nonceFromCert, checkVerdict, AttestError, type KeyStore, type Config } from './index.ts';

const sha = (b: Uint8Array | string) => createHash('sha256').update(b).digest();
const enc = (major: number, n: number): Buffer => n < 24 ? Buffer.from([(major << 5) | n]) : n < 256 ? Buffer.from([(major << 5) | 24, n]) : Buffer.from([(major << 5) | 25, n >> 8, n & 255]);
const bytes = (b: Uint8Array) => Buffer.concat([enc(2, b.length), b]);
const text = (s: string) => Buffer.concat([enc(3, Buffer.byteLength(s)), Buffer.from(s)]);
const map = (...kv: [string, Buffer][]) => Buffer.concat([enc(5, kv.length), ...kv.flatMap(([k, v]) => [text(k), v])]);
const arr = (...v: Buffer[]) => Buffer.concat([enc(4, v.length), ...v]);

test('cbor decodes maps, arrays, bytes and refuses junk', () => {
  const v = decodeCbor(map(['a', enc(0, 5)], ['b', arr(text('x'), bytes(Buffer.from([1, 2])))], ['c', Buffer.from([0xf5])])) as any;
  assert.equal(v.a, 5); assert.equal(v.b[0], 'x'); assert.deepEqual([...v.b[1]], [1, 2]); assert.equal(v.c, true);
  assert.throws(() => decodeCbor(Buffer.from([0xa1, 0x18])), /cbor/);
  assert.throws(() => decodeCbor(Buffer.from([0xf9, 0, 0])), /cbor/);
  assert.throws(() => decodeCbor(Buffer.from([0x01, 0x02])), /trailing/);
});

test('challenge: genuine, purpose bound, expiring, tamper proof', () => {
  const c = makeChallenge('s3cret', 'form', 1_000_000);
  assert.ok(readChallenge('s3cret', c, 'form', 1_000_000 + 1000));
  assert.equal(readChallenge('s3cret', c, 'register', 1_000_000), null);
  assert.equal(readChallenge('other', c, 'form', 1_000_000), null);
  assert.equal(readChallenge('s3cret', c, 'form', 1_000_000 + 301_000), null);
  assert.equal(readChallenge('s3cret', c.replace(/\.[^.]+$/, '.AAAA'), 'form', 1_000_000), null);
  assert.throws(() => makeChallenge('s', 'Bad Purpose'));
});

const APP = 'TEAM123456.ca.example.app';
const store = (): KeyStore & { keys: Map<string, { publicKeyPem: string; counter: number }> } => {
  const keys = new Map<string, { publicKeyPem: string; counter: number }>(), seen = new Set<string>();
  return { keys, get: async (k) => keys.get(k) ?? null, put: async (k, v) => { keys.set(k, v); }, setCounter: async (k, n) => { keys.get(k)!.counter = n; }, firstUse: async (id) => !seen.has(id) && !!seen.add(id) };
};

// A fake device: a P-256 key, and an assertion made the way iOS makes it.
function device() {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const point = (publicKey.export({ type: 'spki', format: 'der' }) as Buffer).subarray(-65);
  const keyId = sha(point).toString('base64');
  const assertion = (clientData: string, counter: number, appId = APP) => {
    const auth = Buffer.concat([sha(appId), Buffer.from([0x40]), Buffer.from([counter >>> 24, counter >>> 16, counter >>> 8, counter].map((x) => x & 255))]);
    const sig = sign('sha256', sha(Buffer.concat([auth, sha(clientData)])), privateKey);
    return map(['signature', bytes(sig)], ['authenticatorData', bytes(auth)]).toString('base64');
  };
  return { privateKey, publicKey, point, keyId, assertion, pem: publicKey.export({ type: 'spki', format: 'pem' }) as string };
}

test('assertion: verifies, rejects replay, wrong app, wrong data', () => {
  const d = device();
  const cd = clientDataFor('c', '{"a":1}');
  assert.deepEqual(verifyAssertion({ assertion: d.assertion(cd, 1), clientData: cd, publicKeyPem: d.pem, appId: APP, lastCounter: 0 }), { counter: 1 });
  const code = (f: () => unknown) => { try { f(); } catch (e) { return (e as AttestError).code; } };
  assert.equal(code(() => verifyAssertion({ assertion: d.assertion(cd, 1), clientData: cd, publicKeyPem: d.pem, appId: APP, lastCounter: 1 })), 'replay');
  assert.equal(code(() => verifyAssertion({ assertion: d.assertion(cd, 2), clientData: cd + 'x', publicKeyPem: d.pem, appId: APP, lastCounter: 0 })), 'signature');
  assert.equal(code(() => verifyAssertion({ assertion: d.assertion(cd, 2, 'T.other'), clientData: cd, publicKeyPem: d.pem, appId: APP, lastCounter: 0 })), 'app_id');
  assert.equal(code(() => verifyAssertion({ assertion: 'AAAA', clientData: cd, publicKeyPem: d.pem, appId: APP, lastCounter: 0 })), 'cbor');
});

const hasOpenssl = (() => { try { execFileSync('openssl', ['version']); return true; } catch { return false; } })();

// A full fake Apple chain made with openssl, with the nonce extension in the leaf.
function attestationFixture(opts: { challenge: string; appId?: string; aaguid?: Buffer; counter?: number }) {
  const dir = mkdtempSync(join(tmpdir(), 'attest-'));
  const o = (...a: string[]) => execFileSync('openssl', a, { cwd: dir, stdio: 'pipe' });
  const ca = (name: string) => o('ecparam', '-name', 'prime256v1', '-genkey', '-noout', '-out', `${name}.key`);
  ca('root'); ca('inter');
  o('req', '-x509', '-new', '-key', 'root.key', '-sha256', '-days', '30', '-subj', '/CN=Fake Root', '-addext', 'basicConstraints=critical,CA:TRUE', '-out', 'root.pem');
  o('req', '-new', '-key', 'inter.key', '-subj', '/CN=Fake Inter', '-out', 'inter.csr');
  writeFileSync(join(dir, 'ca.ext'), 'basicConstraints=critical,CA:TRUE\n');
  o('x509', '-req', '-in', 'inter.csr', '-CA', 'root.pem', '-CAkey', 'root.key', '-CAcreateserial', '-days', '30', '-sha256', '-extfile', 'ca.ext', '-out', 'inter.pem');
  const d = device();
  const auth = Buffer.concat([sha(opts.appId ?? APP), Buffer.from([0x40]), Buffer.alloc(4, 0), opts.aaguid ?? Buffer.from('appattest\0\0\0\0\0\0\0'), Buffer.from([0, 32]), sha(d.point)]);
  if (opts.counter) auth.writeUInt32BE(opts.counter, 33);
  const nonce = sha(Buffer.concat([auth, sha(opts.challenge)]));
  writeFileSync(join(dir, 'leaf.pub'), d.pem);
  writeFileSync(join(dir, 'leaf.key'), d.privateKey.export({ type: 'pkcs8', format: 'pem' }) as string);
  o('req', '-new', '-key', 'leaf.key', '-subj', '/CN=Fake Leaf', '-out', 'leaf.csr');
  writeFileSync(join(dir, 'leaf.ext'), `1.2.840.113635.100.8.2=DER:3024a1220420${nonce.toString('hex')}\n`);
  o('x509', '-req', '-in', 'leaf.csr', '-CA', 'inter.pem', '-CAkey', 'inter.key', '-CAcreateserial', '-days', '30', '-sha256', '-extfile', 'leaf.ext', '-out', 'leaf.pem');
  const der = (f: string) => { const pem = readFileSync(join(dir, f), 'utf8'); return Buffer.from(pem.replace(/-----[^-]+-----|\s/g, ''), 'base64'); };
  const attestation = map(['fmt', text('apple-appattest')], ['attStmt', map(['x5c', arr(bytes(der('leaf.pem')), bytes(der('inter.pem')))])], ['authData', bytes(auth)]).toString('base64');
  return { attestation, keyId: d.keyId, rootPem: readFileSync(join(dir, 'root.pem'), 'utf8'), leafDer: der('leaf.pem'), nonce, device: d };
}

test('attestation: chain, nonce, key id, app id', { skip: !hasOpenssl }, () => {
  const challenge = 'chal-1';
  const f = attestationFixture({ challenge });
  assert.ok(nonceFromCert(f.leafDer)!.equals(f.nonce));
  const a = verifyAttestation({ attestation: f.attestation, challenge, keyId: f.keyId, appId: APP, rootPem: f.rootPem });
  assert.equal(a.counter, 0); assert.equal(a.environment, 'production');
  const code = (over: object) => { try { verifyAttestation({ attestation: f.attestation, challenge, keyId: f.keyId, appId: APP, rootPem: f.rootPem, ...over }); } catch (e) { return (e as AttestError).code; } };
  assert.equal(code({ challenge: 'other' }), 'nonce');
  assert.equal(code({ appId: 'T.other' }), 'app_id');
  assert.equal(code({ keyId: sha('x').toString('base64') }), 'key_id');
  assert.equal(code({ rootPem: attestationFixture({ challenge }).rootPem }), 'chain');
  assert.equal(code({ now: new Date(Date.now() + 90 * 86400_000) }), 'chain_dates');
  const dev = attestationFixture({ challenge, aaguid: Buffer.from('appattestdevelop') });
  assert.throws(() => verifyAttestation({ attestation: dev.attestation, challenge, keyId: dev.keyId, appId: APP, rootPem: dev.rootPem }), /environment/);
  assert.equal(verifyAttestation({ attestation: dev.attestation, challenge, keyId: dev.keyId, appId: APP, rootPem: dev.rootPem, allowDevelopment: true }).environment, 'development');
  assert.throws(() => verifyAttestation({ ...attestationFixture({ challenge, counter: 3 }), challenge, appId: APP } as any), /counter/);
});

test('register then checkRequest end to end (iOS), single use challenges, body bound', { skip: !hasOpenssl }, async () => {
  const s = store();
  const secret = 'k';
  const rc = makeChallenge(secret, 'register');
  const f = attestationFixture({ challenge: rc });
  const cfg: Config = { secret, iosAppId: APP, appleRootPem: f.rootPem, androidPackage: 'ca.example.app', store: s };
  assert.deepEqual(await register(cfg, { keyId: f.keyId, attestation: f.attestation, challenge: rc }), { ok: true });
  assert.deepEqual(await register(cfg, { keyId: f.keyId, attestation: f.attestation, challenge: rc }), { ok: false, code: 'challenge' });
  const body = '{"name":"A"}';
  const fc = makeChallenge(secret, 'form');
  const proof = { platform: 'ios' as const, keyId: f.keyId, challenge: fc, assertion: f.device.assertion(clientDataFor(fc, body), 1) };
  assert.deepEqual(await checkRequest(cfg, proof, '{"name":"B"}'), { ok: false, code: 'signature' });
  const fc2 = makeChallenge(secret, 'form');
  const p2 = { ...proof, challenge: fc2, assertion: f.device.assertion(clientDataFor(fc2, body), 1) };
  assert.deepEqual(await checkRequest(cfg, p2, body), { ok: true });
  assert.deepEqual(await checkRequest(cfg, p2, body), { ok: false, code: 'challenge' });
  const fc3 = makeChallenge(secret, 'form');
  assert.deepEqual(await checkRequest(cfg, { ...proof, challenge: fc3, assertion: f.device.assertion(clientDataFor(fc3, body), 1) }, body), { ok: false, code: 'replay' });
  assert.deepEqual(await checkRequest(cfg, { ...proof, keyId: 'nope', challenge: makeChallenge(secret, 'form') }, body), { ok: false, code: 'unknown_key' });
});

test('Play Integrity verdict rules', () => {
  const now = 1_700_000_000_000;
  const good = { requestDetails: { requestPackageName: 'p', requestHash: 'h', timestampMillis: String(now - 1000) }, appIntegrity: { appRecognitionVerdict: 'PLAY_RECOGNIZED', certificateSha256Digest: ['d1'] }, deviceIntegrity: { deviceRecognitionVerdict: ['MEETS_DEVICE_INTEGRITY'] } };
  const o = { packageName: 'p', requestHash: 'h', certDigests: ['d1'], now };
  assert.deepEqual(checkVerdict(good, o), { ok: true });
  assert.equal((checkVerdict(good, { ...o, packageName: 'q' }) as any).code, 'package');
  assert.equal((checkVerdict(good, { ...o, requestHash: 'x' }) as any).code, 'request_hash');
  assert.equal((checkVerdict(good, { ...o, now: now + 200_000 }) as any).code, 'stale');
  assert.equal((checkVerdict(good, { ...o, certDigests: ['zz'] }) as any).code, 'certificate');
  assert.equal((checkVerdict({ ...good, appIntegrity: { appRecognitionVerdict: 'UNRECOGNIZED_VERSION' } }, o) as any).code, 'app');
  assert.equal((checkVerdict({ ...good, deviceIntegrity: { deviceRecognitionVerdict: [] } }, o) as any).code, 'device');
});

test('bodyHash is stable base64url', () => { assert.equal(bodyHash('a'), createHash('sha256').update('a').digest('base64url')); });
