// "Still to pay" (REQ-112): what a customer still owes, one row for each open amount, on the first page of their account, on
// the item itself and in the phone app. The business's database decides what is open and how much; its own words go in the
// row. Drawn on a website by payments/OwedList.tsx and in a phone app that gets view documents by owedBlocks.
import type { Block } from '../native-app/view.ts';

export interface OwedRow {
  key: string;
  title: string;
  note?: string;
  cents: number;
  currency?: string;
  /** a day, YYYY-MM-DD */
  dueOn?: string | null;
  overdue?: boolean;
  /** the page or link that pays it; without it the business gives renderPay a form with its server action */
  href?: string | null;
  /** shown in place of the button: cards are off, or a payment is already on its way */
  how?: string | null;
}

/** The total over the list: only for two rows or more, and only in one currency. */
export function owedTotal(rows: readonly OwedRow[]): { cents: number; currency?: string } | null {
  if (rows.length < 2 || new Set(rows.map((r) => (r.currency ?? '').toLowerCase())).size > 1) return null;
  return { cents: rows.reduce((n, r) => n + r.cents, 0), ...(rows[0]!.currency ? { currency: rows[0]!.currency } : {}) };
}
/** "Due Jan 5" or "Overdue since Jan 5"; empty without a day. `day` is the business's own way to write a day. */
export const owedDue = (r: OwedRow, day: (iso: string) => string): string => (r.dueOn ? `${r.overdue ? 'Overdue since' : 'Due'} ${day(r.dueOn)}` : r.overdue ? 'Overdue' : '');

export interface OwedWords { money: (cents: number, currency?: string) => string; day: (iso: string) => string }
/** The same list as blocks of a view document. `to` gives where the Pay button of a row goes (an app route or https). */
export function owedBlocks(rows: readonly OwedRow[], o: OwedWords & { to: (row: OwedRow) => string }): Block[] {
  if (!rows.length) return [];
  const total = owedTotal(rows);
  return [{ t: 'panel', tone: 'warn', title: total ? `Still to pay: ${o.money(total.cents, total.currency)}` : 'Still to pay', blocks: rows.flatMap((r): Block[] => {
    const small = [r.note, owedDue(r, o.day), r.how].filter(Boolean).join('\n');
    return [{ t: 'p', text: `${r.title}: ${o.money(r.cents, r.currency)}` }, ...(small ? [{ t: 'quiet', text: small } as Block] : []),
      ...(r.how ? [] : [{ t: 'button', label: `Pay ${o.money(r.cents, r.currency)}`, kind: 'primary', to: o.to(r) } as Block])];
  }) }];
}
