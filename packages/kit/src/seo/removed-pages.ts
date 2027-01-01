// Removed pages (Almash REQ-101, CarmaCars REQ-858). Owner, Dec 11: "Make sure that's done every single time from now on".
// Every page a brand cuts, merges or stops serving answers ONE permanent redirect to its closest live page: the parent
// place (city -> region -> country) or the page it was merged into. 410 only when nothing relevant is left. A redirect
// never points at another removed page (no chains) and a redirected address never appears in a sitemap.
// Pure functions: the brand supplies what is live, the kit decides the answer.

import type { WorldPlace } from '../world-places/index.ts';

export type RemovedAnswer = { status: 301; to: string } | { status: 410 };

/** Walks up the parents of a place that is no longer served and returns the first one that is live; `root` is the last resort (the country). */
export function nearestLive(slug: string, parentOf: (s: string) => string | null | undefined, isLive: (s: string) => boolean, root?: (s: string) => string | null | undefined): string | null {
  const seen = new Set<string>();
  let cur: string | null | undefined = parentOf(slug);
  while (cur && !seen.has(cur)) {
    if (isLive(cur)) return cur;
    seen.add(cur);
    cur = parentOf(cur);
  }
  const r = root?.(slug);
  return r && isLive(r) ? r : null;
}

/** parentOf for the shared world place set: a neighbourhood or city goes to its region, a region to its country, a country to nothing. */
export function worldParentOf(rows: Iterable<WorldPlace>): (slug: string) => string | null {
  const bySlug = new Map<string, WorldPlace>();
  const region = new Map<string, string>();
  const country = new Map<string, string>();
  for (const r of rows) {
    bySlug.set(r.slug, r);
    if (r.feature === 'region') region.set(`${r.country}|${r.admin1}`, r.slug);
    else if (r.feature === 'country') country.set(r.country, r.slug);
  }
  return (slug) => {
    const r = bySlug.get(slug);
    if (!r || r.feature === 'country') return null;
    if (r.feature === 'region') return country.get(r.country) ?? null;
    return region.get(`${r.country}|${r.admin1}`) ?? country.get(r.country) ?? null;
  };
}

/** The place a retired place slug goes to, for a brand whose served set is a rule over the shared place rows (`isServed`). Null when the slug is served or unknown (an unknown slug stays a 404). `fallback` is the place a retired place with no served ancestor goes to (a Canada-only brand sends a foreign town to Canada). Build once, keep it for the whole process, call per request.
 *  Every answer is worked out here and only the answers are kept: holding the 170,000 rows took 140 MB in each copy of a brand's server code (pages and routes are two), and filled the memory of two sites (Dec 31, REQ-074). */
export function retiredPlaces(rows: WorldPlace[], isServed: (p: WorldPlace) => boolean, fallback?: string): (slug: string) => string | null {
  const bySlug = new Map(rows.map((r) => [r.slug, r]));
  const country = new Map(rows.filter((r) => r.feature === 'country').map((r) => [r.country, r.slug]));
  const parentOf = worldParentOf(rows);
  const live = (s: string) => { const r = bySlug.get(s); return !!r && isServed(r); };
  const last = fallback && live(fallback) ? fallback : null, to = new Map<string, string | null>();
  for (const r of rows) if (!live(r.slug)) to.set(r.slug, nearestLive(r.slug, parentOf, live, () => country.get(r.country)) ?? last);
  return answersOf(to);
}
/** On its own, so the answer holds nothing of the rows it was made from. */
const answersOf = (to: Map<string, string | null>) => (slug: string): string | null => to.get(slug) ?? null;

/** The request path with each retired place segment swapped for its nearest served place, or null when no segment is retired. */
export function retiredPath(path: string, retired: (slug: string) => string | null): string | null {
  let hit = false;
  const out = path.split('?')[0]!.split('/').map((seg) => { const to = seg ? retired(seg) : null; if (to) hit = true; return to ?? seg; });
  return hit ? out.join('/') : null;
}

/** '/rent/camera/old-place' -> ['/rent/camera', '/rent', '/']: the closest-first fallbacks for a removed page with no better target. */
export function ancestorPaths(path: string): string[] {
  const parts = path.split('/').filter(Boolean);
  const out: string[] = [];
  for (let i = parts.length - 1; i >= 1; i--) out.push('/' + parts.slice(0, i).join('/'));
  out.push('/');
  return out;
}

/** The path with the one place segment swapped, query and hash dropped. */
export function swapSegment(path: string, from: string, to: string): string {
  return path.split('?')[0]!.split('/').map((s) => (s === from ? to : s)).join('/');
}

/** First live candidate wins (list them closest first); none live gives 410. A candidate equal to the request is skipped (no loop). */
export function removedAnswer(path: string, candidates: Array<string | null | undefined>, isLive: (path: string) => boolean): RemovedAnswer {
  for (const c of candidates) if (c && c !== path && isLive(c)) return { status: 301, to: c };
  return { status: 410 };
}

/** For a route handler or the proxy: the one response. Next.js server components cannot send a 301 (permanentRedirect sends 308, which search engines treat the same). */
export function removedResponse(a: RemovedAnswer, origin: string): Response {
  return a.status === 301
    ? new Response(null, { status: 301, headers: { location: new URL(a.to, origin).toString(), 'cache-control': 'public, max-age=86400' } })
    : new Response('Gone', { status: 410, headers: { 'x-robots-tag': 'noindex' } });
}

/** The rule as a check, for each brand's test: every redirect target is live, no target is itself redirected, none sits in the sitemap, nothing redirects to itself. Returns the problems in plain words. */
export function checkRedirects(map: Record<string, string>, isLive: (path: string) => boolean, sitemapPaths: Iterable<string> = []): string[] {
  const problems: string[] = [];
  const inSitemap = new Set(sitemapPaths);
  for (const [from, to] of Object.entries(map)) {
    if (from === to) problems.push(`${from} redirects to itself`);
    else if (to in map) problems.push(`${from} -> ${to} is a chain: ${to} is itself redirected`);
    else if (!isLive(to)) problems.push(`${from} -> ${to}: the target is not a live page`);
    if (inSitemap.has(from)) problems.push(`${from} is redirected but still in a sitemap`);
  }
  return problems;
}
