// The walk through a site's sitemaps for the daily send to Bing (0054, REQ-155): robots.txt, the sitemaps it names, and every
// file those list, in their order, which is the strongest first. Pure: the reader is given.
import { isIndex, locs, opens, sitemapsOf } from './found-check.ts';

/** Where the last send ended: the sitemap file, its number in the order, and how many of its addresses were sent. */
export interface Place { file: string | null; file_no: number; pos: number }
export interface Walk { paths: string[]; to: Place; end: boolean }

// a file that was cut off or came empty would end the walk too early, or skip what it holds
const whole = (url: string, xml: string): string => {
  if (!/<\/(urlset|sitemapindex)>\s*$/.test(xml) || !/<loc>/.test(xml)) throw new Error(`${new URL(url).pathname} came empty or cut off.`);
  return xml;
};

/** The next addresses after `from`, at most `max`, out of at most `files` sitemap files. An answer that is missing throws:
 *  nothing is skipped because a file did not open. */
export async function nextPages(base: string, from: Place, max: number, read: (url: string) => Promise<string>, files = 12): Promise<Walk> {
  const origin = new URL(base).origin, here = (u: string) => opens(u) && new URL(u).origin === origin, kept = new Map<string, string>();
  const order = new Set<string>();
  for (const m of sitemapsOf(await read(`${origin}/robots.txt`)).filter(here)) {
    const xml = whole(m, await read(m));
    if (isIndex(xml)) for (const f of locs(xml).filter(here)) order.add(f); else { order.add(m); kept.set(m, xml); }
  }
  const list = [...order];
  if (!list.length) throw new Error('The site names no sitemap.');
  // the file by its name: a list that grew in front of it changes its number. Gone: the one that took its place (or the last), from its start.
  const at = from.file === null ? 0 : list.indexOf(from.file);
  let i = at >= 0 ? at : Math.min(from.file_no, list.length - 1), pos = at >= 0 ? from.pos : 0;
  const paths: string[] = [];
  for (let n = 0; i < list.length && paths.length < max && n < files; n++) {
    const file = list[i]!, all = locs(kept.get(file) ?? whole(file, await read(file))).filter(here), part = all.slice(pos, pos + max - paths.length);
    paths.push(...part.map((u) => u.slice(origin.length) || '/'));
    pos += part.length;
    if (pos >= all.length) { i++; pos = 0; }
  }
  return { paths, to: { file: list[i] ?? null, file_no: i, pos }, end: i >= list.length };
}
