import { call } from '@/lib/db/repo';
import { envelope, problem, signedJson } from '@/lib/server/internal-route';

// The shared number, for a business to show on its site and in its settings (0059, REQ-011): signed with the business's own key.
// '' until the line is connected and its Quo account is ours, so no site offers a text that cannot go.
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const r = await signedJson(req);
  if (!r.ok) return r.res;
  if (!r.business) return problem(403, 'forbidden', 'Only a business asks for the number.');
  return envelope({ number: (await call<string | null>('comms_line_number', r.business)) ?? '' });
}
