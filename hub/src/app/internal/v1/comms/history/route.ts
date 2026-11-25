import { call } from '@/lib/db/repo';
import { envelope, problem, signedGet } from '@/lib/server/internal-route';
import { e164 } from '../../../../../../../packages/kit/src/comms/sms.ts';

// A business's customer record shows that customer's calls and texts on the shared line (0018): GET with the business's
// own key, ?customer_id= (its own id) and/or ?phone=. Only threads filed under that business; never another business's.
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  const r = await signedGet(req);
  if (!r.ok) return r.res;
  if (!r.business) return problem(403, 'forbidden', 'Only a business reads its customers\' calls and texts.');
  const id = r.query.get('customer_id');
  const raw = r.query.get('phone');
  const phone = raw ? e164(raw) : null;
  if ((id !== null && !/^[\w.:-]{1,128}$/.test(id)) || (raw && !phone) || (!id && !phone)) return problem(422, 'invalid', 'Give customer_id or phone.');
  return envelope(await call('comms_history', r.business, id, phone));
}
