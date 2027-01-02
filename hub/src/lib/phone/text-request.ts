import { composeText, fitText, noReplyNeeded, TEXT_MAX } from '../../../../packages/kit/src/comms/messages.ts';
import { plainSigns } from '../../../../packages/kit/src/comms/sms.ts';

// What a business asks the shared line to send (POST /internal/v1/comms/text). Two shapes come in:
//  - a person's text: signed_by (a first name) and about (the open job or booking); the hub signs it;
//  - a business's automatic notice (Ajar, CleanGuys, Zillions, Boook, BuyBack, AdRunners outboxes): the key in the body and
//    no signer. The hub refused every one of these until 0029. It is kept as written, and the brand's name is added when the
//    text does not already carry it. A notice names no open item, so the database refuses it after STOP.
export interface TextAsk { to: unknown; from: unknown; kind: 'transactional' | 'marketing'; signed_by: string; text_length: number; body: string; about: unknown;
  /** A notice nobody typed (0044): the hub never sends it late, never to a number on the never-text list, and at night only when it cannot wait. */
  auto?: true; /** The writer chose WhatsApp (0067); the database refuses when it cannot go there. */ by?: 'whatsapp'; asked?: boolean; can_wait?: boolean; written_at?: string | null }
export type TextRequest = { ok: true; key: string; ask: TextAsk } | { ok: false; status: number; code: string; message: string };
const STOP_LINE = /reply stop to stop/i;
// A notice that says nothing about `urgent` is read: these words are about something happening now.
const NOW_WORDS = /\b(on (the|their|its|our|my) way|arriv(ed|ing|es)|running late|is late|locked? out|cancel(l?ed)|(door|access|entry|gate|lockbox) code|in \d{1,3} (min|minutes|hours?)|today|tonight|right now)\b/i;
/** A business says who wrote a text: a staff member (staff_id, kind "reply" or written_by "person"), or nobody (a notice). */
const byPerson = (b: Record<string, unknown>) => b.written_by === 'person' || b.kind === 'reply' || (typeof b.staff_id === 'string' && b.staff_id !== '');

export function textRequest(b: Record<string, unknown>, headerKey: string | null, brand: string | null): TextRequest {
  const no = (status: number, code: string, message: string): TextRequest => ({ ok: false, status, code, message });
  const key = headerKey ?? (typeof b.idempotency_key === 'string' ? b.idempotency_key : null);
  if (!key || key.length < 8 || key.length > 128) return no(400, 'idempotency_key_required', 'Idempotency-Key header is required.');
  if (typeof b.body !== 'string' || !b.body.trim() || b.body.length > 1200) return no(422, 'bad_text', 'The text is empty or too long.');
  const kind = b.kind === 'marketing' || b.category === 'marketing' || STOP_LINE.test(b.body) ? 'marketing' : 'transactional';
  const signer = b.signed_by === undefined || b.signed_by === null ? null : typeof b.signed_by === 'string' ? b.signed_by.trim() : '';
  if (signer !== null && !/^[\p{L}][\p{L}' -]{0,39}$/u.test(signer)) return no(422, 'bad_signer', 'A text is signed with a person\'s first name.');
  if (signer === null && !brand) return no(403, 'not_shared_line', 'That business does not send from the shared line.');
  const body = signer !== null ? composeText(b.body, signer, kind, brand) : notice(b.body.trim(), kind, brand!, byPerson(b) || personSigned(b.body, brand!));
  if (!body) return no(422, 'bad_text', `An automatic text has at most ${TEXT_MAX} letters, and its first sentence does not fit.`);
  const written = typeof b.written_at === 'string' && Number.isFinite(Date.parse(b.written_at)) ? new Date(b.written_at).toISOString() : null;
  const asked = noReplyNeeded(b.body) === 'code';
  const auto = signer !== null || byPerson(b) ? {} : { auto: true as const, asked, can_wait: !asked && (typeof b.urgent === 'boolean' ? !b.urgent : !NOW_WORDS.test(b.body)), written_at: written };
  return { ok: true, key, ask: { ...auto, ...(b.by === 'whatsapp' ? { by: 'whatsapp' as const } : {}), to: b.to, from: b.from ?? null, kind, signed_by: signer ?? brand!.slice(0, 40), text_length: body.length, body, about: b.about ?? (signer === null ? { kind: 'notice', id: key } : null) } };
}

/** A line with a first name alone ends a text that a person wrote. */
const SIGNED = /\n- (\p{L}[\p{L}' -]{0,39})(?:\nReply STOP[^\n]*)?\s*$/u;
const OF_BUSINESS = /^(the|our|your|team|support|office|crew|staff|service|sales|customer|care|ca|inc)$/;
/** "- Boook" or "- The Boook team" is the business itself, not a person. */
function personSigned(body: string, brand: string): boolean {
  const words = (s: string) => s.toLowerCase().split(/[^\p{L}]+/u).filter(Boolean), name = words(SIGNED.exec(body)?.[1] ?? ''), ours = words(brand);
  const rest = name.filter((w) => !OF_BUSINESS.test(w));
  return rest.length > 0 && !rest.every((w) => ours.includes(w)) && rest.join('') !== ours.join('');
}
/** REQ-150: words nobody typed fit in 300 letters, in whole sentences, the brand and the STOP line included. What a person wrote stays as written. */
function notice(written: string, kind: TextAsk['kind'], brand: string, person: boolean): string {
  const has = (t: string) => t.toLowerCase().includes(brand.toLowerCase()), stop = kind === 'marketing' && !STOP_LINE.test(written) ? 35 : 0;
  let text = person ? written : fitText(written, TEXT_MAX - stop - (has(written) ? 0 : brand.length + 3));
  // their own signature was what had to go: room for ours
  if (!person && text && has(written) && !has(text)) text = fitText(written, TEXT_MAX - stop - brand.length - 3);
  if (!text) return '';
  const parts = [text];
  if (!has(text)) parts.push(`- ${brand}`);
  if (kind === 'marketing' && !STOP_LINE.test(text)) parts.push('Reply STOP to stop marketing texts.');
  return plainSigns(parts.join('\n'));
}
