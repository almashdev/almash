import type { WorldPlace } from '../world-places/index.ts';

// The title of a page about a place (REQ-134): every page of a grid is offered to search, so each one needs a title of its own,
// 20 to 60 characters, that says which place it means. The place set has towns listed twice and many places of one name.

const CODE: Record<string, string> = { Alberta: 'AB', 'British Columbia': 'BC', Manitoba: 'MB', 'New Brunswick': 'NB', 'Newfoundland and Labrador': 'NL', 'Northwest Territories': 'NT', 'Nova Scotia': 'NS', Nunavut: 'NU', Ontario: 'ON', 'Prince Edward Island': 'PE', Quebec: 'QC', Québec: 'QC', Saskatchewan: 'SK', Yukon: 'YT' };
type At = { lat: number | null; lng: number | null };
const local = (r: WorldPlace) => r.feature === 'city' || r.feature === 'neighbourhood';
const placed = (r: At) => r.lat !== null && r.lng !== null;
/** Near enough for telling places apart; not for a distance a person reads. */
const km = (a: At, b: At): number => Math.hypot(a.lat! - b.lat!, (a.lng! - b.lng!) * Math.cos((b.lat! * Math.PI) / 180)) * 111;
const group = <T,>(rows: readonly T[], key: (r: T) => string): Map<string, T[]> => { const m = new Map<string, T[]>(); for (const r of rows) { const k = key(r), l = m.get(k); if (l) l.push(r); else m.set(k, [r]); } return m; };

/** The places with each town once. `twins`: the slug of a second entry (same name, same region, within 10 km) and the larger
 *  entry it moves to: the brand answers it with a permanent redirect. */
export function onePerTown(rows: readonly WorldPlace[]): { places: WorldPlace[]; twins: Map<string, string> } {
  const twins = new Map<string, string>(), seen = new Map<string, WorldPlace[]>();
  const big = rows.filter((r) => local(r) && placed(r)).sort((a, b) => Number(b.feature === 'city') - Number(a.feature === 'city') || (b.population ?? 0) - (a.population ?? 0) || (a.slug < b.slug ? -1 : 1));
  for (const r of big) {
    const k = `${r.country}:${r.admin1}:${r.name}`, same = seen.get(k) ?? seen.set(k, []).get(k)!, one = same.find((q) => km(q, r) < 10);
    if (one) twins.set(r.slug, one.slug); else same.push(r);
  }
  return { places: rows.filter((r) => !twins.has(r.slug)), twins };
}

/** What a page may call each place, the fullest first: "Windsor, Nova Scotia", "Windsor, NS". The plain name is there only where no
 *  other place has it; two places of one name in one region are told apart by a larger city close by. */
export function placeNames(places: readonly WorldPlace[]): Map<string, string[]> {
  const country = new Map(places.filter((p) => p.feature === 'country').map((p) => [p.country, p.name]));
  const region = new Map(places.filter((p) => p.feature === 'region').map((p) => [`${p.country}:${p.admin1}`, p.name]));
  const byName = group(places, (p) => p.name), out = new Map<string, string[]>();
  for (const p of places) {
    const shared = byName.get(p.name)!.length > 1, land = country.get(p.country) ?? p.country, reg = region.get(`${p.country}:${p.admin1}`) ?? land;
    if (p.feature === 'country') out.set(p.slug, [p.name]);
    else if (p.feature === 'region') out.set(p.slug, [`${p.name}, ${land}`, ...(shared ? [] : [p.name])]);
    else out.set(p.slug, [`${p.name}, ${reg}`, ...(CODE[reg] ? [`${p.name}, ${CODE[reg]}`] : []), ...(shared ? [] : [p.name])]);
  }
  const cities = places.filter((p) => p.feature === 'city' && placed(p));
  for (const same of group(places.filter(local), (p) => `${p.country}:${p.admin1}:${p.name}`).values()) {
    if (same.length < 2) continue;
    const said = new Set<string>();
    for (const p of same) {
      if (!placed(p)) continue;
      const by = (min: number) => { let best: WorldPlace | null = null, d = Infinity; for (const q of cities) if (q.name !== p.name && (q.population ?? 0) > min && !said.has(q.name)) { const x = km(q, p); if (x < d) { d = x; best = q; } } return best && { q: best, d }; };
      const large = by(Math.max(p.population ?? 0, 5000)), near = large && large.d <= 80 ? large : by(0);
      if (near) { said.add(near.q.name); out.set(p.slug, [`${p.name} near ${near.q.name}`]); }
    }
  }
  return out;
}

const fits = (t: string): boolean => t.length >= 20 && t.length <= 60;
const cut = (t: string): string => (t.length <= 60 ? t : t.slice(0, 60).replace(/[\s,:-]+\S*$/, ''));
/** A title of 20 to 60 characters. `cores`: what the page is about, said shorter and shorter; every one says all its choices.
 *  `names`: the names of the place from `placeNames`, or null for a page with no place. `after` fills a title that is too short. */
export function placeTitle(cores: readonly string[], names: readonly string[] | null, after: string): string {
  const last = cores[cores.length - 1]!;
  if (!names) return cores.find(fits) ?? cut(cores[0]!.length < 20 ? `${cores[0]!}${after}` : last);
  for (const c of cores) for (const n of names) if (fits(`${c} in ${n}`)) return `${c} in ${n}`;
  let name = names[names.length - 1]!;
  if (`${last} in ${name}`.length < 20) return cut(`${last} in ${name}${after}`);
  // the last way: the first words of the name ("Niagara" of Niagara-on-the-Lake)
  const long = () => `${last} in ${name}`.length > 60;
  for (const part of [/^(Municipality|District|Township|City|Province|State) of (the )?/, /[/(].*/, / near .*/]) if (long()) name = name.replace(part, '').trim();
  while (long() && /[ -]/.test(name)) name = name.replace(/[ -][^ -]*$/, '').replace(/([ -](on|the|of|and|in|sur|de|du|la|le|des))+$/i, '').replace(/,$/, '');
  return cut(`${last} in ${name}`);
}
