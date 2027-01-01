/** The calendar behind a date field in the app. Dates are plain "YYYY-MM-DD" words, so no time zone can move a day. */
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const two = (n: number) => String(n).padStart(2, '0');
export const iso = (y: number, m: number, d: number) => `${y}-${two(m)}-${two(d)}`;
/** Year, month (1 to 12) and day of a real date; null for anything else, also for 2026-02-30. */
export function readDay(v: string): [number, number, number] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v.trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return mo >= 1 && mo <= 12 && d >= 1 && d <= daysIn(y, mo) ? [y, mo, d] : null;
}
export const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
/** "January 9, 2027"; words that are no date stay as they are. */
export const dayWords = (v: string) => { const d = readDay(v); return d ? `${MONTHS[d[1] - 1]} ${d[2]}, ${d[0]}` : v; };
/** The month `by` months further, across the turn of a year. */
export const moveMonth = (y: number, m: number, by: number): [number, number] => { const n = y * 12 + m - 1 + by; return [Math.floor(n / 12), (n % 12) + 1]; };
/** The weeks of a month, Sunday first; null is an empty place before the 1st or after the last day. */
export function weeksOf(y: number, m: number): (number | null)[][] {
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(), last = daysIn(y, m);
  const cells = Array.from({ length: Math.ceil((first + last) / 7) * 7 }, (_, i) => (i < first || i - first >= last ? null : i - first + 1));
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}
