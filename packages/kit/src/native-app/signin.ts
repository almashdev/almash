// Staff sign-in through the phone's browser with PKCE (shared by every brand app; first built in the AdRunners app).
// The flow: make a verifier, open <site>/sso/start?app=1&challenge=<S256>, the hub signs the person in with two steps,
// the site sends the browser to https://<domain>/app/staff-callback?code=... (a universal link), and the app trades
// code and verifier for a staff token. A customer's Almash login (REQ-113) is the same with /account/almash/start and
// /app/account-callback (docs/kit/customer-login.md). Pure TypeScript, tested in signin.test.ts.

/** base64 to base64url without padding. */
export const b64u = (b64: string) => b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
/** 32 random bytes as base64url: a 43 character verifier (RFC 7636). */
export function verifierFrom(bytes: Uint8Array): string {
  if (bytes.length < 32) throw new Error('not enough random bytes');
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let out = '', bits = 0, acc = 0;
  for (const b of bytes) { acc = (acc << 8) | b; bits += 8; while (bits >= 6) { bits -= 6; out += A[(acc >> bits) & 63]; } acc &= (1 << bits) - 1; }
  return bits > 0 ? out + A[(acc << (6 - bits)) & 63] : out;
}
export const startUrl = (site: string, challenge: string, path: '/sso/start' | '/account/almash/start' = '/sso/start') => `${site.replace(/\/+$/, '')}${path}?app=1&challenge=${encodeURIComponent(challenge)}`;

/** The browser's return to the app: a one-time code, a reason it was refused, or null when the address is not the brand's. */
export function readReturn(url: string, site: string, path: '/app/staff-callback' | '/app/account-callback' = '/app/staff-callback'): { code: string } | { error: string } | null {
  const base = `${site.replace(/\/+$/, '')}${path}`;
  if (!url.startsWith(`${base}?`)) return null;
  const q = new URLSearchParams(url.slice(base.length + 1).split('#')[0]);
  const code = q.get('code');
  if (code && /^[A-Za-z0-9_-]{43}$/.test(code)) return { code };
  const error = q.get('error');
  return { error: error && /^[a-z_]{1,20}$/.test(error) ? error : 'token' };
}
/** A verifier kept while the browser is open lives 10 minutes (the site's flow cookie), then it is dropped. */
export const VERIFIER_TTL_MS = 10 * 60 * 1000;
export const verifierFresh = (savedAt: number, now = Date.now()) => now - savedAt >= 0 && now - savedAt < VERIFIER_TTL_MS;
