// REQ-153: what counts as a fault when a crawler reads our site, and the fixed questions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isIndex, opens, pageFaults, siteFaults, sitemapsOf, spread, type Got, type Site } from './found-check.ts';
import { FOUND_QUESTIONS } from '../content/found-questions.ts';

const page = (o: { head?: string; facts?: string; robots?: string } = {}): Got => ({ url: 'https://shop.example.test/', status: 200, robots: o.robots, body: `<html><head><title>Shop</title>${o.head ?? ''}</head><body>${o.facts ?? '<script type="application/ld+json">{"a":1}</script>'}</body></html>` });
const text = (body: string, status = 200): Got => ({ url: 'https://shop.example.test/x', status, body });
const good: Site = {
  home: page(), asCrawlers: [['GPTBot', page()], ['bingbot', page()]], robots: text('User-agent: *\nDisallow: /admin\n\nSitemap: https://shop.example.test/sitemap.xml\n'), llms: text('# Shop\n'), indexnow: text('shop-example-test-indexnow'),
  sitemaps: [['https://shop.example.test/sitemap.xml', text('<loc>https://shop.example.test/a</loc><loc>https://shop.example.test/b</loc>')]], files: [], pages: [['https://shop.example.test/a', page()]]
};
const faults = (o: Partial<Site>) => siteFaults({ ...good, ...o }).faults;

test('a good site has no fault and its addresses are counted', () => assert.deepEqual(siteFaults(good), { addresses: 2, faults: [] }));

test('each thing that hides a site is said in words', () => {
  assert.deepEqual(faults({ home: null }), ['The home page does not answer.']);
  assert.deepEqual(faults({ home: text('', 502) }), ['The home page answers 502.']);
  assert.deepEqual(faults({ asCrawlers: [['GPTBot', text('', 403)], ['bingbot', page()]] }), ['The home page is closed to GPTBot.']);
  assert.deepEqual(faults({ robots: text('User-agent: GPTBot\nDisallow: /\nSitemap: x') }), ['robots.txt closes the whole site to a crawler.']);
  assert.deepEqual(faults({ llms: text('', 404) }), ['llms.txt answers 404.']);
  assert.deepEqual(faults({ llms: text('<html>') }), ['llms.txt has no text.']);
  assert.match(faults({ indexnow: text('Not found') }).join(), /indexnow\.txt has no key/);
  assert.deepEqual(faults({ sitemaps: [] }), ['robots.txt names no sitemap.']);
  assert.deepEqual(faults({ sitemaps: [['https://shop.example.test/sitemap.xml', text('<urlset/>')]] }), ['The sitemap /sitemap.xml is empty.']);
  assert.deepEqual(faults({ files: [['https://shop.example.test/sitemap.xml?file=2', text('', 404)]] }), ['The sitemap /sitemap.xml?file=2 answers 404.']);
  assert.deepEqual(faults({ sitemaps: [['https://shop.example.test/sitemap.xml', text('<loc>/a</loc>')]] }), ['The sitemap /sitemap.xml lists an address that is not whole.']);
  assert.deepEqual(faults({ pages: [['https://shop.example.test/a', text('', 404)]] }), ['The page /a is in the sitemap and answers 404.']);
});

test('a page that tells search engines to leave it out is caught in the page and in its header', () => {
  const u = 'https://shop.example.test/a', say = ['The page /a is in the sitemap and tells search engines to leave it out.'];
  assert.deepEqual(pageFaults(u, page({ head: '<meta name="robots" content="noindex, follow"/>' })), say);
  assert.deepEqual(pageFaults(u, page({ head: '<meta content="noindex" name="robots">' })), say);
  assert.deepEqual(pageFaults(u, page({ robots: 'noindex' })), say);
  assert.deepEqual(pageFaults(u, page({ head: '<meta name="description" content="noindex is a word">' })), []);
  assert.deepEqual(pageFaults(u, page({ facts: '' })), ['The page /a has no structured facts.']);
  assert.deepEqual(pageFaults(u, page({ facts: '<script type="application/ld+json">{oops</script>' })), ['The structured facts on /a cannot be read.']);
});

test('sitemaps and samples', () => {
  assert.deepEqual(['https://a.test/x', '/x', 'http://a.test/x', 'https://'].map(opens), [true, false, false, false]);
  assert.deepEqual([isIndex('<?xml version="1.0"?><sitemapindex xmlns="x">'), isIndex('<urlset>')], [true, false]);
  assert.deepEqual(sitemapsOf('Sitemap: https://a.test/1.xml\nsitemap:https://a.test/2.xml'), ['https://a.test/1.xml', 'https://a.test/2.xml']);
  assert.deepEqual(spread(['a', 'b', 'c', 'd', 'e'], 3), ['a', 'c', 'e']);
  assert.deepEqual(spread(['a'], 3), ['a']);
  assert.deepEqual(spread([], 3), []);
});

test('ten questions each, the same words as docs/seo/found-online.md', () => {
  const doc = readFileSync(new URL('../../../docs/seo/found-online.md', import.meta.url), 'utf8');
  for (const [b, q] of Object.entries(FOUND_QUESTIONS)) { assert.equal(q.length, 10, b); assert.ok(doc.includes(q.map((x, i) => `${i + 1}. ${x}`).join('\n')), b); }
});
