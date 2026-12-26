// The Live map's bundled world: land, lakes, borders and city names from Natural Earth (public domain), simplified, so the
// map draws everywhere on earth with no tile service at all. Run again only to change it:
//   for f in ne_50m_land ne_50m_lakes ne_50m_admin_0_boundary_lines_land ne_50m_admin_1_states_provinces_lines ne_50m_populated_places_simple ne_110m_land ne_110m_lakes; do
//     curl -sSLO https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/$f.geojson; done
//   node scripts/build-live-map-world.mjs <the folder with those files>
// Writes assets/live-map/world.geojson (the map) and world-lite.geojson (the small globe of VisitorPulse). Feature property
// k: land, lake, border (countries), province, city (name, rank 1 the biggest).
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
if (!dir) { console.error('usage: node scripts/build-live-map-world.mjs <folder of Natural Earth files>'); process.exit(1); }
const out = join(import.meta.dirname, '../assets/live-map');
const read = (f) => JSON.parse(readFileSync(join(dir, `${f}.geojson`), 'utf8')).features;

/** Douglas-Peucker; the first and last points stay. */
function thin(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(), [ax, ay] = pts[a], [bx, by] = pts[b], dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
    let far = -1, d = tol * tol;
    for (let i = a + 1; i < b; i++) {
      const t = l ? Math.max(0, Math.min(1, ((pts[i][0] - ax) * dx + (pts[i][1] - ay) * dy) / l)) : 0;
      const q = (pts[i][0] - ax - t * dx) ** 2 + (pts[i][1] - ay - t * dy) ** 2;
      if (q > d) { d = q; far = i; }
    }
    if (far > 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const round = (dp) => (p) => [Number(p[0].toFixed(dp)), Number(p[1].toFixed(dp))];
const area = (r) => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);
/** A ring is thinned in two halves, so it never collapses onto one line. */
const ring = (r, tol, dp) => { const h = Math.floor(r.length / 2); return [...thin(r.slice(0, h + 1), tol), ...thin(r.slice(h), tol).slice(1)].map(round(dp)); };
function polys(features, k, tol, dp, min) {
  const all = [];
  for (const f of features) {
    const g = f.geometry;
    for (const p of g.type === 'Polygon' ? [g.coordinates] : g.coordinates) {
      const rings = p.filter((r, i) => area(r) >= (i ? min * 4 : min)).map((r) => ring(r, tol, dp)).filter((r) => r.length > 3);
      if (rings.length && area(p[0]) >= min) all.push(rings);
    }
  }
  // one feature a polygon, so a map skips what is outside its view
  return all.map((c) => ({ type: 'Feature', properties: { k }, geometry: { type: 'Polygon', coordinates: c } }));
}
const lines = (features, k, tol, dp) => features.map((f) => {
  const g = f.geometry, c = (g.type === 'LineString' ? [g.coordinates] : g.coordinates).map((l) => thin(l, tol).map(round(dp)));
  return { type: 'Feature', properties: { k }, geometry: { type: 'MultiLineString', coordinates: c } };
});
const cities = (min) => read('ne_50m_populated_places_simple').filter((f) => f.properties.scalerank <= min).map((f) => {
  const p = f.properties, rank = p.scalerank <= 0 ? 1 : p.scalerank <= 2 ? 2 : p.scalerank <= 4 ? 3 : 4;
  return { type: 'Feature', properties: { k: 'city', name: p.name.replace(/ș/g, 'ş').replace(/ț/g, 'ţ').replace(/\u2013/g, '-'), rank }, geometry: { type: 'Point', coordinates: round(2)([p.longitude, p.latitude]) } };
}).sort((a, b) => a.properties.rank - b.properties.rank);
function write(name, features) {
  const file = join(out, name);
  writeFileSync(file, JSON.stringify({ type: 'FeatureCollection', attribution: 'Natural Earth (public domain)', features }));
  console.log(`${name}: ${features.length} features, ${Math.round(statSync(file).size / 1024)} KB`);
}
write('world.geojson', [
  ...polys(read('ne_50m_land'), 'land', 0.03, 2, 0.02), ...polys(read('ne_50m_lakes'), 'lake', 0.03, 2, 0.05),
  ...lines(read('ne_50m_admin_1_states_provinces_lines').filter((f) => ['CAN', 'USA', 'AUS', 'BRA', 'MEX', 'IND'].includes(f.properties.adm0_a3)), 'province', 0.05, 2),
  ...lines(read('ne_50m_admin_0_boundary_lines_land'), 'border', 0.04, 2), ...cities(7)]);
write('world-lite.geojson', [...polys(read('ne_110m_land'), 'land', 0.2, 1, 1.5), ...polys(read('ne_110m_lakes'), 'lake', 0.2, 1, 3)]);
