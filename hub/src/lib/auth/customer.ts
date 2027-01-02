import { randomInt } from 'node:crypto';
import { hmacHex } from '../crypto/enc.ts';

// The pure half of the customer login (0033, REQ-114): cookie names, the code, and the checks on what a brand or a
// browser sends. Kept apart from the staff sign-in (cookie.ts): other cookies, other tables, other functions.

/** The customer session and the browser that asked for a code. `dev`: local http only, where browsers refuse __Host-. */
export const customerCookies = (dev: boolean) => (dev ? { session: 'almash_id_dev', browser: 'almash_id_code_dev' } : { session: '__Host-almash_id', browser: '__Host-almash_id_code' });
export const TOKEN = /^[A-Za-z0-9_-]{43}$/;
/** 24 hours, the same as app.customer_code_use (0060): one press opens every brand, so it must not stay open on a shared computer. */
export const SESSION_SECONDS = 86400;
export const CODE_SECONDS = 600;

/** 8 digits: with 5 tries a code, guessing over many addresses at once stays hopeless (0037). */
export const newCode = (): string => String(randomInt(0, 100_000_000)).padStart(8, '0');
/** The code as the database keeps it: keyed with the server's secret and tied to the browser that asked, so neither a
 *  copy of the table nor the code alone is of use anywhere else. */
export const codeHash = (secret: string, browser: string, code: string): string => hmacHex(secret, `customer-code:${browser}:${code}`);

/** Where a customer goes after signing in: their own page, or on to the brand they came from. Never a staff page. */
export function customerNext(next: unknown): string {
  if (typeof next !== 'string' || !next.startsWith('/id/authorize?')) return '/id';
  const a = readAuthorize(new URLSearchParams(next.slice('/id/authorize?'.length)));
  return a ? authorizePath(a) : '/id';
}

export interface Authorize { biz: string; state: string; nonce: string; challenge: string | null }
/** A brand's request to sign a customer in. An app request (app=1) carries a PKCE S256 challenge; a web one must not. */
export function readAuthorize(q: { get(name: string): string | null }): Authorize | null {
  const biz = q.get('biz') ?? '', state = q.get('state') ?? '', nonce = q.get('nonce') ?? '', challenge = q.get('code_challenge');
  if (!/^[a-z]{3,12}$/.test(biz) || !/^[\w-]{16,128}$/.test(state) || !/^[\w-]{16,128}$/.test(nonce)) return null;
  if (q.get('app') === '1' ? !TOKEN.test(challenge ?? '') || (q.get('code_challenge_method') ?? 'S256') !== 'S256' : challenge !== null) return null;
  return { biz, state, nonce, challenge };
}
export const authorizeQuery = (a: Authorize): string =>
  new URLSearchParams({ biz: a.biz, state: a.state, nonce: a.nonce, ...(a.challenge ? { app: '1', code_challenge: a.challenge } : {}) }).toString();
export const authorizePath = (a: Authorize): string => `/id/authorize?${authorizeQuery(a)}`;

/** Back to the brand's registered address, with a code or with the reason there is none. */
export function returnUrl(redirect: string, state: string, r: { code: string } | { error: 'switched_off' | 'cancelled' }): string {
  const u = new URL(redirect);
  for (const [k, v] of Object.entries(r)) u.searchParams.set(k, v as string);
  u.searchParams.set('state', state);
  return u.toString();
}

/** "Chrome on Windows": enough for a person to know their own devices. */
export function deviceName(ua: string | null): string {
  const s = ua ?? '';
  const os = /iPhone|iPad/.test(s) ? (/iPad/.test(s) ? 'iPad' : 'iPhone') : /Android/.test(s) ? 'Android' : /Windows/.test(s) ? 'Windows' : /Mac OS X/.test(s) ? 'Mac' : /Linux/.test(s) ? 'Linux' : null;
  const app = /Edg/.test(s) ? 'Edge' : /OPR\//.test(s) ? 'Opera' : /SamsungBrowser/.test(s) ? 'Samsung Internet' : /Firefox|FxiOS/.test(s) ? 'Firefox' : /Chrome|CriOS/.test(s) ? 'Chrome' : /Safari/.test(s) ? 'Safari' : null;
  return app && os ? `${app} on ${os}` : app ?? os ?? 'A browser';
}
