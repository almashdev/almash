import { MAX_URLS, sitemapIndex, urlset } from './sitemap.ts';

// Every page a business has, as sitemap files worked out from their number (REQ-134). A part is a run of pages with a count
// and a function from a number to an address: nothing is stored, no database is asked, and a file is the same each time.
// Order the parts by strength: search engines read an index from the top.

/** The most files one index may name; more go into /sitemap-<name>-2.xml and so on. */
export const MAX_FILES = 50_000;

export interface PagePart {
  /** The file name before the number: `core` gives core-1.xml, core-2.xml. Lower case letters, digits and dashes. */
  name: string;
  count: number;
  /** The i-th page (from 0), or null where a number has no page (it is left out of the file). */
  url(i: number): string | null;
  lastmod?: string | null;
}

export const partFiles = (p: PagePart, size = MAX_URLS): number => Math.ceil(p.count / size);
/** How many files all parts need together. */
export const fileTotal = (parts: readonly PagePart[], size = MAX_URLS): number => parts.reduce((n, p) => n + partFiles(p, size), 0);
/** How many indexes that is; each one is named in robots.txt. */
export const indexTotal = (parts: readonly PagePart[], o: { size?: number; files?: number } = {}): number => Math.max(1, Math.ceil(fileTotal(parts, o.size) / (o.files ?? MAX_FILES)));

/** The file names of the n-th index (from 1). Null when there is no such index. */
export function indexNames(parts: readonly PagePart[], n = 1, o: { size?: number; files?: number } = {}): string[] | null {
  const files = o.files ?? MAX_FILES;
  if (!Number.isInteger(n) || n < 1 || n > indexTotal(parts, o)) return null;
  const out: string[] = []; let skip = (n - 1) * files;
  for (const p of parts) {
    const k = partFiles(p, o.size);
    for (let i = skip + 1; i <= k && out.length < files; i++) out.push(`${p.name}-${i}.xml`);
    skip = Math.max(0, skip - k);
    if (out.length >= files) break;
  }
  return out;
}

/** The addresses of one file, `core-12.xml`. Null when there is no such file. */
export function filePages(parts: readonly PagePart[], name: string, size = MAX_URLS): { part: PagePart; paths: string[] } | null {
  const m = /^([a-z][a-z0-9-]*?)-([1-9]\d{0,8})\.xml$/.exec(name);
  const part = m ? parts.find((p) => p.name === m[1]) : undefined;
  if (!part) return null;
  const from = (Number(m![2]) - 1) * size;
  if (from >= part.count) return null;
  const paths: string[] = [];
  for (let i = from; i < Math.min(from + size, part.count); i++) { const u = part.url(i); if (u) paths.push(u); }
  return { part, paths };
}

/** A made file is kept a day by the cache in front of the site, an hour by the reader. */
export const SITEMAP_HEADERS = { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600, s-maxage=86400' } as const;

const missing = (): Response => new Response('Not found', { status: 404 });
/** The answer to /sitemaps/<name>. */
export function fileResponse(origin: string, parts: readonly PagePart[], name: string): Response {
  const f = filePages(parts, name);
  return f ? new Response(urlset(origin, f.paths.map((path) => ({ path, lastmod: f.part.lastmod ?? null }))), { headers: SITEMAP_HEADERS }) : missing();
}
/** The answer to the n-th index. `first`: files of the brand itself that stand before the counted ones. */
export function indexResponse(origin: string, parts: readonly PagePart[], n = 1, o: { dir?: string; first?: readonly string[] } = {}): Response {
  const names = indexNames(parts, n, { files: MAX_FILES - (o.first?.length ?? 0) });
  return names ? new Response(sitemapIndex(origin, [...(n === 1 ? o.first ?? [] : []), ...names.map((x) => `${o.dir ?? '/sitemaps'}/${x}`)].map((path) => ({ path }))), { headers: SITEMAP_HEADERS }) : missing();
}

/** At most `max` sitemap files are made at once, over all routes of the process; the next one is told to come back. */
const LANE = Symbol.for('almash.sitemap-lane');
export async function sitemapLane(make: () => Response | Promise<Response>, o: { max?: number; retryAfter?: number } = {}): Promise<Response> {
  const g = globalThis as unknown as Record<symbol, number>;
  if ((g[LANE] ?? 0) >= (o.max ?? 2)) return new Response('Busy, try again shortly', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'retry-after': String(o.retryAfter ?? 30) } });
  g[LANE] = (g[LANE] ?? 0) + 1;
  try {
    await new Promise((r) => setImmediate(r));   // people waiting for a page go first
    return await make();
  } finally { g[LANE]!--; }
}

/** Two lists crossed: every `row` with every `col`, rows first in order (a place, then all its pages). */
export const crossed = (name: string, rows: { count: number }, cols: { count: number }, at: (row: number, col: number) => string | null, lastmod?: string | null): PagePart =>
  ({ name, count: rows.count * cols.count, url: (i) => at(Math.floor(i / cols.count), i % cols.count), lastmod });
