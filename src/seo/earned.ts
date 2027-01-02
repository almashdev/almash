// Pages people found in search stay in search (REQ-112, reference platform REQ-1153). A business keeps weak pages out of search
// with a gate (enough listings, a served place). A page that search already showed people is never kept out by that gate:
// app.seo_earned (sql/seo-earned.sql.tmpl) remembers every page with a click, or 5 showings at average place 20 or better, for
// good. The page asks `has(path)`, the sitemap lists `list()`. Only a page that still answers 200 at its own address counts: the
// business checks that first, as it does for any page.
export interface Earned { has(path: string): Promise<boolean>; list(): Promise<string[]> }

export const EARNED_RULE = { clicks: 1, impressions: 5, position: 20 } as const;
/** The rule the database applies (app.seo_earned_keep), for tests and for words in a guide. */
export const isEarned = (p: { clicks: number; impressions: number; position: number | null }): boolean =>
  p.clicks >= EARNED_RULE.clicks || (p.impressions >= EARNED_RULE.impressions && p.position !== null && p.position <= EARNED_RULE.position);

/** `load` reads app.seo_earned_paths(). The list is kept 10 minutes. When the read fails the last good list stays, and the
 *  database is asked again after 30 seconds: a page never fails because of this list. */
export function earnedPages(o: { load: () => Promise<readonly string[] | null>; ttlMs?: number; now?: () => number }): Earned {
  const ttl = o.ttlMs ?? 600_000, now = o.now ?? (() => Date.now());
  let kept: ReadonlySet<string> = new Set(), until = -Infinity, reading: Promise<void> | null = null;
  const read = async () => {
    try { kept = new Set((await o.load()) ?? []); until = now() + ttl; }
    catch { until = now() + Math.min(ttl, 30_000); }
  };
  const get = async () => { if (now() >= until) await (reading ??= read().finally(() => { reading = null; })); return kept; };
  return { has: async (path) => (await get()).has(path), list: async () => [...(await get())] };
}
