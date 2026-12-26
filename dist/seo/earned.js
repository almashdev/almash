export const EARNED_RULE = { clicks: 1, impressions: 5, position: 20 };
/** The rule the database applies (app.seo_earned_keep), for tests and for words in a guide. */
export const isEarned = (p) => p.clicks >= EARNED_RULE.clicks || (p.impressions >= EARNED_RULE.impressions && p.position !== null && p.position <= EARNED_RULE.position);
/** `load` reads app.seo_earned_paths(). The list is kept 10 minutes. When the read fails the last good list stays, and the
 *  database is asked again after 30 seconds: a page never fails because of this list. */
export function earnedPages(o) {
    const ttl = o.ttlMs ?? 600_000, now = o.now ?? (() => Date.now());
    let kept = new Set(), until = -Infinity, reading = null;
    const read = async () => {
        try {
            kept = new Set((await o.load()) ?? []);
            until = now() + ttl;
        }
        catch {
            until = now() + Math.min(ttl, 30_000);
        }
    };
    const get = async () => { if (now() >= until)
        await (reading ??= read().finally(() => { reading = null; })); return kept; };
    return { has: async (path) => (await get()).has(path), list: async () => [...(await get())] };
}
