// Builds data/world-places/{countries,regions,cities,neighbourhoods}.tsv.gz from GeoNames (CC BY 4.0).
// Usage: node scripts/build-world-places.mjs <dir with countryInfo.txt admin1CodesASCII.txt cities500.txt and XX.txt country dumps> <outDir> [CC,CC...]
// The CC list names the countries whose full dump (XX.txt) supplies neighbourhoods (GeoNames feature code PPLX).
// The cloud build machines cannot reach GeoNames, so the world-places workflow runs this on GitHub.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { assignSlugs, baseSlug, toTsv } from '../src/world-places/index.ts';

const [src, out, ccs = 'CA'] = process.argv.slice(2);
if (!src || !out) { console.error('usage: build-world-places.mjs <src> <out> [CC,CC]'); process.exit(2); }
const lines = (f) => readFileSync(path.join(src, f), 'utf8').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split('\t'));
const n = (s) => (s === '' || s === undefined ? null : Number(s));

const countries = lines('countryInfo.txt').map((c) => ({ cc: c[0], name: c[4], pop: n(c[7]), id: Number(c[16]) })).filter((c) => c.id);
const cname = new Map(countries.map((c) => [c.cc, c.name]));
const regions = lines('admin1CodesASCII.txt').map((c) => { const [cc, code] = c[0].split('.'); return { cc, code, name: c[2] || c[1], id: Number(c[3]) }; });
const rname = new Map(regions.map((r) => [`${r.cc}.${r.code}`, r.name]));

const rows = { countries: [], regions: [], cities: [], neighbourhoods: [] };
for (const c of countries) rows.countries.push({ feature: 'country', country: c.cc, admin1: '', name: c.name, lat: null, lng: null, population: c.pop, geonameId: c.id, base: baseSlug('country', '', '', c.name) });
for (const r of regions) rows.regions.push({ feature: 'region', country: r.cc, admin1: r.code, name: r.name, lat: null, lng: null, population: null, geonameId: r.id, base: baseSlug('region', cname.get(r.cc) ?? '', '', r.name) });
const place = (c, feature) => ({ feature, country: c[8], admin1: c[10] || '', name: c[1], lat: n(c[4]), lng: n(c[5]), population: n(c[14]) || null, geonameId: Number(c[0]), base: baseSlug(feature, cname.get(c[8]) ?? '', rname.get(`${c[8]}.${c[10]}`) ?? '', c[1]) });
for (const c of lines('cities500.txt')) if (c[6] === 'P' && c[7] !== 'PPLX') rows.cities.push(place(c, 'city'));
const seenN = new Set();
for (const cc of ccs.split(',').filter(Boolean)) {
  const f = path.join(src, `${cc}.txt`);
  if (!existsSync(f)) { console.error(`missing ${cc}.txt, no neighbourhoods for ${cc}`); continue; }
  for (const c of lines(`${cc}.txt`)) if (c[7] === 'PPLX' && !seenN.has(c[0])) { seenN.add(c[0]); rows.neighbourhoods.push(place(c, 'neighbourhood')); }
}
// One slug set across all four files, so no slug repeats anywhere.
const all = assignSlugs(Object.entries(rows).flatMap(([file, rs]) => rs.map((r) => ({ ...r, file }))));
mkdirSync(out, { recursive: true });
for (const file of Object.keys(rows)) {
  const rs = all.filter((r) => r.file === file).map(({ file: _f, base: _b, ...r }) => r);
  writeFileSync(path.join(out, `${file}.tsv.gz`), gzipSync(toTsv(rs), { level: 9, mtime: 0 }));
  console.log(`${file}: ${rs.length}`);
}
