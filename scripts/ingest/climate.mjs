// Climate normals per place (REQ-081): Environment and Climate Change Canada 1991 to 2020 normals from the MSC GeoMet API
// (https://api.weather.gc.ca, collection climate-normals), taken from the nearest station within MAX_KM of the place.
// Fields per row: tempC[12] (mean daily temperature by month), precipMm (sum of the monthly precipitation), snowCm (sum of the
// monthly snowfall). A field is left out when the station lacks any of its twelve months: nothing is filled in.
// Usage: node climate.mjs [CC ...]   places from packages/kit/data/world-places (default: CA)
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import path from 'node:path';
import { getJson, writeDataset } from './lib.mjs';

const MAX_KM = 60;
const API = 'https://api.weather.gc.ca/collections/climate-normals/items';
const PROVINCES = ['ON', 'QC', 'BC', 'AB', 'MB', 'SK', 'NS', 'NB', 'NL', 'PE', 'YT', 'NT', 'NU'];
const countries = process.argv.slice(2).length ? process.argv.slice(2) : ['CA'];
const PLACES = path.resolve(import.meta.dirname, '../../packages/kit/data/world-places');

// element name -> field
const FIELDS = [
  ['temp', /^mean daily temperature/i],
  ['precip', /^precipitation\b(?!.*(days|>=))/i],
  ['snow', /^snowfall\b(?!.*(days|>=))/i],
];
const seenNames = new Map();

async function stationsFor(province) {
  const st = new Map(); // STN_ID -> { name, lat, lng, temp[12], precip[12], snow[12] }
  const limit = 10000;
  for (let offset = 0; ; offset += limit) {
    const url = `${API}?f=json&limit=${limit}&offset=${offset}&PROVINCE_CODE=${province}&PERIOD_BEGIN=1991&PERIOD_END=2020`;
    const j = await getJson(url);
    for (const f of j.features) {
      const p = f.properties; const name = p.E_NORMAL_ELEMENT_NAME ?? '';
      seenNames.set(name, (seenNames.get(name) ?? 0) + 1);
      const hit = FIELDS.find(([, re]) => re.test(name));
      if (!hit || !(p.MONTH >= 1 && p.MONTH <= 12) || !Number.isFinite(p.VALUE)) continue;
      const [k] = hit;
      let s = st.get(p.STN_ID);
      if (!s) { s = { name: p.STATION_NAME, lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], temp: [], precip: [], snow: [] }; st.set(p.STN_ID, s); }
      if (s[k][p.MONTH - 1] === undefined) s[k][p.MONTH - 1] = p.VALUE;
    }
    if (j.features.length < limit) break;
  }
  return [...st.values()];
}

const full = (a) => a.length === 12 && a.every((v) => Number.isFinite(v));
const sum = (a) => Math.round(a.reduce((x, y) => x + y, 0) * 10) / 10;
const km = (a, b, c, d) => { const r = Math.PI / 180, x = (c - a) * r * Math.cos(((b + d) / 2) * r), y = (d - b) * r; return 6371 * Math.hypot(x, y); };

function readPlaces() {
  const out = [];
  for (const f of ['cities', 'neighbourhoods']) {
    for (const line of gunzipSync(readFileSync(path.join(PLACES, `${f}.tsv.gz`))).toString('utf8').split('\n')) {
      const c = line.split('\t'); if (c.length < 7 || !countries.includes(c[1])) continue;
      const lat = Number(c[5]), lng = Number(c[6]); if (Number.isFinite(lat) && Number.isFinite(lng)) out.push({ slug: c[0], lat, lng });
    }
  }
  return out;
}

const stations = [];
for (const pv of PROVINCES) { const s = await stationsFor(pv); console.log(`${pv}: ${s.length} stations`); stations.push(...s); }
console.log('element names seen:', [...seenNames.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([n, c]) => `${n} (${c})`).join(' | '));
const places = readPlaces();
const withTemp = stations.filter((s) => full(s.temp)), withP = stations.filter((s) => full(s.precip)), withS = stations.filter((s) => full(s.snow));
console.log(`stations with 12 months: temp ${withTemp.length}, precip ${withP.length}, snow ${withS.length}; places ${places.length}`);
const nearest = (list, p) => { let best = null, bd = MAX_KM; for (const s of list) { const d = km(p.lng, p.lat, s.lng, s.lat); if (d < bd) { bd = d; best = s; } } return best; };
const rows = {};
for (const p of places) {
  const row = {}; const t = nearest(withTemp, p), pr = nearest(withP, p), sn = nearest(withS, p);
  if (t) row.tempC = t.temp.map((v) => Math.round(v * 10) / 10);
  if (pr) row.precipMm = sum(pr.precip);
  if (sn) row.snowCm = sum(sn.snow);
  if (Object.keys(row).length) rows[p.slug] = row;
}
writeDataset('climate', { name: 'Environment and Climate Change Canada, Canadian Climate Normals 1991-2020 (nearest station within 60 km)', url: 'https://climate.weather.gc.ca/climate_normals/', licence: 'Open Government Licence - Canada', vintage: '1991-2020' }, rows);
