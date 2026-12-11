import { call, dbMessage, json } from '@/lib/db/repo';
import { envelope, problem, signedJson } from '@/lib/server/internal-route';

// An application from almash.ca's central form or a business's own app form (signed by that caller's key): into the one
// hiring pipeline, tagged with the role's business. almash.ca may apply for any role; a business only for its own
// (checked in app.careers_apply). Business sites keep no applicant data.
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const r = await signedJson(req);
  if (!r.ok) return r.res;
  try {
    return envelope(await call('careers_apply', r.business, json(r.body)));
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === 'P0002') return problem(409, 'role_closed', 'This role is no longer open.');
    if (code === '54000') return problem(429, 'rate_limited', (e as Error).message);
    if (code === '22023' || code === '23514') return problem(422, 'invalid', dbMessage(e));
    throw e;
  }
}
