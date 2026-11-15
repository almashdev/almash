import 'server-only';
import { headers } from 'next/headers';
import { addressKey } from '@kit/security/rate.ts';
import { env } from './env';

/** The visitor's address as the proxy in front reports it (Cloudflare, then Caddy), never a header a browser can set alone. */
export function addressOf(h: Headers): string | null {
  return h.get('cf-connecting-ip') ?? h.get('x-real-ip') ?? h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
}
/** A salted, day-scoped hash of the address for rate limits and visitor counts: the address itself is never stored. */
export async function visitorKey(h?: Headers): Promise<string> {
  const hh = h ?? (await headers());
  return (await addressKey(addressOf(hh) ?? 'unknown', env.ipSalt())) ?? 'unknown';
}
