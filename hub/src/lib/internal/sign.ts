import { randomUUID } from 'node:crypto';
import { hmacHex, safeEqual, sha256hex } from '../crypto/enc.ts';

// Signed calls between the hub and a business (7.1). Both directions use this module; the kit ships it too.
//   x-almash-signature: v1=<hex HMAC-SHA256(secret, timestamp \n METHOD \n path-and-query \n sha256hex(body))>
export const MAX_SKEW_S = 300;
export const H = {
  key: 'x-almash-key', ts: 'x-almash-timestamp', sig: 'x-almash-signature', actor: 'x-almash-actor', rid: 'x-almash-request-id'
} as const;

export function canonical(ts: string, method: string, pathAndQuery: string, body: string): string {
  return `${ts}\n${method.toUpperCase()}\n${pathAndQuery}\n${sha256hex(body)}`;
}

export function signRequest(o: { keyId: string; secret: Buffer; method: string; pathAndQuery: string; body?: string; now?: number; actor?: string; requestId?: string }): Record<string, string> {
  const ts = String(o.now ?? Math.floor(Date.now() / 1000));
  const h: Record<string, string> = {
    [H.key]: o.keyId, [H.ts]: ts, [H.sig]: `v1=${hmacHex(o.secret, canonical(ts, o.method, o.pathAndQuery, o.body ?? ''))}`,
    [H.rid]: o.requestId ?? randomUUID()
  };
  if (o.actor) h[H.actor] = o.actor;
  return h;
}

export interface KeyInfo { secret: Buffer; business: string; direction: 'hub_to_biz' | 'biz_to_hub' }
export type Verified = { ok: true; keyId: string; business: string; requestId: string; actor: string | null } | { ok: false; status: 401; code: string };

/**
 * Checks a signed request. `lookup` returns the secret for a key id (live, or retired with its overlap still running,
 * so two key ids work at once during a rotation) or null; a missing secret fails closed. Constant-time compare.
 */
export async function verifyRequest(o: {
  get: (name: string) => string | null; method: string; pathAndQuery: string; body: string; now?: number;
  direction: KeyInfo['direction']; lookup: (keyId: string) => Promise<KeyInfo | null>;
}): Promise<Verified> {
  const bad = (code: string): Verified => ({ ok: false, status: 401, code });
  const keyId = o.get(H.key); const ts = o.get(H.ts); const sig = o.get(H.sig);
  if (!keyId || !ts || !sig) return bad('unsigned');
  if (!/^\d{9,11}$/.test(ts)) return bad('bad_timestamp');
  const now = o.now ?? Math.floor(Date.now() / 1000);
  if (Math.abs(now - Number(ts)) > MAX_SKEW_S) return bad('stale_timestamp');
  if (!/^[a-z0-9-]{6,64}$/.test(keyId)) return bad('unknown_key');
  const k = await o.lookup(keyId).catch(() => null);
  if (!k || !k.secret || k.secret.length < 16 || k.direction !== o.direction) return bad('unknown_key');
  const want = `v1=${hmacHex(k.secret, canonical(ts, o.method, o.pathAndQuery, o.body))}`;
  if (!safeEqual(sig, want)) return bad('bad_signature');
  return { ok: true, keyId, business: k.business, requestId: o.get(H.rid) ?? randomUUID(), actor: o.get(H.actor) };
}
