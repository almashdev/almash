import { dayClockTo, torontoAt } from '../../../../packages/kit/src/time/clock.ts';

// Times and money, shown the same way on every page. Toronto time; money from integer cents with its currency.
// Times use the kit clock (Intl's numbers, our words: "Nov 8, 3:05 p.m."), so the server and every browser write the
// same text and a page never fails to hydrate on a time (ported from CarmaCars Release 46).
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dateOnly = (d: Date) => { const p = torontoAt(d); return p ? `${MON[p.month - 1]} ${p.day}, ${p.year}` : ''; };

export function when(iso: string | null | undefined, withTime = true): string {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  return Number.isNaN(d.getTime()) ? '' : withTime && iso.length > 10 ? dayClockTo(d) : dateOnly(d);
}

/** Waits in one humane format: "40 s", "12 min", "3 h", "6 days". */
export function ago(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return '';
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 90) return `${s} s`;
  if (s < 5400) return `${Math.round(s / 60)} min`;
  if (s < 172_800) return `${Math.round(s / 3600)} h`;
  return `${Math.round(s / 86400)} days`;
}

export function cents(v: unknown, currency = 'CAD'): string {
  if (v === null || v === undefined || v === '') return '';
  const n = Number(v);
  if (!Number.isFinite(n)) return '';
  return new Intl.NumberFormat('en-CA', { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).format(n / 100) + (currency === 'CAD' ? '' : ` ${currency}`);
}
