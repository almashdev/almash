import 'server-only';
import { call, json } from '../db/repo.ts';
import { isStart, isStop, noReplyNeeded } from '../../../../packages/kit/src/comms/messages.ts';
import type { WhatsappMessage, WhatsappStatus } from '../../../../packages/kit/src/comms/whatsapp.ts';
import { callBusiness } from './bizclient.ts';
import { sendAsText, sendWa, type Out } from './send-text.ts';

// WhatsApp on the shared line (0060). The webhook's message is one database call, so a failure answers 500 and the provider tries again; what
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
  const s = await sendWa(c.from, c.to, reply);
  if (!s.ok) console.error('[hub] a word back on WhatsApp was not sent', s.error);
}
/** Delivered, read or failed. The provider can be faster than our own note of the send: one more look after three seconds. */
export async function waStatus(s: WhatsappStatus): Promise<void> {
  const look = () => call<{ found: boolean; send?: Out | null }>('comms_wa_status', json(s));
  let r = await look();
  if (!r.found) { await new Promise((done) => setTimeout(done, 3000)); r = await look(); }
  if (r.send) await sendAsText(r.send);
}
/** Every minute: a WhatsApp nobody received goes as a text. */
export async function whatsappMinute(): Promise<void> {
  for (const m of await call<Out[]>('comms_wa_due')) await sendAsText(m);
}
