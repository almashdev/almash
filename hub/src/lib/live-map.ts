import type { LiveData, LivePin } from '../../../packages/kit/src/live-map/model.ts';
import { readLiveData } from '../../../packages/kit/src/live-map/model.ts';
import { BIZ_COLOURS } from './ui/brands.ts';

// The one map of every business (REQ-112): each brand's own answer (kit live-map, GET /internal/v1/live-map) in one, its pins in
// its colour with its name, its links leading into its own portal. Counts add up: one person on two sites is two visits.
export interface MapBrand { slug: string; name: string; public_url: string }
/** ok: its people are on the map; none: no such route there yet; closed: this person's role there has no map; down: no answer now. */
export type MapState = 'ok' | 'none' | 'closed' | 'down';
export interface MapPart { brand: MapBrand; state: MapState; data: LiveData | null }
const PER_BRAND = 1000;

/** What a refused read means. A brand without the route answers 404; one the hub has no key for is not connected either. */
export const stateOf = (r: { status: number; code: string }): Exclude<MapState, 'ok'> => (r.status === 404 || r.code === 'no_key' ? 'none' : r.status === 403 || r.code === 'no_access' ? 'closed' : 'down');

/** A brand's answer checked field by field; anything else from it is not used. */
export function brandPins(brand: MapBrand, raw: unknown): LiveData | null {
  const d = readLiveData(raw);
  if (!d) return null;
  const site = brand.public_url.replace(/\/+$/, '');
  return { ...d, pins: d.pins.slice(0, PER_BRAND).map((p): LivePin => ({ ...p, id: `${brand.slug}:${p.id}`.slice(0, 100), brand: brand.name, colour: BIZ_COLOURS[brand.slug] ?? null, href: p.href?.startsWith('/') ? site + p.href : null })) };
}

export function mergeMaps(parts: MapPart[], now = Date.now()): LiveData {
  const have = parts.flatMap((p) => (p.data ? [p.data] : []));
  const days = new Map<string, number>();
  for (const d of have) for (const x of d.days) days.set(x.day, (days.get(x.day) ?? 0) + x.n);
  const sum = (k: 'live_now' | 'today' | 'unplaced') => have.reduce((n, d) => n + d[k], 0);
  // as old as its oldest part, so the page never says "now" about something that is not
  const at = have.length ? have.map((d) => d.at).sort((a, b) => Date.parse(a) - Date.parse(b))[0]! : new Date(now).toISOString();
  return { at, stale: have.some((d) => d.stale), live_now: sum('live_now'), today: sum('today'), unplaced: sum('unplaced'),
    days: [...days].sort(([a], [b]) => (a < b ? -1 : 1)).slice(-7).map(([day, n]) => ({ day, n })), pins: have.flatMap((d) => d.pins) };
}
