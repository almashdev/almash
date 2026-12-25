import 'server-only';
import { brandPins, stateOf, type MapBrand, type MapPart } from '../live-map.ts';
import { actorFor } from './actor.ts';
import { callBusiness } from './bizclient.ts';

// The shared map's read: every business at once, as the signed-in person (the business checks the role again), 2.5 seconds each.
// An answer is kept 20 seconds per person and business; when a business does not answer, its last one stands in for up to 5
// minutes, marked old. Nothing one business does or does not answer can fail the page.
const kept = new Map<string, { at: number; part: MapPart }>();
const FRESH = 20_000, OLD = 300_000, WAIT = 2500;

export async function mapParts(sid: string, staff: string, brands: MapBrand[]): Promise<MapPart[]> {
  return Promise.all(brands.map(async ({ slug, name, public_url }): Promise<MapPart> => {
    const brand = { slug, name, public_url }, key = `${staff}|${slug}`, hit = kept.get(key);
    if (hit && Date.now() - hit.at < FRESH) return hit.part;
    try {
      const actor = await actorFor(sid, slug);
      if (!actor) return { brand, state: 'closed', data: null };
      const r = await callBusiness(slug, 'GET', '/live-map', { actor, timeoutMs: WAIT });
      const data = r.ok ? brandPins(brand, r.data) : null;
      if (data) {
        const part: MapPart = { brand, state: 'ok', data };
        if (kept.size > 2000) kept.clear();
        kept.set(key, { at: Date.now(), part });
        return part;
      }
      const state = r.ok ? 'down' : stateOf(r);
      if (state !== 'down') { kept.delete(key); return { brand, state, data: null }; }
    } catch { /* below */ }
    return hit && Date.now() - hit.at < OLD ? { ...hit.part, data: { ...hit.part.data!, stale: true } } : { brand, state: 'down', data: null };
  }));
}
