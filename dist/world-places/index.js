import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import path from 'node:path';
export const COLUMNS = ['slug', 'country', 'admin1', 'feature', 'name', 'lat', 'lng', 'population', 'geoname_id'];
export const FILES = ['countries', 'regions', 'cities', 'neighbourhoods'];
/** Lower case ASCII words joined by one hyphen. The only slug rule in the set. */
export function slugPart(text) {
    return text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
/** Slug as country-region-name; the country row is just its name. Callers add '-' + geonameId when a slug repeats (see assignSlugs). */
export function baseSlug(feature, countryName, regionName, name) {
    if (feature === 'country')
        return slugPart(name);
    if (feature === 'region')
        return [slugPart(countryName), slugPart(name)].filter(Boolean).join('-');
    return [slugPart(countryName), slugPart(regionName), slugPart(name)].filter(Boolean).join('-');
}
/** In geoname id order the first row keeps the plain slug; a later repeat gets '-<geonameId>'. */
export function assignSlugs(rows) {
    const seen = new Set();
    return [...rows].sort((a, b) => a.geonameId - b.geonameId).map((r) => {
        let slug = r.base;
        if (seen.has(slug))
            slug = `${r.base}-${r.geonameId}`;
        seen.add(slug);
        return { ...r, slug };
    });
}
const num = (s) => (s === '' ? null : Number(s));
/** A copy of its own: a piece cut from a long text keeps that whole text in memory for as long as the piece is held. */
const own = (s) => Buffer.from(s).toString();
export function parseTsv(text) {
    const out = [];
    for (const line of text.split('\n')) {
        if (!line)
            continue;
        const c = line.split('\t');
        out.push({ slug: own(c[0]), country: c[1], admin1: c[2], feature: c[3], name: own(c[4]), lat: num(c[5]), lng: num(c[6]), population: num(c[7]), geonameId: Number(c[8]) });
    }
    return out;
}
export function toTsv(rows) {
    return rows.map((r) => [r.slug, r.country, r.admin1, r.feature, r.name, r.lat ?? '', r.lng ?? '', r.population ?? '', r.geonameId].join('\t')).join('\n') + '\n';
}
const R_KM = 6371.0088;
function km(aLat, aLng, bLat, bLng) {
    const rad = Math.PI / 180;
    const h = Math.sin(((bLat - aLat) * rad) / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(((bLng - aLng) * rad) / 2) ** 2;
    return 2 * R_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}
/** A set of rows with lookups. Build it from files with loadWorldPlaces, or from rows in a test. */
export function createWorldPlaces(rows) {
    const bySlug = new Map(rows.map((r) => [r.slug, r]));
    const byCountry = new Map();
    for (const r of rows)
        (byCountry.get(r.country) ?? byCountry.set(r.country, []).get(r.country)).push(r);
    return {
        all: () => rows,
        bySlug: (slug) => bySlug.get(slug),
        byFeature: (f) => rows.filter((r) => r.feature === f),
        inCountry: (cc, f) => (byCountry.get(cc.toUpperCase()) ?? []).filter((r) => !f || r.feature === f),
        inRegion: (cc, admin1, f) => (byCountry.get(cc.toUpperCase()) ?? []).filter((r) => r.admin1 === admin1 && (!f || r.feature === f)),
        /** The gate for an indexable page: a real position and a population. */
        hasFacts: (slug) => { const r = bySlug.get(slug); return !!r && r.lat !== null && r.lng !== null && r.population !== null; },
        near: (lat, lng, o = {}) => rows.filter((r) => r.lat !== null && r.lng !== null && (!o.feature || r.feature === o.feature))
            .map((r) => ({ place: r, km: km(lat, lng, r.lat, r.lng) }))
            .filter((x) => x.km <= (o.radiusKm ?? 25)).sort((a, b) => a.km - b.km).slice(0, o.limit ?? 10),
    };
}
/** Read the committed data files (packages/kit/data/world-places/<file>.tsv.gz); a file that is missing is skipped. */
export function loadWorldPlaces(dir = path.join(import.meta.dirname, '../../data/world-places'), files = FILES) {
    const rows = [];
    for (const f of files) {
        let buf;
        try {
            buf = readFileSync(path.join(dir, `${f}.tsv.gz`));
        }
        catch {
            continue;
        }
        for (const r of parseTsv(gunzipSync(buf).toString('utf8')))
            rows.push(r); // a loop: a spread of 170k rows overflows the stack
    }
    return createWorldPlaces(rows);
}
