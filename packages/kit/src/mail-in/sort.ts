import type { Mail } from './mime.ts';

// Who wrote this email (REQ-142)? One that no customer writes gets no answer: it is kept with its reason and stays in the mailbox. Narrow on
// purpose, because a customer must never be lost: null means "a person, or not sure", and that is answered. The database looks first whether
// we know the sender.
export type Aside = 'automatic' | 'code' | 'receipt' | 'bank' | 'pitch';
type Read = Pick<Mail, 'from' | 'subject' | 'text' | 'headers' | 'automated'>;

const LIST = /^(bulk|list|junk)$/i;
const RECEIPT = /^\s*(your\s+)?([\w.&' -]{0,40}\s)?(receipt|invoice|order confirmation|payment confirmation|statement)\s+(from|for|#|no\.?\s|number\b|is (ready|available)\b)|^\s*(thank you for|thanks for) your (order|purchase|payment|subscription)\b|\byour (subscription|plan|trial) (renews|has renewed|will renew|ends|expires)\b/i;
const PITCH = /\bpartnerships team\b|\baffiliate (program|programme|partner)|\b(guest post|sponsored post|backlinks?|link[- ]building|seo (services|audit|agency|packages?)|web ?(site )?(re)?design services|lead generation services)\b|\bbook a (quick |short |free )?demo\b|\b(rank|ranking) (higher|on the first page|#?1) (on|in|of) google\b|\b(first|1st|top) page of google\b|\bgrow your (business|instagram|traffic|sales)\b|\bemail list of\b|\bdonation (collection|request)\b/i;

/** No person sends from here, or it says itself that no person did. */
export function fromMachine(m: Read): boolean {
  const h = m.headers, auto = (h['auto-submitted'] ?? '').trim().toLowerCase();
  if (auto && auto !== 'no' || h['x-autoreply'] || h['x-autorespond'] || /^auto_reply$/i.test((h.precedence ?? '').trim())) return true;
  return /(^|[._+-])((no[-_.]?reply|do[-_.]?not[-_.]?reply)([._-][a-z0-9._-]*)?|mailer-daemon|postmaster|bounces?|notifications?|newsletter|auto-?mailer)(\+[^@\s]*)?@/i.test(m.from);
}

/** Why this email is set aside, or null. `customer` matches the words of somebody who wants what this business sells: those are never set aside,
 *  also when they come through a company's group address. `secret`: a sign-in code or an account link (redact.ts). */
export function sortMail(m: Read, customer?: RegExp, secret = false): Aside | null {
  const words = `${m.subject}\n${m.text.slice(0, 3000)}`, wants = customer?.test(words) ?? false;
  if (secret) return 'code';
  if (/@([a-z0-9-]+\.)*interac\.ca$/i.test(m.from)) return 'bank';
  if (fromMachine(m)) return RECEIPT.test(m.subject) ? 'receipt' : 'automatic';
  if (!wants && (m.automated || LIST.test((m.headers.precedence ?? '').trim()) || m.headers['list-id'] || m.headers['list-unsubscribe'])) return RECEIPT.test(m.subject) ? 'receipt' : 'automatic';
  // a reply is part of a talk with us
  if (wants || /^\s*(re|aw|tr|r\u00e9f?)\s*:/i.test(m.subject)) return null;
  return RECEIPT.test(m.subject) ? 'receipt' : PITCH.test(words) ? 'pitch' : null;
}

/** Only what they wrote now: the earlier emails quoted below it, and "Sent from my iPhone", are cut off. All of it when nothing else is left. */
export function newWords(text: string): string {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  let end = lines.length;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!.trim(), next = (lines[i + 1] ?? '').trim();
    if (/^(on|le) .{5,300}(wrote|a \u00e9crit)\s*:$/i.test(l) || (/^(on|le) .{5,300}$/i.test(l) && /^.{0,200}(wrote|a \u00e9crit)\s*:$/i.test(next)) || /^-{2,} ?(original message|message d'origine|forwarded message)/i.test(l) || /^_{10,}$/.test(l)
      || (/^\*?(from|de)\s?:\*?\s/i.test(l) && /^\*?(sent|date|to|envoy\u00e9|\u00e0)\s?:\*?\s/i.test(next))) { end = i; break; }
  }
  const mine = lines.slice(0, end).filter((l) => !/^\s*>/.test(l) && !/^\s*(sent from my |get outlook for |envoy\u00e9 de mon )/i.test(l)).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return mine || text.trim();
}
