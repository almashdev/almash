import { cleanFacts } from "./site-facts.js";
export const FEED_PAGE = 500;
export const HOME_ORIGIN = { boook: 'https://boook.ca', ajar: 'https://ajar.rent' };
const KINDS = new Set(['stay', 'boat', 'jet_ski', 'chauffeur']);
const str = (v, max) => (typeof v === 'string' && v.length > 0 && v.length <= max && !/[<>\u0000-\u001f]/.test(v) ? v : null);
/** A well-formed item of that home, or null. Its page must be on the home site's own https address, and so must its photos,
 *  unless the item says which website of the business they stand on. */
export function cleanItem(v, home, origin = HOME_ORIGIN[home]) {
    const o = (v ?? {});
    const own = (u) => { try {
        const x = new URL(String(u));
        return x.origin === origin && !x.username;
    }
    catch {
        return false;
    } };
    const id = str(o.id, 80), title = str(o.title, 160), business = str(o.business, 160), region = str(o.region, 10);
    if (!id || !title || !business || !region || !KINDS.has(String(o.kind)) || o.home !== home || !own(o.url))
        return null;
    const num = (x, lo, hi) => (typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi ? x : null);
    const updated = typeof o.updated_at === 'string' && !Number.isNaN(Date.parse(o.updated_at)) ? o.updated_at : null;
    if (!updated)
        return null;
    const secure = (u) => { try {
        const x = new URL(String(u));
        return typeof u === 'string' && u.length <= 600 && x.protocol === 'https:' && !x.username && !x.port && !/[\s<>"']/.test(u);
    }
    catch {
        return false;
    } };
    const from = (o.photo_from ?? {}), by = str(from.name, 160), photo_from = by && secure(from.url) ? { name: by, url: from.url } : null;
    const price = num(o.price_cents, 1, 100_000_000);
    return { id, kind: o.kind, title, business, town: str(o.town, 80), region, country: str(o.country, 2) ?? 'CA', lat: num(o.lat, -90, 90), lng: num(o.lng, -180, 180),
        price_cents: price === null ? null : Math.round(price), price_unit: price === null ? null : str(o.price_unit, 10), photos: Array.isArray(o.photos) ? o.photos.filter(photo_from ? secure : own).slice(0, 12) : [], url: String(o.url), home, claimed: o.claimed === true, updated_at: updated,
        offers: Array.isArray(o.offers) ? o.offers.filter((k) => typeof k === 'string' && /^[a-z_]{2,40}$/.test(k)).slice(0, 40) : [], facts: cleanFacts(o.facts), photo_from };
}
/** The whole feed of a home site. Throws when any page fails: an incomplete read must never hide listings. */
export async function readFeed(home, o = {}) {
    const f = o.fetcher ?? fetch, base = o.base ?? HOME_ORIGIN[home], out = new Map(), seen = new Set();
    let cursor = null;
    for (let n = 0; n < (o.maxPages ?? 200); n++) {
        const r = await f(`${base}/api/public/supply?v=1${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, { signal: AbortSignal.timeout(20_000) });
        if (!r.ok)
            throw new Error(`the ${home} feed answered ${r.status}`);
        const j = (await r.json());
        if (j.v !== 1 || !Array.isArray(j.items))
            throw new Error(`the ${home} feed has an unknown shape`);
        for (const i of j.items) {
            const c = cleanItem(i, home, new URL(base).origin);
            if (c)
                out.set(c.id, c);
        }
        if (typeof j.next !== 'string' || !j.next)
            return [...out.values()];
        if (seen.has(j.next))
            throw new Error(`the ${home} feed repeats itself`);
        seen.add(j.next);
        cursor = j.next;
    }
    throw new Error(`the ${home} feed is longer than expected`);
}
