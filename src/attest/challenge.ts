import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

// A server challenge for attestation: random, short lived, tied to a purpose, signed with a server secret so the server
// keeps no row for it. `<expiry seconds>.<random>.<purpose>.<hmac>`. The caller makes it single use by remembering the id
// (the random part) for its lifetime (`seen`); a challenge that was used is refused.
export const CHALLENGE_SECONDS = 300;

export function makeChallenge(secret: string, purpose: string, nowMs = Date.now()): string {
  if (!/^[a-z0-9_-]{1,32}$/.test(purpose)) throw new Error('purpose must be 1 to 32 characters of a-z0-9_-');
  const body = `${Math.floor(nowMs / 1000) + CHALLENGE_SECONDS}.${randomBytes(16).toString('base64url')}.${purpose}`;
  return `${body}.${mac(secret, body)}`;
}
const mac = (secret: string, body: string) => createHmac('sha256', secret).update(body).digest('base64url');

/** The challenge's id when it is genuine, unexpired and for `purpose`; else null. */
export function readChallenge(secret: string, challenge: string, purpose: string, nowMs = Date.now()): { id: string } | null {
  const parts = challenge.split('.');
  if (parts.length !== 4 || parts[2] !== purpose) return null;
  const [exp, id, , sig] = parts as [string, string, string, string];
  const want = Buffer.from(mac(secret, parts.slice(0, 3).join('.')));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  if (!/^\d{1,12}$/.test(exp) || Number(exp) * 1000 < nowMs) return null;
  return { id };
}
