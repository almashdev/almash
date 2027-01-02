// Live chat (kit 0.4.0; from CarmaCars web/src/features/chat/guardrails.ts). The rules every assistant reply passes
// before a visitor reads it, and the checks on a visitor's message that send the chat to a person without asking the
// model. Pure functions. Principle: the assistant may only repeat amounts the database gave it in this conversation
// (a quote, a search, the settings); anything else is refused and replaced.

export type Escalation = 'person' | 'complaint' | 'problem' | 'payment' | 'legal' | 'insurance';

const ESCALATE: Array<[Escalation, RegExp]> = [
  ['person', /\b(human|real person|an agent|live agent|representative|someone real|(talk|chat) (to|with) (someone|somebody|staff|a person|a human|an agent|a manager|the manager)|speak (to|with) (someone|somebody|a person|staff|a human|an agent|a manager|the manager)|call me|your manager)\b/i],
  ['problem', /\b(accident|crash(ed)?|damaged?|broke(n)?|stolen|theft|police|injur(y|ed)|emergency|urgent|not working)\b/i],
  ['payment', /\b(was charged|been charged|double charged|charged twice|overcharg\w*|refunds?|chargeback|dispute|payment (failed|declined|issue|problem)|card (was )?declined|charge on my card)\b/i],
  ['complaint', /\b(complain\w*|terrible|awful|scam|ripped off|furious|angry|unacceptable|worst|disgusting|rude|never again|very disappointed)\b/i],
  ['legal', /\b(lawyer|legal (advice|action|question|issue|problem)|sue|lawsuit|court|liabilit(y|ies)|liable)\b/i]
];

export const ESCALATION_WORDS: Record<Escalation, string> = {
  person: 'asked for a person', problem: 'a problem that needs a person', payment: 'a payment, charge or refund',
  complaint: 'a complaint', legal: 'a legal question', insurance: 'a question about insurance or protection'
};

/** Instant reply (kit 0.40.0, REQ-103; CarmaCars REQ-1145): what a visitor we can reach later reads at once when the message
 *  goes to a person for one of these reasons (it replaces the default hand-over words; staff are still alerted). Fixed text,
 *  never an amount, a promise or a contact. A brand sets `hold` on its BrandChat to answer each topic in its own voice
 *  (insurance is a topic only a brand can answer: it adds its pattern to `escalate` and its line to `hold`). */
export const ESCALATION_HOLD: Partial<Record<Escalation, string>> = {
  problem: 'If anyone is hurt, call 911 first. A team member will reply here shortly.',
  payment: 'We will check the payment on our side. A team member will reply here shortly.'
};

/** The visitor's own case (a charge, a deposit, an order they have), not a question about how it works here. While a chat waits
 *  for a person the site's general words would read as an answer to it, so they are not sent (kit chat/agent.ts knownAnswer). */
const OWN_CASE = /\b(why|where|when|how come)\b[^.?!]*\b(my|our)\b|\b(you|they|u)( guys| have|'ve| had)? (just )?(charged|took|billed|kept|held|deducted|debited|sent)\b|\b(was|were|been|got|get|getting) (taken|charged|billed|held|deducted|debited|fined)\b|\btwice\b|\bi('ve| have| just)? ?(got|get|received|paid|sent)\b[^.?!]*\b(fine|bill|charge|invoice|deposit|payment|e-?transfer)\b|\b(still|never|haven'?t|hasn'?t|didn'?t) (waiting|got|gotten|get|received|receive|been|come|came|back)\b[^.?!]*\b(deposit|money|payment|refund|order)\b|\bmy (booking|rental|trip|order|job|quote|project|refund|invoice|agreement|payment|charge)\b/i;
export const isOwnCase = (text: string) => OWN_CASE.test(text);

/** Why a visitor's message goes to a person straight away (no model call), or null. */
export function escalationFor(text: string, extra: Array<[Escalation, RegExp]> = []): Escalation | null {
  for (const [why, re] of [...ESCALATE, ...extra]) if (re.test(text)) return why;
  return null;
}

/** Every amount of money written in a text, in cents: $1,234.56, $59, CA$ 59.00, 59 dollars. */
export function amountsIn(text: string): number[] {
  const out: number[] = [];
  const re = /(?:CA\$|C\$|\$)\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?|(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?\s?(?:dollars|CAD)\b/gi;
  for (const m of text.matchAll(re)) {
    const whole = (m[1] ?? m[3] ?? '0').replace(/,/g, '');
    const frac = (m[2] ?? m[4] ?? '').padEnd(2, '0').slice(0, 2);
    out.push(Number(whole) * 100 + Number(frac || 0));
  }
  return out;
}

/** Every percentage written in a text. */
export function percentsIn(text: string): number[] {
  return [...text.matchAll(/(\d{1,3}(?:\.\d+)?)\s?(%|percent\b)/gi)].map((m) => Number(m[1]));
}

/** Every amount (in cents) found anywhere in a value: keys ending in _cents, at any depth. */
export function centsIn(v: unknown, out = new Set<number>()): Set<number> {
  if (Array.isArray(v)) { for (const x of v) centsIn(x, out); return out; }
  if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
      if (/_cents$/.test(k) && typeof x === 'number' && Number.isFinite(x)) out.add(Math.round(x));
      else centsIn(x, out);
    }
  }
  return out;
}

export interface ReplyContext {
  /** Amounts the database gave in this conversation and the settings (rates, fees). */
  allowedCents: Set<number>;
  /** Percentages the site states. */
  allowedPercents: Set<number>;
  /** Names that must never be said. */
  neverSay: string[];
  /** The brand name, spelled as the brand writes it (tidy fixes its spacing and case). */
  brand?: string;
  /** Extra words a brand never lets the assistant say (a regex tested on the reply). */
  blocked?: RegExp;
}

export type ReplyCheck = { ok: true; text: string } | { ok: false; reason: string; text: string };

const PROMISE = /\b(guarantee[ds]?|i promise|we promise|reserved for you|i('ve| have) (booked|reserved)|it'?s booked|is booked for you|booking is confirmed|you'?re confirmed|definitely (be )?available)\b/i;
const DISCOUNT = /\b(discount|% off|percent off|promo(tion)?s?|coupon|special price|cheaper price|lower (the )?price|price match|deal for you|waive)\b/i;
const LEGAL = /\b(legal advice|you (should|could|can) sue|you are (not )?liable|you'?re (not )?liable)\b/i;

/** Tidies a reply to the house style: no long dashes, the brand spelled as the brand writes it. */
export function tidy(text: string, brand?: string): string {
  let t = text.replace(/\s*[\u2014\u2013]\s*/g, ', ').replace(/\n{3,}/g, '\n\n').trim();
  if (brand) t = t.replace(new RegExp(`\\b${brand.split('').map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s?')}\\b`, 'gi'), brand);
  return t;
}

/** Checks one assistant reply. A refused reply is never shown; the caller replaces it. */
export function checkReply(raw: string, ctx: ReplyContext): ReplyCheck {
  const text = tidy(raw ?? '', ctx.brand);
  if (!text) return { ok: false, reason: 'empty', text };
  if (text.length > 1400) return { ok: false, reason: 'too long', text };
  for (const a of amountsIn(text)) if (!ctx.allowedCents.has(a)) return { ok: false, reason: `an amount the database did not give: ${(a / 100).toFixed(2)}`, text };
  for (const p of percentsIn(text)) if (!ctx.allowedPercents.has(p)) return { ok: false, reason: `a percentage the site does not state: ${p}%`, text };
  for (const n of ctx.neverSay) if (n && n.length > 2 && text.toLowerCase().includes(n.toLowerCase())) return { ok: false, reason: 'a name that is never said', text };
  if (ctx.blocked?.test(text)) return { ok: false, reason: 'a blocked word', text };
  if (PROMISE.test(text)) return { ok: false, reason: 'a promise', text };
  if (DISCOUNT.test(text) && !/non-?refundable/i.test(text)) return { ok: false, reason: 'a discount', text };
  if (LEGAL.test(text)) return { ok: false, reason: 'legal advice', text };
  return { ok: true, text };
}

export const money = (cents: number) => `$${(cents / 100).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const capital = (from: string, to: string) => (/^[A-Z]/.test(from) ? to[0]!.toUpperCase() + to.slice(1) : to);
/** Our own answer without the word "free" (REQ-145): only once its facts are checked, so nobody waits for a better word. Links stay as they are. */
export function noFree(text: string): string {
  return text.split(/(https?:\/\/\S+|\S*\w\/\S*)/).map((part, i) => (i % 2 ? part : part
    .replace(/\bfeel free to\b/gi, (m) => capital(m, 'please'))
    .replace(/\b(?:(?:completely|totally|absolutely|entirely|always) )?(?:for free|free of (?:charge|cost))\b/gi, (m) => capital(m, 'at no charge'))
    .replace(/\bfree of\b/gi, (m) => capital(m, 'without'))
    .replace(/\btoll-free\b/gi, (m) => capital(m, 'no-charge'))
    .replace(/\b([a-z]+)-free\b/gi, (m, what: string) => capital(m, `no-${what.toLowerCase()}`))
    .replace(/\b((?:we|you|they|i)(?:'re|’re| are|'m|’m| am)?(?: all| also)?) free\b/gi, '$1 available')
    .replace(/\bfree (?=(?:on|from|at|between|until|today|tomorrow|this|next)\b)/gi, (m) => capital(m, 'available '))
    .replace(/\b(?:(?:completely|totally|absolutely|entirely) )?free(?= (?:\$|[a-z]))(?! (?:for|to|when|if|as|and|or|but|in|with|before|after|unless|because|once|while|anywhere|everywhere|within|up|of)\b)/gi, (m) => capital(m, 'no-charge'))
    .replace(/\b(?:(?:completely|totally|absolutely|entirely) )?free\b(?!-)/gi, (m) => capital(m, 'at no charge')))).join('');
}
