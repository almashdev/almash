// Emails that would reach one person in the same minute go as one: one subject, one header, one footer, each email a section with
// its own heading and buttons. Pure; `runOutbox` does the joining, so a brand only marks its templates:
//   1. the layout puts CONTENT_START and CONTENT_END around the heading and body (inside one cell, or around whole table rows);
//   2. after rendering, `markTogether(html, code, category)` says that this email may be joined. An email that is not marked goes
//      alone, always: sign-in links and codes, receipts and money, papers to sign, safety, legal and late notices, summaries, marketing.
import { tidyEmail } from './say-one.ts';
import type { MessageCategory } from './ses.ts';

export interface RenderedPart { subject: string; html: string; text: string }

export const CONTENT_START = '<!--mail:content-->';
export const CONTENT_END = '<!--/mail:content-->';
export const TOGETHER = '<!--mail:together-->';
/** A mail app cuts a message near 100 KB; a longer list of emails starts another one. */
export const TOGETHER_MAX_BYTES = 90_000;

// A code is read word by word ("renter_payment_receipt"): one of these words and the email goes alone.
const ALONE = new Set(('sign signed signing signin link magic code password reset pin confirm verify security privacy deletion deleted deleting export '
  + 'agreement document statement certificate terms contract investor investment identity id suspended access restore restored '
  + 'dispute safety incident recall legal late overdue collection digest summary daily weekly greeting marketing campaign invite site key hold risk merged removed').split(' '));
// Money, claims and a cancellation stay on their own for the person they are about. Staff may read "a payment failed" in a joined email.
const ALONE_CUSTOMER = new Set(('receipt payment paid pay payout refund refunded invoice deposit charge fee instalment claim damage licence bill credit etransfer balance gift cancelled crypto card fund vault subscription commission').split(' '));

/** Whether an email of this kind always goes on its own. */
export function standsAlone(code: string, category: MessageCategory | string): boolean {
  if (category === 'marketing') return true;
  return code.toLowerCase().split(/[^a-z0-9]+/).some((w) => ALONE.has(w) || (category !== 'staff' && ALONE_CUSTOMER.has(w)));
}

/** Mark a rendered email that may be joined with another. `alone`: a brand's own codes that must not be. */
export function markTogether(html: string, code: string, category: MessageCategory | string, alone: readonly string[] = []): string {
  if (standsAlone(code, category) || alone.includes(code) || !contentRange(html)) return html;
  return html.replace(/<\/body>/i, `${TOGETHER}</body>`);
}

/** The content of a rendered email: [start, end) in its HTML, or null when the layout is not marked. */
export function contentRange(html: string): [number, number] | null {
  const a = html.indexOf(CONTENT_START), b = html.indexOf(CONTENT_END);
  return a < 0 || b < a ? null : [a, b + CONTENT_END.length];
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// a middle grey: it shows on a light email and on a dark one
const RULE = '<div style="height:0;margin:28px 0 26px;border-top:1px solid #94A3B8;font-size:0;line-height:0">&nbsp;</div>';
const TEXT_RULE = '-'.repeat(40);

/** The tags above the content without their words: the same for two emails of one sender's look. */
const frameOf = (html: string): string => {
  const r = contentRange(html);
  return r ? html.slice(html.search(/<body/i), r[0]).replace(/>[^<]*/g, '>') : '';
};

/** One line that a phone shows whole: a long subject is cut at a word. */
const brief = (s: string, max = 60): string => { const t = s.trim().replace(/[.]$/, ''); return t.length <= max ? t : `${t.slice(0, max - 3).replace(/\s+\S*$/, '').replace(/[,:;]$/, '')}...`; };
/** The first email's subject, and how many more are inside. */
export const togetherSubject = (parts: readonly RenderedPart[]): string =>
  parts.length === 1 ? parts[0]!.subject : `${brief(parts[0]!.subject)}, and ${parts.length - 1} more ${parts.length === 2 ? 'update' : 'updates'}`;

/** One email from several, in the order given. Every part has its content marked. One part comes back as it is. */
export function combineEmails(parts: readonly RenderedPart[]): RenderedPart {
  const first = parts[0];
  if (!first) throw new Error('nothing to combine');
  if (parts.length === 1) return { subject: first.subject, html: first.html, text: first.text };
  const areas = parts.map((p) => { const r = contentRange(p.html); if (!r) throw new Error('an email without content marks'); return p.html.slice(...r); });
  const rows = areas[0]!.slice(CONTENT_START.length).trimStart().startsWith('<tr');
  const rule = rows ? `<tr><td class="px" style="padding:0 36px">${RULE}</td></tr>` : RULE;
  const subject = togetherSubject(parts), [from, to] = contentRange(first.html)!;
  const list = esc(parts.map((p) => p.subject).join(' | '));
  const html = (first.html.slice(0, from) + areas.join(rule) + first.html.slice(to))
    .replace(/(<title>)[^<]*/, (_m, open: string) => open + esc(subject))
    // the line the inbox shows after the subject names everything inside
    .replace(/(<div style="display:none;[^"]*">)[^<]*/, (_m, open: string) => open + list);
  // the plain version: the closing lines that all of them share stand once, at the end
  const lines = parts.map((p) => p.text.trimEnd().split('\n'));
  let same = 0;
  while (lines.every((l) => l.length > same + 1 && l[l.length - 1 - same] === lines[0]![lines[0]!.length - 1 - same])) same++;
  const foot = same ? lines[0]!.slice(-same).join('\n') : '';
  const text = lines.map((l) => l.slice(0, l.length - same).join('\n').trim()).join(`\n\n${TEXT_RULE}\n\n`) + (foot.trim() ? `\n\n${foot.trim()}` : '') + '\n';
  return { subject, html, text };
}

export interface DueMail extends RenderedPart { to: string; category: string; attempts: number; replyTo?: string | null; /** the From line, when one list holds emails of several senders */ sender?: string; unsubscribeUrl?: string | null; sendAfter?: number }
/** The due emails, joined where they may be, the newest on top: `row` is what to send, `ids` the emails inside it. An email that failed
 *  once goes alone the next time, so one bad email never holds back the others. */
export function joinDue<T extends DueMail>(due: readonly T[], now = Date.now()): Array<{ row: T; of: T[] }> {
  const out: Array<{ row: T; of: T[] }> = [], open = new Map<string, T[]>();
  for (const raw of due) {
    const r = tidyEmail(raw);
    const may = r.html.includes(TOGETHER) && r.attempts === 0 && r.category !== 'marketing' && !r.unsubscribeUrl && !(r.sendAfter && r.sendAfter > now) && contentRange(r.html);
    if (!may) { out.push({ row: r, of: [r] }); continue; }
    const key = [r.to.trim().toLowerCase(), r.category, r.replyTo ?? '', r.sender ?? '', frameOf(r.html)].join('\n'), have = open.get(key);
    if (have && have.reduce((n, x) => n + x.html.length, r.html.length) <= TOGETHER_MAX_BYTES) { have.push(r); continue; }
    const of = [r];
    open.set(key, of); out.push({ row: r, of });
  }
  return out.map((g) => (g.of.length === 1 ? g : { of: g.of, row: { ...g.row, ...combineEmails([...g.of].reverse()) } }));
}
