// The email that says an Interac e-Transfer arrived (REQ-112, reference platform REQ-1354): the amount, the sender, the message and the
// reference. Pure. Whether the email is real is interac-dkim.ts.
export interface EtransferNotice { amount_cents: number; sender_name: string | null; memo: string | null; bank_reference: string | null; /** one amount in the whole email and the message read to its end: a sender can write another amount in their name or message */ clear: boolean }

const clean = (s: string | undefined | null, max: number): string | null => (s ?? '').replace(/\s+/g, ' ').trim().replace(/^["'\u201c]+|["'\u201d.]+$/g, '').trim().slice(0, max) || null;
const flatten = (t: string) => t.slice(0, 20_000).replace(/\s+/g, ' ');
// The sender's own message runs from its label to the next label of Interac's, over as many lines as it takes.
const MEMO = /(?:^|\n)[ \t]*(?:Message|Memo)[ \t]*(?:from [^:\n]{1,60})?:/i, LABEL = /\n[ \t]*(?:Reference|Ref|Date|Amount|Sent From|Status|Expires)[^:\n]{0,20}:/i;
function parts(text: string): { memo: string | null; rest: string } {
  const all = text.slice(0, 20_000).replace(/\r/g, ''), m = MEMO.exec(all);
  if (!m) { const i = /\bMessage: ?/i.exec(all); if (!i) return { memo: null, rest: all }; const tail = all.slice(i.index + i[0].length), e = /\b(?:Reference|Ref)\b[^:\n]{0,20}:/i.exec(tail); return { memo: tail.slice(0, e?.index), rest: `${all.slice(0, i.index)}\n${e ? tail.slice(e.index) : ''}` }; }
  const tail = all.slice(m.index + m[0].length), e = LABEL.exec(tail);
  return { memo: tail.slice(0, e?.index), rest: `${all.slice(0, m.index)}\n${e ? tail.slice(e.index) : ''}` };
}

/** Money RECEIVED by Interac e-Transfer: not one we sent, not a request, not a reminder. The sender's own words count for nothing. */
export function isReceivedNotice(text: string): boolean {
  const t = flatten(parts(text).rest);
  return /e-?transfer/i.test(t) && /interac/i.test(t) && !/\b(you sent|has been cancell?ed|was declined|reminder|request(ed)? money|money request|expired|transfer to|sent to)\b/i.test(t)
    && /\b(sent you|you'?ve received|you have received)\b/i.test(t.replace(/\u2019/g, "'"));
}
/** The money is in the account already (automatic deposit): nothing is left to accept. */
export const isDeposited = (text: string): boolean => {
  const t = flatten(parts(text).rest);
  return isReceivedNotice(text) && /\b(automatically|funds) deposited\b/i.test(t) && !/\b(deposit your money|to deposit|accept (the|this|your))\b/i.test(t);
};

const NAME = "([A-Z][A-Za-z\\u00c0-\\u017f'.-]{0,40}(?: [A-Z][A-Za-z\\u00c0-\\u017f'.-]{0,40}){0,4})";
export function readEtransferNotice(subject: string, body: string): EtransferNotice | null {
  const all = `${subject}\n${body}`, { memo, rest } = parts(all), flat = flatten(rest);
  if (!isReceivedNotice(all)) return null;
  const amt = /\$ ?(\d{1,3}(?:,\d{3})+|\d{1,7})(?:\.(\d{2}))?(?![\d,]*\d)/.exec(flat);
  const amount_cents = amt ? Number(amt[1]!.replace(/,/g, '')) * 100 + Number(amt[2] ?? '0') : 0;
  if (amount_cents < 1 || amount_cents > 10_000_000) return null;
  const amounts = new Set([...flatten(all).matchAll(/\$ ?(\d[\d,]*(?:\.\d{1,2})?)/g)].map((m) => Number(m[1]!.replace(/,/g, ''))));
  const sender = /\bSent From: ?(.{1,80}?) (?:Amount|Message|Memo|Reference)\b/i.exec(flat)?.[1]
    ?? /received \$[\d,.]+(?: \(?CAD\)?)? from (.{1,80}?) and it has been/i.exec(flat)?.[1]
    ?? new RegExp(`(?:^|[ :,.])${NAME} (?:has )?sent you`).exec(flat)?.[1] ?? new RegExp(`\\bfrom ${NAME}(?=[ .,]|$)`).exec(flat)?.[1];
  // a reference holds a digit: "Reference Number" alone is a label
  const ref = /\b(?:Reference|Ref)(?: ?(?:Number|No\.?|#))? ?: ?((?=[A-Z]*\d)[A-Z0-9]{6,40})\b/i.exec(flat)?.[1];
  const words = clean(memo, 401);
  return { amount_cents, sender_name: clean(sender, 120), memo: words?.slice(0, 400) ?? null, bank_reference: ref?.toUpperCase() ?? null, clear: amounts.size === 1 && amounts.has(amount_cents / 100) && (words?.length ?? 0) <= 400 };
}
