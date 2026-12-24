import { signRequest } from '../internal/sign.ts';
import { HubKeys, type JtiStore } from '../sso/verify.ts';
import { APP_CODE, beginCustomerSignIn, challengeOf, clearCustomerFlowCookie, customerFlowCookieName, exchangeCustomerCode, readCustomerFlowCookie } from './flow.ts';
import { verifyCustomerAssertion } from './verify.ts';

// The whole customer login for one brand (REQ-113), so its route files only hand over the settings and one function that
// opens the brand's own session. Adoption steps per brand: docs/kit/customer-login.md.

export interface CustomerLoginEnv { hubPublicUrl?: string; hubInternalUrl?: string; hubIssuer?: string; keyId?: string; keySecret?: string }
/** Why nobody was signed in. The first three come from the brand, the rest from this file and the hub. */
export type CustomerRefusal = 'no_account' | 'closed' | 'switched_off' | 'cancelled' | 'expired' | 'unavailable';
export type OpenCustomerSession = (c: { sub: string; email: string }, req: Request) => Promise<{ ok: true; setCookies: string[]; next?: string } | { ok: false; reason: 'no_account' | 'closed' | 'switched_off' }>;

export interface CustomerLoginOptions {
  slug: string;
  env: CustomerLoginEnv;
  jti: JtiStore;
  /** The brand's own rule: find (or make) the account of this proven address and open its session. `setCookies` are whole
   *  Set-Cookie values; leave it empty when the brand sets its cookie through next/headers. */
  openCustomerSession: OpenCustomerSession;
  /** The brand's main host names. Anything else (a white-label or partner site) answers 404. */
  hosts: readonly string[];
  /** The brand's sign-in page, where ?almash=<reason> is shown. */
  signInPath: string;
  fetcher?: typeof fetch;
}

const NO_STORE = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };
const cookieOf = (req: Request, name: string) => (req.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);

export function customerLoginRoutes(o: CustomerLoginOptions) {
  const { hubPublicUrl, hubInternalUrl, keyId, keySecret, hubIssuer } = o.env;
  const ready = !!(hubPublicUrl && hubInternalUrl && keyId && keySecret);
  let keys: HubKeys | null = null;
  // the host Caddy matched (it writes X-Forwarded-Host itself); the server may add its own after a comma
  const ownHost = (req: Request) => o.hosts.includes((req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? '').split(',')[0]!.trim().toLowerCase());
  const go = (location: string, cookies: string[] = []) => {
    const h = new Headers({ location, ...NO_STORE });
    for (const c of cookies) h.append('set-cookie', c);
    return new Response(null, { status: 303, headers: h });
  };
  const refusal = (reason: CustomerRefusal) => `${o.signInPath}${o.signInPath.includes('?') ? '&' : '?'}almash=${reason}`;
  const post = async (path: string, body: unknown) => {
    const text = JSON.stringify(body);
    const r = await (o.fetcher ?? fetch)(hubInternalUrl!.replace(/\/$/, '') + path, { method: 'POST', body: text, cache: 'no-store', signal: AbortSignal.timeout(5000),
      headers: { 'content-type': 'application/json', ...signRequest({ keyId: keyId!, secret: keySecret!, method: 'POST', pathAndQuery: path, body: text }) } });
    if (!r.ok) throw new Error(`hub ${r.status}`);
    return r.json() as Promise<unknown>;
  };
  const who = async (code: string, nonce: string, verifier?: string): Promise<{ sub: string; email: string } | null> => {
    const assertion = await exchangeCustomerCode(post, code, verifier);
    if (!assertion) return null;
    keys ??= new HubKeys(hubInternalUrl!, o.fetcher);
    const v = await verifyCustomerAssertion(assertion, { slug: o.slug, nonce, jti: o.jti, keys, issuer: hubIssuer });
    return v.ok ? { sub: v.claims.sub, email: v.claims.email } : null;
  };

  return {
    /** GET /account/almash/start?next=/path. A native app adds app=1&challenge=<PKCE S256>. */
    async start(req: Request): Promise<Response> {
      if (!ownHost(req)) return new Response('Not found', { status: 404, headers: NO_STORE });
      const q = new URL(req.url).searchParams, app = q.get('app') === '1', challenge = q.get('challenge') ?? '';
      if (!ready) return go(app ? '/app/account-callback?error=unavailable' : refusal('unavailable'));
      if (app && !APP_CODE.test(challenge)) return new Response('Start the sign-in from the app again.', { status: 400, headers: NO_STORE });
      const f = beginCustomerSignIn({ slug: o.slug, hubPublicUrl: hubPublicUrl!, next: q.get('next'), ...(app ? { app: { challenge } } : {}) });
      return go(f.url, [f.cookie]);
    },

    /** GET /account/almash/callback, where the hub sends the browser back. A web sign-in opens the brand's session. An app
     *  sign-in goes to the app link /app/account-callback with the hub's own one-time code (60 seconds, single use, of no
     *  use without the verifier in the app), which the app sends to `finishApp`. */
    async callback(req: Request): Promise<Response> {
      if (!ownHost(req)) return new Response('Not found', { status: 404, headers: NO_STORE });
      const q = new URL(req.url).searchParams, clear = clearCustomerFlowCookie(o.slug);
      const flow = readCustomerFlowCookie(cookieOf(req, customerFlowCookieName(o.slug)), q.get('state'));
      const back = (reason: CustomerRefusal) => go(flow?.app ? `/app/account-callback?error=${reason}` : refusal(reason), [clear]);
      if (!flow) return back('expired');
      const error = q.get('error'), code = q.get('code') ?? '';
      if (error) return back(error === 'switched_off' || error === 'cancelled' ? error : 'unavailable');
      if (!ready) return back('unavailable');
      if (flow.app) return APP_CODE.test(code) ? go(`/app/account-callback?code=${code}`, [clear]) : back('expired');
      const c = await who(code, flow.nonce).catch(() => null);
      if (!c) return back('expired');
      const r = await o.openCustomerSession(c, req);
      return r.ok ? go(r.next ?? flow.next, [clear, ...r.setCookies]) : back(r.reason);
    },

    /** For the brand's native API: the code from the app link and the app's verifier, for the proven customer. The brand
     *  then opens its own app session. Null: start again. */
    async finishApp(body: { code?: unknown; verifier?: unknown }): Promise<{ sub: string; email: string } | null> {
      const { code, verifier } = body;
      if (!ready || typeof code !== 'string' || !APP_CODE.test(code) || typeof verifier !== 'string' || !APP_CODE.test(verifier)) return null;
      return who(code, await challengeOf(verifier), verifier).catch(() => null);
    }
  };
}

const NOTICE: Record<CustomerRefusal, string> = {
  no_account: 'There is no account here for that email address yet.',
  closed: 'The account for that email address is closed. Contact us to open it again.',
  switched_off: 'The Almash login is switched off here right now. Sign in below.',
  cancelled: 'You did not share your email address, so nothing changed. Sign in below, or try again.',
  expired: 'That sign-in took too long or was started in another browser. Try again.',
  unavailable: 'The Almash login does not answer right now. Sign in below, or try again in a few minutes.'
};
/** The words for ?almash=<reason> on the brand's sign-in page; null for anything else in the address. */
export const customerSignInNotice = (reason: unknown): string | null => (typeof reason === 'string' && Object.hasOwn(NOTICE, reason) ? NOTICE[reason as CustomerRefusal] : null);
