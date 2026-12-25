import type { Facts } from './site-facts.ts';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const hour = (t: string): string => { const h = Number(t.slice(0, 2)), m = t.slice(3, 5); return `${h % 12 || 12}${m === '00' ? '' : `:${m}`} ${h < 12 ? 'am' : 'pm'}`; };
/** The facts a business states on its own website, as short label and value pairs for its page, on every site that shows it. */
export function factLines(f: Facts | null | undefined): Array<[string, string]> {
  if (!f) return [];
  const out: Array<[string, string]> = [];
  if (f.checkin) out.push(['Check-in', `From ${hour(f.checkin)}`]);
  if (f.checkout) out.push(['Check-out', `By ${hour(f.checkout)}`]);
  if (f.min_nights) out.push(['Shortest stay', `${f.min_nights} ${f.min_nights === 1 ? 'night' : 'nights'}`]);
  if (f.min_hours) out.push(['Shortest booking', `${f.min_hours} ${f.min_hours === 1 ? 'hour' : 'hours'}`]);
  if (f.max_people) out.push(['Largest group', `${f.max_people} people`]);
  if (f.units) out.push(['Size', `${f.units} rooms or units`]);
  if (f.year_round) out.push(['Open', 'All year']);
  else if (f.season && MONTHS[f.season.from - 1] && MONTHS[f.season.to - 1]) out.push(['Open', `${MONTHS[f.season.from - 1]} to ${MONTHS[f.season.to - 1]}`]);
  if (f.since) out.push(['In business since', String(f.since)]);
  if (f.family) out.push(['Run by', 'A family']);
  return out;
}
