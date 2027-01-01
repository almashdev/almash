// Countries a role may list as applicant locations (ISO 3166-1 alpha-2), with the main business time zone. A role page
// for a country exists only when the hub's role lists that country; this table only names it and its clock.
/** `the` is the name inside a sentence: "in the Philippines". */
export interface Country { code: string; name: string; the: string; slug: string; zone: string }
const C = (code: string, name: string, zone: string): Country => ({ code, name, the: /^United |^Philippines$/.test(name) ? `the ${name}` : name, slug: name.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, ''), zone });
export const COUNTRIES: readonly Country[] = [
  C('CA', 'Canada', 'America/Toronto'), C('US', 'United States', 'America/New_York'), C('MX', 'Mexico', 'America/Mexico_City'), C('CO', 'Colombia', 'America/Bogota'),
  C('BR', 'Brazil', 'America/Sao_Paulo'), C('AR', 'Argentina', 'America/Argentina/Buenos_Aires'), C('PE', 'Peru', 'America/Lima'), C('JM', 'Jamaica', 'America/Jamaica'),
  C('GB', 'United Kingdom', 'Europe/London'), C('IE', 'Ireland', 'Europe/Dublin'), C('PT', 'Portugal', 'Europe/Lisbon'), C('ES', 'Spain', 'Europe/Madrid'),
  C('PL', 'Poland', 'Europe/Warsaw'), C('RO', 'Romania', 'Europe/Bucharest'), C('RS', 'Serbia', 'Europe/Belgrade'), C('UA', 'Ukraine', 'Europe/Kyiv'), C('TR', 'Turkey', 'Europe/Istanbul'),
  C('EG', 'Egypt', 'Africa/Cairo'), C('MA', 'Morocco', 'Africa/Casablanca'), C('NG', 'Nigeria', 'Africa/Lagos'), C('GH', 'Ghana', 'Africa/Accra'), C('KE', 'Kenya', 'Africa/Nairobi'),
  C('ZA', 'South Africa', 'Africa/Johannesburg'), C('IQ', 'Iraq', 'Asia/Baghdad'), C('JO', 'Jordan', 'Asia/Amman'), C('LB', 'Lebanon', 'Asia/Beirut'), C('AE', 'United Arab Emirates', 'Asia/Dubai'),
  C('PK', 'Pakistan', 'Asia/Karachi'), C('IN', 'India', 'Asia/Kolkata'), C('BD', 'Bangladesh', 'Asia/Dhaka'), C('LK', 'Sri Lanka', 'Asia/Colombo'), C('NP', 'Nepal', 'Asia/Kathmandu'),
  C('PH', 'Philippines', 'Asia/Manila'), C('ID', 'Indonesia', 'Asia/Jakarta'), C('VN', 'Vietnam', 'Asia/Ho_Chi_Minh'), C('MY', 'Malaysia', 'Asia/Kuala_Lumpur'), C('TH', 'Thailand', 'Asia/Bangkok')
];
const BY_CODE = new Map(COUNTRIES.map((c) => [c.code, c]));
const BY_SLUG = new Map(COUNTRIES.map((c) => [c.slug, c]));
export const countryByCode = (code: string) => BY_CODE.get(code.toUpperCase()) ?? null;
export const countryBySlug = (slug: string) => BY_SLUG.get(slug) ?? null;

/** Minutes a zone is ahead of UTC at a moment (negative: behind). */
export function offsetMinutes(zone: string, at: Date): number {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(at).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute));
  return Math.round((asUtc - at.getTime()) / 60_000);
}
const hhmm = (mins: number) => { const m = ((mins % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

export interface Clock { diffHours: number; diffText: string; torontoDay: string; localDay: string; localStart: string; localEnd: string; overlapHours: number }
/** How the Toronto business day (09:00 to 18:00) falls on a country's own clock, and how much of it overlaps the local 08:00 to 20:00 day. */
export function clockFor(c: Country, at: Date): Clock {
  const diff = offsetMinutes(c.zone, at) - offsetMinutes('America/Toronto', at);
  const start = 9 * 60 + diff, end = 18 * 60 + diff;
  let overlap = 0;
  for (let m = start; m < end; m += 30) { const local = ((m % 1440) + 1440) % 1440; if (local >= 8 * 60 && local < 20 * 60) overlap += 0.5; }
  const h = diff / 60;
  return { diffHours: h, diffText: h === 0 ? 'the same time as Toronto' : `${Math.abs(h)} ${Math.abs(h) === 1 ? 'hour' : 'hours'} ${h > 0 ? 'ahead of' : 'behind'} Toronto`,
    torontoDay: '09:00 to 18:00', localDay: `${hhmm(start)} to ${hhmm(end)}`, localStart: hhmm(start), localEnd: hhmm(end), overlapHours: overlap };
}
