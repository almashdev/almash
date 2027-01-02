import 'server-only';
import { call } from '../db/repo.ts';
import { sendWhatsapp } from '../../../../packages/kit/src/comms/whatsapp.ts';
import { asText, outTheDoor, type Doors, type Out, type SentOut } from '../phone/send-out.ts';
import { env } from './env.ts';
import { quoFake, quoSendText } from './quo-send.ts';

// The one way a message of the shared line leaves (0068, REQ-162): the database says by which door, WhatsApp or a text (../phone/send-out.ts).
// Keys: TELNYX_API_KEY and TELNYX_PUBLIC_KEY, hub env only (no business ever holds them), for WhatsApp alone. HUB_QUO_FAKE=1 sends nothing and
// answers as sent.
export type { Out, SentOut };
const waKey = () => process.env.TELNYX_API_KEY?.trim() || null;
export const waPublicKey = () => process.env.TELNYX_PUBLIC_KEY?.trim() || null;
export const whatsappKeys = (): boolean => quoFake() || Boolean(waKey() && waPublicKey());

/** id: our own, so the report about it is known as ours even when WhatsApp never told us its id. */
export async function sendWa(o: { from: string; to: string; text: string; template?: string; params?: string[]; id?: string }) {
  return quoFake() ? { ok: true as const, id: `fake-${crypto.randomUUID()}` } : sendWhatsapp({ ...o, key: waKey(), reports: o.id ? `${env.publicUrl()}/api/webhooks/whatsapp?m=${o.id}` : null });
}
const doors: Doors = { call, whatsapp: sendWa, text: (m) => quoSendText(m.from, m.to, m.body) };
/** One message the database approved, by text. */
export const sendAsText = (m: Out): Promise<SentOut> => asText(doors, m);
export const sendOut = (m: Out): Promise<SentOut> => outTheDoor(doors, m);
