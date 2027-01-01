import { call } from '../db/repo.ts';
import { guardedFetch } from '../../../../packages/kit/src/supply/guarded-fetch.ts';
import { CRAWLERS, isIndex, locs, opens, siteFaults, sitemapsOf, spread, type Got } from '../found-check.ts';

// The weekly read of each business's own site as a crawler (0051, REQ-153), from the minute tick: one site at a time, about 25
// pages, and 8 seconds for an answer, because the rest of the minute waits. A sitemap may list other sitemap files: two of those are opened, and their pages are sampled.
const get = async (url: string, userAgent = 'Mozilla/5.0 (compatible; AlmashFoundCheck/1.0)'): Promise<Got | null> => {
  const p = await guardedFetch(url, { userAgent, timeoutMs: 8_000, maxBytes: 20_000_000, anyType: true, allow: async (u) => u.protocol === 'https:' }).catch(() => null);
  return p && { url: p.url, status: p.status, body: p.body, robots: p.robots };
};
const all = <T extends string>(list: readonly T[], f: (x: T) => Promise<Got | null>) => Promise.all(list.map(async (x) => [x, await f(x)] as const));

export async function readSite(base: string): Promise<{ addresses: number; faults: string[] }> {
  const home = new URL('/', base).href, at = (p: string) => new URL(p, base).href;
  const [first, robots, llms, indexnow] = await Promise.all([get(home), get(at('/robots.txt')), get(at('/llms.txt')), get(at('/indexnow.txt'))]);
  if (!first || first.status !== 200) return siteFaults({ home: first, asCrawlers: [], robots, llms, indexnow, sitemaps: [], files: [], pages: [] });
  const asCrawlers = await all(CRAWLERS, (n) => get(home, `Mozilla/5.0 (compatible; ${n}/1.0)`));
  const sitemaps = await all((robots ? sitemapsOf(robots.body) : []).filter(opens).slice(0, 5), (u) => get(u));
  const sample = (got: typeof sitemaps, index: boolean, n: number) => got.flatMap(([, g]) => (g && isIndex(g.body) === index ? spread(locs(g.body).filter(opens), n) : []));
  const files = await all(spread(sample(sitemaps, true, 2), 2), (u) => get(u));
  const pages = await all([...sample(sitemaps, false, 4), ...sample(files, false, 2)].slice(0, 10), (u) => get(u));
  return siteFaults({ home: first, asCrawlers, robots, llms, indexnow, sitemaps, files, pages });
}

export async function foundReads(): Promise<void> {
  const due = await call<{ business: string; url: string } | null>('found_due');
  if (!due) return;
  // a read that breaks is a fault too: kept, so the next business still gets its turn
  const r = await readSite(due.url).catch((e: Error) => { console.error('[hub] found_reads,', due.business, e); return { addresses: 0, faults: ['Our reader stopped on this site.'] }; });
  await call('found_store', due.business, r.addresses, r.faults);
}
