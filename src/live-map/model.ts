// The Live map's data and what the page works out from it. The answer comes from the brand's own signed-in route
// (live-map/server.ts over app.live_map, sql/live-map.sql.tmpl): places, pages and levels only, never a name, an email or a
// phone. Tested in Node; no browser needed.
import { CHANNEL_LABEL } from '../lens/model.ts';
import { NOW_MAX } from './config.ts';
export type PinKind = 'visitor' | 'lead' | 'order';
export type Level = 'hot' | 'warm' | 'cool';
export interface LivePin {
  id: string; kind: PinKind;
  /** null when the place is not known: the pin is in the list and in `unplaced`, not on the map */
  lat: number | null; lng: number | null;
  city: string | null; region: string | null; country: string | null;
  level: Level | null;
  /** on the site now */
  live: boolean;
  path: string | null; title: string | null;
  /** the record on this site (or, on the hub, on the brand's) */
  href: string | null;
  seconds: number | null; device: string | null; source: string | null;
  /** when it was last seen or came in (ISO); optional */
  at?: string | null;
  /** the hub's map of every brand: which one, and its colour */
  brand?: string | null; colour?: string | null;
}
export interface LiveData { at: string; stale: boolean; live_now: number; today: number; days: Array<{ day: string; n: number }>; pins: LivePin[]; unplaced: number }

const text = (v: unknown, n: number): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null);
const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const degrees = (v: unknown, max: number): number | null => (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= max ? v : null);
/** A link of this site, or an https one (the hub's links into a brand); anything else is dropped. */
export const safeHref = (v: unknown): string | null => (typeof v === 'string' && /^(\/(?![\/\\])|https:\/\/)[^\s\\]*$/.test(v) ? v.slice(0, 500) : null);
function readPins(list: unknown): LivePin[] {
  const pins: LivePin[] = [];
  for (const p of (Array.isArray(list) ? list : []) as Array<Record<string, unknown>>) {
    if (!p || typeof p !== 'object' || !text(p.id, 100) || !['visitor', 'lead', 'order'].includes(p.kind as string)) continue;
    const lat = degrees(p.lat, 90), lng = degrees(p.lng, 180), placed = lat !== null && lng !== null;
    pins.push({
      id: text(p.id, 100)!, kind: p.kind as PinKind, lat: placed ? lat : null, lng: placed ? lng : null, city: text(p.city, 80), region: text(p.region, 40), country: text(p.country, 40),
      level: ['hot', 'warm', 'cool'].includes(p.level as string) ? (p.level as Level) : null, live: p.live === true, path: text(p.path, 300), title: text(p.title, 120), href: safeHref(p.href),
      seconds: typeof p.seconds === 'number' && p.seconds >= 0 ? Math.floor(p.seconds) : null, device: text(p.device, 20), source: text(p.source, 40), at: text(p.at, 40),
      brand: text(p.brand, 40), colour: typeof p.colour === 'string' && /^#[0-9a-f]{6}$/i.test(p.colour) ? p.colour : null
    });
  }
  return pins;
}
/** The route's answer as the page uses it: unknown kinds dropped, numbers checked, links safe. Null when it is not one. */
export function readLiveData(raw: unknown): LiveData | null {
  const r = raw as Partial<LiveData> | null;
  if (!r || typeof r !== 'object' || !Array.isArray(r.pins) || typeof r.at !== 'string' || !Number.isFinite(Date.parse(r.at))) return null;
  const pins = readPins(r.pins);
  return {
    at: r.at, stale: r.stale === true, live_now: count(r.live_now), today: count(r.today), unplaced: count(r.unplaced), pins,
    days: (Array.isArray(r.days) ? r.days : []).filter((d) => d && typeof d.day === 'string').slice(-7).map((d) => ({ day: d.day.slice(0, 10), n: count(d.n) }))
  };
}

/** The small answer between two whole ones: who is on the site at this moment. `mark` moves when a lead or an order came in. */
export interface NowData { at: string; mark: string; live_now: number; now: LivePin[] }
export function readNowData(raw: unknown): NowData | null {
  const r = raw as Partial<NowData> | null;
  if (!r || typeof r !== 'object' || !Array.isArray(r.now) || typeof r.at !== 'string' || !Number.isFinite(Date.parse(r.at))) return null;
  return { at: r.at, mark: typeof r.mark === 'string' ? r.mark.slice(0, 200) : '', live_now: count(r.live_now), now: readPins(r.now) };
}
/** The map after a small answer: a new visitor gets a pin, one who is known moves to their page, one who left stands as an
 *  earlier visit. A lead or an order the map does not have yet waits for the whole read (the mark brings it). An answer older
 *  than the map changes nothing. */
export function mergeNow(view: LiveData, now: NowData): LiveData {
  if (Date.parse(now.at) < Date.parse(view.at)) return view;
  const here = new Map(now.now.map((p) => [p.id, p])), whole = now.now.length < NOW_MAX, had = new Set(view.pins.map((p) => p.id));
  const pins = view.pins.map((p): LivePin => {
    const n = here.get(p.id);
    if (!n) return p.live && whole ? { ...p, live: false, at: p.kind === 'visitor' ? now.at : p.at } : p;
    const place = p.lat === null && n.lat !== null ? { lat: n.lat, lng: n.lng, city: n.city, region: n.region, country: n.country } : {};
    return { ...p, ...place, live: true, path: n.path ?? p.path, seconds: n.seconds ?? p.seconds, device: p.device ?? n.device, at: p.kind === 'visitor' ? n.at ?? now.at : p.at };
  });
  for (const n of now.now) if (!had.has(n.id) && n.kind === 'visitor') pins.push({ ...n, live: true });
  return { ...view, at: now.at, live_now: now.live_now, today: Math.max(view.today, now.live_now), pins, unplaced: pins.filter((p) => p.lat === null).length };
}

/** The three layers a person turns on and off. */
export type Layer = 'now' | 'week' | 'leads';
export const LAYERS: ReadonlyArray<{ layer: Layer; label: string }> = [
  { layer: 'now', label: 'Visitors now' }, { layer: 'week', label: 'Last 7 days' }, { layer: 'leads', label: 'Leads and orders' }];
/** A lead or order whose person is on the site stands in both: it is a visitor now too. */
export const inLayer = (p: Pick<LivePin, 'kind' | 'live'>, l: Layer): boolean => (l === 'now' ? p.live : l === 'leads' ? p.kind !== 'visitor' : p.kind === 'visitor' && !p.live);
/** The page a person is on, in words where there are any. */
export const pageOf = (p: Pick<LivePin, 'title' | 'path'>): string | null => p.title ?? (p.path === '/' ? 'Home page' : p.path);

/** Who comes first in the list and takes a bubble's colour: hot leads, people on the site, the other leads, orders, earlier visits. */
export function weight(p: Pick<LivePin, 'kind' | 'live' | 'level'>): number {
  if (p.kind === 'visitor') return p.live ? 80 : 10;
  if (p.kind === 'order') return 40;
  return p.level === 'hot' ? 100 : p.level === 'warm' ? 60 : 50;
}
/** On the site first, then the newest; the list a person reads. */
export function sortPins(pins: LivePin[]): LivePin[] {
  const at = (p: LivePin) => (p.at ? Date.parse(p.at) || 0 : 0);
  return [...pins].sort((a, b) => Number(b.live) - Number(a.live) || at(b) - at(a) || weight(b) - weight(a) || (a.id < b.id ? -1 : 1));
}
/** "Barrie, ON, Canada": the city, its region's code and, abroad or without a city, the country. */
export function placeOf(p: Pick<LivePin, 'city' | 'region' | 'country'>, homeCountry = 'CA'): string {
  const country = p.country && p.country !== homeCountry ? countryName(p.country) : p.city || p.region ? null : p.country ? countryName(p.country) : null;
  return [p.city, p.region, country].filter(Boolean).join(', ') || 'Place not known';
}
let names: Intl.DisplayNames | null | undefined;
export function countryName(code: string): string {
  if (!/^[A-Z]{2}$/.test(code)) return code;
  if (names === undefined) { try { names = new Intl.DisplayNames(['en'], { type: 'region' }); } catch { names = null; } }
  try { return names?.of(code) ?? code; } catch { return code; }
}
/** What a pin is, in words. */
export function kindWords(p: Pick<LivePin, 'kind' | 'live' | 'level'>, words: { lead: string; order: string }): string {
  if (p.kind === 'order') return words.order;
  if (p.kind === 'lead') return p.level ? `${p.level === 'hot' ? 'Hot' : p.level === 'warm' ? 'Warm' : 'Cool'} ${words.lead.toLowerCase()}` : words.lead;
  return p.live ? 'On the site now' : 'Earlier visit';
}
/** What a row says under its place: the kind, then the page or record. A record named after its kind ("Order 12") says it once. */
export function rowWords(p: Pick<LivePin, 'kind' | 'live' | 'level' | 'title' | 'path'>, words: { lead: string; order: string }): string[] {
  const kind = kindWords(p, words), page = pageOf(p);
  return !page ? [kind] : page.toLowerCase().startsWith(`${kind.toLowerCase()} `) ? [page] : [kind, page];
}
/** Where a visit came from, in words: the beacon stores a channel's key (lens/model.ts), a brand may send its own words. */
export const sourceWords = (s: string): string => CHANNEL_LABEL[s] ?? s.replace(/_/g, ' ').replace(/^./, (x) => x.toUpperCase());
/** "40 sec", "6 min", "2 h 5 min". */
export function spent(seconds: number | null): string | null {
  if (seconds === null) return null;
  if (seconds < 60) return `${seconds} sec`;
  const m = Math.floor(seconds / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
}
/** "just now", "6 min ago", "3 h ago", "2 days ago". */
export function ago(iso: string | null | undefined, now: number): string {
  const t = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(t)) return '';
  const m = Math.max(0, Math.floor((now - t) / 60_000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h} h ago` : h < 48 ? '1 day ago' : `${Math.floor(h / 24)} days ago`;
}
/** The places with the most people, for the list's Places tab. */
export function busiest(pins: LivePin[], n = 8): Array<{ key: string; name: string; n: number; live: number; lng: number; lat: number }> {
  const by = new Map<string, { key: string; name: string; n: number; live: number; lng: number; lat: number }>();
  for (const p of pins) {
    if (p.lat === null || p.lng === null) continue;
    const name = placeOf(p), g = by.get(name) ?? { key: name, name, n: 0, live: 0, lng: p.lng, lat: p.lat };
    g.n++; if (p.live) g.live++;
    by.set(name, g);
  }
  return [...by.values()].sort((a, b) => b.live - a.live || b.n - a.n || (a.name < b.name ? -1 : 1)).slice(0, n);
}

// ---------------------------------------------------------------- placing pins
/** A small stable number from an id (FNV-1a), for the spread and the angle. */
export function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

export interface Placed { id: string; lng: number; lat: number }
/**
 * Pins that share a spot (the same 0.001 degree) go round it on a small circle, about 250 m out, a wider ring after 8;
 * a lone pin stays where it is. The order is by id, so a pin keeps its place from one refresh to the next.
 */
export function spread(points: Array<{ id: string; lng: number; lat: number }>): Placed[] {
  const groups = new Map<string, Array<{ id: string; lng: number; lat: number }>>();
  for (const p of points) {
    const k = `${p.lat.toFixed(3)},${p.lng.toFixed(3)}`;
    (groups.get(k) ?? groups.set(k, []).get(k)!).push(p);
  }
  const out: Placed[] = [];
  for (const g of groups.values()) {
    const one = g[0];
    if (!one) continue;
    if (g.length === 1) { out.push({ id: one.id, lng: one.lng, lat: one.lat }); continue; }
    g.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const turn = (hash(g[0]!.id) % 360) * (Math.PI / 180);
    g.forEach((p, i) => {
      const ring = Math.floor(i / 8), inRing = Math.min(8, g.length - ring * 8);
      const a = turn + (2 * Math.PI * (i % 8)) / inRing + ring * 0.4;
      const r = 0.0024 * (1 + ring * 0.7);
      // a degree of longitude is shorter than one of latitude this far north
      out.push({ id: p.id, lat: p.lat + r * Math.sin(a), lng: p.lng + (r * Math.cos(a)) / Math.cos((p.lat * Math.PI) / 180) });
    });
  }
  return out;
}

export const mx = (lng: number) => (lng + 180) / 360;
export const my = (lat: number) => (1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI) / 2;


// ---------------------------------------------------------------- clusters
export interface ClusterIn { id: string; lng: number; lat: number; hot: boolean; score: number; colour: string }
export interface Cluster { key: string; lng: number; lat: number; n: number; ids: string[]; colour: string; hot: boolean; top: string; score: number }
/**
 * Pins that crowd each other at this zoom (within `radius` screen pixels) become one count bubble, the same on the WebGL
 * and the Canvas map: the hottest first take the others that sit near them, so the bubble's place is the middle of its
 * members and its colour is its hottest member's. A lone pin stays a pin. The same input gives the same answer.
 * `world` is the size of the world in pixels at this zoom (512 * 2^zoom).
 */
export function clusterPins(pts: ClusterIn[], world: number, radius: number): { singles: ClusterIn[]; clusters: Cluster[] } {
  if (radius <= 0) return { singles: [...pts], clusters: [] };
  const order = [...pts].sort((a, b) => Number(b.hot) - Number(a.hot) || b.score - a.score || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const px = (p: ClusterIn) => [mx(p.lng) * world, my(p.lat) * world] as const;
  const grid = new Map<string, number[]>();
  const cell = (x: number, y: number) => `${Math.floor(x / radius)},${Math.floor(y / radius)}`;
  order.forEach((p, i) => { const [x, y] = px(p), k = cell(x, y); (grid.get(k) ?? grid.set(k, []).get(k)!).push(i); });
  const taken = new Array<boolean>(order.length).fill(false);
  const singles: ClusterIn[] = [], clusters: Cluster[] = [];
  order.forEach((p, i) => {
    if (taken[i]) return;
    taken[i] = true;
    const [x, y] = px(p), near: number[] = [];
    const cx = Math.floor(x / radius), cy = Math.floor(y / radius);
    for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) for (const j of grid.get(`${gx},${gy}`) ?? []) {
      if (taken[j]) continue;
      const [qx, qy] = px(order[j]!);
      if (Math.hypot(qx - x, qy - y) <= radius) near.push(j);
    }
    if (!near.length) { singles.push(p); return; }
    near.forEach((j) => { taken[j] = true; });
    const members = [p, ...near.map((j) => order[j]!)];
    clusters.push({ key: members.map((m) => m.id).sort()[0]! + '+' + members.length, n: members.length, ids: members.map((m) => m.id),
      lng: members.reduce((a, m) => a + m.lng, 0) / members.length, lat: members.reduce((a, m) => a + m.lat, 0) / members.length,
      colour: p.colour, hot: members.some((m) => m.hot), top: p.id, score: p.score });
  });
  // bubbles (and pins) whose middles are still closer than the radius would draw on top of each other: join them, until none are
  const d = (a: { lng: number; lat: number }, b: { lng: number; lat: number }) => Math.hypot((mx(a.lng) - mx(b.lng)) * world, (my(a.lat) - my(b.lat)) * world);
  for (let again = true; again;) {
    again = false;
    clusters.sort((a, b) => b.n - a.n || (a.key < b.key ? -1 : 1));
    for (let i = 0; i < clusters.length && !again; i++) {
      const a = clusters[i]!;
      for (let j = i + 1; j < clusters.length && !again; j++) {
        const b = clusters[j]!;
        if (d(a, b) > radius) continue;
        const n = a.n + b.n, top = a.score >= b.score ? a : b;
        clusters[i] = { key: [...a.ids, ...b.ids].sort()[0]! + '+' + n, n, ids: [...a.ids, ...b.ids], lng: (a.lng * a.n + b.lng * b.n) / n, lat: (a.lat * a.n + b.lat * b.n) / n,
          colour: top.colour, hot: a.hot || b.hot, top: top.top, score: top.score };
        clusters.splice(j, 1); again = true;
      }
      for (let j = 0; j < singles.length && !again; j++) {
        const q = singles[j]!;
        if (d(a, q) > radius) continue;
        const n = a.n + 1, top = a.score >= q.score ? { colour: a.colour, top: a.top, score: a.score } : { colour: q.colour, top: q.id, score: q.score };
        clusters[i] = { key: [...a.ids, q.id].sort()[0]! + '+' + n, n, ids: [...a.ids, q.id], lng: (a.lng * a.n + q.lng) / n, lat: (a.lat * a.n + q.lat) / n, hot: a.hot || q.hot, ...top };
        singles.splice(j, 1); again = true;
      }
    }
  }
  return { singles, clusters };
}
/** The lowest zoom (in half steps, up to `max`) at which these pins no longer make one bubble, or null when they sit on one
 * spot and never will (then the bubble opens as a ring of pins instead). */
export function splitZoom(pts: ClusterIn[], from: number, max: number, radiusAt: (zoom: number) => number): number | null {
  for (let z = Math.floor(from * 2) / 2 + 0.5; z <= max + 1e-9; z += 0.5) {
    const r = clusterPins(pts, 512 * 2 ** z, radiusAt(z));
    if (r.clusters.length === 0 || r.singles.length + r.clusters.length > 1) return z;
  }
  return null;
}
/** Where a bubble's members go when it is opened on the spot: on a circle round its middle (a spiral past 8), pixel offsets. */
export function spiderOffsets(n: number, r0 = 34): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i < n; i++) {
    const ring = Math.floor(i / 8), inRing = Math.min(8, n - ring * 8), a = -Math.PI / 2 + (2 * Math.PI * (i % 8)) / inRing + ring * 0.35, r = r0 * (1 + ring * 0.8);
    out.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return out;
}

/** What the map holds, in words: "On the map: 2 leads, 14 orders". A group of pins is a bare number, so the page says of what. */
export function onMap(pins: LivePin[], words: { lead: string; order: string }): string | null {
  const n = (k: PinKind) => pins.filter((p) => p.kind === k && p.lat !== null).length;
  const parts = ([['visitor', 'visitor'], ['lead', words.lead], ['order', words.order]] as Array<[PinKind, string]>)
    .flatMap(([k, w]) => (n(k) ? [`${n(k)} ${w.toLowerCase()}${n(k) === 1 ? '' : 's'}`] : []));
  return parts.length ? `On the map: ${parts.join(', ')}` : null;
}
