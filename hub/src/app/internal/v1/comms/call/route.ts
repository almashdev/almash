import { call, dbMessage, json } from '@/lib/db/repo';
import { env } from '@/lib/server/env';
import { envelope, problem, signedJson } from '@/lib/server/internal-route';

// A business's Call button (kit comms requestHubCall, 0.1.4): signed by the business's own key, it asks for a call intent
// by one of its staff (their hub staff id). The hub keeps the number; the answer is a hub page holding only the intent's
// id, where that person's browser places the call on the shared line. A business never holds the Twilio keys.
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const r = await signedJson(req);
  if (!r.ok) return r.res;
  if (!r.business) return problem(403, 'forbidden', 'Only a business may ask for a call.');
  const b = r.body as { to?: unknown; staff_id?: unknown; about?: unknown; name?: unknown };
  try {
    const x = await call<{ id: string }>('voice_intent_create', r.business, json({ to: b.to, staff_id: b.staff_id, about: b.about ?? null, name: b.name ?? null }));
    return envelope({ id: x.id, url: `${env.publicUrl()}/phone/call/${x.id}` });
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === '42501') return problem(403, 'forbidden', dbMessage(e));
    if (code === '22023') return problem(422, 'invalid', dbMessage(e));
    throw e;
  }
}
