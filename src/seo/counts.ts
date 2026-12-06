// One shape for "how many SEO pages does this brand have", so every brand reports the same figures.
// `addressable` is every address the grammar can build on demand; `sitemap` is what the sitemap indexes list.
export interface PageCounts { brand: string; addressable: number; sitemapUrls: number; sitemapFiles: number; indexable: number }

export const FILE_LIMIT = 50_000;

/** Build the report. `indexable` defaults to the sitemap total (the pages we ask Google to index). */
export function pageCounts(brand: string, c: { addressable: number; sitemapUrls: number; sitemapFiles?: number; indexable?: number }): PageCounts {
  const files = c.sitemapFiles ?? Math.ceil(c.sitemapUrls / FILE_LIMIT);
  return { brand, addressable: Math.max(0, Math.round(c.addressable)), sitemapUrls: Math.max(0, Math.round(c.sitemapUrls)), sitemapFiles: files, indexable: c.indexable ?? Math.round(c.sitemapUrls) };
}

/** 1234567 becomes "1.2M", 2.5e10 becomes "25B". */
export function shortCount(n: number): string {
  const f = (v: number, s: string) => `${Number.isInteger(v) || v >= 100 ? Math.round(v) : v.toFixed(1).replace(/\.0$/, '')}${s}`;
  if (n >= 1e12) return f(n / 1e12, 'T');
  if (n >= 1e9) return f(n / 1e9, 'B');
  if (n >= 1e6) return f(n / 1e6, 'M');
  if (n >= 1e3) return f(n / 1e3, 'K');
  return String(n);
}

export const describeCounts = (c: PageCounts): string => `${c.brand}: ${shortCount(c.addressable)} addressable, ${shortCount(c.sitemapUrls)} in ${c.sitemapFiles} sitemap files`;
