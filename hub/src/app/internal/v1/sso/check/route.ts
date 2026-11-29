import { call } from '@/lib/db/repo';
import { envelope, problem, signedJson } from '@/lib/server/internal-route';

// 6.5: every 5 minutes of use a business asks whether the session is still good, and for the current role.
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const r = await signedJson(req);
  if (!r.ok) return r.res;
  const { sid, biz } = r.body as { sid?: unknown; biz?: unknown };
  if (typeof sid !== 'string' || !/^[0-9a-f-]{36}$/.test(sid)) return problem(400, 'bad_sid', 'A session id is required.');
  if (biz !== undefined && biz !== r.business) return problem(403, 'wrong_business', 'A business can only check its own sessions.');
  return envelope(await call('sso_check', sid, r.business));
}
