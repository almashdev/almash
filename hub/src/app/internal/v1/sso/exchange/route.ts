import { call } from '@/lib/db/repo';
import { sha256hex } from '@/lib/crypto/enc';
import { issueAssertion } from '@/lib/sso/issue';
import type { ExchangeClaims } from '@/lib/sso/claims';
import { signer } from '@/lib/server/keys';
import { env } from '@/lib/server/env';
import { envelope, problem, signedJson } from '@/lib/server/internal-route';

// 6.5 step 5: the business's server trades the one-time code for the signed assertion. The code is bound to the
// business whose key signed this request; any other business's key gets invalid_code.
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const r = await signedJson(req);
  if (!r.ok) return r.res;
  const code = r.body.code;
  if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{32,64}$/.test(code) || !r.business) return problem(400, 'bad_code', 'A code is required.');
  const x = await call<{ ok: boolean; error?: string; claims?: ExchangeClaims }>('sso_exchange', r.business, sha256hex(code));
  if (!x.ok || !x.claims) return problem(403, x.error ?? 'invalid_code', 'The code is not valid, was used, or has expired.');
  return envelope({ assertion: issueAssertion(x.claims, await signer(), { iss: env.issuer() }) });
}
