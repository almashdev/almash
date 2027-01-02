import { e164 } from './sms.ts';

// WhatsApp on the shared number (hub only, REQ-161; from the reference platform). The number is connected through Telnyx, WhatsApp only: calls and
// texts stay with Quo. Here: the signature check, a delivery read as an event of the phone line, and the send. Groups never come this way.
// A business never holds this key: it asks the hub, as for a text.
type J = Record<string, unknown>;
const obj = (v: unknown): J => (v && typeof v === 'object' && !Array.isArray(v) ? (v as J) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
/** The provider writes numbers with or without the plus. */
export const waNumber = (v: string | null | undefined): string | null => { const d = (v ?? '').replace(/\D/g, ''); return d.length >= 8 && d.length <= 15 ? `+${d}` : null; };
const API = 'https://api.telnyx.com/v2';

/** The delivery is the provider's: Ed25519 over "<timestamp>|<raw body>", at most 5 minutes old. No key, no signature: refused. */
export async function verifyWhatsapp(raw: string, sig: string | null, ts: string | null, publicKey: string | null | undefined, now = Date.now() / 1000): Promise<boolean> {
  if (!publicKey || !sig || !ts || !/^\d+$/.test(ts) || Math.abs(now - Number(ts)) > 300) return false;
  try {
    const key = await crypto.subtle.importKey('raw', Buffer.from(publicKey, 'base64'), { name: 'Ed25519' }, false, ['verify']);
    return await crypto.subtle.verify({ name: 'Ed25519' }, key, Buffer.from(sig, 'base64'), new TextEncoder().encode(`${ts}|${raw}`));
  } catch { return false; }
}

/** number is null when WhatsApp hides it (a person with a user name only). */
export interface WhatsappMessage { ext_id: string; direction: 'in' | 'out'; number: string | null; text: string; at: string | null }
export interface WhatsappStatus { id: string; status: 'delivered' | 'read' | 'failed'; error: string | null }
/** ours: the number of ours it belongs to. Exactly one of message and status is there. */
export interface WhatsappDelivery { ours: string | null; message?: WhatsappMessage; status?: WhatsappStatus }
const SAID: Record<string, string> = { image: '(picture)', video: '(video)', audio: '(voice message)', document: '(document)', sticker: '(sticker)', location: '(location)', contacts: '(contact card)' };
const phone = (v: unknown) => waNumber(str(v) ?? str(obj(v).phone_number) ?? str(obj(arr(v)[0]).phone_number));

/** One delivery. In: what a person sent. Out: what one of us typed on the phone (message.echo). Status: what became of one of ours. */
export function readWhatsapp(raw: unknown): WhatsappDelivery | null {
  const d = obj(obj(raw).data), p = obj(d.payload), m = obj(p.body), kind = str(d.event_type);
  if (str(p.type)?.toUpperCase() !== 'WHATSAPP') return null;
  if (kind === 'message.finalized' || kind === 'message.read') {
    const id = str(p.id), to = str(obj(arr(p.to)[0]).status) ?? '';
    const status = kind === 'message.read' ? 'read' : to === 'delivered' ? 'delivered' : /fail|undeliver/.test(to) ? 'failed' : null;
    return id && status ? { ours: phone(p.from), status: { id, status, error: str(obj(arr(p.errors)[0]).title) } } : null;
  }
  const out = kind === 'message.echo';
  if (!out && kind !== 'message.received') return null;
  const id = str(m.foreign_id) ?? str(p.id), type = str(m.type) ?? '', said = obj(m[type]);
  // a reaction, an edit, a deletion or a system line asks nothing; a button or list answer is its words
  const text = type === 'text' ? str(said.body) : type === 'button' ? str(said.text)
    : type === 'interactive' ? str(obj(said.button_reply).title) ?? str(obj(said.list_reply).title)
    : SAID[type] ? [SAID[type], str(said.caption)].filter(Boolean).join(' ') : null;
  if (!id || !text || str(m.group_id)) return null;
  const s = Number(m.timestamp);
  return { ours: out ? phone(p.from) : phone(p.to), message: {
    ext_id: `wa:${id}`.slice(0, 128), direction: out ? 'out' : 'in', number: out ? phone(p.to) : phone(p.from) ?? phone(m.from), text: text.slice(0, 1600),
    at: Number.isFinite(s) && s > 0 ? new Date(s * 1000).toISOString() : str(p.received_at) ?? str(d.occurred_at) } };
}

export interface WhatsappSend { key: string | null | undefined; from: string | null | undefined; to: string; text: string; template?: string | null; params?: string[] | null; /** where the reports about this one message go (webhook_url) */ reports?: string | null }
/** refused: it surely did not go (a clear no, 4xx, or nothing was tried), so another way is safe at once. false: no answer or a fault on their side,
 *  so nobody knows whether it went. */
export type WhatsappSent = { ok: true; id: string | null } | { ok: false; error: string; refused: boolean };
/** One message from our number. To somebody who did not write there in the last 24 hours it must be a template Meta approved. */
export async function sendWhatsapp(o: WhatsappSend, f: typeof fetch = fetch): Promise<WhatsappSent> {
  const from = waNumber(o.from), to = e164(o.to);
  if (!o.key || !from) return { ok: false, error: 'WhatsApp is not connected', refused: true };
  if (!to) return { ok: false, error: 'not a phone number', refused: true };
  const whatsapp_message = o.template
    ? { type: 'template', template: { name: o.template, language: { policy: 'deterministic', code: 'en' }, components: [{ type: 'body', parameters: (o.params ?? []).map((text) => ({ type: 'text', text })) }] } }
    : { type: 'text', text: { body: o.text.slice(0, 4096), preview_url: false } };
  const r = await f(`${API}/messages/whatsapp`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${o.key}` }, body: JSON.stringify({ from, to, whatsapp_message, ...(o.reports ? { webhook_url: o.reports } : {}) }), signal: AbortSignal.timeout(15_000) }).catch(() => null);
  if (!r) return { ok: false, error: 'WhatsApp did not answer', refused: false };
  const d = obj(await r.json().catch(() => null));
  if (r.ok) return { ok: true, id: str(obj(d.data).id) };
  const e = obj(arr(d.errors)[0]);
  return { ok: false, error: `WhatsApp ${r.status}: ${str(e.detail) ?? str(e.title) ?? ''}`.slice(0, 200), refused: r.status >= 400 && r.status < 500 && r.status !== 408 };
}
