import { call, dbMessage, json } from '@/lib/db/repo';
import { envelope, problem, signedJson } from '@/lib/server/internal-route';

// An application from almash.ca's central form (signed by the site's key): into the one hiring pipeline, tagged with the
// role's business. Business sites keep no applicant data; their Apply buttons open the almash.ca form.
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const r = await signedJson(req);
  if (!r.ok) return r.res;
  if (r.business !== 'almash') return problem(403, 'forbidden', 'Applications come through almash.ca.');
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
