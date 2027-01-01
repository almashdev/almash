// What a search engine or an AI assistant meets on a business's own site, and what is wrong with it (0051, REQ-153). Pure: the
// reader (server/found-read.ts) fetches, this file judges. Each fault is a sentence an owner understands.
export interface Got { url: string; status: number; body: string; robots?: string }
/** The assistants and search engines that must get the page, by the name they send. */
export const CRAWLERS = ['Googlebot', 'bingbot', 'BraveSearchBot', 'GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'PerplexityBot', 'Applebot'] as const;

const ok = (g: Got | null): g is Got => !!g && g.status >= 200 && g.status < 300;
const said = (g: Got | null) => (g ? `answers ${g.status}` : 'does not answer');
export const locs = (xml: string): string[] => [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]!.replaceAll('&amp;', '&'));
/** An address a crawler can open: whole, and https. */
export const opens = (u: string): boolean => URL.canParse(u) && new URL(u).protocol === 'https:';
/** Does this sitemap list other sitemap files, not pages? Told by its text: an address can end in anything. */
export const isIndex = (xml: string): boolean => /<sitemapindex[\s>]/.test(xml.slice(0, 2000));
/** The sitemaps robots.txt names. */
export const sitemapsOf = (robots: string): string[] => [...robots.matchAll(/^\s*sitemap:\s*(\S+)/gim)].map((m) => m[1]!);
/** A few addresses spread over a list: the same ones only while the list is the same. */
export const spread = (list: readonly string[], n: number): string[] => [...new Set(Array.from({ length: Math.min(n, list.length) }, (_, i) => list[Math.floor((i * (list.length - 1)) / Math.max(1, Math.min(n, list.length) - 1))]!))];

/** One page that the sitemap offers. */
export function pageFaults(url: string, g: Got | null): string[] {
  const at = new URL(url).pathname;
  if (!ok(g)) return [`The page ${at} is in the sitemap and ${said(g)}.`];
  const out: string[] = [], head = /<head[\s\S]*?<\/head>/i.exec(g.body)?.[0] ?? g.body;
  const metaRobots = [...head.matchAll(/<meta\b[^>]*>/gi)].map((m) => m[0]).find((m) => /name=["']?robots["'\s>]/i.test(m)) ?? '';
  if (/noindex/i.test(`${g.robots ?? ''} ${metaRobots}`)) out.push(`The page ${at} is in the sitemap and tells search engines to leave it out.`);
  if (!/<title[^>]*>\s*[^<\s]/i.test(head)) out.push(`The page ${at} has no title.`);
  const facts = [...g.body.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]!);
  if (!facts.length) out.push(`The page ${at} has no structured facts.`);
  for (const f of facts) try { JSON.parse(f); } catch { out.push(`The structured facts on ${at} cannot be read.`); break; }
  return out;
}

export interface Site { home: Got | null; asCrawlers: ReadonlyArray<readonly [name: string, got: Got | null]>; robots: Got | null; llms: Got | null; indexnow: Got | null; sitemaps: ReadonlyArray<readonly [url: string, got: Got | null]>; files: ReadonlyArray<readonly [url: string, got: Got | null]>; pages: ReadonlyArray<readonly [url: string, got: Got | null]> }
/** Every fault of a site, the worst first, and how many addresses its sitemaps list (for one that lists files: its files). */
export function siteFaults(s: Site): { addresses: number; faults: string[] } {
  if (!ok(s.home)) return { addresses: 0, faults: [`The home page ${said(s.home)}.`] };   // the rest would only say it again
  const out = [...pageFaults(s.home.url, s.home)];
  const shut = s.asCrawlers.filter(([, g]) => !ok(g)).map(([n]) => n);
  if (shut.length) out.push(`The home page is closed to ${shut.join(', ')}.`);
  if (!ok(s.robots)) out.push(`robots.txt ${said(s.robots)}.`);
  else if (/^\s*disallow:\s*\/\s*$/im.test(s.robots.body)) out.push('robots.txt closes the whole site to a crawler.');
  if (!ok(s.llms) || !/^# \S/.test(s.llms.body)) out.push(`llms.txt ${ok(s.llms) ? 'has no text' : said(s.llms)}.`);
  if (!ok(s.indexnow) || !/^[a-zA-Z0-9-]{8,128}$/.test(s.indexnow.body.trim())) out.push('Bing cannot check our page notices: indexnow.txt has no key.');
  let addresses = 0;
  if (!s.sitemaps.length) out.push('robots.txt names no sitemap.');
  const sitemap = (url: string, g: Got | null) => {
    const list = ok(g) ? locs(g.body) : [], { pathname, search } = new URL(url), at = `The sitemap ${pathname}${search}`;
    if (!list.length) out.push(`${at} ${ok(g) ? 'is empty' : said(g)}.`);
    if (!list.every(opens)) out.push(`${at} lists an address that is not whole.`);
    return list.length;
  };
  for (const [url, g] of s.sitemaps) addresses += sitemap(url, g);
  for (const [url, g] of s.files) sitemap(url, g);
  for (const [url, g] of s.pages) out.push(...pageFaults(url, g));
  return { addresses, faults: [...new Set(out)] };
}
