import { NextResponse } from 'next/server';
import { call, dbMessage, json } from '@/lib/db/repo';
import { envelope, problem, signedJson } from '@/lib/server/internal-route';
import { quoSendText } from '@/lib/server/quo-send';
import { lineClosed } from '@/lib/server/quo';
import { textRequest } from '@/lib/phone/text-request.ts';

// A business sends a text through the one shared line (inventory 10b): signed by the business's own key, once per
// Idempotency-Key. The database decides (only the shared line and only a business on it, STOP across every business, quiet
// hours for marketing); the text carries the sending business's name (owner rule 2026-11-25: its own branding), and is kept
// so it shows on the caller's thread (0018). A text Quo has no credits for is refused with that reason, so the business
// pauses and its email stands in; the owner hears about it at once (0029, REQ-112).
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const r = await signedJson(req);
  if (!r.ok) return r.res;
  if (!r.business) return problem(403, 'forbidden', 'Only a business may send texts.');
  const t = textRequest(r.body, req.headers.get('idempotency-key'), await call<string | null>('comms_brand', r.business));
  if (!t.ok) return problem(t.status, t.code, t.message);
  const closed = await lineClosed();
  if (closed) {
    // asked again for a text that went before the line closed: the same answer, so no second message goes by email
    const gone = await call<string | null>('comms_text_sent', r.business, t.key);
    if (gone) return answer({ id: gone, status: 'sent', replayed: true });
    return closed.status === 403 ? problem(403, 'not_shared_line', closed.message) : problem(503, 'unavailable', closed.message);
  }
  let decision: { send: boolean; id: string; from?: string; to?: string; status: string; replayed: boolean };
  try {
    decision = await call('comms_text_request', r.business, t.key, json(t.ask));
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === '42501') return problem(403, 'not_shared_line', dbMessage(e));
    if (code === '23P01') return problem(409, 'held', (e as Error).message);
    if (code === '22023') return problem(422, 'invalid', dbMessage(e));
    throw e;
  }
  if (!decision.send) return answer({ id: decision.id, status: decision.status, replayed: true });
  const sent = await quoSendText(decision.from!, decision.to!, t.ask.body);
  await call('comms_text_done', decision.id, sent.ok ? sent.id : null, sent.ok ? null : sent.error);
  if (!sent.ok && /out of credits/i.test(sent.error)) return answer({ id: null, status: 'failed', refused: OUT_OF_CREDITS, held: OUT_OF_CREDITS, error: OUT_OF_CREDITS });
  if (!sent.ok) return problem(503, 'unavailable', 'The text could not be sent now. Try again with the same key.');
  return answer({ id: decision.id, status: 'sent', replayed: false });
}
const OUT_OF_CREDITS = 'out of text credits';
// Zillions and Boook read the answer at the top level, the others inside data: both hold it.
const answer = (d: Record<string, unknown>) => NextResponse.json({ ...d, data: d, next_cursor: null, as_of: new Date().toISOString() }, { headers: envelope(null).headers });
