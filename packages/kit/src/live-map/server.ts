import { CACHE_MS, NOW_CACHE_MS } from './config.ts';
import { readNowData, type LiveData, type NowData } from './model.ts';
import { isRefusal, staleKeeper } from './stale.ts';

// The Live map's read on a brand's server (sql/live-map.sql.tmpl). The person is checked on every request; the answer is the
// same for all of them, so one database read serves everyone for 20 seconds, and one that fails gives the last good answer
// for up to 5 minutes, marked stale. A refusal is always passed on, never papered over.
export type LiveMapRpc = <T>(fn: string, args: Record<string, unknown>) => Promise<T>;
export interface LiveMapReadDeps { rpc: LiveMapRpc; now?: () => number }
export interface Viewer { id: string; /** 'aal2' after the second step */ aal: string; role: string }

/** One shared answer. The first request of each 20 seconds asks as its own person (app.live_map checks them again); the same
 *  person's role shares it. `read(null)` is the brand's signed internal route for the hub (app.live_map_data). `since` is the
 *  moment something new came in: an answer kept from before it is not used. */
export function createLiveMapRead(d: LiveMapReadDeps): (who: Viewer | null, since?: string | null) => Promise<LiveData> {
  const now = d.now ?? Date.now, fresh = new Map<string, { at: number; data: LiveData }>(), flying = new Map<string, Promise<LiveData>>(), kept = staleKeeper<LiveData>(now);
  return async (who, since) => {
    const moment = since ? Date.parse(since) : NaN, old = (x: LiveData) => moment <= now() + 5000 && Date.parse(x.at) <= moment;
    const key = who ? `role:${who.role}:${who.aal}` : 'internal', have = fresh.get(key);
    if (have && now() - have.at < CACHE_MS && !old(have.data)) return have.data;
    const going = flying.get(key);
    if (going) {
      const data = await going;
      if (!old(data)) return data;
      // everyone who waited shares the one newer read
      const newer = flying.get(key);
      if (newer) return newer;
    }
    const ask = (async () => {
      try {
        const data = await (who ? d.rpc<LiveData>('live_map', { p: { by: who.id, aal: who.aal } }) : d.rpc<LiveData>('live_map_data', {}));
        fresh.set(key, { at: now(), data });
        kept.remember(key, data);
        return data;
      } catch (e) {
        const last = kept.fallback(key, e);
        if (!last) throw e;
        return { ...last, stale: true };
      } finally { flying.delete(key); }
    })();
    flying.set(key, ask);
    return ask;
  };
}
/** Who is on the site now (app.live_map with part 'now', sql/live-map-now.sql.tmpl): one read serves everyone of a role for 3
 *  seconds. Null while the brand's database does not have it yet: the page then keeps to the whole map. */
export function createLiveMapNow(d: LiveMapReadDeps): (who: Viewer) => Promise<NowData | null> {
  const now = d.now ?? Date.now, kept = new Map<string, { at: number; data: Promise<NowData | null> }>();
  let missing = false;
  return (who) => {
    if (missing) return Promise.resolve(null);
    const key = `role:${who.role}:${who.aal}`, have = kept.get(key);
    if (have && now() - have.at < NOW_CACHE_MS) return have.data;
    // an older app.live_map does not know the part and answers with the whole map
    const data = d.rpc<unknown>('live_map', { p: { by: who.id, aal: who.aal, part: 'now' } }).then((r) => { const n = readNowData(r); if (!n) missing = true; return n; });
    kept.set(key, { at: now(), data });
    data.catch(() => { if (kept.get(key)?.data === data) kept.delete(key); });
    return data;
  };
}
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store' } });
export interface LiveMapRouteDeps extends LiveMapReadDeps {
  /** the signed-in, active staff member from the brand's own session, checked now, or null */
  staff: (req: Request) => Promise<Viewer | null>;
  /** who may open the map besides `admin`: the same people as {{LIVE_MAP_STAFF}} in the database */
  roles: readonly string[];
}
/** GET of the brand's /api/staff/live-map (`?now=1` for the small answer, `?since=` after something new came in); `read` is the same answer for the page's first paint. */
export function createLiveMapRoute(d: LiveMapRouteDeps): { GET: (req: Request) => Promise<Response>; read: ReturnType<typeof createLiveMapRead> } {
  const read = createLiveMapRead(d), readNow = createLiveMapNow(d);
  return {
    read,
    async GET(req) {
      const who = await d.staff(req);
      if (!who) return json({ error: 'Sign in again to see the map.' }, 401);
      if (who.aal !== 'aal2') return json({ error: 'Confirm your second step to continue.' }, 403);
      if (who.role !== 'admin' && !d.roles.includes(who.role)) return json({ error: 'You do not have access.' }, 403);
      const q = new URL(req.url).searchParams;
      try { return json(q.get('now') === '1' ? (await readNow(who)) ?? { light: false } : await read(who, q.get('since'))); }
      catch (e) { return isRefusal(e) ? json({ error: 'You do not have access.' }, 403) : json({ error: 'The map could not be read.' }, 503); }
    }
  };
}
