import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from './env';

// The unsubscribe link carries the address and a signature, so only a link we sent can unsubscribe that address.
const sign = (email: string) => createHmac('sha256', env.sessionSecret()).update(`unsub|${email}`).digest('base64url').slice(0, 32);
export const unsubToken = (email: string) => `${Buffer.from(email.toLowerCase()).toString('base64url')}.${sign(email.toLowerCase())}`;
export const unsubUrl = (email: string) => `${env.origin()}/unsubscribe?t=${unsubToken(email)}`;
export function readUnsub(token: string | null | undefined): string | null {
  const [body, sig] = (token ?? '').split('.');
  if (!body || !sig) return null;
  const email = Buffer.from(body, 'base64url').toString('utf8');
  const want = Buffer.from(sign(email)), got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got) ? email : null;
}
