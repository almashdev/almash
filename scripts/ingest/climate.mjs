// Climate normals per Canadian city (REQ-081/082) from the ECCC OGC API collection climate-normals (Canadian Climate Normals 1981-2010:
// the 1991-2020 normals are not served by that API, so the dataset says 1981-2010). A city takes the nearest station within 50 km that has
// a normal of quality A to D for all 12 months of mean daily temperature; rain and snow take the nearest such station with an annual value.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import path from 'node:path';
import { getJson, writeDataset } from './lib.mjs';

const BASE = 'https://api.weather.gc.ca/collections/climate-normals/items';
const OK = new Set(['A', 'B', 'C', 'D']);
async function element(name) {
  const out = [];
  const names = {}; const lim = 10000;
  for (let offset = 0; ; offset += lim) {
    const j = await getJson(`${BASE}?E_NORMAL_ELEMENT_NAME=${encodeURIComponent(name)}&limit=${lim}&offset=${offset}&f=json&properties=STN_ID,STATION_NAME,MONTH,VALUE,NORMAL_CODE,E_NORMAL_ELEMENT_NAME,PERIOD,PERIOD_BEGIN,PERIOD_END`);
    for (const f of j.features) names[f.properties.E_NORMAL_ELEMENT_NAME] = (names[f.properties.E_NORMAL_ELEMENT_NAME] ?? 0) + 1;
    out.push(...j.features.filter((f) => f.properties.E_NORMAL_ELEMENT_NAME === name)); console.log(`${name}: ${out.length} of ${j.numberMatched}`);
    if (j.features.length < lim) break;
  }
  console.log(name, 'names seen', JSON.stringify(names));
  return out;
}
const seen = {};
function byStation(features, month) {
  const m = new Map();
  for (const f of features) {
    const p = f.properties; seen[`${p.PERIOD} ${p.PERIOD_BEGIN}-${p.PERIOD_END}`] = (seen[`${p.PERIOD} ${p.PERIOD_BEGIN}-${p.PERIOD_END}`] ?? 0) + 1; if (p.PERIOD !== 'NORM' || !OK.has(p.NORMAL_CODE) || typeof p.VALUE !== 'number') continue;
    if (month !== undefined && p.MONTH !== month) continue;
    let s = m.get(p.STN_ID); if (!s) { s = { id: p.STN_ID, name: p.STATION_NAME, lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], v: {} }; m.set(p.STN_ID, s); }
    s.v[p.MONTH] = p.VALUE;
  }
  return [...m.values()];
}
const temp = byStation(await element('Mean daily temperature deg C')).filter((s) => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].every((k) => typeof s.v[k] === 'number'));
const rain = byStation(await element('Total precipitation mm'), 13).filter((s) => typeof s.v[13] === 'number');
const snow = byStation(await element('Total snowfall cm'), 13).filter((s) => typeof s.v[13] === 'number');
console.log('periods seen', JSON.stringify(seen));
console.log(`stations with 12 months of temperature ${temp.length}, annual precipitation ${rain.length}, annual snowfall ${snow.length}`);

const rad = Math.PI / 180;
const km = (a, b) => { const dx = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad), dy = (b.lat - a.lat) * rad; return 6371 * Math.hypot(dx, dy); };
const nearest = (list, c, max = 50) => { let best = null, bd = max; for (const s of list) { if (Math.abs(s.lat - c.lat) > 0.6) continue; const d = km(c, s); if (d < bd) { bd = d; best = s; } } return best; };

const WORLD = path.resolve(import.meta.dirname, '../../packages/kit/data/world-places/cities.tsv.gz');
const rows = {};
for (const l of gunzipSync(readFileSync(WORLD)).toString('utf8').split('\n')) {
  const f = l.split('\t'); if (f[1] !== 'CA') continue;
  const c = { lat: Number(f[5]), lng: Number(f[6]) }; if (!Number.isFinite(c.lat) || !Number.isFinite(c.lng)) continue;
  const t = nearest(temp, c); if (!t || !(t.v[7] > t.v[1])) continue;
  const row = { tempC: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((k) => Math.round(t.v[k] * 10) / 10), station: t.name };
  const r = nearest(rain, c); if (r) row.precipMm = Math.round(r.v[13]);
  const s = nearest(snow, c); if (s) row.snowCm = Math.round(s.v[13]);
  rows[f[0]] = row;
}
writeDataset('climate', { name: 'Environment and Climate Change Canada, Canadian Climate Normals 1981 to 2010 (nearest station within 50 km)', url: 'https://climate.weather.gc.ca/climate_normals/', licence: 'Open Government Licence Canada', vintage: '1981-2010' }, rows);
