import { describe, expect, it } from 'vitest';
import { describeCounts, pageCounts, shortCount } from './counts.ts';

describe('page counts', () => {
  it('shortens numbers', () => {
    expect(shortCount(950)).toBe('950');
    expect(shortCount(1_234_567)).toBe('1.2M');
    expect(shortCount(25_000_000_000)).toBe('25B');
  });
  it('counts sitemap files from the limit and describes the brand', () => {
    const c = pageCounts('demo', { addressable: 3.1e9, sitemapUrls: 120_000 });
    expect(c.sitemapFiles).toBe(3);
    expect(describeCounts(c)).toBe('demo: 3.1B addressable, 120K in 3 sitemap files');
  });
});
