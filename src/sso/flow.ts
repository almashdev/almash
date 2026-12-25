import { safeNext } from '../security/safe-next.ts';
import { b64uToText, bytesToB64u } from './jwt.ts';
import { constantTimeEqual } from './verify.ts';

// Steps 1 to 6 of the sign-in flow (spec 6.5), the parts that are not the token check.

export const rand = (bytes = 16): string => bytesToB64u(crypto.getRandomValues(new Uint8Array(bytes)));
export const STATE_COOKIE_MAX_AGE_S = 600;

/** A step-up sign-in accepts a second factor passed up to this long before the request started (clock drift only). */
export const FRESH_SKEW_S = 5;

export interface FlowStart { state: string; nonce: string; next: string; url: string; cookie: string }
/** Step 2: a random state and nonce in a short cookie, and the hub's authorize URL. `hubPublicUrl` is https://hub.almash.ca. */
/** `fresh`: a step-up (money action): the hub must ask for the second factor again, and the callback refuses an assertion whose `sfa` is older than this request. */
export function beginSignIn(o: { slug: string; hubPublicUrl: string; next?: string | null; fresh?: boolean; nowS?: number }): FlowStart {
  const state = rand(), nonce = rand();
  const next = safeNext(o.next, '/staff');
  const url = new URL('/sso/authorize', o.hubPublicUrl);
  url.searchParams.set('biz', o.slug); url.searchParams.set('state', state); url.searchParams.set('nonce', nonce);
  if (o.fresh) url.searchParams.set('fresh', '1');
  const startedAt = o.nowS ?? Math.floor(Date.now() / 1000);
  const value = bytesToB64u(new TextEncoder().encode(JSON.stringify({ state, nonce, next, ...(o.fresh ? { fresh: 1, t: startedAt } : {}) })));
  return { state, nonce, next, url: url.toString(), cookie: `__Host-${o.slug.replace(/[^a-z0-9]/gi, '')}_sso=${value}; Path=/; Max-Age=${STATE_COOKIE_MAX_AGE_S}; HttpOnly; Secure; SameSite=Lax` };
}

/** Step 5: the cookie checked against the `state` the hub sent back. Null on any mismatch. `minSfa` is set for a step-up
 *  sign-in: pass it to `verifyAssertion` so a reused (stale) second factor is refused. */
export function readFlowCookie(cookieValue: string | undefined, stateFromQuery: string | null): { nonce: string; next: string; fresh: boolean; minSfa?: number } | null {
  if (!cookieValue || !stateFromQuery) return null;
  try {
    const o = JSON.parse(b64uToText(cookieValue)) as { state?: string; nonce?: string; next?: string; fresh?: number; t?: number };
    if (typeof o.state !== 'string' || !constantTimeEqual(o.state, stateFromQuery) || typeof o.nonce !== 'string') return null;
    const base = { nonce: o.nonce, next: safeNext(o.next, '/staff') };
    // a step-up cookie without a usable start time fails closed: nothing is old enough to pass
    if (o.fresh === 1) return { ...base, fresh: true, minSfa: typeof o.t === 'number' && Number.isFinite(o.t) ? o.t - FRESH_SKEW_S : Number.MAX_SAFE_INTEGER };
    return { ...base, fresh: false };
  } catch { return null; }
}

export interface ExchangeReply { assertion: string }
/** Step 5: trade the one-time code for the assertion, from the server, on the private network. `post` signs the call
 *  (internal/sign.ts signRequest) and returns the parsed JSON. */
export async function exchangeCode(post: (path: string, body: unknown) => Promise<unknown>, code: string): Promise<string | null> {
  if (!/^[A-Za-z0-9_-]{16,128}$/.test(code)) return null;
  const r = (await post('/internal/v1/sso/exchange', { code }).catch(() => null)) as (Partial<ExchangeReply> & { data?: Partial<ExchangeReply> }) | null;
  // the hub answers { data: { assertion } }; a brand's caller may have opened the envelope already
  const a = r?.data?.assertion ?? r?.assertion;
  return typeof a === 'string' ? a : null;
}
