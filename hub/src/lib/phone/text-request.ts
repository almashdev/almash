import { composeText } from '../../../../packages/kit/src/comms/messages.ts';

// What a business asks the shared line to send (POST /internal/v1/comms/text). Two shapes come in:
//  - a person's text: signed_by (a first name) and about (the open job or booking); the hub signs it;
//  - a business's automatic notice (Ajar, CleanGuys, Zillions, Boook, BuyBack, AdRunners outboxes): the key in the body and
//    no signer. The hub refused every one of these until 0029. It is kept as written, and the brand's name is added when the
//    text does not already carry it. A notice names no open item, so the database refuses it after STOP.
export interface TextAsk { to: unknown; from: unknown; kind: 'transactional' | 'marketing'; signed_by: string; text_length: number; body: string; about: unknown }
export type TextRequest = { ok: true; key: string; ask: TextAsk } | { ok: false; status: number; code: string; message: string };
const STOP_LINE = /reply stop to stop/i;

export function textRequest(b: Record<string, unknown>, headerKey: string | null, brand: string | null): TextRequest {
  const no = (status: number, code: string, message: string): TextRequest => ({ ok: false, status, code, message });
  const key = headerKey ?? (typeof b.idempotency_key === 'string' ? b.idempotency_key : null);
  if (!key || key.length < 8 || key.length > 128) return no(400, 'idempotency_key_required', 'Idempotency-Key header is required.');
  if (typeof b.body !== 'string' || !b.body.trim() || b.body.length > 1200) return no(422, 'bad_text', 'The text is empty or too long.');
  const kind = b.kind === 'marketing' || b.category === 'marketing' || STOP_LINE.test(b.body) ? 'marketing' : 'transactional';
  const signer = b.signed_by === undefined || b.signed_by === null ? null : typeof b.signed_by === 'string' ? b.signed_by.trim() : '';
  if (signer !== null && !/^[\p{L}][\p{L}' -]{0,39}$/u.test(signer)) return no(422, 'bad_signer', 'A text is signed with a person\'s first name.');
  if (signer === null && !brand) return no(403, 'not_shared_line', 'That business does not send from the shared line.');
  const body = signer !== null ? composeText(b.body, signer, kind, brand) : notice(b.body.trim(), kind, brand!);
  return { ok: true, key, ask: { to: b.to, from: b.from ?? null, kind, signed_by: signer ?? brand!.slice(0, 40), text_length: body.length, body, about: b.about ?? (signer === null ? { kind: 'notice', id: key } : null) } };
}

function notice(text: string, kind: TextAsk['kind'], brand: string): string {
  const parts = [text];
  if (!text.toLowerCase().includes(brand.toLowerCase())) parts.push(`- ${brand}`);
  if (kind === 'marketing' && !STOP_LINE.test(text)) parts.push('Reply STOP to stop marketing texts.');
  return parts.join('\n');
}
