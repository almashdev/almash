import { createHash, createPublicKey, verify, X509Certificate, type KeyObject } from 'node:crypto';
import { decodeCbor } from './cbor.ts';

// Apple App Attest, server side (https://developer.apple.com/documentation/devicecheck/validating-apps-that-connect-to-your-server).
// `verifyAttestation` runs once per app install (it makes the key trusted); `verifyAssertion` runs on every protected request.
// The brand stores { publicKeyPem, counter } per key id (see store.ts). Pure Node crypto, no dependencies.

const sha256 = (b: Uint8Array | string) => createHash('sha256').update(b).digest();
const OID_NONCE = Buffer.from('2a864886f763640802', 'hex'); // 1.2.840.113635.100.8.2
const AAGUID = { production: Buffer.from('appattest\0\0\0\0\0\0\0'), development: Buffer.from('appattestdevelop') };

export type Attested = { publicKeyPem: string; counter: number; environment: 'production' | 'development' };
export class AttestError extends Error { code: string; constructor(code: string) { super(code); this.code = code; } }
function fail(code: string): never { throw new AttestError(code); }

/** The nonce Apple put in the leaf certificate: the last 32 bytes of the extension's OCTET STRING, after the 04 20 header. */
export function nonceFromCert(der: Buffer): Buffer | null {
  const at = der.indexOf(OID_NONCE);
  if (at < 0) return null;
  let p = at + OID_NONCE.length;
  if (der[p] === 0x01) p += 3; // optional BOOLEAN critical
  if (der[p] !== 0x04) return null;
  p++;
  let n = der[p++]!;
  if (n & 0x80) { const k = n & 0x7f; n = 0; for (let i = 0; i < k; i++) n = n * 256 + der[p++]!; }
  const ext = der.subarray(p, p + n);
  if (ext.length < 34 || ext[ext.length - 34] !== 0x04 || ext[ext.length - 33] !== 0x20) return null;
  return Buffer.from(ext.subarray(ext.length - 32));
}

/** The 65 byte uncompressed P-256 point of a public key (the last 65 bytes of its SPKI). */
const pointOf = (k: KeyObject) => (k.export({ type: 'spki', format: 'der' }) as Buffer).subarray(-65);

export function parseAuthData(a: Uint8Array) {
  const b = Buffer.from(a);
  if (b.length < 37) fail('auth_data');
  const out = { rpIdHash: b.subarray(0, 32), flags: b[32]!, counter: b.readUInt32BE(33), aaguid: null as Buffer | null, credentialId: null as Buffer | null };
  if (b.length > 37) {
    if (b.length < 55) fail('auth_data');
    out.aaguid = b.subarray(37, 53);
    const n = b.readUInt16BE(53);
    if (b.length < 55 + n) fail('auth_data');
    out.credentialId = b.subarray(55, 55 + n);
  }
  return out;
}

/** Verify an attestation. `appId` is "<TeamID>.<bundle id>". `rootPem` is Apple's App Attestation Root CA (a deploy setting). */
export function verifyAttestation(o: { attestation: string; challenge: string; keyId: string; appId: string; rootPem: string; allowDevelopment?: boolean; now?: Date }): Attested {
  const now = o.now ?? new Date();
  let top: Record<string, unknown>;
  try { top = decodeCbor(Buffer.from(o.attestation, 'base64')) as Record<string, unknown>; } catch { return fail('cbor'); }
  const stmt = top.attStmt as { x5c?: Uint8Array[] } | undefined;
  const authData = top.authData;
  if (top.fmt !== 'apple-appattest' || !(authData instanceof Uint8Array) || !stmt?.x5c || stmt.x5c.length !== 2) return fail('format');
  const leaf = new X509Certificate(Buffer.from(stmt.x5c[0]!)), inter = new X509Certificate(Buffer.from(stmt.x5c[1]!)), root = new X509Certificate(o.rootPem);
  // 1. the chain: leaf by intermediate by Apple's root, all in date
  if (!leaf.verify(inter.publicKey) || !inter.verify(root.publicKey)) fail('chain');
  for (const c of [leaf, inter, root]) if (new Date(c.validFrom) > now || new Date(c.validTo) < now) fail('chain_dates');
  // 2. the nonce: SHA256(authData || SHA256(challenge)) equals the one in the leaf
  const nonce = sha256(Buffer.concat([authData, sha256(o.challenge)]));
  const inCert = nonceFromCert(Buffer.from(stmt.x5c[0]!));
  if (!inCert || !inCert.equals(nonce)) fail('nonce');
  // 3. the key id is the hash of the leaf's public key
  const point = pointOf(leaf.publicKey);
  const keyHash = sha256(point);
  if (!keyHash.equals(Buffer.from(o.keyId, 'base64'))) fail('key_id');
  // 4. the authenticator data
  const a = parseAuthData(authData);
  if (!a.rpIdHash.equals(sha256(o.appId))) fail('app_id');
  if (a.counter !== 0) fail('counter');
  const env = a.aaguid?.equals(AAGUID.production) ? 'production' : a.aaguid?.equals(AAGUID.development) ? 'development' : null;
  if (!env || (env === 'development' && !o.allowDevelopment)) fail('environment');
  if (!a.credentialId || !a.credentialId.equals(keyHash)) fail('credential');
  return { publicKeyPem: leaf.publicKey.export({ type: 'spki', format: 'pem' }) as string, counter: 0, environment: env as 'production' | 'development' };
}

/** Verify an assertion for `clientData` (the exact string the app passed to generateAssertionAsync). Returns the new counter. */
export function verifyAssertion(o: { assertion: string; clientData: string; publicKeyPem: string; appId: string; lastCounter: number }): { counter: number } {
  let top: Record<string, unknown>;
  try { top = decodeCbor(Buffer.from(o.assertion, 'base64')) as Record<string, unknown>; } catch { return fail('cbor'); }
  const sig = top.signature, authData = top.authenticatorData;
  if (!(sig instanceof Uint8Array) || !(authData instanceof Uint8Array)) return fail('format');
  const a = parseAuthData(authData);
  if (!a.rpIdHash.equals(sha256(o.appId))) fail('app_id');
  const nonce = sha256(Buffer.concat([authData, sha256(o.clientData)]));
  const ok = verify('sha256', nonce, createPublicKey(o.publicKeyPem), Buffer.from(sig));
  if (!ok) fail('signature');
  if (a.counter <= o.lastCounter) fail('replay');
  return { counter: a.counter };
}
