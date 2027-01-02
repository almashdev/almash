import 'server-only';
import { call, json } from '../db/repo.ts';
import { isStart, isStop, noReplyNeeded } from '../../../../packages/kit/src/comms/messages.ts';
import type { WhatsappMessage, WhatsappStatus } from '../../../../packages/kit/src/comms/whatsapp.ts';
import { callBusiness } from './bizclient.ts';
import { sendAsText, sendWa, type Out } from './send-text.ts';

// WhatsApp on the shared line (0068). The webhook's message is one database call, so a failure answers 500 and the provider tries again; what
// follows (a word back, the answer to an agent's question) runs after the provider has its 200. Logs carry ids, never a number or words.
type Ask = { id: string; business: string; question_id: string; staff_id: string; option: number | null; words: string | null };
export type Came = { ignored?: string; seen?: true; recorded?: unknown; reply?: string; ask?: Ask; to?: string; from?: string };

export async function waMessage(ours: string | null, m: WhatsappMessage): Promise<Came> {
  const word = m.direction === 'in' ? (isStop(m.text) ? 'stop' : isStart(m.text) ? 'start' : null) : null;
  return call<Came>('comms_wa_in', json({ ...m, ours, keyword: word, no_reply: m.direction === 'in' ? noReplyNeeded(m.text) : null }));
}
/** The word back, or the answer given to the business that asked, whose sentence goes back. */
export async function waAnswer(c: Came): Promise<void> {
  if (!c.to || !c.from) return;
  let reply = c.reply;
  if (c.ask) {
    const { id, business, ...answer } = c.ask;
    const r = await callBusiness<{ reply?: unknown }>(business, 'POST', '/comms/answer', { body: answer, idempotencyKey: `ask-${id}-${answer.option ?? 'words'}`, timeoutMs: 10_000 });
    if (r.ok) await call('comms_ask_done', id);
    else console.error('[hub] an answer on WhatsApp was not taken', id, r.code);
    reply = r.ok && typeof r.data?.reply === 'string' && r.data.reply ? r.data.reply.slice(0, 900) : 'That could not be answered here. Open it in the app, please.';
  }
  if (!reply) return;
  const s = await sendWa({ from: c.from, to: c.to, text: reply });
  if (!s.ok) console.error('[hub] a word back on WhatsApp was not sent', s.error);
}
/** Delivered, read or failed: written down before the provider has its 200, also when our own note of the send is not there yet. failed: a text goes
 *  now (whatsappMinute). out: our own id, from the address we gave with the message. */
export const waStatus = (s: WhatsappStatus, out: string | null): Promise<{ found: boolean; failed?: boolean }> => call('comms_wa_status', json({ ...s, out }));
/** Every minute, and at once after a failure: what WhatsApp did not deliver goes as a text. One that fails never stops the others. */
export async function whatsappMinute(): Promise<void> {
  for (const m of await call<Out[]>('comms_wa_due')) {
    try { await sendAsText(m); } catch (e) { console.error('[hub] a text after WhatsApp was not sent', m.id, (e as Error).message); }
  }
}
