import { CACHE_MS } from './config.ts';
import type { LiveData } from './model.ts';
import { isRefusal, staleKeeper } from './stale.ts';

// The Live map's read on a brand's server (sql/live-map.sql.tmpl). The person is checked on every request; the answer is the
// same for all of them, so one database read serves everyone for 20 seconds, and one that fails gives the last good answer
// for up to 5 minutes, marked stale. A refusal is always passed on, never papered over.
export type LiveMapRpc = <T>(fn: string, args: Record<string, unknown>) => Promise<T>;
export interface LiveMapReadDeps { rpc: LiveMapRpc; now?: () => number }
export interface Viewer { id: string; /** 'aal2' after the second step */ aal: string; role: string }

/** One shared answer. The first request of each 20 seconds asks as its own person (app.live_map checks them again); the same
 *  person's role shares it. `read(null)` is the brand's signed internal route for the hub (app.live_map_data). */
export function createLiveMapRead(d: LiveMapReadDeps): (who: Viewer | null) => Promise<LiveData> {
  const now = d.now ?? Date.now, fresh = new Map<string, { at: number; data: LiveData }>(), flying = new Map<string, Promise<LiveData>>(), kept = staleKeeper<LiveData>(now);
  return async (who) => {
    const key = who ? `role:${who.role}:${who.aal}` : 'internal', have = fresh.get(key);
    if (have && now() - have.at < CACHE_MS) return have.data;
    const going = flying.get(key);
    if (going) return going;
    const ask = (async () => {
      try {
        const data = await (who ? d.rpc<LiveData>('live_map', { p: { by: who.id, aal: who.aal } }) : d.rpc<LiveData>('live_map_data', {}));
        fresh.set(key, { at: now(), data });
        kept.remember(key, data);
        return data;
      } catch (e) {
        const old = kept.fallback(key, e);
        if (!old) throw e;
        return { ...old, stale: true };
      } finally { flying.delete(key); }
    })();
    flying.set(key, ask);
    return ask;
  };
}
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store' } });
export interface LiveMapRouteDeps extends LiveMapReadDeps {
  /** the signed-in, active staff member from the brand's own session, checked now, or null */
  staff: (req: Request) => Promise<Viewer | null>;
  /** who may open the map besides `admin`: the same people as {{LIVE_MAP_STAFF}} in the database */
  roles: readonly string[];
}
/** GET of the brand's /api/staff/live-map; `read` is the same answer for the page's first paint. */
export function createLiveMapRoute(d: LiveMapRouteDeps): { GET: (req: Request) => Promise<Response>; read: ReturnType<typeof createLiveMapRead> } {
  const read = createLiveMapRead(d);
  return {
    read,
    async GET(req) {
      const who = await d.staff(req);
      if (!who) return json({ error: 'Sign in again to see the map.' }, 401);
      if (who.aal !== 'aal2') return json({ error: 'Confirm your second step to continue.' }, 403);
      if (who.role !== 'admin' && !d.roles.includes(who.role)) return json({ error: 'You do not have access.' }, 403);
      try { return json(await read(who)); }
      catch (e) { return isRefusal(e) ? json({ error: 'You do not have access.' }, 403) : json({ error: 'The map could not be read.' }, 503); }
    }
  };
}
