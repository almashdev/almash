import 'server-only';
import { call } from '../db/repo.ts';
import { sendWhatsapp } from '../../../../packages/kit/src/comms/whatsapp.ts';
import { quoFake, quoSendText } from './quo-send.ts';

// The one way a message of the shared line leaves (0060, REQ-161): the database says by which door, WhatsApp or a text. What WhatsApp does not
// take goes as a text at once; a question of an agent is never a text. Keys: TELNYX_API_KEY and TELNYX_PUBLIC_KEY, hub env only (no business ever
// holds them), for WhatsApp alone. HUB_QUO_FAKE=1 sends nothing and answers as sent.
export interface Out { id: string; from: string; to: string; body: string }
export type SentOut = { ok: true; id: string; channel: 'whatsapp' | 'text' } | { ok: false; error: string };
type Door = { via: 'sms' | 'none' } | { via: 'whatsapp'; from: string; template?: string; params?: string[] };
const waKey = () => process.env.TELNYX_API_KEY?.trim() || null;
export const waPublicKey = () => process.env.TELNYX_PUBLIC_KEY?.trim() || null;
export const whatsappKeys = (): boolean => quoFake() || Boolean(waKey() && waPublicKey());

export async function sendWa(from: string, to: string, text: string, template?: string, params?: string[]) {
  return quoFake() ? { ok: true as const, id: `fake-${crypto.randomUUID()}` } : sendWhatsapp({ key: waKey(), from, to, text, template, params });
}
/** One message the database approved, by text. */
export async function sendAsText(m: Out): Promise<SentOut> {
  const r = await quoSendText(m.from, m.to, m.body);
  await call('comms_text_done', m.id, r.ok ? r.id : null, r.ok ? null : r.error);
  return r.ok ? { ok: true, id: r.id, channel: 'text' } : r;
}
export async function sendOut(m: Out): Promise<SentOut> {
  const d = await call<Door>('comms_door', m.id);
  let why = 'WhatsApp cannot take this question now. It is in the app.';
  if (d.via === 'whatsapp') {
    const r = await sendWa(d.from, m.to, m.body, d.template, d.params);
    if (r.ok) {
      const id = r.id ?? `wa-out:${m.id}`;
      await call('comms_wa_done', m.id, id, Boolean(d.template));
      return { ok: true, id, channel: 'whatsapp' };
    }
    console.error('[hub] WhatsApp did not take a message', m.id, r.error);
    await call('comms_wa_done', m.id, null, false);
    why = 'WhatsApp did not take this question. It is in the app.';
    if ((await call<Door>('comms_door', m.id)).via !== 'none') return sendAsText(m);
  } else if (d.via === 'sms') return sendAsText(m);
  await call('comms_text_done', m.id, null, why);
  return { ok: false, error: why };
}
