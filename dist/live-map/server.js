import { CACHE_MS } from "./config.js";
import { isRefusal, staleKeeper } from "./stale.js";
/** One shared answer. The first request of each 20 seconds asks as its own person (app.live_map checks them again); the same
 *  person's role shares it. `read(null)` is the brand's signed internal route for the hub (app.live_map_data). */
export function createLiveMapRead(d) {
    const now = d.now ?? Date.now, fresh = new Map(), flying = new Map(), kept = staleKeeper(now);
    return async (who) => {
        const key = who ? `role:${who.role}:${who.aal}` : 'internal', have = fresh.get(key);
        if (have && now() - have.at < CACHE_MS)
            return have.data;
        const going = flying.get(key);
        if (going)
            return going;
        const ask = (async () => {
            try {
                const data = await (who ? d.rpc('live_map', { p: { by: who.id, aal: who.aal } }) : d.rpc('live_map_data', {}));
                fresh.set(key, { at: now(), data });
                kept.remember(key, data);
                return data;
            }
            catch (e) {
                const old = kept.fallback(key, e);
                if (!old)
                    throw e;
                return { ...old, stale: true };
            }
            finally {
                flying.delete(key);
            }
        })();
        flying.set(key, ask);
        return ask;
    };
}
const json = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store' } });
/** GET of the brand's /api/staff/live-map; `read` is the same answer for the page's first paint. */
export function createLiveMapRoute(d) {
    const read = createLiveMapRead(d);
    return {
        read,
        async GET(req) {
            const who = await d.staff(req);
            if (!who)
                return json({ error: 'Sign in again to see the map.' }, 401);
            if (who.aal !== 'aal2')
                return json({ error: 'Confirm your second step to continue.' }, 403);
            if (who.role !== 'admin' && !d.roles.includes(who.role))
                return json({ error: 'You do not have access.' }, 403);
            try {
                return json(await read(who));
            }
            catch (e) {
                return isRefusal(e) ? json({ error: 'You do not have access.' }, 403) : json({ error: 'The map could not be read.' }, 503);
            }
        }
    };
}
