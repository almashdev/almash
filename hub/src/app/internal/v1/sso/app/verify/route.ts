import { call } from '@/lib/db/repo';
import { randomToken, sha256hex } from '@/lib/crypto/enc';
import { hashRecovery } from '@/lib/auth/recovery';
import { matchStep } from '@/lib/auth/totp';
import { issueAssertion } from '@/lib/sso/issue';
import type { ExchangeClaims } from '@/lib/sso/claims';
import { readTicket } from '@/lib/sso/app-ticket';
import { openTotp, signer } from '@/lib/server/keys';
import { env } from '@/lib/server/env';
import { envelope, problem, signedJson } from '@/lib/server/internal-route';

// Native app sign-in, step 2: the ticket plus the second-step code (authenticator or recovery code). On success the
// hub session becomes aal2 and the answer is the same signed assertion /internal/v1/sso/exchange gives the browser flow
// (aud, nonce from step 1, aal2, sid, sfa, mv, jti). Wrong codes count like on the sign-in page and end the session
// after too many. The session is the one /internal/v1/sso/check answers for.
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const r = await signedJson(req);
  if (!r.ok) return r.res;
  const { biz, ticket, code } = r.body;
  if (biz !== r.business || typeof ticket !== 'string' || typeof code !== 'string') return problem(400, 'bad_request', 'biz, ticket and code are required.');
  const t = readTicket(env.keyEnc(), ticket);
  if (!t || t.business !== r.business) return problem(401, 'bad_ticket', 'The sign-in has ended. Start again.');
  const raw = code.trim().slice(0, 64);
  const wrong = async () => {
    const f = await call<{ ended: boolean }>('totp_fail', t.sid);
    return problem(401, f.ended ? 'sign_in_ended' : 'bad_code', f.ended ? 'Too many wrong codes. Start the sign-in again.' : 'That code is not right. Try the newest code from your app.');
  };
  if (/[a-z]/i.test(raw)) {
    const ok = await call<{ ok: boolean }>('recovery_use', t.sid, hashRecovery(raw));
    if (!ok.ok) return wrong();
  } else {
    const m = await call<{ secret_enc: string | null } | null>('totp_material', t.sid);
    const staffId = (await call<{ staff_id: string } | null>('session_get', t.sid))?.staff_id;
    if (!m?.secret_enc || !staffId) return problem(401, 'bad_ticket', 'The sign-in has ended. Start again.');
    const step = matchStep(openTotp(m.secret_enc, staffId), raw);
    if (step === null) return wrong();
    const p = await call<{ ok: boolean; error?: string }>('totp_pass', t.sid, step, null);
    if (!p.ok) return problem(401, p.error === 'reused' ? 'code_reused' : 'bad_code', p.error === 'reused' ? 'That code was already used. Wait for the next one.' : 'Could not confirm. Try again.');
  }
  const code2 = randomToken(32);
  const a = await call<{ ok: boolean; error?: string }>('sso_authorize', t.sid, r.business, t.nonce, sha256hex(code2));
  if (!a.ok) return problem(a.error === 'rate_limited' ? 429 : 403, a.error === 'no_access' ? 'no_access' : (a.error ?? 'refused'), 'This account has no access to this app.');
  const x = await call<{ ok: boolean; error?: string; claims?: ExchangeClaims }>('sso_exchange', r.business, sha256hex(code2));
  if (!x.ok || !x.claims) return problem(403, x.error ?? 'invalid_code', 'Sign-in could not finish. Start again.');
  return envelope({ assertion: issueAssertion(x.claims, await signer(), { iss: env.issuer() }) });
}
