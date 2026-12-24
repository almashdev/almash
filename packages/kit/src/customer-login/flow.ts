import { safeNext } from '../security/safe-next.ts';
import { rand, STATE_COOKIE_MAX_AGE_S } from '../sso/flow.ts';
import { b64uToText, bytesToB64u } from '../sso/jwt.ts';
import { constantTimeEqual } from '../sso/verify.ts';

// The customer's way to the hub and back (REQ-113): a state and a nonce in a short cookie of its own, never the staff one.
export const APP_CODE = /^[A-Za-z0-9_-]{43}$/;
export const customerFlowCookieName = (slug: string) => `__Host-${slug.replace(/[^a-z0-9]/gi, '')}_almash`;
export const clearCustomerFlowCookie = (slug: string) => `${customerFlowCookieName(slug)}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
/** PKCE S256: the challenge of a verifier. */
export const challengeOf = async (verifier: string): Promise<string> => bytesToB64u(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));

export interface CustomerFlow { nonce: string; next: string; app: boolean }
/** Off to the hub. `app` is a native app's PKCE challenge: it is the nonce as well, so the assertion made for this
 *  sign-in fits only the phone that holds the verifier, and the brand keeps nothing between the two steps. */
export function beginCustomerSignIn(o: { slug: string; hubPublicUrl: string; next?: string | null; app?: { challenge: string } }): { url: string; cookie: string; state: string } {
  if (o.app && !APP_CODE.test(o.app.challenge)) throw new Error('beginCustomerSignIn: the app challenge must be a PKCE S256 challenge');
  const state = rand(), nonce = o.app?.challenge ?? rand();
  const url = new URL('/id/authorize', o.hubPublicUrl);
  for (const [k, v] of Object.entries({ biz: o.slug, state, nonce, ...(o.app ? { app: '1', code_challenge: o.app.challenge, code_challenge_method: 'S256' } : {}) })) url.searchParams.set(k, v);
  const value = bytesToB64u(new TextEncoder().encode(JSON.stringify({ state, nonce, next: safeNext(o.next, '/account'), ...(o.app ? { app: 1 } : {}) })));
  return { state, url: url.toString(), cookie: `${customerFlowCookieName(o.slug)}=${value}; Path=/; Max-Age=${STATE_COOKIE_MAX_AGE_S}; HttpOnly; Secure; SameSite=Lax` };
}

/** Back from the hub: the cookie, only when its state is the one in the address. Null otherwise (a sign-in this browser
 *  did not start, or one older than 10 minutes). */
export function readCustomerFlowCookie(cookieValue: string | undefined, stateFromQuery: string | null): CustomerFlow | null {
  if (!cookieValue || !stateFromQuery) return null;
  try {
    const o = JSON.parse(b64uToText(cookieValue)) as { state?: unknown; nonce?: unknown; next?: string; app?: unknown };
    if (typeof o.state !== 'string' || typeof o.nonce !== 'string' || !constantTimeEqual(o.state, stateFromQuery)) return null;
    return { nonce: o.nonce, next: safeNext(o.next, '/account'), app: o.app === 1 };
  } catch { return null; }
}

/** The one-time code for the hub's assertion, server to server. `post` signs the call (internal signRequest) and returns
 *  the parsed JSON, with or without the hub's { data } envelope. An app code needs its PKCE verifier. */
export async function exchangeCustomerCode(post: (path: string, body: unknown) => Promise<unknown>, code: string, verifier?: string): Promise<string | null> {
  if (!/^[A-Za-z0-9_-]{32,64}$/.test(code)) return null;
  const r = (await post('/internal/v1/customer/exchange', { code, ...(verifier === undefined ? {} : { verifier }) }).catch(() => null)) as { assertion?: unknown; data?: { assertion?: unknown } } | null;
  const a = r?.data?.assertion ?? r?.assertion;
  return typeof a === 'string' ? a : null;
}
