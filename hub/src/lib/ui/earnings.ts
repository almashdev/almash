// The Earnings page's pure parts: the range from the address (Toronto days), the trend against the period before,
// and the sparkline path. No imports, so the unit test runs them directly.
export const RANGES: Array<[string, string]> = [['today', 'Today'], ['week', 'This week'], ['month', 'This month'], ['30', '30 days'], ['365', 'A year']];
const day = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' }).format(d);
const back = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
const isDay = (v: string | undefined): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

export function earningsRange(sp: Record<string, string | undefined>, now: Date): { key: string; from: string; to: string } {
  const today = day(now);
  if (sp.range === 'custom' && isDay(sp.from) && isDay(sp.to)) {
    const [from, to] = sp.from <= sp.to ? [sp.from, sp.to] : [sp.to, sp.from];
    return { key: 'custom', from: from < back(to, 400) ? back(to, 400) : from, to };
  }
  switch (sp.range) {
    case 'today': return { key: 'today', from: today, to: today };
    case 'week': { const dow = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7; return { key: 'week', from: back(today, dow), to: today }; }
    case '30': return { key: '30', from: back(today, 29), to: today };
    case '365': return { key: '365', from: back(today, 364), to: today };
    default: return { key: 'month', from: `${today.slice(0, 8)}01`, to: today };
  }
}
export const rangeHref = (key: string, business?: string) => `/money?range=${key}${business ? `&business=${business}` : ''}`;

/** "+12%" or "-5%" against the period before; null when there is nothing to compare with. */
export function trend(now: number, prev: number | null | undefined): { dir: 'up' | 'down' | 'flat'; text: string } | null {
  if (prev === null || prev === undefined || prev === 0) return null;
  const p = Math.round(((now - prev) / Math.abs(prev)) * 100);
  return { dir: p > 0 ? 'up' : p < 0 ? 'down' : 'flat', text: `${p > 0 ? '+' : ''}${p}% on the period before` };
}

/** An SVG path through the values, scaled to the box; null for fewer than two points. */
export function spark(values: number[], w: number, h: number): string | null {
  if (values.length < 2) return null;
  const min = Math.min(...values), max = Math.max(...values), span = max - min || 1;
  return values.map((v, i) => `${i ? 'L' : 'M'}${((i / (values.length - 1)) * w).toFixed(1)} ${(h - 2 - ((v - min) / span) * (h - 4)).toFixed(1)}`).join(' ');
}

/** How a month stands against its goal: what is done, and whether the pace so far reaches it. Null without a goal. */
export function pace(g: { net_cents: number; goal_cents: number | null; pace_cents: number }): { percent: number; text: string } | null {
  if (!g.goal_cents) return null;
  const percent = Math.max(0, Math.round((g.net_cents / g.goal_cents) * 100));
  return { percent, text: percent >= 100 ? 'reached' : g.pace_cents >= g.goal_cents ? 'on pace' : 'behind' };
}

export interface CsvRow { business_name: string; currency: string; series: Array<[string, number]> }
/** The earnings of a range as a spreadsheet: one line per day, business and currency, newest first. Amounts only, no
 *  person in it. A name that starts like a formula is kept as text. */
export function earningsSheet(rows: CsvRow[]): string {
  const cell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
  const lines = rows.flatMap((r) => r.series.map(([day, net]) => ({ day, line: `${day},${cell(r.business_name)},${r.currency.trim()},${(net / 100).toFixed(2)}` })));
  return ['Day,Business,Currency,Net', ...lines.sort((a, b) => b.day.localeCompare(a.day)).map((l) => l.line)].join('\r\n') + '\r\n';
}
