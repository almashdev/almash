// When the database is busy the map keeps the last good answer (STALE_MS) instead of going empty. Never for a refusal: "you do
// not have access" is shown as it is.
import { STALE_MS } from "./config.js";
/** The database's refusals: 42501 (no access) and 22023 (a bad question), or the kit's words for them. */
export function isRefusal(e) {
    const code = e?.code;
    if (code === '42501' || code === '22023')
        return true;
    return /access|administrators|second step|two-step|not allowed/i.test(e instanceof Error ? e.message : '');
}
export function staleKeeper(now = Date.now, refused = isRefusal) {
    const kept = new Map();
    return {
        remember(key, data) { kept.set(key, { at: now(), data }); if (kept.size > 50)
            kept.delete(kept.keys().next().value); },
        /** The kept answer for a failed read, or null: none, too old, or the failure was a refusal. */
        fallback(key, error) {
            if (refused(error))
                return null;
            const k = kept.get(key);
            return k && now() - k.at < STALE_MS ? k.data : null;
        }
    };
}
