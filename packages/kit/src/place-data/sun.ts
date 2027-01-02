// Sunrise and sunset by month, computed with the NOAA solar-position method. No dataset: a rule on latitude and longitude.
const rad = Math.PI / 180;
/** Minutes after local midnight (UTC offset in hours) for sunrise and sunset on a date; null for polar day or night. */
export function sunTimes(lat: number, lng: number, date: Date, tzHours: number): { rise: number; set: number } | null {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0); const n = Math.floor((date.getTime() - start) / 864e5);
  const g = (2 * Math.PI / 365) * (n - 1);
  const eqt = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const cosH = Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(decl)) - Math.tan(lat * rad) * Math.tan(decl);
  if (cosH > 1 || cosH < -1) return null;
  const ha = Math.acos(cosH) / rad;
  return { rise: 720 - 4 * (lng + ha) - eqt + tzHours * 60, set: 720 - 4 * (lng - ha) - eqt + tzHours * 60 };
}
export const hhmm = (m: number): string => { const x = Math.round(m); return `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`; };
/** Ontario's UTC offset on a date: -5, or -4 in daylight time (second Sunday in March to first Sunday in November). */
export function ontarioOffset(d: Date): number {
  const y = d.getUTCFullYear(); const nth = (month: number, dow: number, k: number) => { const first = new Date(Date.UTC(y, month, 1)).getUTCDay(); return 1 + ((dow - first + 7) % 7) + 7 * (k - 1); };
  const on = Date.UTC(y, 2, nth(2, 0, 2), 7); const off = Date.UTC(y, 10, nth(10, 0, 1), 6);
  return d.getTime() >= on && d.getTime() < off ? -4 : -5;
}
/** Does this place keep Toronto's clock all year? Most of Ontario and Quebec. Where it does not, or where we are not sure, a page shows only the length of the day. */
export const onTorontoTime = (slug: string, lng: number): boolean => (slug.startsWith('canada-ontario') && lng > -90) || (slug.startsWith('canada-quebec') && lng < -63);
