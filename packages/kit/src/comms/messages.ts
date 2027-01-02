// Texts on the shared line: ONE thread per phone number, signed with a person's name. A text a business sends carries that
// business's name after the person's (owner rule 2026-11-25: every message is in the sending business's own branding); a
// text to a caller no business knows yet is signed with the name only. Business is a tag on a lead/job/note, not on the thread. STOP opts the number out of all MARKETING texts from every business;
// transactional texts about an open job or booking still go through.

import { plainSigns } from './sms.ts';

export interface Thread { id: string; phone: string; lastAt: number; unread: number; marketingOptOut: boolean }
export interface Msg { id: string; direction: 'in' | 'out'; at: number; body: string }

export const isStop = (body: string): boolean => ['stop', 'stopall', 'unsubscribe', 'cancel', 'end', 'quit'].includes(body.trim().toLowerCase().replace(/[.!]+$/, ''));
export const isStart = (body: string): boolean => ['start', 'unstop'].includes(body.trim().toLowerCase().replace(/[.!]+$/, ''));

// A text that needs no reply (REQ-108 reply watch; a code text never becomes a lead or an alert):
// STOP or START, a sign-in or verification code (4 to 8 digits and a code sender's phrase, so "the door code 1234 fails"
// from a customer still counts), or an automatic reply (the exact Driving Focus sentence, "Automatic reply:").
const CODE_WORD = /\b(verification code|security code|one[ -]time (pass)?code|otp|passcode|log ?in code|sign[ -]in code|is your( [a-z]+){0,3} code|your( [a-z]+){0,3} code is|do not share)\b/i;
const CODE_DIGITS = /(^|[^0-9])[0-9]{4,8}([^0-9]|$)/;
// Short code texts that carry no phrase from CODE_WORD: "Your code: 4821", "4821 is your Acme code", "Use 4821 to log in".
const CODE_SHORT = [
  /^(your |the )?(verification |login |security |one[ -]time )?code:?\s*[0-9]{4,8}[.!]?$/i,
  /^[0-9]{4,8} is your( [a-z]+){0,3} code\b/i,
  /^use [0-9]{4,8} to (log|sign)[ -]?in\b/i,
];
// Automatic replies: only the iOS Driving Focus / Do Not Disturb sentence and a message that starts "Automatic reply:" or
// "Auto-reply:". A customer's "I'm driving, call me at 5" or "I'm out of office Thursday" is a real text and needs a reply.
const AUTO_REPLY = [
  /^i['\u2019]?m (currently )?driving with (do not disturb( while driving)?|driving focus)[^.]{0,30}\. i['\u2019]?ll see your message when i get where i['\u2019]?m going\.?$/i,
  /^auto(matic)?[ -]?reply:/i,
];
export type NoReply = 'stop' | 'start' | 'code' | 'auto';
export function noReplyNeeded(body: string): NoReply | null {
  if (isStop(body)) return 'stop';
  if (isStart(body)) return 'start';
  if (CODE_WORD.test(body) && CODE_DIGITS.test(body)) return 'code';
  const t = body.trim();
  if (t.length <= 100 && CODE_SHORT.some((re) => re.test(t))) return 'code';
  return AUTO_REPLY.some((re) => re.test(t)) ? 'auto' : null;
}

/** STOP or START changes the number's one thread; nothing else. */
export function applyKeyword(threads: readonly Thread[], phone: string, body: string): Thread[] {
  const flip = isStop(body) ? true : isStart(body) ? false : null;
  return threads.map((t) => (flip !== null && t.phone === phone ? { ...t, marketingOptOut: flip } : t));
}

/** The text signed with the sender's name and, when a business sends it, that business's name. Marketing adds the stop line. */
export function composeText(body: string, signer: string, kind: 'transactional' | 'marketing', brand?: string | null): string {
  const parts = [body.trim(), `- ${signer}${brand?.trim() ? `, ${brand.trim()}` : ''}`];
  if (kind === 'marketing') parts.push('Reply STOP to stop marketing texts.');
  return plainSigns(parts.join('\n'));
}
/** Marketing needs consent for that business and no STOP. Transactional goes through when it is about an open job/booking, even after STOP. */
export function maySend(thread: Pick<Thread, 'marketingOptOut'> | null, kind: 'transactional' | 'marketing', o: { marketingConsent?: boolean; aboutOpenItem?: boolean }): { ok: true } | { ok: false; reason: 'opted_out' | 'no_consent' | 'no_open_item' } {
  if (kind === 'marketing') return thread?.marketingOptOut ? { ok: false, reason: 'opted_out' } : o.marketingConsent ? { ok: true } : { ok: false, reason: 'no_consent' };
  return o.aboutOpenItem ? { ok: true } : { ok: false, reason: 'no_open_item' };
}

export const inbox = (threads: readonly Thread[]): Thread[] => [...threads].sort((a, b) => b.lastAt - a.lastAt);
export const unreadTotal = (threads: readonly Thread[]): number => threads.reduce((n, t) => n + t.unread, 0);

/** The longest text nobody typed (REQ-150): two parts of an SMS, read at a glance. */
export const TEXT_MAX = 300;
// the end of a sentence: a capital, a figure or a link follows, and the point is not the one of "St." or "Mr."
const SENTENCE_END = /(?<=[.!?])(?<!\b(?:St|Mr|Mrs|Ms|Dr|No|Ave|Rd|Blvd|vs|approx)\.)[ \t]+(?=[\p{Lu}\d]|https?:)/gu;
const LIST_ITEM = /^\s*(?:[-*\u2022]|\d{1,2}[.)])\s+/;
/** An automatic text that fits, in whole sentences, never cut in the middle: a text within `max` stays as it is; of a list only the
 *  first item stays; then the first sentence, every sentence with a link and the STOP line, and the others in their order while
 *  there is room. '' when the first sentence and the link do not fit: that text is not sent. SQL twin: app.text_fit (sql/text-fit.sql.tmpl). */
export function fitText(body: string, max = TEXT_MAX): string {
  const t = body.trim();
  if (t.length <= max) return t;
  let items = 0;
  const lines = t.split('\n').filter((l) => !LIST_ITEM.test(l) || ++items === 1).join('\n');
  const parts = lines.replace(SENTENCE_END, ' \u0001').replace(/\n+/g, '\n\u0001').split('\u0001').filter((x) => x.trim());
  const keep = parts.map((x, i) => i === 0 || /https?:\/\/|\bwww\./i.test(x) || /\breply stop\b/i.test(x));
  const join = () => parts.filter((_, i) => keep[i]).join('').trim();
  if (join().length > max) return '';
  for (let i = 1; i < parts.length; i++) if (!keep[i]) { keep[i] = true; if (join().length > max) keep[i] = false; }
  return join();
}
