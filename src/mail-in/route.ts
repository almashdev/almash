import { createHmac, timingSafeEqual } from 'node:crypto';
import { resolveTxt } from 'node:dns/promises';
import { INTERAC, interacSigned, type TxtLookup } from '../payments/interac-dkim.ts';
import { isDeposited, readEtransferNotice } from '../payments/etransfer-notice.ts';
import { isSecret, redact, withoutCodes } from './redact.ts';
import { MAX_MAIL, readMail, storable, type Mail } from './mime.ts';
import { fromMachine, newWords, sortMail } from './sort.ts';

// The door where a mailbox hands over each email it receives (REQ-112). The script in the mailbox (assets/mail-in.gs) signs the
// raw message with the brand's own secret. A notice of an e-Transfer goes to app.bank_receipt_take, every other email to
// app.inbound_mail_take. The raw message is never stored.
export interface MailIn {
  /** the brand's secret (at least 32 characters); none: every call is refused */
  secret: string | null | undefined;
  /** the exact addresses of this business. One mailbox may serve several: an email to another one's address is left alone.
   *  Never the mailbox's own Google address when it serves several: every email carries that one */
  ours: readonly string[];
  /** the addresses customers send e-Transfers to, when the business takes them */
  payTo?: readonly string[];
  /** app.bank_receipt_take(p), when the business pairs bank payments */
  receipt?: (p: Record<string, unknown>) => Promise<unknown>;
  /** app.inbound_mail_take(p), when the business files its emails; app.inbox_mail_in(p) when it has the inbox (sql/inbox) */
  file?: (p: Record<string, unknown>) => Promise<unknown>;
  /** the words of somebody who wants what this business sells: such an email is never set aside as a newsletter or a pitch */
  customer?: RegExp;
  txt?: TxtLookup; now?: () => number;
}
export const signMail = (secret: string, time: string, raw: string): string => createHmac('sha256', secret).update(`${time}.${raw}`).digest('hex');

/** The address the email was sent to: To, else the one the forwarding named. Only one of ours counts. */
export function ourAddress(m: Mail, ours: readonly string[]): string | null {
  const own = new Set(ours.map((a) => a.toLowerCase()));
  const all = [m.headers.to, m.headers.cc, m.headers['delivered-to'], m.headers['x-forwarded-to'], m.headers['x-original-to']].flatMap((v) => (v ?? '').slice(0, 5000).toLowerCase().match(/[^\s<>,;"()]{1,64}@[a-z0-9.-]{3,190}/g) ?? []);
  return all.find((a) => own.has(a)) ?? null;
}

export async function takeMail(req: Request, o: MailIn): Promise<Response> {
  const say = (status: number, b: Record<string, unknown>) => Response.json(b, { status });
  const time = req.headers.get('x-mail-time') ?? '', got = Buffer.from(req.headers.get('x-mail-signature') ?? ''), now = (o.now ?? Date.now)();
  if (!o.secret || o.secret.length < 32 || !/^\d{13}$/.test(time) || Math.abs(now - Number(time)) > 300_000 || Number(req.headers.get('content-length') ?? 0) > MAX_MAIL * 2) return say(403, { ok: false });
  const raw = await req.text(), want = Buffer.from(signMail(o.secret, time, raw));
  if (got.length !== want.length || !timingSafeEqual(got, want)) return say(403, { ok: false });
  // refused for good (200): the script must not send it again and again
  const m = readMail(raw);
  if (!m) return say(200, { ok: true, skipped: 'not readable' });
  const to = ourAddress(m, o.ours);
  if (!to) return say(200, { ok: true, skipped: 'not to this business' });
  // only an email that says it is Interac's can be a payment: a customer who writes about one is a customer who writes
  const bank = INTERAC.includes(m.from.split('@')[1]!), n = bank ? readEtransferNotice(m.subject, m.text) : null;
  if (n && o.receipt) {
    const { clear, ...facts } = n, s = await interacSigned(raw, { to: o.payTo ?? [], txt: o.txt ?? resolveTxt, now });
    return say(200, { ok: true, result: await o.receipt({ ref: storable(m.messageId, 300), ...facts, sender_name: n.sender_name && storable(n.sender_name, 120), memo: n.memo && storable(n.memo, 400), sent_at: m.date?.toISOString() ?? null,
      verified: s.ok && clear, sender_check: s.ok && !clear ? 'More than one amount in the email, or a message that is too long.' : s.why, deposited: isDeposited(`${m.subject}\n${m.text}`) }) });
  }
  if (!o.file) return say(200, { ok: true, skipped: 'nothing to do' });
  // a machine's code is not kept. A person who writes about one is answered, without the code
  const about = isSecret(m.subject, m.text), secret = about && (m.automated || fromMachine(m)), clean = (s: string) => redact(about ? withoutCodes(s) : s);
  // an email of our own (a copy, a test of the sender) is not a customer's
  const own = o.ours.some((x) => x.split('@')[1]?.toLowerCase() === m.from.split('@')[1]);
  return say(200, { ok: true, result: await o.file({ message_id: storable(m.messageId, 300), from: storable(m.from, 254), name: storable(m.fromName, 120), to, subject: secret ? 'A sign-in code or an account link' : storable(clean(m.subject), 500),
    body: secret ? 'The words are not kept.' : storable(clean(m.text), 20_000), received_at: m.date && m.date.getTime() <= now ? m.date.toISOString() : new Date(now).toISOString(), proven: m.proven, // an email of the bank that is not read as a payment waits for a person
      automated: secret || (m.automated && !bank),
      // for a site that answers its emails (sql/mail-answer): what they wrote now, and why nobody needs an answer
      words: secret ? null : storable(clean(newWords(m.text)), 4000), why: own ? 'automatic' : sortMail(m, o.customer, secret),
      // the emails of ours it answers (sql/inbox, app.inbox_mail_in)
      in_reply_to: storable([m.headers['in-reply-to'], m.headers.references].filter(Boolean).join(' '), 8000) || null }) });
}
