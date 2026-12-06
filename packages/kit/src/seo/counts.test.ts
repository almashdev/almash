import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeCounts, pageCounts, shortCount } from './counts.ts';

test('page counts: shortens numbers', () => {
  assert.equal(shortCount(950), '950');
  assert.equal(shortCount(1_234_567), '1.2M');
  assert.equal(shortCount(25_000_000_000), '25B');
});

test('page counts: counts sitemap files from the limit and describes the brand', () => {
  const c = pageCounts('demo', { addressable: 3.1e9, sitemapUrls: 120_000 });
  assert.equal(c.sitemapFiles, 3);
  assert.equal(describeCounts(c), 'demo: 3.1B addressable, 120K in 3 sitemap files');
});
