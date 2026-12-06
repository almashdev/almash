// Census of Population 2021 (Statistics Canada) per census subdivision, written for the cities of the kit world-places.
// Tables (www150 CSV zips, Statistics Canada Open Licence): 98100002 counts, 98100022 age, 98100041 homes, 98100057 income,
// 98100103 low income, 98100240 tenure, 98100229 home language. A CSD is matched to a city by province and name; a city with no
// match gets no row (the board then uses its parent's row or hides the card). Output: packages/kit/data/place-data/census.json.
import { spawn, execSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { gunzipSync } from 'node:zlib';
import os from 'node:os';
import path from 'node:path';
import { download, writeDataset, pct } from './lib.mjs';

const WORLD = path.resolve(import.meta.dirname, '../../packages/kit/data/world-places/cities.tsv.gz');
const PR = { '01': '48', '02': '59', '03': '46', '04': '13', '05': '10', '07': '12', '08': '35', '09': '11', '10': '24', '11': '47', '12': '60', '13': '61', '14': '62' };
const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const num = (v) => { const x = Number(String(v ?? '').replace(/[^0-9.\-]/g, '')); return v !== '' && v != null && Number.isFinite(x) && /\d/.test(String(v)) ? x : undefined; };

function splitCsv(line) {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true; else if (c === ',') { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur); return out;
}
/** Streams a CSV out of a zip: yields objects keyed by header. Only CSD rows (DGUID 2021A0005...) are yielded. */
async function* csdRows(id, dir) {
  const zip = path.join(dir, `${id}.zip`);
  const size = await download(`https://www150.statcan.gc.ca/n1/tbl/csv/${id}-eng.zip`, zip);
  console.log(`${id}: ${size} bytes zipped`);
  const p = spawn('unzip', ['-p', zip, `${id}.csv`], { stdio: ['ignore', 'pipe', 'inherit'] });
  const rl = createInterface({ input: p.stdout, crlfDelay: Infinity });
  let head = null, n = 0;
  for await (const raw of rl) {
    const line = raw.replace(/^﻿/, '');
    if (!head) { head = splitCsv(line); continue; }
    if (!line.includes('2021A0005')) continue;
    const f = splitCsv(line); const o = {}; head.forEach((h, i) => { o[h] = f[i]; });
    if (!o.DGUID?.startsWith('2021A0005')) continue;
    n++; yield o;
  }
  console.log(`${id}: ${n} CSD rows`);
}
const col = (o, re) => { const k = Object.keys(o).find((x) => re.test(x)); return k ? o[k] : undefined; };

const dir = mkdtempSync(path.join(os.tmpdir(), 'census-'));
const csd = new Map(); // dguid -> { name, pr, ...fields }
const at = (o) => { let r = csd.get(o.DGUID); if (!r) { r = { name: o.GEO, pr: o.DGUID.slice(9, 11) }; csd.set(o.DGUID, r); } return r; };

for await (const o of csdRows('98100002', dir)) {
  const r = at(o);
  r.population = num(col(o, /Population, 2021/)); r.growth = num(col(o, /Population percentage change, 2016 to 2021/));
  r.density = num(col(o, /Population density per square kilometre/));
}
for await (const o of csdRows('98100022', dir)) {
  const r = at(o); const age = o['Age (in single years), average age and median age (128)']; const v = num(col(o, /Gender \(3a\):Total - Gender/));
  if (v === undefined) continue;
  if (age === 'Median age') r.medianAge = v;
  else if (['Total - Age', '0 to 14 years', '15 to 64 years', '65 years and over'].includes(age)) (r.age ??= {})[age] = v;
}
for await (const o of csdRows('98100041', dir)) {
  const r = at(o); const t = o['Structural type of dwelling (9)']; const v = num(col(o, /Household size \(8\):Total - Household size/));
  if (v !== undefined) (r.dw ??= {})[t] = v;
}
for await (const o of csdRows('98100057', dir)) {
  if (!/^Total - Households by household size/.test(o['Household size (7)'] ?? '') || !/^Total . Household type/.test(o['Household type including census family structure  (11)'] ?? '')) continue;
  const v = num(col(o, /Median household total income \(2020\)/)); if (v !== undefined) at(o).medianIncome = v;
}
for await (const o of csdRows('98100103', dir)) {
  if (o['Gender (3a)'] !== 'Total - Gender' || o['Year (2)'] !== '2020' || o['Age (8)'] !== 'Total - Age') continue;
  const v = num(col(o, /Prevalence of low income \(LIM-AT\)/)); if (v !== undefined) at(o).lowIncome = v;
}
for await (const o of csdRows('98100240', dir)) {
  if (o['Household size (8)'] !== 'Total - Household size' || o['Number of bedrooms (6)'] !== 'Total - Number of bedrooms' || o['Statistics (3C)'] !== 'Number of private households' || o['Structural type of dwelling (10)'] !== 'Total - Structural type of dwelling') continue;
  const tot = num(col(o, /Tenure \(4\):Total - Tenure/)), own = num(col(o, /Tenure \(4\):Owner/));
  const s = pct(own, tot); if (s !== undefined) at(o).ownerShare = s;
}
for await (const o of csdRows('98100229', dir)) {
  if (o['Age (13B)'] !== 'Total - Age') continue;
  const lang = o['Language spoken most often at home (8)']; const v = num(col(o, /% distribution \(2021\)/));
  if (v !== undefined && lang !== 'Total - Language spoken most often at home') (at(o).lang ??= {})[lang] = v;
}

// cities of the world-places by province + name
const lines = gunzipSync(readFileSync(WORLD)).toString('utf8').split('\n').filter((l) => l.startsWith === undefined || true);
const cities = new Map();
for (const l of lines) { const f = l.split('\t'); if (f[1] !== 'CA' || !PR[f[2]]) continue; const k = `${PR[f[2]]}|${norm(f[4])}`; const pop = Number(f[7]) || 0; if (!cities.has(k) || pop > cities.get(k).pop) cities.set(k, { slug: f[0], pop }); }

const short = { 'Single-detached house': 'Detached houses', 'Semi-detached house': 'Semi-detached', 'Row house': 'Townhouses', 'Apartment or flat in a duplex': 'Duplex apartments', 'Apartment in a building that has five or more storeys': 'Apartments, 5+ storeys', 'Apartment in a building that has fewer than five storeys': 'Apartments, under 5 storeys', 'Other single-attached house': 'Other attached', 'Movable dwelling': 'Movable homes' };
const langLabel = { English: 'English', French: 'French', 'Non-official language': 'Other languages', 'English and French': 'English and French', 'English and non-official language': 'English and other', 'French and non-official language': 'French and other', 'English, French and non-official language': 'English, French and other' };
const share = (obj, total, map) => { const o = {}; for (const [k, lab] of Object.entries(map)) { const s = pct(obj?.[k], total); if (s !== undefined) o[lab] = s; } return Object.keys(o).length ? o : undefined; };

const best = new Map(); // slug -> { pop, row }
for (const r of csd.values()) {
  const c = cities.get(`${r.pr}|${norm(r.name)}`); if (!c || r.population === undefined) continue;
  const ageTot = r.age?.['Total - Age'];
  const dwTot = r.dw?.['Total - Structural type of dwelling'];
  const row = {
    population: r.population, density: r.density, growth: r.growth, medianAge: r.medianAge,
    ageShare: share(r.age, ageTot, { '0 to 14 years': '0 to 14', '15 to 64 years': '15 to 64', '65 years and over': '65 and over' }),
    dwellingShare: share(r.dw, dwTot, short && Object.fromEntries(Object.keys(short).map((k) => [k, short[k]]))),
    ownerShare: r.ownerShare, medianIncome: r.medianIncome, lowIncome: r.lowIncome,
    languageShare: r.lang ? Object.fromEntries(Object.entries(langLabel).flatMap(([k, lab]) => (r.lang[k] !== undefined ? [[lab, r.lang[k]]] : []))) : undefined
  };
  for (const k of Object.keys(row)) if (row[k] === undefined) delete row[k];
  if (!best.has(c.slug) || r.population > best.get(c.slug).pop) best.set(c.slug, { pop: r.population, row });
}
const rows = Object.fromEntries([...best].map(([s, v]) => [s, v.row]));
console.log(`CSDs ${csd.size}, matched cities ${best.size} of ${cities.size}`);
writeDataset('census', { name: 'Statistics Canada, Census of Population 2021', url: 'https://www150.statcan.gc.ca/n1/en/type/data?text=98100002', licence: 'Statistics Canada Open Licence', vintage: '2021' }, rows);
