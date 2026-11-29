import { call, dbMessage, json } from '@/lib/db/repo';
import { envelope, problem, signedJson } from '@/lib/server/internal-route';
import { quoSendText } from '@/lib/server/quo-send';
import { composeText } from '../../../../../../../packages/kit/src/comms/messages.ts';

// A business sends a text through the one shared line (inventory 10b): signed by the business's own key, once per
// Idempotency-Key. The database decides (only the shared line and only a business on it, STOP across every business, quiet
// hours for marketing); the text is signed with a person's first name and the sending business's name (owner rule
// 2026-11-25: its own branding), and kept so it shows on the caller's thread (0018).
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const r = await signedJson(req);
  if (!r.ok) return r.res;
  if (!r.business) return problem(403, 'forbidden', 'Only a business may send texts.');
  const key = req.headers.get('idempotency-key');
  if (!key || key.length < 8 || key.length > 128) return problem(400, 'idempotency_key_required', 'Idempotency-Key header is required.');
  const b = r.body as { to?: unknown; from?: unknown; body?: unknown; kind?: unknown; signed_by?: unknown; about?: unknown };
  if (typeof b.body !== 'string' || !b.body.trim() || b.body.length > 1200) return problem(422, 'bad_text', 'The text is empty or too long.');
  if (typeof b.signed_by !== 'string' || !/^[\p{L}][\p{L}' -]{0,39}$/u.test(b.signed_by.trim())) return problem(422, 'bad_signer', 'A text is signed with a person\'s first name.');
  const kind = b.kind === 'marketing' ? 'marketing' : 'transactional';
  const content = composeText(b.body, b.signed_by.trim(), kind, await call<string | null>('comms_brand', r.business));
  let decision: { send: boolean; id: string; from?: string; to?: string; status: string; replayed: boolean };
  try {
    decision = await call('comms_text_request', r.business, key, json({ to: b.to, from: b.from ?? null, kind, signed_by: b.signed_by.trim(), text_length: content.length, body: content, about: b.about ?? null }));
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === '42501') return problem(403, 'not_shared_line', dbMessage(e));
    if (code === '23P01') return problem(409, 'held', (e as Error).message);
    if (code === '22023') return problem(422, 'invalid', dbMessage(e));
    throw e;
  }
  if (!decision.send) return envelope({ id: decision.id, status: decision.status, replayed: true });
  const sent = await quoSendText(decision.from!, decision.to!, content);
  await call('comms_text_done', decision.id, sent.ok ? sent.id : null, sent.ok ? null : sent.error);
  if (!sent.ok) return problem(503, 'unavailable', 'The text could not be sent now. Try again with a new key.');
  return envelope({ id: decision.id, status: 'sent', replayed: false });
}
