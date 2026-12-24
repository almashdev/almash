'use server';
import { timingSafeEqual } from 'node:crypto';
import { redirect } from 'next/navigation';
import { env } from '@/lib/server/env';
import QRCode from 'qrcode-generator';
import { call } from '@/lib/db/repo';
import { burnPasswordCheck, verifyPassword } from '@/lib/auth/password';
import { matchStep, newSecret, otpauthUri } from '@/lib/auth/totp';
import { hashRecovery, newRecoveryCodes } from '@/lib/auth/recovery';
import { openTotp, sealTotp } from '@/lib/server/keys';
import { clearSessionCookie, getAnySession, ipHash, safeNext, setSessionCookie, userAgent } from '@/lib/server/session';
import { pushRevoke } from '@/lib/server/push';

// Sign-in at the hub (6.3): password, then the second factor, always. Messages never say whether an email exists.
export type FormState = { error?: string; setup?: { secret: string; qr: string }; codes?: string[]; next?: string } | null;
const GENERIC = 'That email and password do not match, or the account is locked. Try again in 15 minutes if it keeps failing.';

export async function signInAction(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get('email') ?? '').trim().toLowerCase().slice(0, 200);
  const pw = String(fd.get('password') ?? '').slice(0, 200);
  const next = safeNext(fd.get('next'));
  if (!email || !pw) return { error: 'Enter your email and password.' };
  const ip = await ipHash();
  const start = await call<{ error?: string; staff_id: string | null; password_hash?: string; locked?: boolean }>('signin_start', email, ip);
  if (start.error === 'rate_limited') return { error: 'Too many attempts from this connection. Try again within the hour.' };
  if (!start.staff_id || !start.password_hash) { await burnPasswordCheck(pw); return { error: GENERIC }; }
  const good = await verifyPassword(pw, start.password_hash);
  const r = await call<{ ok: boolean; sid?: string; enrolled?: boolean; locked?: boolean }>('signin_finish', start.staff_id, good, ip, await userAgent());
  if (!r.ok || !r.sid) return { error: GENERIC };
  await setSessionCookie(r.sid);
  redirect(`/sign-in/second-factor?next=${encodeURIComponent(next)}`);
}

/** Enrolment step 1: a new secret, shown as a QR code and as text. */
export async function startEnrolAction(_: FormState, fd: FormData): Promise<FormState> {
  const s = await getAnySession();
  if (!s) redirect('/sign-in');
  if (s.enrolled) return { error: 'Your authenticator is already set up.' };
  const secret = newSecret();
  if (!(await call<boolean>('totp_enrol_secret', s.sid, sealTotp(secret, s.staff_id)))) return { error: 'Could not start the setup. Sign in again.' };
  const qr = QRCode(0, 'M'); qr.addData(otpauthUri(secret, s.email)); qr.make();
  return { setup: { secret, qr: qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true }) }, next: safeNext(fd.get('next')) };
}

async function checkCode(code: string): Promise<{ ok: boolean; error?: string; sid?: string; step?: number }> {
  const s = await getAnySession();
  if (!s) return { ok: false, error: 'Your sign-in has ended. Start again.' };
  const m = await call<{ secret_enc: string | null; last_step: number | null; enrolled: boolean } | null>('totp_material', s.sid);
  if (!m?.secret_enc) return { ok: false, error: 'Set up your authenticator first.' };
  const step = matchStep(openTotp(m.secret_enc, s.staff_id), code);
  return step === null ? { ok: false, sid: s.sid } : { ok: true, sid: s.sid, step };
}

/** Enrolment step 2: the first right code confirms the secret; the ten recovery codes are shown once. */
export async function confirmEnrolAction(prev: FormState, fd: FormData): Promise<FormState> {
  const c = await checkCode(String(fd.get('code') ?? ''));
  if (!c.ok) {
    if (c.sid) { const f = await call<{ ended: boolean }>('totp_fail', c.sid); if (f.ended) { await clearSessionCookie(); return { error: 'Too many wrong codes. Sign in again.' }; } }
    return { ...prev, error: c.error ?? 'That code is not right. Check the time on your phone and try the newest code.' };
  }
  const codes = newRecoveryCodes();
  const r = await call<{ ok: boolean; error?: string }>('totp_pass', c.sid!, c.step!, `{${codes.map(hashRecovery).join(',')}}`);
  if (!r.ok) return { ...prev, error: r.error === 'reused' ? 'That code was already used. Wait for the next one.' : 'Could not confirm. Try again.' };
  return { codes, next: safeNext(fd.get('next')) };
}

/** Every sign-in after enrolment, and the step-up before a money action: a code from the app, or a recovery code. */
export async function verifyCodeAction(_: FormState, fd: FormData): Promise<FormState> {
  const next = safeNext(fd.get('next'));
  const raw = String(fd.get('code') ?? '').trim();
  const s = await getAnySession();
  if (!s) return { error: 'Your sign-in has ended. Start again.' };
  if (/[a-z]/i.test(raw)) {
    const r = await call<{ ok: boolean }>('recovery_use', s.sid, hashRecovery(raw));
    if (!r.ok) return { error: 'That recovery code is not valid or was already used.' };
    redirect(next);
  }
  if (s.is_demo) {
    // The demo account has no authenticator: a fixed code from the server env (compared in constant time), then the database records the pass.
    const want = env.demoCode();
    if (!(await call<boolean>('demo_code_try', s.sid))) return { error: 'Too many tries. Try again in an hour.' };
    const good = want !== null && /^\d{6}$/.test(raw) && raw.length === want.length && timingSafeEqual(Buffer.from(raw), Buffer.from(want));
    if (!good) {
      const f = await call<{ ended: boolean }>('totp_fail', s.sid);
      if (f.ended) { await clearSessionCookie(); redirect('/sign-in?ended=1'); }
      return { error: 'That code is not right.' };
    }
    const d = await call<{ ok: boolean }>('demo_second_factor', s.sid);
    if (!d.ok) return { error: 'The demo sign-in is not available.' };
    redirect(next);
  }
  const c = await checkCode(raw);
  if (!c.ok) {
    const f = await call<{ ended: boolean }>('totp_fail', s.sid);
    if (f.ended) { await clearSessionCookie(); redirect('/sign-in?ended=1'); }
    return { error: c.error ?? 'That code is not right. Try the newest code from your app.' };
  }
  const r = await call<{ ok: boolean; error?: string }>('totp_pass', s.sid, c.step!, null);
  if (!r.ok) return { error: r.error === 'reused' ? 'That code was already used. Wait for the next one.' : 'Could not confirm. Try again.' };
  redirect(next);
}

/** Sign-out at the hub ends every business session too (push). */
export async function signOutAction(): Promise<void> {
  const s = await getAnySession();
  if (s) {
    const r = await call<{ businesses: string[] }>('signout', s.sid);
    await pushRevoke(r.businesses, { sid: s.sid });
  }
  await clearSessionCookie();
  redirect('/sign-in');
}
