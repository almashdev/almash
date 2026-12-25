// REQ-107 (CarmaCars REQ-861): what a paid AI call cost and whether this month's spend has reached the stop line. The record
// and the lines are in sql/ai-spend.sql.tmpl. Prices are USD per million tokens as "in,out" pairs, from Cloudflare's Workers AI
// price list (checked Dec 6 2026 in CarmaCars); another model's prices come in as settings. No imports: Node tests use it.
export type Price = [number, number];
export const PRICE_DEFAULTS = { text: [0.30, 1.20] as Price, vision: [0.45, 3.20] as Price, sttMinute: 0.000513 };
/** USD for one call: (tokens in x price in + tokens out x price out) per million, six decimals. */
export const usdOf = (p: Price, inTok: number, outTok: number): number => Math.round(((inTok * p[0] + outTok * p[1]) / 1e6) * 1e6) / 1e6;
/** "0.30,1.20" to [0.3, 1.2]; anything else is null (the default stays). */
export function pricePair(s: string | undefined): Price | null {
  const m = /^\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*$/.exec(s ?? '');
  return m ? [Number(m[1]), Number(m[2])] : null;
}
type Read = () => Promise<{ stopped?: boolean } | null>;
/** Background AI work asks this first: stopped is true only when the database says so; an unreadable answer is not stopped.
 *  Read at most once in `ttlMs` (a minute). A person's live chat never waits on it. */
export function spendGuard(read: Read, ttlMs = 60_000, now: () => number = Date.now): () => Promise<boolean> {
  let last: { at: number; stopped: boolean } | null = null;
  return async () => {
    if (last && now() - last.at < ttlMs) return last.stopped;
    const r = await read().catch(() => null);
    last = { at: now(), stopped: r?.stopped === true };
    return last.stopped;
  };
}
