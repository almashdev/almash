import { arr, call, dbMessage, json } from '@/lib/db/repo';
import { envelope, problem, signedJson } from '@/lib/server/internal-route';
import { sendOut } from '@/lib/server/send-text';
import { staffAgain } from '@/lib/phone/send-out.ts';
import { plainSigns } from '../../../../../../../packages/kit/src/comms/sms.ts';

// A business's message to one of its own people (0060, REQ-161; the kit's sendStaffMessage): WhatsApp, and a text when WhatsApp does not deliver.
// It names the person, never a number: the database checks that they work for this business. {called_off: [keys]}: opened in the app since.
// {results: [keys]}: what became of them, so the business sends its email when nothing arrived.
export const dynamic = 'force-dynamic';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export async function POST(req: Request) {
  const r = await signedJson(req);
  if (!r.ok) return r.res;
  if (!r.business) return problem(403, 'forbidden', 'Only a business may write to its staff.');
  const b = r.body;
  const keys = (v: unknown[]) => arr(v.filter((k): k is string => typeof k === 'string' && k.length <= 128).slice(0, 200));
  if (Array.isArray(b.called_off)) return envelope({ called_off: await call<number>('comms_staff_off', r.business, keys(b.called_off)) });
  if (Array.isArray(b.results)) return envelope({ results: await call<unknown[]>('comms_staff_state', r.business, keys(b.results)) });
  const key = req.headers.get('idempotency-key');
  if (!key || key.length < 8 || key.length > 128) return problem(400, 'idempotency_key_required', 'Idempotency-Key header is required.');
  if (typeof b.staff_id !== 'string' || !UUID.test(b.staff_id) || typeof b.body !== 'string' || !b.body.trim()) return problem(422, 'bad_message', 'A message has a person and words.');
  let d: { send: boolean; id: string; from: string; to: string; body: string; status?: string; via?: string };
  try {
    d = await call('comms_staff_request', r.business, key, json({ staff_id: b.staff_id, body: plainSigns(b.body), urgent: b.urgent === true, ask: b.ask ?? null }));
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === '42501') return problem(403, 'forbidden', dbMessage(e));
    if (code === '23P01') return problem(409, 'held', (e as Error).message);
    if (code?.startsWith('22')) return problem(422, 'invalid', dbMessage(e));
    throw e;
  }
  if (!d.send) {
    const again = staffAgain(d);
    return again.sent ? envelope({ id: d.id, channel: again.channel, replayed: true }) : problem(503, 'unavailable', 'It is being sent now. Ask again in a minute.');
  }
  const sent = await sendOut(d);
  if (sent.ok) return envelope({ id: d.id, channel: sent.channel, replayed: false });
  return b.ask ? problem(409, 'held', sent.error) : problem(503, 'unavailable', sent.error);
}
