import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { call } from '../db/repo.ts';
import { CODE_SECONDS, SESSION_SECONDS, TOKEN, customerCookies, type Authorize } from '../auth/customer.ts';
import { randomToken, sha256hex } from '../crypto/enc.ts';
import { env } from './env.ts';

// The customer's side of the hub (0033): a random token in its own cookie, only its hash in the database. No staff
// helper is used here and no staff page reads this cookie.
export interface Customer { id: string; email: string }
export interface Brand { slug: string; name: string; redirect: string; on: boolean }

const names = () => customerCookies(!env.secureCookie());
const options = (maxAge: number) => ({ httpOnly: true, secure: env.secureCookie(), sameSite: 'lax' as const, path: '/', maxAge });
const read = async (name: string): Promise<string | null> => { const v = (await cookies()).get(name)?.value; return v && TOKEN.test(v) ? v : null; };

/** The hash of this browser's customer session token (it may be ended: the database decides). */
export async function sessionHash(): Promise<string | null> { const t = await read(names().session); return t ? sha256hex(t) : null; }
export const getCustomer = cache(async (): Promise<Customer | null> => { const h = await sessionHash(); return h ? call<Customer | null>('customer_session_get', h) : null; });
export async function setCustomerCookie(token: string) { (await cookies()).set(names().session, token, options(SESSION_SECONDS)); }
export async function clearCustomerCookie() { (await cookies()).set(names().session, '', options(0)); }

/** The random token of the browser that asked for a code. `make` renews it for 10 minutes; without it, null when absent. */
export async function browserToken(make: true): Promise<string>;
export async function browserToken(make?: false): Promise<string | null>;
export async function browserToken(make = false): Promise<string | null> {
  const t = await read(names().browser);
  if (!make) return t;
  const v = t ?? randomToken(32);
  (await cookies()).set(names().browser, v, options(CODE_SECONDS));
  return v;
}
export async function clearBrowserToken() { (await cookies()).set(names().browser, '', options(0)); }

export const getBrand = cache((slug: string) => call<Brand | null>('customer_brand', slug));

/** A one-time code for the brand, or why not. `agreed`: the person just pressed Continue on the page that says what is shared. */
export async function authorize(a: Authorize, agreed: boolean): Promise<{ ok: true; redirect: string; code: string } | { ok: false; error: 'switched_off' | 'sign_in' | 'rate_limited' | 'agree' }> {
  const code = randomToken(32);
  const h = await sessionHash();
  const r = await call<{ ok: true; redirect: string } | { ok: false; error: 'switched_off' | 'sign_in' | 'rate_limited' | 'agree' }>('customer_authorize', h, a.biz, a.nonce, sha256hex(code), a.challenge, agreed);
  return r.ok ? { ...r, code } : r;
}
