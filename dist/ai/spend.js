export const PRICE_DEFAULTS = { text: [0.30, 1.20], vision: [0.45, 3.20], sttMinute: 0.000513 };
/** USD for one call: (tokens in x price in + tokens out x price out) per million, six decimals. */
export const usdOf = (p, inTok, outTok) => Math.round(((inTok * p[0] + outTok * p[1]) / 1e6) * 1e6) / 1e6;
/** "0.30,1.20" to [0.3, 1.2]; anything else is null (the default stays). */
export function pricePair(s) {
    const m = /^\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*$/.exec(s ?? '');
    return m ? [Number(m[1]), Number(m[2])] : null;
}
/** Background AI work asks this first: stopped is true only when the database says so; an unreadable answer is not stopped.
 *  Read at most once in `ttlMs` (a minute). A person's live chat never waits on it. */
export function spendGuard(read, ttlMs = 60_000, now = Date.now) {
    let last = null;
    return async () => {
        if (last && now() - last.at < ttlMs)
            return last.stopped;
        const r = await read().catch(() => null);
        last = { at: now(), stopped: r?.stopped === true };
        return last.stopped;
    };
}
