// REQ-155: every page of a site is told to Bing once, in the order of its sitemaps, over as many days as it takes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextPages, type Place } from './offer-walk.ts';

const o = 'https://shop.example.test', urls = (...p: string[]) => p.map((x) => `<url><loc>${o}${x}</loc></url>`).join('');
const site = (): Record<string, string> => ({
  [`${o}/robots.txt`]: `User-agent: *\nDisallow: /admin\n\nSitemap: ${o}/core.xml\nSitemap: ${o}/index.xml\nSitemap: https://other.example.test/sitemap.xml\n`,
  [`${o}/core.xml`]: `<urlset>${urls('/', '/a', '/b?x=1&amp;y=2')}<url><loc>https://other.example.test/no</loc></url></urlset>`,
  [`${o}/index.xml`]: `<sitemapindex><sitemap><loc>${o}/core.xml</loc></sitemap><sitemap><loc>${o}/g-1.xml</loc></sitemap><sitemap><loc>${o}/g-2.xml</loc></sitemap></sitemapindex>`,
  [`${o}/g-1.xml`]: `<urlset>${urls('/g1', '/g2', '/g3')}</urlset>`, [`${o}/g-2.xml`]: `<urlset>${urls('/g4')}</urlset>`
});
const start: Place = { file: null, file_no: 0, pos: 0 };
const reader = (s: Record<string, string>) => async (u: string) => { const x = s[u]; if (x === undefined) throw new Error(`no ${u}`); return x; };

test('day by day, every page once and none of another site', async () => {
  const got: string[] = []; let at = start, end = false, days = 0;
  while (!end) { const w = await nextPages(o, at, 2, reader(site())); assert.ok(w.paths.length <= 2); got.push(...w.paths); at = w.to; end = w.end; days++; }
  assert.deepEqual(got, ['/', '/a', '/b?x=1&y=2', '/g1', '/g2', '/g3', '/g4']);
  assert.equal(days, 4);
});

test('a list that grew in front keeps the place, and a file that is gone gives its place to the next', async () => {
  const { to } = await nextPages(o, start, 4, reader(site()));
  assert.deepEqual(to, { file: `${o}/g-1.xml`, file_no: 1, pos: 1 });
  const grown = site(); grown[`${o}/index.xml`] = grown[`${o}/index.xml`]!.replace('<sitemapindex>', `<sitemapindex><sitemap><loc>${o}/new.xml</loc></sitemap>`);
  assert.deepEqual((await nextPages(o, to, 2, reader(grown))).paths, ['/g2', '/g3']);
  const less = site(); less[`${o}/index.xml`] = less[`${o}/index.xml`]!.replace(`<sitemap><loc>${o}/g-1.xml</loc></sitemap>`, '');
  assert.deepEqual((await nextPages(o, to, 9, reader(less))).paths, ['/g4']);
});

test('few files a minute, and a file that does not open stops the walk', async () => {
  const w = await nextPages(o, start, 99, reader(site()), 2);
  assert.deepEqual([w.paths.length, w.end, w.to.file], [6, false, `${o}/g-2.xml`]);
  const broken = site(); delete broken[`${o}/g-1.xml`];
  await assert.rejects(nextPages(o, start, 99, reader(broken)), /no .*g-1/);
  const cut = site(); cut[`${o}/g-1.xml`] = cut[`${o}/g-1.xml`]!.slice(0, 60);
  await assert.rejects(nextPages(o, start, 99, reader(cut)), /g-1\.xml came empty or cut off/);
  const empty = site(); empty[`${o}/index.xml`] = '<sitemapindex></sitemapindex>';
  await assert.rejects(nextPages(o, start, 99, reader(empty)), /index\.xml came empty or cut off/);
  await assert.rejects(nextPages(o, start, 9, async () => 'User-agent: *'), /names no sitemap/);
});
