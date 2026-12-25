// The leads dashboard (REQ-112, reference platform REQ-1249 and 1254): ranges, labels and shares, shared by the page and the tests.
// The figures come from one read, app.lead_dashboard (sql/lead-dashboard.sql.tmpl).
export type Range = 'today' | '7' | '30' | '90' | 'all';
export const RANGES: ReadonlyArray<[Range, string]> = [['today', 'Today'], ['7', '7 days'], ['30', '30 days'], ['90', '90 days'], ['all', 'All time']];
/** The range from the query string; anything else is 30 days (the database does the same). */
export const rangeOf = (v: unknown): Range => (RANGES.some(([r]) => r === v) ? (v as Range) : '30');

export interface Figures { seen: number; captured: number; followed: number; requested: number; booked: number; revenue_cents: number; discount_cents: number }
export interface GameRow { game?: string; prize?: string; plays: number; claims: number; booked: number }
export interface LeadDashboardData {
  range: Range; unit: 'hour' | 'day' | 'month'; sources: Array<Figures & { label: string }>; totals: Figures;
  series: Array<{ at: string; seen: number; captured: number; requested: number; booked: number }>;
  games: { plays: number; claims: number; by_game: GameRow[]; by_prize: GameRow[] };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** A bar's label from its start ("2026-12-03T14:00"): "2 pm" by the hour, "Dec 3" by the day, "Dec 2026" by the month. */
export function bucketLabel(at: string, unit: LeadDashboardData['unit']): string {
  const [date = '', time = '00:00'] = at.split('T'), [y = '', m = '1', d = '1'] = date.split('-'), mon = MONTHS[Number(m) - 1] ?? m;
  if (unit === 'month') return `${mon} ${y}`;
  if (unit === 'day') return `${mon} ${Number(d)}`;
  const h = Number(time.slice(0, 2));
  return `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'am' : 'pm'}`;
}
/** A share as "12%"; "0%" when there is nothing to divide by. */
export const share = (n: number, of: number): string => `${of > 0 ? Math.round((n * 100) / of) : 0}%`;
/** The top of the chart: the next round number at or over the largest value, never under 4, so the grid lines are whole. */
export function niceMax(n: number): number {
  if (n <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(n));
  return [1, 2, 4, 5, 8, 10].map((k) => k * p).find((v) => v >= n && v % 4 === 0) ?? 20 * p;
}
/** A game's name from its key when the brand names none: "memory_match" is "Memory match". */
export const gameName = (key: string | null | undefined): string => { const w = (key ?? '').replace(/[_-]+/g, ' ').trim(); return w ? w.charAt(0).toUpperCase() + w.slice(1) : 'Game'; };
