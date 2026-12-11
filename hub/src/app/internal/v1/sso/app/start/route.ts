import { call } from '@/lib/db/repo';
import { sha256hex } from '@/lib/crypto/enc';
import { verifyPassword, burnPasswordCheck } from '@/lib/auth/password';
import { makeTicket, MAX_NONCE } from '@/lib/sso/app-ticket';
import { env } from '@/lib/server/env';
import { envelope, problem, signedJson } from '@/lib/server/internal-route';

// Native app sign-in, step 1 (the phone's own form, no browser): the business's server sends the person's email and
// password with the nonce it will check in the assertion. Same checks and limits as the hub's sign-in page: the account
// lock and the per-address rate limit (here per business and email, since the caller is the business's server). The
// answer is a ticket for step 2, which also needs the second-step code. Wrong details always get the same 401.
export const dynamic = 'force-dynamic';
const GENERIC = 'That email and password do not match, or the account is locked. Try again in 15 minutes if it keeps failing.';
export async function POST(req: Request) {
  const r = await signedJson(req);
  if (!r.ok) return r.res;
  const { biz, email: e, password, nonce } = r.body;
  if (biz !== r.business || typeof e !== 'string' || typeof password !== 'string' || typeof nonce !== 'string' || !/^[\w-]{16,128}$/.test(nonce) || nonce.length > MAX_NONCE) return problem(400, 'bad_request', 'biz, email, password and a nonce of 16 to 48 characters are required.');
  const email = e.trim().toLowerCase().slice(0, 200), pw = password.slice(0, 200);
  if (!email || !pw) return problem(400, 'bad_request', 'Enter your email and password.');
  const ip = sha256hex(`app:${r.business}:${email}`).slice(0, 32);
  const start = await call<{ error?: string; staff_id: string | null; password_hash?: string }>('signin_start', email, ip);
  if (start.error === 'rate_limited') return problem(429, 'rate_limited', 'Too many attempts. Try again within the hour.');
  if (!start.staff_id || !start.password_hash) { await burnPasswordCheck(pw); return problem(401, 'bad_credentials', GENERIC); }
  const good = await verifyPassword(pw, start.password_hash);
  const s = await call<{ ok: boolean; sid?: string; enrolled?: boolean }>('signin_finish', start.staff_id, good, ip, 'native app');
  if (!s.ok || !s.sid) return problem(401, 'bad_credentials', GENERIC);
  if (!s.enrolled) { await call('signout', s.sid); return problem(409, 'enrol_on_web', 'Set up your authenticator at the Almash sign-in page first, then sign in on the phone.'); }
  return envelope({ ticket: makeTicket(env.keyEnc(), { sid: s.sid, business: r.business, nonce }), second_step: 'Enter the code from your authenticator app, or a recovery code.' });
}
