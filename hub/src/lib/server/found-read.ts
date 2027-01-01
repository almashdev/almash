import { call } from '../db/repo.ts';
import { guardedFetch } from '../../../../packages/kit/src/supply/guarded-fetch.ts';
import { CRAWLERS, locs, siteFaults, sitemapsOf, spread, type Got } from '../found-check.ts';

// The weekly read of each business's own site as a crawler (0051, REQ-153), from the minute tick: one site at a time, about 25
// pages. A sitemap may list other sitemap files: two of those are opened, and their pages are sampled.
const get = async (url: string, userAgent = 'Mozilla/5.0 (compatible; AlmashFoundCheck/1.0)'): Promise<Got | null> => {
  const p = await guardedFetch(url, { userAgent, timeoutMs: 20_000, maxBytes: 20_000_000, anyType: true, allow: async (u) => u.protocol === 'https:' }).catch(() => null);
  return p && { url: p.url, status: p.status, body: p.body, robots: p.robots };
};
const all = <T extends string>(list: readonly T[], f: (x: T) => Promise<Got | null>) => Promise.all(list.map(async (x) => [x, await f(x)] as const));

export async function readSite(base: string): Promise<{ addresses: number; faults: string[] }> {
  const home = new URL('/', base).href, at = (p: string) => new URL(p, base).href;
  const [first, robots, llms, indexnow] = await Promise.all([get(home), get(at('/robots.txt')), get(at('/llms.txt')), get(at('/indexnow.txt'))]);
  if (!first || first.status !== 200) return siteFaults({ home: first, asCrawlers: [], robots, llms, indexnow, sitemaps: [], pages: [] });
  const asCrawlers = await all(CRAWLERS, (n) => get(home, `Mozilla/5.0 (compatible; ${n}/1.0)`));
  const sitemaps = await all(robots ? sitemapsOf(robots.body).filter((u) => u.startsWith('https://')).slice(0, 5) : [], (u) => get(u));
  const listed = sitemaps.flatMap(([, g]) => spread(g ? locs(g.body) : [], 4)).slice(0, 12);
  const files = listed.filter((u) => /\.xml$/.test(u)), inside = (await all(spread(files, 2), (u) => get(u))).flatMap(([, g]) => spread(g ? locs(g.body) : [], 2));
  const pages = await all([...listed.filter((u) => !/\.xml$/.test(u)), ...inside].slice(0, 10), (u) => get(u));
  return siteFaults({ home: first, asCrawlers, robots, llms, indexnow, sitemaps, pages });
}

export async function foundReads(): Promise<void> {
  const due = await call<{ business: string; url: string } | null>('found_due');
  if (!due) return;
  const r = await readSite(due.url);
  await call('found_store', due.business, r.addresses, r.faults);
}
