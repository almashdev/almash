import type { PaymentsDb } from './flows.ts';

// REQ-112 (reference platform REQ-1290): the card processor refused to open a payment a customer was making. The customer
// only sees "card payments are not available", so the Admins and Finance are told at once. A bank's decline is not this:
// the customer sees it and uses another card. The database side is sql/card-refused.sql.tmpl.

/** A message with processor ids, email addresses and long numbers taken out. */
export const withoutIds = (s: string): string => s.replace(/\b(cus|int|cst|cc|att|pm|pi)_\w+/g, '$1_***').replace(/[^\s@"']+@[^\s@"']+/g, '[email]').replace(/\d{6,}/g, '***');

/** What is kept when a payment cannot open: the processor's status, code and message, no ids and no long numbers. */
export function payRefusal(e: unknown): string {
  const x = (e ?? {}) as { status?: number; code?: string | null; message?: string };
  const head = [x.status, x.code].filter(Boolean).join(' ');
  return `${head ? `${head}: ` : ''}${withoutIds(String(x.message ?? e))}`.slice(0, 300);
}

export interface CardRefusal {
  /** What the alert is counted by: the reference, else the business's id of the thing being paid. */
  key: string;
  /** The order, booking or job number a person knows it by, when the payment's metadata has one. */
  reference: string | null;
  /** The payment's description (what the customer was paying for). */
  what: string;
  /** payRefusal of the processor's answer. */
  reason: string;
}

/** What can go wrong with the card form in the person's browser, as staff read it (REQ-112, reference platform REQ-1309). The
 *  browser sends only the word, never its own text. */
export const CARD_TROUBLE = { not_loaded: 'the card form did not load on the customer\'s screen', empty: 'the card window stayed empty on the customer\'s screen' } as const;
export type CardTrouble = keyof typeof CARD_TROUBLE;

/** A card form that did not open is told to staff on the same path as a refused payment (`tell`: the adapter's onRefused), under
 *  the payment's reference, so it is one To do for each payment and not one for each try. The business's action calls it only
 *  for a payment that is still open. False: not a word we know, nothing is told. */
export async function cardTroubleAlert(tell: (r: CardRefusal) => Promise<void>, trouble: unknown, pay: { reference: string; what?: string | null }): Promise<boolean> {
  if (typeof trouble !== 'string' || !Object.hasOwn(CARD_TROUBLE, trouble)) return false;
  await tell({ key: pay.reference, reference: pay.reference, what: pay.what ?? pay.reference, reason: CARD_TROUBLE[trouble as CardTrouble] });
  return true;
}

/** The answer of app.card_payment_refused when it alerted: what the brand's own email says, and the Admins it goes to. */
export interface CardRefusedNotice { alerted: true; title: string; detail: string; url: string; to: string[] }

export interface CardRefusedOptions {
  /** The staff page of the thing being paid (default /staff). */
  url?: (r: CardRefusal) => string;
  /** Sends the Admins the email in the brand's own template. Called at most once every 30 minutes for each reference. */
  email?: (n: CardRefusedNotice) => Promise<unknown>;
}

/** The adapter's `onRefused` for a business with sql/card-refused.sql.tmpl. The refusal always reaches the server log; a
 *  database without the function yet, or an email that fails, changes nothing for the customer. */
export function cardRefusedAlert(db: () => PaymentsDb | Promise<PaymentsDb>, o: CardRefusedOptions = {}): (r: CardRefusal) => Promise<void> {
  return async (r) => {
    console.error(`card payment refused (${r.key}): ${r.reason}`);
    try {
      const n = await (await db()).rpc<{ alerted: false } | CardRefusedNotice | null>('card_payment_refused', { p: { ...r, url: o.url?.(r) ?? '/staff' } });
      if (n?.alerted && n.to.length) await o.email?.(n);
    } catch (e) { console.error(`card payment refused (${r.key}): the staff alert failed: ${withoutIds(e instanceof Error ? e.message : String(e)).slice(0, 200)}`); }
  };
}
