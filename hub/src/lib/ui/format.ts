// Times and money, shown the same way on every page. Toronto time; money from integer cents with its currency.
const TZ = 'America/Toronto';
const dtf = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const df = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: 'short', day: 'numeric' });

export function when(iso: string | null | undefined, withTime = true): string {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  return Number.isNaN(d.getTime()) ? '' : (withTime && iso.length > 10 ? dtf : df).format(d);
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
