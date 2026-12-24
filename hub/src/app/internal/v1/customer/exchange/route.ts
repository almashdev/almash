import { createHash } from 'node:crypto';
import { call } from '@/lib/db/repo';
import { sha256hex } from '@/lib/crypto/enc';
import { issueCustomerAssertion } from '@/lib/sso/issue';
import type { CustomerExchangeClaims } from '@/lib/sso/claims';
import { signer } from '@/lib/server/keys';
import { env } from '@/lib/server/env';
import { envelope, problem, signedJson } from '@/lib/server/internal-route';

// The brand's server trades the customer's one-time code for the signed assertion (0033). The code belongs to the
// business whose key signed this request. A code asked for by a native app needs its PKCE verifier.
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const r = await signedJson(req);
  if (!r.ok) return r.res;
  const { code, verifier } = r.body;
  if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{32,64}$/.test(code) || !r.business) return problem(400, 'bad_code', 'A code is required.');
  if (verifier !== undefined && (typeof verifier !== 'string' || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier))) return problem(400, 'bad_verifier', 'The verifier is not in the right form.');
  const challenge = verifier === undefined ? null : createHash('sha256').update(verifier).digest('base64url');
  const x = await call<{ ok: boolean; error?: string; claims?: CustomerExchangeClaims }>('customer_exchange', r.business, sha256hex(code), challenge);
  if (!x.ok || !x.claims) return problem(403, x.error ?? 'invalid_code', 'The code is not valid, was used, or has expired.');
  return envelope({ assertion: issueCustomerAssertion(x.claims, await signer(), { iss: env.issuer() }) });
}
