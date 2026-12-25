// Small stays and boat companies from Quebec's public tourism registry (SIT Québec on Données Québec, CC BY 4.0, new every week).
// A stay is in it only while its provincial registration is valid, so a closed one is already gone. The licence asks for a credit
// line where the facts are shown. Never kept: the street, the exact place, the email, and the phone of a private home.
import { smallStayName, ownSite, type SupplyKind } from './kinds.ts';
import type { Facts, Home } from './site-facts.ts';

export interface RegistryRow {
  id: string; name: string; kind: SupplyKind; style: string; region: 'QC'; town: string; lat: number; lng: number; website: string | null; phone: string | null;
  /** listed: the registry proves it. ask: only its own website can prove that it rents boats. */
  listed: boolean; ask: boolean; facts: Facts; offers: string[];
}
const D = 'https://www.donneesquebec.ca/recherche/dataset/';
export type RegistryFile = 'homes' | 'inns' | 'hotels' | 'hostels' | 'outfitters' | 'outdoors';
export const QC_FILES: Record<RegistryFile, string> = {
  homes: `${D}0cc89402-040a-47ff-a2f3-aaa29ef32f1d/resource/4b63c437-b434-43b2-a181-36c49e67856a/download/sit-quebec-chalets-appartements-residences-de-tourisme.csv`,
  inns: `${D}4abae523-83b7-4591-868c-aee836d8e9bc/resource/e3a84482-a18c-48da-8302-4aa393b8a6cf/download/sit-quebec-gites-touristiques.csv`,
  hotels: `${D}2125099f-486b-422d-bc23-f46864d9b41c/resource/8ea2fd71-b4e7-4cef-95fc-c36d4a0c44d3/download/sit-quebec-hotels.csv`,
  hostels: `${D}e9e2429f-7f23-41f2-bd0e-e41a6e349aa5/resource/16e84b47-4fa3-4079-bf00-8609939974e9/download/sit-quebec-hebergements-collectifs.csv`,
  outfitters: `${D}f43fbfd7-2b40-4f40-99da-2e0ac1339012/resource/d2f8c9e6-cdb7-4faa-976f-2cac089ee692/download/sit-quebec-pourvoiries.csv`,
  outdoors: `${D}3adf4522-2eae-4600-80d3-7df6e7c62ef1/resource/fe020f80-c2b8-487a-ab92-13b0080b7ca4/download/sit-quebec-nature-sports-et-plein-air.csv`
};

/** The lines of a `;` file by column name. Quoted cells may hold `;`, a line end and "" for a quote. */
export function csvRows(text: string): Array<Record<string, string>> {
  const lines: string[][] = []; let line: string[] = [], cell = '', quoted = false;
  const t = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (quoted) { if (c !== '"') cell += c; else if (t[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === ';') { line.push(cell.trim()); cell = ''; }
    else if (c === '\n') { line.push(cell.trim()); lines.push(line); line = []; cell = ''; }
    else cell += c;
  }
  if (quoted) throw new Error('the registry file ends inside a cell: it came in short');
  if (cell || line.length) { line.push(cell.trim()); lines.push(line); }
  const [head = [], ...rest] = lines;
  const whole = rest.filter((l) => l.length === head.length);
  if (rest.length - whole.length > rest.length / 100) throw new Error('the registry file has broken lines');
  return whole.map((l) => Object.fromEntries(head.map((h, i) => [h, l[i]!])));
}

/** The columns each file must have: a file that changed its columns is refused, never half read. */
const NEED = ['IdentifiantUnique', 'NomEtablissement', 'Municipalite', 'Latitude', 'Longitude', 'TelephonePrincipal', 'SiteInternet'];
const NEED_STAY = [...NEED, 'NumeroEnregistrementHebergement', 'UnitesNombre', 'Sous-unitesChambresNombre', 'CapaciteMaximaleHebergementNombrePersonnes', 'PeriodeOuvertureTypeExploitation', 'ServicesAnimauxCompagnie'];
const NEED_BOAT = [...NEED, 'TypeEtablissement', 'ActivitesRecreativesCulturelles', 'ActivitesSportivesNautiques'];
const MOST_UNITS = 50;            // small stays only (the owner's rule for Boook)
const ONE_SITE = 25;              // more registrations than this on one website: it is a booking site, not the business's own
const PORTAL = /(^|\.)(wechalets?|monsieurchalets?|chaletsalouer|maisonsetchaletsalouer|chaletsauquebec|gitescanada|gitesetaubergesdupassant|terroiretsaveurs|bonjourquebec|quebecoriginal|quebecvacances|rsvpchalets|tourisme[a-z-]*|pourvoiries|authentikcanada|campingquebec)\.(com|ca|net|org)$/i;
const BOATS = /\b(canots?|kayaks?|rabaska|planche [aà] pagaie|p[eé]dalo|chaloupe|voile|rafting|motomarine|ponton)\b/i;
const CRUISE = /croisi[eè]re|excursion en bateau/i;
const PUBLIC_PLACE = /^(parc |r[eé]serve |plage|piste|caverne|centre [eé]questre)/i;

const int = (s: string | undefined, lo: number, hi: number): number | undefined => { const n = Number(s || NaN); return Number.isInteger(n) && n >= lo && n <= hi ? n : undefined; };
const month = (s: string | undefined): number | undefined => int(/^\d{2}\/(\d{2})\/\d{4}$/.exec(s ?? '')?.[1], 1, 12);
const tidy = (s: string) => s.replace(/[\u0000-\u001f\u007f<>*\u2122\u00ae]/g, ' ').replace(/[\u2013\u2014]/g, '-').replace(/\s+/g, ' ').trim();
const SMALL = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'et', 'au', 'aux', 'en', 'sur', 'sous', 'dans', 'chez', 'à', 'a', 'un', 'une', 'the', 'of', 'by', 'and']);
/** "CHALET LA MONTAGNE" is written "Chalet la Montagne"; a name with small letters, or a short one such as "KOA", stays as it is. */
function nameOf(s: string): string {
  const t = tidy(s);
  if (t.length < 6 || /\p{Ll}/u.test(t)) return t;
  return t.toLowerCase().split(' ').map((w, i) => (i > 0 && SMALL.has(w) ? w : w.replace(/(^|[-('"\u2019./&])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase()).replace(/^([LD])(['\u2019])/, (_, a: string, b: string) => (i > 0 ? a.toLowerCase() : a) + b))).join(' ');
}
const HOME_OF: Array<[Home, RegExp]> = [['chalet', /\bchalets?\b/i], ['condo', /\b(condos?|appartements?|apartments?|lofts?)\b/i], ['house', /\b(maisons?|house)\b/i], ['yurt', /\byourtes?\b/i], ['dome', /\bd[oô]mes?\b/i], ['villa', /\bvillas?\b/i], ['tiny_home', /\bmini[- ]?maisons?\b/i]];
const STYLE: Record<Exclude<RegistryFile, 'outdoors'>, string> = { homes: 'vacation_rental', inns: 'bed_and_breakfast', hotels: 'hotel', hostels: 'hostel', outfitters: 'lodge' };
const hotelStyle = (name: string) => (/\bmotels?\b/i.test(name) && !/h[oô]tel/i.test(name) ? 'motel' : /\b(auberges?|inn)\b/i.test(name) ? 'inn' : 'hotel');
const siteHost = (u: string) => new URL(u).hostname.toLowerCase().replace(/^www\./, '');

/** One row for each establishment that belongs on the site, from the text of each file. */
export function registryRows(files: Partial<Record<RegistryFile, string>>): RegistryRow[] {
  const out: RegistryRow[] = [];
  for (const [file, text] of Object.entries(files) as Array<[RegistryFile, string]>) {
    const stay = file !== 'outdoors', rows = csvRows(text), lost = (stay ? NEED_STAY : NEED_BOAT).filter((c) => !(c in (rows[0] ?? {})));
    if (lost.length) throw new Error(`the registry file ${file} has no column ${lost.join(', ')}`);
    // a stay has one line for each type of unit
    const groups = new Map<string, Array<Record<string, string>>>();
    for (const r of rows) { const id = (stay && r.NumeroEnregistrementHebergement) || r.IdentifiantUnique!; if (id) groups.set(id, [...(groups.get(id) ?? []), r]); }
    for (const [id, g] of groups) {
      const r = g[0]!, name = nameOf(r.NomEtablissement!), town = nameOf(r.Municipalite!).slice(0, 80), lat = Number(r.Latitude || NaN), lng = Number(r.Longitude || NaN), type = r.TypeEtablissement ?? '';
      if (name.length < 3 || name.length > 120 || !town || !(lat > 44 && lat < 63 && lng > -80 && lng < -57)) continue;
      if (/r[eé]sidence principale/i.test(`${r.CategorieEtablissementHebergementTouristique} ${r.GenreEtablissement}`)) continue;   // somebody's own home
      const own = ownSite([r.SiteInternet!]), website = own && !PORTAL.test(siteHost(own)) ? own : null, base = { id: `${stay ? 'qc' : 'qc-o'}-${id}`, name, region: 'QC' as const, town, lat, lng, website };
      if (!stay) {
        const cruise = CRUISE.test(r.ActivitesRecreativesCulturelles!), boats = BOATS.test(r.ActivitesSportivesNautiques!);
        // the registry says what people do there, not that it rents boats: only a cruise is sure
        if ((cruise || boats) && website && !PUBLIC_PLACE.test(type)) out.push({ ...base, kind: 'boat', style: cruise ? 'boat_tour' : /marina/i.test(type) ? 'marina' : 'paddle_rental', phone: null, listed: cruise, ask: !cruise, facts: {}, offers: [] });
        continue;
      }
      const units = g.reduce((n, x) => n + (int(x.UnitesNombre, 1, 5000) ?? 1), 0);
      if (units > MOST_UNITS || !smallStayName(name)) continue;
      // a private home (a bed and breakfast is one) shows no phone, so without its own website nobody could check it or reach it
      const phone = file === 'homes' || file === 'inns' ? null : r.TelephonePrincipal || null;
      const facts: Facts = {}, homes = file === 'homes' ? HOME_OF.filter(([, re]) => re.test(name)).map(([k]) => k) : [];
      if (homes.length) facts.homes = homes;
      if (units >= 3) facts.units = units;
      // with several units the file does not say whose rooms and beds these are
      if (units === 1 && file === 'homes') { const b = int(r['Sous-unitesChambresNombre'], 1, 12), p = int(r.CapaciteMaximaleHebergementNombrePersonnes, 1, 30); if (b) facts.bedrooms = { from: b, to: b }; if (p) facts.max_people = p; }
      if (/^annuelle/i.test(r.PeriodeOuvertureTypeExploitation!)) facts.year_round = true;
      else { const from = month(r.PeriodeOuvertureDateDebut), to = month(r.PeriodeOuvertureDateFin); if (from && to && from !== to) facts.season = { from, to }; }
      const offers = [/\badmis\b/i.test(r.ServicesAnimauxCompagnie!) ? 'pets' : '', /au bord d'une rivi/i.test(r.Environnement ?? '') ? 'waterfront' : '', /stationnement \S+ gratuit/i.test(r.ServicesDisponibles ?? '') ? 'parking' : ''].filter(Boolean);
      out.push({ ...base, kind: 'stay', style: file === 'hotels' ? hotelStyle(name) : STYLE[file as keyof typeof STYLE], phone, listed: true, ask: false, facts, offers });
    }
  }
  // in a fixed order, so that the same registration stands for a business every week
  out.sort((a, b) => (a.id < b.id ? -1 : 1));
  const uses = new Map<string, number>();
  for (const r of out) if (r.website) uses.set(siteHost(r.website), (uses.get(siteHost(r.website)) ?? 0) + 1);
  // the same address on several registrations is one business with several homes: the first one stands for all
  const seen = new Set<string>();
  return out.map((r) => (r.website && uses.get(siteHost(r.website))! > ONE_SITE ? { ...r, website: null } : r)).filter((r) => {
    if (!r.website && !r.phone) return false;
    const plain = (x: string) => x.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, ''), keys = [`n:${r.kind}:${plain(r.name)}:${plain(r.town)}`, r.website ? `w:${r.kind}:${r.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}` : ''].filter(Boolean);
    if (keys.some((k) => seen.has(k))) return false;
    keys.forEach((k) => seen.add(k)); return true;
  });
}
