import type { WhatsappSent } from '../../../../packages/kit/src/comms/whatsapp.ts';

// The one way a message of the shared line leaves (0060), without the keys and the database, so it is unit tested. send-text.ts gives those.
export interface Out { id: string; from: string; to: string; body: string }
export type SentOut = { ok: true; id: string; channel: 'whatsapp' | 'text' } | { ok: false; error: string };
type Door = { via: 'sms' | 'none' } | { via: 'whatsapp'; from: string; template?: string; params?: string[] };
export interface Doors {
  call<T>(name: 'comms_door' | 'comms_wa_done' | 'comms_text_done', ...args: Array<string | boolean | null>): Promise<T>;
  whatsapp(o: { from: string; to: string; text: string; template?: string; params?: string[]; id: string }): Promise<WhatsappSent>;
  text(m: Out): Promise<{ ok: true; id: string } | { ok: false; error: string }>;
}
export async function asText(d: Doors, m: Out): Promise<SentOut> {
  const r = await d.text(m);
  await d.call('comms_text_done', m.id, r.ok ? r.id : null, r.ok ? null : r.error);
  return r.ok ? { ok: true, id: r.id, channel: 'text' } : r;
}
/** What WhatsApp clearly refuses goes as a text at once. When it did not answer nobody knows whether it went: the message waits for the report, and
 *  the minute job sends the text when none comes. A question of an agent is never a text. */
export async function outTheDoor(d: Doors, m: Out): Promise<SentOut> {
  const door = await d.call<Door>('comms_door', m.id);
  let why = 'WhatsApp cannot take this question now. It is in the app.';
  if (door.via === 'whatsapp') {
    const r = await d.whatsapp({ from: door.from, to: m.to, text: m.body, template: door.template, params: door.params, id: m.id });
    if (r.ok || !r.refused) {
      if (!r.ok) console.error('[hub] WhatsApp did not say whether it took a message', m.id, r.error);
      const id = (r.ok ? r.id : null) ?? `wa-out:${m.id}`;      // the same name as in app.comms_wa_status
      await d.call('comms_wa_done', m.id, id, Boolean(door.template));
      return { ok: true, id, channel: 'whatsapp' };
    }
    console.error('[hub] WhatsApp did not take a message', m.id, r.error);
    await d.call('comms_wa_done', m.id, null, false);
    why = 'WhatsApp did not take this question. It is in the app.';
    if ((await d.call<Door>('comms_door', m.id)).via !== 'none') return asText(d, m);
  } else if (door.via === 'sms') return asText(d, m);
  await d.call('comms_text_done', m.id, null, why);
  return { ok: false, error: why };
}
/** What a business hears when it asks for the same message again. One that is approved and not sent is not sent: it asks again, and the database
 *  refuses it for good after 5 minutes. */
export const staffAgain = (d: { status?: string; via?: string }): { sent: true; channel: 'whatsapp' | 'text' } | { sent: false } =>
  d.status === 'sent' ? { sent: true, channel: d.via === 'whatsapp' ? 'whatsapp' : 'text' } : { sent: false };
