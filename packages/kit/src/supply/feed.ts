import type { SupplyKind } from './kinds.ts';
import { cleanFacts, type Facts } from './site-facts.ts';

// One home per listing. A stay, a boat, a jet ski or a chauffeur lives on the site where it was posted or imported: its price,
// its calendar and its requests are only there. The other sites show it from this feed and send the visitor to `url`, so no
// date can be booked twice. A site sends only items whose home is itself, so nothing goes round in a circle. Cars never
// travel here: they come from the CarmaCars fleet (fleet-source).
//   GET https://<site>/api/public/supply?v=1&cursor=<id>   answers { v: 1, items: SupplyItem[], next: string | null }
export type SupplyHome = 'boook' | 'ajar';
export interface SupplyItem {
  id: string; kind: Exclude<SupplyKind, 'car'>; title: string; business: string; town: string | null; region: string; country: string;
  lat: number | null; lng: number | null; price_cents: number | null; price_unit: string | null; photos: string[]; url: string; home: SupplyHome; claimed: boolean; updated_at: string;
  /** What it offers (short keys) and the facts its own site states. Empty when the home sends none. */
  offers: string[]; facts: Facts;
  /** Set when the photos stand on the business's own website: its name and that page, shown as credit and link beside them. */
  photo_from: { name: string; url: string } | null;
}
export const FEED_PAGE = 500;
export const HOME_ORIGIN: Record<SupplyHome, string> = { boook: 'https://boook.ca', ajar: 'https://ajar.rent' };
const KINDS = new Set(['stay', 'boat', 'jet_ski', 'chauffeur']);
const str = (v: unknown, max: number) => (typeof v === 'string' && v.length > 0 && v.length <= max && !/[<>\u0000-\u001f]/.test(v) ? v : null);

/** A well-formed item of that home, or null. Its page must be on the home site's own https address, and so must its photos,
 *  unless the item says which website of the business they stand on. */
export function cleanItem(v: unknown, home: SupplyHome, origin = HOME_ORIGIN[home]): SupplyItem | null {
  const o = (v ?? {}) as Record<string, unknown>;
  const own = (u: unknown): u is string => { try { const x = new URL(String(u)); return x.origin === origin && !x.username; } catch { return false; } };
  const id = str(o.id, 80), title = str(o.title, 160), business = str(o.business, 160), region = str(o.region, 10);
  if (!id || !title || !business || !region || !KINDS.has(String(o.kind)) || o.home !== home || !own(o.url)) return null;
  const num = (x: unknown, lo: number, hi: number) => (typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi ? x : null);
  const updated = typeof o.updated_at === 'string' && !Number.isNaN(Date.parse(o.updated_at)) ? o.updated_at : null;
  if (!updated) return null;
  const secure = (u: unknown): u is string => { try { const x = new URL(String(u)); return typeof u === 'string' && u.length <= 600 && x.protocol === 'https:' && !x.username && !x.port && !/[\s<>"']/.test(u); } catch { return false; } };
  const from = (o.photo_from ?? {}) as Record<string, unknown>, by = str(from.name, 160), photo_from = by && secure(from.url) ? { name: by, url: from.url } : null;
  const price = num(o.price_cents, 1, 100_000_000);
  return { id, kind: o.kind as SupplyItem['kind'], title, business, town: str(o.town, 80), region, country: str(o.country, 2) ?? 'CA', lat: num(o.lat, -90, 90), lng: num(o.lng, -180, 180),
    price_cents: price === null ? null : Math.round(price), price_unit: price === null ? null : str(o.price_unit, 10), photos: Array.isArray(o.photos) ? o.photos.filter(photo_from ? secure : own).slice(0, 12) : [], url: String(o.url), home, claimed: o.claimed === true, updated_at: updated,
    offers: Array.isArray(o.offers) ? o.offers.filter((k): k is string => typeof k === 'string' && /^[a-z_]{2,40}$/.test(k)).slice(0, 40) : [], facts: cleanFacts(o.facts), photo_from };
}
/** The whole feed of a home site. Throws when any page fails: an incomplete read must never hide listings. */
export async function readFeed(home: SupplyHome, o: { base?: string; fetcher?: typeof fetch; maxPages?: number } = {}): Promise<SupplyItem[]> {
  const f = o.fetcher ?? fetch, base = o.base ?? HOME_ORIGIN[home], out = new Map<string, SupplyItem>(), seen = new Set<string>(); let cursor: string | null = null;
  for (let n = 0; n < (o.maxPages ?? 200); n++) {
    const r: Response = await f(`${base}/api/public/supply?v=1${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, { signal: AbortSignal.timeout(20_000) });
    if (!r.ok) throw new Error(`the ${home} feed answered ${r.status}`);
    const j = (await r.json()) as { v?: number; items?: unknown[]; next?: unknown };
    if (j.v !== 1 || !Array.isArray(j.items)) throw new Error(`the ${home} feed has an unknown shape`);
    for (const i of j.items) { const c = cleanItem(i, home, new URL(base).origin); if (c) out.set(c.id, c); }
    if (typeof j.next !== 'string' || !j.next) return [...out.values()];
    if (seen.has(j.next)) throw new Error(`the ${home} feed repeats itself`);
    seen.add(j.next); cursor = j.next;
  }
  throw new Error(`the ${home} feed is longer than expected`);
}
