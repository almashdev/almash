import type { SupplyKind } from './kinds.ts';

// The plain facts a small business states on its own website: when people can check in, how short a stay may be, which months
// it is open, how many rooms it has, since when it runs. A number or a yes, never a sentence of theirs and never a person's name.
export interface Facts {
  checkin?: string; checkout?: string; min_nights?: number; season?: { from: number; to: number }; year_round?: true;
  since?: number; family?: true; units?: number; max_people?: number; min_hours?: number;
  /** the smallest and the largest number of bedrooms it rents; the kinds of home; opening times as [first day, last day, opens, closes], Monday is 1 */
  bedrooms?: { from: number; to: number }; homes?: Home[]; hours?: Array<[number, number, string, string]>;
}
export type Home = 'house' | 'cottage' | 'cabin' | 'chalet' | 'condo' | 'suite' | 'room' | 'villa' | 'tiny_home' | 'yurt' | 'dome';
type Group = 'stay' | 'boat' | 'chauffeur';
const group = (k: SupplyKind): Group => (k === 'jet_ski' ? 'boat' : k === 'car' ? 'chauffeur' : k);

const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, deux: 2, trois: 3, quatre: 4, cinq: 5, six_: 6, sept: 7 };
const N = '(\\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|twelve|deux|trois|quatre|cinq)';
const num = (s: string | undefined): number => (s === undefined ? NaN : /^\d+$/.test(s) ? Number(s) : WORDS[s.toLowerCase()] ?? NaN);
const within = (n: number, lo: number, hi: number): number | undefined => (Number.isInteger(n) && n >= lo && n <= hi ? n : undefined);

/** "3 pm", "3:30 p.m.", "15:00" and "15 h" as "15:00". */
export function clock(h: string, m: string | undefined, half: string | undefined): string | null {
  let n = Number(h); const min = m ?? '00', p = (half ?? '').toLowerCase().charAt(0);
  if (p === 'p' && n < 12) n += 12; if (p === 'a' && n === 12) n = 0;
  return n < 24 && Number(min) < 60 ? `${String(n).padStart(2, '0')}:${min}` : null;
}
const TIME = '(\\d{1,2})(?::|\\s?h\\s?)?(\\d{2})?\\s?(a\\.?m\\b|p\\.?m\\b)?';
const IN = new RegExp(`\\b(?:check[- ]?in|arriv(?:al|[eé]e)s?)(?: time)?(?: is| starts?| begins?|s)?[^\\d.!?$]{0,24}?${TIME}`, 'gi');
const OUT = new RegExp(`\\b(?:check[- ]?out|departures?|d[eé]parts?)(?: time)?(?: is|s)?[^\\d.!?$]{0,24}?${TIME}`, 'gi');
function time(text: string, re: RegExp, lo: number, hi: number): string | undefined {
  for (const m of text.matchAll(re)) {
    // "check in 2 nights" and "check in 15" are not times: it needs am or pm, or minutes, or the French h
    if (!m[3] && !m[2] && !/\d\s?h\b/i.test(m[0])) continue;
    const t = clock(m[1]!, m[2], m[3]);
    if (t && Number(t.slice(0, 2)) >= lo && Number(t.slice(0, 2)) <= hi) return t;
  }
  return undefined;
}
const MONTH: Array<[RegExp, number]> = [[/^jan/i, 1], [/^f[eé][bv]/i, 2], [/^mar/i, 3], [/^a[pv]r/i, 4], [/^ma[iy]/i, 5], [/^jun|^juin/i, 6], [/^jul|^juil/i, 7], [/^aug|^ao[uû]/i, 8], [/^sep/i, 9], [/^oct/i, 10], [/^nov/i, 11], [/^d[eé]c/i, 12]];
const M = '(jan(?:uary|vier)?|feb(?:ruary)?|f[eé]vrier|march|mars|apr(?:il)?|avril|may|mai|june?|juin|july?|juillet|aug(?:ust)?|ao[uû]t|sept?(?:ember|embre)?|oct(?:ober|obre)?|nov(?:ember|embre)?|d[eé]c(?:ember|embre)?)';
const PART = '(?:early |mid[- ]?|late |the (?:end|beginning|middle) of |d[eé]but |fin |mi-)?';
const SEASON = new RegExp(`\\b(?:open|season\\w*|operat\\w+|available|ouvert\\w*|saison\\w*)\\b[^.!?$]{0,30}?\\b${PART}${M}\\.?(?: \\d{1,2}(?:st|nd|rd|th)?)?,? ?(?:to|until|till|through|thru|-|au|[aà]|jusqu\\S+) ?(?:the )?${PART}(?:\\d{1,2} )?${M}\\b`, 'i');
const month = (s: string) => MONTH.find(([re]) => re.test(s))![1];

const UNITS = new RegExp(`\\b(?:our|has|have|with|offers?|offering|features?|featuring|of|nos|poss[eè]de|compte|offre) ${N} (?:[\\p{L}-]+ ){0,3}?(guest ?rooms|rooms|cottages|cabins|suites|units|chalets|chambres|villas|yurts|domes)\\b`, 'iu');
const PEOPLE = new RegExp(`\\b(?:up to|maximum of|max\\.?|sleeps?(?: up to)?|accommodates?(?: up to)?|capacity(?: of|:)?|jusqu'[aà]|capacit[eé](?: de)?) ${N}(?: (?:people|persons?|passengers?|guests?|adults|personnes|passagers))?\\b`, 'gi');

const own = (w: string) => new RegExp(`\\b(?:bed(?:room)?|our|private|entire|whole|rental|housekeeping|deluxe|lakefront|waterfront|lakeside|cozy|heated|nos|chambres) (?:${w})\\b|\\b(?:${w}) (?:rentals?|for rent|[aà] louer)\\b|\\blocations? (?:de |d['’])(?:${w})\\b`, 'i');
const HOMES: Array<[Home, RegExp]> = [['house', own('houses?|homes?|guest ?houses?|farm ?houses?|maisons?')], ['cottage', /\bcottages\b/i], ['cabin', /\bcabins\b/i], ['chalet', /\bchalets\b/i], ['condo', own('condos?|condominiums?|apartments?|appartements?')], ['suite', /\bsuites\b/i],
  ['room', /\b(guest ?rooms|motel rooms|hotel rooms|our rooms|(?:queen|king|double|single|standard|deluxe|kitchenette) rooms?|nos chambres)\b/i], ['villa', own('villas?')], ['tiny_home', /\btiny (?:homes|houses)\b|\bmini[- ]maisons\b/i], ['yurt', /\byurts?\b|\byourtes?\b/i], ['dome', /\b(?:geo)?domes\b/i]];
/** Facts from the visible words. A fact that does not look right is left out: no fact is better than a wrong one. */
export function factsIn(text: string, kind: SupplyKind, thisYear = new Date().getFullYear()): Facts {
  const g = group(kind), out: Facts = {};
  if (g === 'stay') {
    const a = time(text, IN, 12, 20), b = time(text, OUT, 8, 13); if (a) out.checkin = a; if (b) out.checkout = b;
    const n = new RegExp(`\\b${N}[- ]nights? min(?:imum)?\\b|\\bmin(?:imum)?(?: stay)?(?: of| is|:)? ${N}[- ]nights?\\b|\\bminimum (?:de )?${N} nuits?\\b`, 'i').exec(text), nights = within(num(n?.[1] ?? n?.[2] ?? n?.[3]), 2, 14);
    if (nights) out.min_nights = nights;
    const u = UNITS.exec(text), units = within(num(u?.[1]), 3, 150); if (units) out.units = units;
    const beds = [...text.matchAll(new RegExp(`\\b${N}[- ]?(?:bed ?rooms?|bdrms?)\\b|\\b${N} chambres? [aà] coucher\\b`, 'gi'))].slice(0, 200).map((m) => within(num(m[1] ?? m[2]), 1, 12)).filter((n) => n !== undefined);
    if (beds.length) out.bedrooms = { from: Math.min(...beds), to: Math.max(...beds) };
    // the largest place they name: "sleeps 8"
    const most = Math.max(0, ...[...text.matchAll(PEOPLE)].slice(0, 60).filter((m) => /sleeps|people|person|guest|adult/i.test(m[0])).map((m) => within(num(m[1]), 2, 30) ?? 0)); if (most) out.max_people = most;
    const homes = HOMES.filter(([, re]) => re.test(text)).map(([k]) => k); if (homes.length) out.homes = homes;
  } else {
    const n = new RegExp(`\\b${N}[- ]hours? min(?:imum)?\\b|\\bmin(?:imum)?(?: of| is|:)? ${N}[- ]hours?\\b|\\bminimum (?:de )?${N} heures?\\b`, 'i').exec(text), hours = within(num(n?.[1] ?? n?.[2] ?? n?.[3]), 2, 12);
    if (hours) out.min_hours = hours;
    // the largest boat or car they name
    const most = Math.max(0, ...[...text.matchAll(PEOPLE)].slice(0, 60).filter((m) => /people|person|passenger|passager|guest|adult/i.test(m[0])).map((m) => within(num(m[1]), 2, g === 'boat' ? 150 : 60) ?? 0));
    if (most) out.max_people = most;
  }
  if (/\b(open (all )?year[- ]?round|year[- ]round (operation|resort|motel|lodge|inn|rentals?)|open all year|ouvert (toute l'ann[eé]e|[aà] l'ann[eé]e))\b/i.test(text)) out.year_round = true;
  else { const s = SEASON.exec(text); if (s) { const from = month(s[1]!), to = month(s[2]!); if (from !== to) out.season = { from, to }; } }
  for (const m of text.matchAll(/(.{0,14})\b(?:since|established(?: in)?|est\.?|founded in|in business since|depuis|fond[eé]e? en) (1[89]\d\d|20[0-2]\d)\b/gi)) {
    const y = Number(m[2]); if (/copyright|©|updated|member/i.test(m[1]!) || y < 1850 || y > thisYear) continue;
    out.since = y; break;
  }
  if (/\bfamily[- ](?:owned|run|operated|business)\b|\bowned and operated by (?:the|a) [\p{L} ]{0,30}family\b|\b(?:entreprise|auberge|motel) familial/iu.test(text)) out.family = true;
  return out;
}

const DAYS = ['mo', 'tu', 'we', 'th', 'fr', 'sa', 'su'], dayNo = (v: unknown): number => DAYS.indexOf(String(v).replace(/^.*\//, '').slice(0, 2).toLowerCase()) + 1;
const at = (v: unknown): string | null => { const m = /^(\d{1,2}):(\d{2})/.exec(String(v ?? '')); return m && Number(m[1]) < 25 && Number(m[2]) < 60 ? `${m[1]!.padStart(2, '0')}:${m[2]}` : null; };
/** Opening times from openingHours or openingHoursSpecification: days that follow each other with the same times are one line. */
function openTimes(o: Record<string, unknown>): Array<[number, number, string, string]> {
  const day: Array<[string, string] | undefined> = [], put = (d: number, a: string | null, b: string | null) => { if (d > 0 && a && b && a !== b) day[d] = [a, b]; };
  const spec = o.openingHoursSpecification, lines = o.openingHours;
  for (const s of (Array.isArray(spec) ? spec : spec ? [spec] : []).slice(0, 14) as Array<Record<string, unknown> | null>) if (s && typeof s === 'object' && !s.validFrom) for (const d of Array.isArray(s.dayOfWeek) ? s.dayOfWeek : [s.dayOfWeek]) put(dayNo(d), at(s.opens), at(s.closes));
  for (const l of (Array.isArray(lines) ? lines : lines ? [lines] : []).slice(0, 14)) {
    const m = /^\s*((?:Mo|Tu|We|Th|Fr|Sa|Su)[a-z]*(?:\s?[-,]\s?(?:Mo|Tu|We|Th|Fr|Sa|Su)[a-z]*)*)\s+(\d{1,2}:\d{2})\s?-\s?(\d{1,2}:\d{2})/i.exec(String(l)); if (!m) continue;
    for (const part of m[1]!.split(',')) { const [a, b] = part.split('-').map(dayNo) as [number, number | undefined]; for (let d = a; d > 0 && d <= (b ?? a); d++) put(d, at(m[2]), at(m[3])); }
  }
  const out: Array<[number, number, string, string]> = [];
  for (let d = 1; d <= 7; d++) { const t = day[d], last = out.at(-1); if (!t) continue; if (last && last[1] === d - 1 && last[2] === t[0] && last[3] === t[1]) last[1] = d; else out.push([d, d, ...t]); }
  return out;
}
/** What the page tells machines (schema.org in JSON-LD): the same facts, and the words of its amenities. A broken block is skipped. */
export function structured(html: string, kind: SupplyKind): { facts: Facts; words: string; price: number | null; /** the `image` fields of the business's own data, as written */ images: unknown[] } {
  const facts: Facts = {}, words: string[] = [], images: unknown[] = []; let price: number | null = null, seen = 0;
  const visit = (v: unknown, depth: number): void => {
    if (depth > 8 || ++seen > 3000 || !v || typeof v !== 'object') return;
    if (Array.isArray(v)) { for (const x of v) visit(x, depth + 1); return; }
    const o = v as Record<string, unknown>, type = String(Array.isArray(o['@type']) ? o['@type'].join(' ') : o['@type'] ?? '');
    if (group(kind) === 'stay' && /Lodging|Hotel|Motel|Inn|BedAndBreakfast|Hostel|Resort|VacationRental|Campground/i.test(type)) {
      for (const [k, lo, hi] of [['checkinTime', 12, 20], ['checkoutTime', 8, 13]] as const) {
        const m = /(?:^|T)(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?/i.exec(typeof o[k] === 'string' ? o[k] : ''), t = m && clock(m[1]!, m[2], m[3]);
        if (t && Number(t.slice(0, 2)) >= lo && Number(t.slice(0, 2)) <= hi) facts[k === 'checkinTime' ? 'checkin' : 'checkout'] = t;
      }
      const rooms = within(Number(typeof o.numberOfRooms === 'object' && o.numberOfRooms ? (o.numberOfRooms as { value?: unknown }).value : o.numberOfRooms), 2, 150); if (rooms) facts.units = rooms;
      // "$129 - $249" is a room price; "$$" is not a price
      const p = typeof o.priceRange === 'string' ? /^\s*(?:from )?(?:cad|ca)?\s?\$\s?(\d{2,4})(?:\.\d\d)?\s?(?:-|to|\u2013|and up|\+)/i.exec(o.priceRange) : null;
      if (p && Number(p[1]) >= 45 && Number(p[1]) <= 2500) price = Math.min(price ?? Infinity, Number(p[1]));
    }
    if (/Business|Lodging|Hotel|Motel|Organization|Inn|BedAndBreakfast/i.test(type) && typeof o.foundingDate === 'string') { const y = Number(o.foundingDate.slice(0, 4)); if (y >= 1850 && y <= new Date().getFullYear()) facts.since = y; }
    if (o.image && images.length < 20 && /Business|Lodging|Hotel|Motel|Inn|BedAndBreakfast|Resort|VacationRental|Campground|Rental|Product/i.test(type)) images.push(o.image);
    if (!facts.hours && /Business|Lodging|Rental|Service|Store|Marina|Travel|Tour|Taxi/i.test(type)) { const h = openTimes(o); if (h.length) facts.hours = h; }
    if (Array.isArray(o.amenityFeature)) for (const f of o.amenityFeature.slice(0, 60)) { const a = f as { name?: unknown; value?: unknown } | null; if (a && typeof a.name === 'string' && a.value !== false && !/^(false|no)$/i.test(String(a.value))) words.push(a.name.slice(0, 80)); }
    for (const x of Object.values(o)) if (x && typeof x === 'object') visit(x, depth + 1);
  };
  const low = html.toLowerCase();
  for (let at = low.indexOf('application/ld+json'), n = 0; at >= 0 && n < 12; n++) {
    const open = low.indexOf('>', at), close = open < 0 ? -1 : low.indexOf('</script', open);
    if (close < 0) break;
    if (close - open < 200_000) try { visit(JSON.parse(html.slice(open + 1, close).trim()), 0); } catch { /* not valid: skipped */ }
    at = low.indexOf('application/ld+json', close);
  }
  return { facts, words: words.join('. '), price, images };
}

const SHUT = /\b(permanently closed|closed permanently|no longer in (business|operation)|(have|has) closed (its|our) doors|we (are|have) (now )?(retired|closed for good)|ferm[eé]e? d[eé]finitivement)\b/i;
const CRAFT = '(?:(?:pontoon|power|fishing|motor|ski|speed|sail|party|tour|house|row|paddle|pedal|bass|aluminum|luxury|private) ?)?(?:boats?|pontoons?|yachts?|jet[- ]?skis?|sea-?doos?|houseboats?|sailboats?|kayaks?|canoes?|paddle ?boards?|sups?|watercrafts?|catamarans?)';
const BOAT_PROOF = new RegExp(`\\b${CRAFT}(?:,? (?:and|&|or) ${CRAFT})? (?:rentals?|charters?|tours?|cruises?|for (?:rent|hire))\\b|\\b(?:rent|charter|hire) (?:a|an|our|your|one of our) (?:[\\w-]+ ){0,2}?${CRAFT}\\b|\\brentals?:? (?:of )?${CRAFT}\\b|\\bfishing (?:charters?|trips?|guides?)\\b|\\b(?:whale[- ]watching|rafting|sailing|sunset|sightseeing) (?:tours?|trips?|cruises?|charters?|excursions?)\\b|\\blocations? (?:de |d['’])(?:bateaux?|pontons?|kayaks?|canots?|motomarines?|chaloupes?|planches?)\\b|\\bcroisi[eè]res?\\b|\\bexcursions? (?:de p[eê]che|en (?:bateau|mer|kayak))`, 'gi');
const BOAT_NO = /\b(no|not|n't|never|longer|without|insurance|aucune?|pas de)\b[^.!?]{0,25}$/i;
const CAR_PROOF = /\b(limo(?:usine)?s?|chauffeur(?:ed|s)?|black car|town cars?|airport (?:transfers?|transportation|car service|limo\w*)|executive (?:cars?|transportation)|car service|party bus(?:es)?)\b/gi;
const STAY_PROOF: RegExp[] = [/\b(book (?:now|online|your|a (?:room|stay|cottage|cabin))|reserv(?:e|ations?)|r[eé]serv(?:er|ations?|ez))\b/i, /\b(check[- ]?in|per night|nightly|\d nights?|overnight|par nuit(?:[eé]e)?|nuit[eé]es?|rates|tarifs?|vacancy)\b/i,
  /\b(?:our |the |all |nos |each |every )?(?:guest ?rooms?|rooms|cottages?|cabins?|suites|chambres|chalets?|bunkies?|yurts?|domes?|beds?|bedrooms?|kitchenettes?|accommodations?|h[eé]bergements?)\b/i];
/** Its front page says that it closed for good, and nothing there can be booked. */
export const shut = (front: string): boolean => SHUT.test(front) && !/\b(book (now|online)|reserve (now|online)|check[- ]?in)\b/i.test(front);
/** Does the business's own site prove that it is open and rents this kind of thing? One loose word is not proof. */
export function confirms(text: string, kind: SupplyKind): boolean {
  if (SHUT.test(text)) return false;
  const g = group(kind);
  if (g === 'stay') return STAY_PROOF.every((re) => re.test(text));
  if (g === 'chauffeur') return new Set([...text.matchAll(CAR_PROOF)].slice(0, 80).map((m) => m[0].toLowerCase())).size >= 2 && /\b(book|reserv\w+|quote|r[eé]serv\w+|soumission)\b/i.test(text);
  for (const m of text.matchAll(BOAT_PROOF)) if (!BOAT_NO.test(text.slice(Math.max(0, m.index - 40), m.index))) return true;
  return false;
}

/** Facts that came from another site's feed: only what this file writes, inside the same limits. */
export function cleanFacts(v: unknown): Facts {
  const o = (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string, unknown>, out: Facts = {};
  for (const k of ['checkin', 'checkout'] as const) if (typeof o[k] === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(o[k])) out[k] = o[k];
  for (const [k, lo, hi] of [['min_nights', 1, 60], ['since', 1700, 2100], ['units', 1, 500], ['max_people', 1, 500], ['min_hours', 1, 24]] as const) { const n = o[k]; if (typeof n === 'number' && Number.isInteger(n) && n >= lo && n <= hi) out[k] = n; }
  const s = o.season as { from?: unknown; to?: unknown } | undefined, m = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 1 && x <= 12;
  if (s && m(s.from) && m(s.to)) out.season = { from: s.from, to: s.to };
  const b = o.bedrooms as { from?: unknown; to?: unknown } | undefined, few = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 1 && x <= 12;
  if (b && few(b.from) && few(b.to) && b.from <= b.to) out.bedrooms = { from: b.from, to: b.to };
  if (Array.isArray(o.homes)) { const h = HOMES.map(([k]) => k).filter((k) => (o.homes as unknown[]).includes(k)); if (h.length) out.homes = h; }
  if (Array.isArray(o.hours)) { const h = o.hours.filter((x): x is [number, number, string, string] => Array.isArray(x) && x.length === 4 && [x[0], x[1]].every((d) => Number.isInteger(d) && d >= 1 && d <= 7) && [x[2], x[3]].every((t) => typeof t === 'string' && /^\d\d:\d\d$/.test(t))).slice(0, 7); if (h.length) out.hours = h; }
  if (o.year_round === true) out.year_round = true; if (o.family === true) out.family = true;
  return out;
}
