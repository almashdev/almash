import { randomBytes, type KeyObject } from 'node:crypto';
import { call, json } from '../db/repo.ts';
import { open, seal } from '../crypto/enc.ts';
import { generateSigningKey, privateKeyFromPkcs8 } from '../sso/jws.ts';
import type { KeyInfo } from '../internal/sign.ts';
import { env } from './env.ts';

// Keys held sealed in the database with HUB_KEY_ENC: SSO signing keys (6.4) and service secrets (7.1).
// Each sealed value is bound to its purpose and id (AAD), so one cannot be swapped for another.

let signerCache: { kid: string; key: KeyObject; at: number } | null = null;

const stamp = () => new Date().toISOString().slice(0, 10).replace(/-/g, '');
const shortRand = () => randomBytes(3).toString('hex');

export async function addSigningKey(): Promise<string> {
  const kid = `hub-${stamp()}-${shortRand()}`;
  const k = generateSigningKey();
  await call('signing_key_add', kid, json(k.publicJwk), seal(env.keyEnc(), k.privatePkcs8, `sso-key:${kid}`));
  signerCache = null;
  return kid;
}

/** The key that signs now (cached a minute); the first call on an empty database makes one. */
export async function signer(): Promise<{ kid: string; key: KeyObject }> {
  if (signerCache && Date.now() - signerCache.at < 60_000) return signerCache;
  let cur = await call<{ kid: string; private_enc: string } | null>('signing_key_current');
  if (!cur) { await addSigningKey(); cur = await call<{ kid: string; private_enc: string } | null>('signing_key_current'); }
  if (!cur) throw new Error('no signing key');
  const key = privateKeyFromPkcs8(open(env.keyEnc(), Buffer.from(cur.private_enc, 'base64'), `sso-key:${cur.kid}`));
  signerCache = { kid: cur.kid, key, at: Date.now() };
  return signerCache;
}

/** The 90-day rotation: publish a new key (it signs 24 hours later), retire the keys it replaced. Run by the tick. */
export async function rotateSigningKeys(): Promise<void> {
  const s = await call<{ current: string | null; newest_age_days: number | null; replaced: string[] }>('signing_key_status');
  if (!s.current) { await addSigningKey(); return; }
  for (const kid of s.replaced) await call('signing_key_retire', kid);
  if ((s.newest_age_days ?? 0) >= 90) await addSigningKey();
}

export async function serviceKey(keyId: string): Promise<KeyInfo | null> {
  // the server's own sender: the backup jobs (env secret, 32 bytes base64)
  if (keyId === 'hub-jobs') {
    const s = env.jobsSecret();
    return s && s.length >= 32 ? { secret: s, business: '', direction: 'biz_to_hub' } : null;
  }
  const k = await call<{ business: string; direction: KeyInfo['direction']; secret_enc: string } | null>('service_key_lookup', keyId);
  if (!k) return null;
  return { business: k.business, direction: k.direction, secret: open(env.keyEnc(), Buffer.from(k.secret_enc, 'base64'), `service-key:${keyId}`) };
}

export async function serviceKeyFor(business: string): Promise<{ keyId: string; secret: Buffer; internalUrl: string } | null> {
  const k = await call<{ key_id: string; secret_enc: string; internal_url: string } | null>('service_key_for', business);
  if (!k) return null;
  return { keyId: k.key_id, internalUrl: k.internal_url, secret: open(env.keyEnc(), Buffer.from(k.secret_enc, 'base64'), `service-key:${k.key_id}`) };
}

/** A new secret for one direction (owner, Businesses page). Returned once, base64, for the business's env file. */
export async function newServiceKey(actor: string, business: string, direction: KeyInfo['direction']): Promise<{ keyId: string; secret: string }> {
  const keyId = `${direction === 'hub_to_biz' ? `hub-to-${business}` : `${business}-to-hub`}-${stamp()}${shortRand()}`;
  // the business signs with the text it is given (kit internal/sign.ts), so the text itself is what the hub keeps
  const secret = randomBytes(32).toString('base64');
  await call('service_key_add', actor, business, direction, keyId, seal(env.keyEnc(), Buffer.from(secret), `service-key:${keyId}`), '24 hours');
  return { keyId, secret };
}

export const sealTotp = (secret: string, staffId: string) => seal(env.keyEnc(), secret, `totp:${staffId}`);
export const openTotp = (sealedB64: string, staffId: string) => open(env.keyEnc(), Buffer.from(sealedB64, 'base64'), `totp:${staffId}`).toString();
