// The email that says an Interac e-Transfer arrived (REQ-112, reference platform REQ-1354): the amount, the sender, the message and the
// reference. Pure. Whether the email is real is interac-dkim.ts.
export interface EtransferNotice { amount_cents: number; sender_name: string | null; memo: string | null; bank_reference: string | null; /** only one amount stands in it: a sender can put another one in their name or message */ one_amount: boolean }

const clean = (s: string | undefined | null, max: number): string | null => (s ?? '').replace(/\s+/g, ' ').trim().replace(/^["'\u201c]+|["'\u201d.]+$/g, '').trim().slice(0, max) || null;
const flatten = (t: string) => t.slice(0, 20_000).replace(/\s+/g, ' ');

/** Money RECEIVED by Interac e-Transfer: not one we sent, not a request, not a reminder. */
export function isReceivedNotice(text: string): boolean {
  const t = flatten(text);
  return /e-?transfer/i.test(t) && /interac/i.test(t) && !/\b(you sent|has been cancell?ed|was declined|reminder|request(ed)? money|money request|expired)\b/i.test(t)
    && /\b(sent you|deposited|you'?ve received|you have received)\b/i.test(t);
}
/** The money is in the account already (automatic deposit): nothing is left to accept. */
export const isDeposited = (text: string): boolean => isReceivedNotice(text) && /\b(automatically|funds) deposited\b/i.test(flatten(text)) && !/\b(deposit your money|to deposit|accept (the|this|your))\b/i.test(flatten(text));

const NAME = "([A-Z][A-Za-z\\u00c0-\\u017f'.-]{0,40}(?: [A-Z][A-Za-z\\u00c0-\\u017f'.-]{0,40}){0,4})";
export function readEtransferNotice(subject: string, body: string): EtransferNotice | null {
  const all = `${subject}\n${body}`.slice(0, 20_000).replace(/\r/g, ''), flat = flatten(all);
  if (!isReceivedNotice(all)) return null;
  const amt = /\$ ?(\d{1,3}(?:,\d{3})+|\d{1,7})(?:\.(\d{2}))?(?![\d,])/.exec(flat);
  const amount_cents = amt ? Number(amt[1]!.replace(/,/g, '')) * 100 + Number(amt[2] ?? '0') : 0;
  if (amount_cents < 1 || amount_cents > 10_000_000) return null;
  const one_amount = new Set([...flat.matchAll(/\$ ?([\d,]+(?:\.\d{2})?)/g)].map((m) => Number(m[1]!.replace(/,/g, '')))).size === 1;
  const sender = /\bSent From: ?(.{1,80}?) (?:Amount|Message|Memo|Reference)\b/i.exec(flat)?.[1]
    ?? /received \$[\d,.]+(?: \(?CAD\)?)? from (.{1,80}?) and it has been/i.exec(flat)?.[1]
    ?? new RegExp(`(?:^|[ :,.])${NAME} (?:has )?sent you`).exec(flat)?.[1] ?? new RegExp(`\\bfrom ${NAME}(?=[ .,]|$)`).exec(flat)?.[1];
  const memo = /(?:^|\n)[ \t]*(?:Message|Memo)[ \t]*(?:from [^:\n]{1,60})?:[ \t]*([^\n]{1,400})/i.exec(all)?.[1] ?? /\bMessage: ?(.{1,200}?)(?: (?:Reference|Ref)\b|$)/i.exec(flat)?.[1];
  // a reference holds a digit: "Reference Number" alone is a label
  const ref = /\b(?:Reference|Ref)(?: ?(?:Number|No\.?|#))? ?: ?((?=[A-Z]*\d)[A-Z0-9]{6,40})\b/i.exec(flat)?.[1];
  return { amount_cents, sender_name: clean(sender, 120), memo: clean(memo, 400), bank_reference: clean(ref, 60)?.toUpperCase() ?? null, one_amount };
}
