'use server';
import { after } from 'next/server';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { fromOwnPage } from '../../../../packages/kit/src/security/own-page.ts';
import { call } from '@/lib/db/repo';
import { codeHash, newCode, readAuthorize, returnUrl } from '@/lib/auth/customer';
import { randomToken, sha256hex } from '@/lib/crypto/enc';
import { authorize, browserToken, clearBrowserToken, clearCustomerCookie, sessionHash, setCustomerCookie } from '@/lib/server/customer';
import { env } from '@/lib/server/env';
import { mailReady, sendCustomerMail } from '@/lib/server/notify';
import { ipHash, userAgent } from '@/lib/server/session';

// The customer login's writes (0033). Every rule is in the database; these say its answers in plain words. Nothing here
// tells whether an address already has a login.
export type EmailState = { email: string; sentAt?: number; resendIn?: number; error?: string } | null;
export type CodeState = { error?: string; ended?: boolean } | null;
const OFF = 'The Almash login is switched off right now. Use the sign-in of the website you came from.';

export async function requestCodeAction(_: EmailState, fd: FormData): Promise<EmailState> {
  const email = String(fd.get('email') ?? '').trim().toLowerCase().slice(0, 250);
  if (!email) return { email, error: 'Enter your email address.' };
  if (!mailReady()) return { email, error: 'We cannot send sign-in emails right now. Try again in a few minutes.' };
  if (!fromOwnPage(await headers())) return { email, error: 'We could not check your browser. Load this page again, then ask for the code.' };
  const browser = await browserToken(true), code = newCode();
  const r = await call<{ ok: boolean; error?: string; seconds?: number; mail?: string }>('customer_code_request', email, sha256hex(browser), codeHash(env.cookieSecret(), browser, code), code, await ipHash());
  if (r.error === 'wait') return { email, sentAt: Date.now(), resendIn: r.seconds };
  if (!r.ok) return { email, error: r.error === 'bad_email' ? 'That does not look like an email address. Check it for a typing mistake.'
    : r.error === 'switched_off' ? OFF : 'Too many codes were asked for. Wait 15 minutes, then try again.' };
  // after the answer, so the person does not wait for the mail server and the answer takes as long for every address
  after(() => sendCustomerMail(r.mail).then(() => undefined, (e: Error) => console.error('[hub] customer sign-in mail failed', e.message)));
  return { email, sentAt: Date.now(), resendIn: 30 };
}

export async function useCodeAction(_: CodeState, fd: FormData): Promise<CodeState> {
  const code = String(fd.get('code') ?? '').replace(/\D/g, '');
  if (code.length !== 8) return { error: 'Enter the 8 digits from the email.' };
  const ended = { error: 'That code has run out. Send a new one.', ended: true };
  const browser = await browserToken();
  if (!browser) return ended;
  const token = randomToken(32);
  const r = await call<{ ok: boolean; error?: string; left?: number }>('customer_code_use', sha256hex(browser), codeHash(env.cookieSecret(), browser, code), sha256hex(token), await sessionHash(), await userAgent());
  if (r.ok) { await setCustomerCookie(token); await clearBrowserToken(); return null; } // the page shows the way on
  if (r.error === 'wrong') return { error: `That code is not right. Check the newest email. ${r.left === 1 ? '1 try' : `${r.left} tries`} left.` };
  if (r.error === 'too_many') return { error: 'That was the fifth wrong code, so it no longer works. Send a new one.', ended: true };
  return r.error === 'switched_off' ? { error: OFF } : ended;
}

export type ContinueState = { go?: string; error?: string } | null;
/** The first time for a brand: the person pressed Continue, under the words that say what is shared. */
export async function continueAction(_: ContinueState, fd: FormData): Promise<ContinueState> {
  const a = readAuthorize({ get: (n) => { const v = fd.get(n); return typeof v === 'string' ? v : null; } });
  if (!a) return { error: 'This sign-in link is not complete. Go back to the website you came from and try again.' };
  const r = await authorize(a, true);
  if (r.ok) return { go: returnUrl(r.redirect, a.state, { code: r.code }) };
  return { error: r.error === 'sign_in' ? 'Your sign-in has ended. Load this page again to sign in.' : r.error === 'rate_limited' ? 'Too many tries in a minute. Wait a moment.' : OFF };
}

export async function signOutAction(fd: FormData): Promise<void> {
  const what = String(fd.get('what') ?? 'here'), session = String(fd.get('session') ?? '');
  const h = await sessionHash();
  if (what === 'one') {
    if (h && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(session)) await call('customer_signout', h, 'one', session);
    redirect('/id');
  }
  if (h) await call('customer_signout', h, what === 'everywhere' ? 'everywhere' : 'here', null);
  await clearCustomerCookie();
  const next = String(fd.get('next') ?? '');
  redirect(next ? `/id/sign-in?next=${encodeURIComponent(next)}` : '/id/sign-in?done=out');
}

export async function closeAction(): Promise<void> {
  const h = await sessionHash();
  if (h) await call('customer_close', h);
  await clearCustomerCookie();
  redirect('/id/sign-in?done=closed');
}
