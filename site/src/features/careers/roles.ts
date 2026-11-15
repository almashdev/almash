import { clockFor, countryByCode, type Country } from './countries.ts';

// A role as the hub publishes it (hub /api/careers/roles). The hub owns every field; pay is whatever the owner typed
// there, shown only when it is set. Nothing here invents a fact: a missing field drops its line.
export interface Role {
  slug: string; business: string; business_name: string; title: string; summary: string;
  duties: string[]; requirements: string[]; work_mode: 'remote' | 'in_person' | 'hybrid' | 'remote_or_in_person'; employment: string | null;
  hours: string | null; schedule: string | null; pay: string | null; applicant_countries: string[]; brands: string[]; process: string[];
  posted_at: string; updated_at: string; sort?: number; first_seen_at?: string; content_at?: string;
}
/** A role a separate company publishes on its own (PiggyBank): listed here, applied for at its apply_url. */
export interface OutsideRole { id: string; title: string; business: string; type: string | null; location: string | null; summary: string; apply_url: string }
export const WORK_MODE: Record<Role['work_mode'], string> = { remote: 'Remote', in_person: 'In person', hybrid: 'Hybrid', remote_or_in_person: 'Remote or in person' };
export const isRemote = (r: Role) => r.work_mode === 'remote' || r.work_mode === 'remote_or_in_person';
export const roleCountries = (r: Role): Country[] => r.applicant_countries.map(countryByCode).filter((c): c is Country => !!c);

export interface Fact { label: string; value: string }
/** The facts specific to this role (and, on a country page, to this country). The quality gate counts them. */
export function roleFacts(r: Role, country?: Country, at = new Date()): Fact[] {
  const out: Fact[] = [];
  const add = (label: string, value: string | null | undefined) => { if (value && value.trim()) out.push({ label, value: value.trim() }); };
  add('Pay', r.pay);
  add('Hours', r.hours);
  add('Schedule', r.schedule);
  add('Work mode', WORK_MODE[r.work_mode]);
  add('Type', r.employment);
  add('Works for', r.brands.join(', '));
  add('Open to applicants in', roleCountries(r).map((c) => c.name).join(', '));
  add('Hiring steps', r.process.join(', then '));
  if (country) {
    const k = clockFor(country, at);
    add(`Clock in ${country.name}`, k.diffText);
    add(`Toronto day on the ${country.name} clock`, k.localDay);
    add('Shared daytime hours', k.overlapHours > 0 ? `${k.overlapHours} of 9` : 'none: this is an evening or night schedule locally');
  }
  return out;
}

/** The page's own words, as plain text: what the gate measures for length and for likeness to sibling pages. */
export function roleText(r: Role, country?: Country, at = new Date()): string {
  const facts = roleFacts(r, country, at).map((f) => `${f.label}: ${f.value}.`).join(' ');
  if (!country) return [r.title, r.summary, r.duties.join('. '), r.requirements.join('. '), facts].join(' ');
  const k = clockFor(country, at);
  return [`${r.title} from ${country.name}.`, countryParagraphs(r, country, at).join(' '), facts, `When it is 09:00 in Toronto it is ${k.localStart} in ${country.name}.`].join(' ');
}

/** The country page's own paragraphs: only what differs for that country, built from the role and the clock. */
export function countryParagraphs(r: Role, c: Country, at = new Date()): string[] {
  const k = clockFor(c, at);
  const out = [
    `${r.title} is open to people living in ${c.name}. ${r.business_name} hires for it centrally, so the application, the video interview and the short conversation all happen online, wherever in ${c.name} you live.`,
    `${c.name} runs ${k.diffText}. The team's core day in Toronto is ${k.torontoDay}, which is ${k.localDay} on the ${c.name} clock.`
  ];
  if (k.overlapHours >= 6) out.push(`That puts ${k.overlapHours} of the 9 core hours inside the ${c.name} daytime, so this is a daytime job there.`);
  else if (k.overlapHours > 0) out.push(`Only ${k.overlapHours} of the 9 core hours fall inside the ${c.name} daytime, so expect a late or early shift. Check that the hours suit you before you apply.`);
  else out.push(`None of the core hours fall inside the ${c.name} daytime. This is night work locally, so apply only if a night schedule suits you.`);
  if (r.hours) out.push(`Hours for the role: ${r.hours}.`);
  if (r.schedule) out.push(`Schedule: ${r.schedule}.`);
  return out;
}

// ---------------------------------------------------------------- the quality gate (SEO_PAGES.md section 3)
const words = (t: string) => t.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
export function shingles(text: string, n = 5): Set<string> {
  const w = words(text); const s = new Set<string>();
  for (let i = 0; i + n <= w.length; i++) s.add(w.slice(i, i + n).join(' '));
  return s;
}
/** Jaccard likeness of two texts over five-word shingles (0 to 1). */
export function likeness(a: string, b: string): number {
  const A = shingles(a), B = shingles(b);
  if (!A.size || !B.size) return 0;
  let both = 0; for (const x of A) if (B.has(x)) both++;
  return both / (A.size + B.size - both);
}

export interface Gate { pass: boolean; facts: number; words: number; maxLikeness: number; links: number; reasons: string[] }
export interface GateRules { on: boolean; minFacts: number; minWords: number; maxLikeness: number; minLinks: number }
export const DEFAULT_RULES: GateRules = { on: true, minFacts: 6, minWords: 250, maxLikeness: 0.5, minLinks: 3 };

/** Whether a role page (or a role and country page) may be indexed. A page that fails still answers for people, with noindex. */
export function gate(r: Role, all: readonly Role[], country: Country | undefined, rules: GateRules = DEFAULT_RULES, at = new Date()): Gate {
  const facts = roleFacts(r, country, at);
  const text = roleText(r, country, at);
  const n = words(text).length;
  const sibFacts = country
    ? roleCountries(r).filter((c) => c.code !== country.code).map((c) => roleFacts(r, c, at))
    : all.filter((x) => x.slug !== r.slug).map((x) => roleFacts(x, undefined, at));
  const sibText = country
    ? roleCountries(r).filter((c) => c.code !== country.code).map((c) => roleText(r, c, at))
    : all.filter((x) => x.slug !== r.slug).map((x) => roleText(x, undefined, at));
  const maxLike = sibText.reduce((m, s) => Math.max(m, likeness(text, s)), 0);
  // a fact every sibling page also states, word for word, does not count as this page's own
  const pageFacts = facts.filter((f) => !sibFacts.length || !sibFacts.every((list) => list.some((x) => x.label === f.label && x.value === f.value))).length;
  // links out: the careers hub, the apply page, the role (or its country pages), the companies it works for
  const links = 2 + (country ? 1 : Math.min(roleCountries(r).length, 3)) + (r.brands.length ? 1 : 0);
  const reasons: string[] = [];
  if (country && !r.applicant_countries.includes(country.code)) reasons.push('The role is not open in this country.');
  if (pageFacts < rules.minFacts) reasons.push(`Only ${pageFacts} page facts; ${rules.minFacts} are needed.`);
  if (n < rules.minWords) reasons.push(`The page has ${n} words of its own; ${rules.minWords} are needed.`);
  if (maxLike >= rules.maxLikeness) reasons.push(`The text is ${Math.round(maxLike * 100)}% like a sibling page.`);
  if (links < rules.minLinks) reasons.push('The page links to fewer than 3 related pages.');
  return { pass: !rules.on || reasons.length === 0, facts: pageFacts, words: n, maxLikeness: maxLike, links, reasons };
}

/** A title or description brought inside the search length limits: padded when short, cut at a word when long. */
export function fitText(s: string, min: number, max: number, pad: string): string {
  const t = s.length < min ? `${s} ${pad}` : s;
  return t.length <= max ? t : `${t.slice(0, max - 1).replace(/\s+\S*$/, '')}.`;
}
