import { createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify, type KeyObject } from 'node:crypto';
import { b64u, fromB64u } from '../crypto/enc.ts';

// Compact JWS with Ed25519 ("EdDSA"), on node:crypto only: no JOSE library, so there is no algorithm negotiation to
// get wrong. Anything that is not EdDSA is refused by the verifier before a key is looked up.
export interface JwsHeader { alg: string; typ?: string; kid?: string }
export interface Jwk { kty: string; crv?: string; x?: string; kid?: string; alg?: string; use?: string; d?: string }

export function signEdDSA(header: JwsHeader, payload: object, key: KeyObject): string {
  const input = `${b64u(JSON.stringify(header))}.${b64u(JSON.stringify(payload))}`;
  return `${input}.${b64u(sign(null, Buffer.from(input), key))}`;
}

export interface Decoded { header: JwsHeader; payload: Record<string, unknown>; input: string; sig: Buffer }

/** Splits and parses a compact JWS without trusting anything in it. Null when it is not three base64url JSON parts. */
export function decodeJws(token: string): Decoded | null {
  if (typeof token !== 'string' || token.length > 8192) return null;
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((p) => !/^[A-Za-z0-9_-]+$/.test(p))) return null;
  try {
    const header = JSON.parse(fromB64u(parts[0]!).toString('utf8')) as JwsHeader;
    const payload = JSON.parse(fromB64u(parts[1]!).toString('utf8')) as Record<string, unknown>;
    if (!header || typeof header !== 'object' || !payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
    return { header, payload, input: `${parts[0]}.${parts[1]}`, sig: fromB64u(parts[2]!) };
  } catch { return null; }
}

export const verifyEdDSA = (input: string, sig: Buffer, key: KeyObject): boolean => {
  try { return sig.length === 64 && verify(null, Buffer.from(input), key, sig); } catch { return false; }
};

/** A new signing key: the public JWK to publish and the private key as PKCS#8 DER (stored sealed). */
export function generateSigningKey(): { publicJwk: Jwk; privatePkcs8: Buffer } {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const jwk = publicKey.export({ format: 'jwk' }) as Jwk;
  return { publicJwk: { kty: jwk.kty, crv: jwk.crv, x: jwk.x }, privatePkcs8: privateKey.export({ format: 'der', type: 'pkcs8' }) };
}

export const privateKeyFromPkcs8 = (der: Buffer): KeyObject => createPrivateKey({ key: der, format: 'der', type: 'pkcs8' });

/** Only an Ed25519 public key is accepted; a JWK carrying a private part is refused. */
export function publicKeyFromJwk(jwk: Jwk): KeyObject | null {
  if (jwk.kty !== 'OKP' || jwk.crv !== 'Ed25519' || typeof jwk.x !== 'string' || jwk.d !== undefined) return null;
  try { return createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: jwk.x }, format: 'jwk' }); } catch { return null; }
}
