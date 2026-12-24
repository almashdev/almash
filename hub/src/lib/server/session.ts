import 'server-only';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { call } from '../db/repo.ts';
import { readSid, signSid, cookieOptions } from '../auth/cookie.ts';
import { sha256hex } from '../crypto/enc.ts';
import { connection } from '../auth/connection.ts';
import { env } from './env.ts';

export interface Session { sid: string; staff_id: string; email: string; name: string; is_owner: boolean; aal: 'aal1' | 'aal2'; sfa: string | null; enrolled: boolean; is_demo?: boolean; expires_at: string }

/** The request's hub session of any account, the App Review demo included: only for sign-in, sign-out and SSO. One
 *  database read per request (React cache). */
export const getAnySession = cache(async (): Promise<Session | null> => {
  const jar = await cookies();
  let sid: string | null = null;
  try { sid = readSid(env.cookieSecret(), jar.get(env.cookieName())?.value); } catch { return null; }
  if (!sid) return null;
  return (await call<Session | null>('session_get', sid)) ?? null;
});

/** The portal's session: null for the App Review demo account, so no portal page, action or API answers it by default. */
export async function getSession(): Promise<Session | null> {
  const s = await getAnySession();
  return s && !s.is_demo ? s : null;
}

/** A signed-in page: no session goes to sign-in, a session without the second factor finishes it first. */
export async function requireStaff(page?: string): Promise<Session> {
  // the layout asks first and knows no page, so the address that was opened decides where sign-in returns to
  const next = safeNext((await headers()).get('x-hub-path') ?? page);
  const s = await getAnySession();
  if (!s) redirect(`/sign-in?next=${encodeURIComponent(next)}`);
  if (s.aal !== 'aal2') redirect(`/sign-in/second-factor?next=${encodeURIComponent(next)}`);
  // The App Review demo account signs in to a brand site through SSO only; the hub portal holds live data and stays closed to it.
  if (s.is_demo) redirect('/no-access');
  return s;
}

export async function requireOwner(next?: string): Promise<Session> {
  const s = await requireStaff(next);
  if (!s.is_owner) redirect('/today');
  return s;
}

export async function setSessionCookie(sid: string) {
  (await cookies()).set(env.cookieName(), signSid(env.cookieSecret(), sid), { ...cookieOptions, secure: env.secureCookie() });
}
export async function clearSessionCookie() {
  (await cookies()).set(env.cookieName(), '', { ...cookieOptions, secure: env.secureCookie(), maxAge: 0 });
}

/** A salted hash of the caller's connection (10.4: keys never hold the address itself). Only Cloudflare's CF-Connecting-IP is trusted; X-Forwarded-For can be forged. */
export async function ipHash(): Promise<string> {
  const h = await headers();
  const ip = h.get('cf-connecting-ip')?.trim() || 'unknown';
  return sha256hex(`${env.ipSalt()}:${connection(ip)}`).slice(0, 32);
}
export async function userAgent(): Promise<string> {
  return ((await headers()).get('user-agent') ?? '').slice(0, 300);
}

/** The return path after sign-in: a path on the hub only. */
export function safeNext(next: unknown, fallback = '/today'): string {
  if (typeof next !== 'string' || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\') || next.length > 1024 || /[\r\n]/.test(next)) return fallback;
  return next;
}
