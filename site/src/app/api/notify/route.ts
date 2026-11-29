import { timingSafeEqual } from 'node:crypto';
import { call } from '@/server/db';
import { env } from '@/server/env';
import { relayBrand } from '@/server/relay';
import { visitorKey } from '@/server/request';

// Kept from the existing site: brand apps post their status events here (bearer NOTIFY_SECRET). The call is accepted and
// counted so nothing breaks on their side, but Almash no longer emails customers in another brand's name: each brand's
// own app sends its own emails. Only the event type and the names of its fields are kept.
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const secret = env.notifySecret();
  const got = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const a = Buffer.from(got), w = Buffer.from(secret ?? '');
  if (!secret || a.length !== w.length || !timingSafeEqual(a, w)) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  const raw = await req.text();
  if (raw.length > 50_000) return Response.json({ error: 'Too large.' }, { status: 413 });
  let b: Record<string, unknown>; try { b = JSON.parse(raw) as Record<string, unknown>; } catch { return Response.json({ error: 'The body is not JSON.' }, { status: 400 }); }
  const kind = typeof b?.type === 'string' ? b.type : typeof b?.event === 'string' ? b.event : 'unknown';
  const ok = await call<boolean>('relay_record', relayBrand(b?.brand ?? b?.source), kind, Object.keys(b ?? {}).slice(0, 40), await visitorKey(req.headers));
  if (!ok) return Response.json({ error: 'Too many calls. Try again later.' }, { status: 429 });
  return Response.json({ success: true, relayed: false, note: 'Accepted. Emails are sent by each brand from its own app.' });
}
