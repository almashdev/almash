import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crossed, filePages, fileResponse, fileTotal, indexNames, indexResponse, indexTotal, sitemapLane, type PagePart } from './page-files.ts';
import { locsOf } from './sitemap.ts';

const run = (name: string, count: number): PagePart => ({ name, count, url: (i) => `/${name}/${i}` });
const parts = [run('base', 3), run('in-place', 25), run('none', 0)];

test('names every page once, across files and indexes', () => {
  const size = 10, files = 2;
  assert.equal(fileTotal(parts, size), 4);
  assert.equal(indexTotal(parts, { size, files }), 2);
  const names = [1, 2].flatMap((n) => indexNames(parts, n, { size, files })!);
  assert.deepEqual(names, ['base-1.xml', 'in-place-1.xml', 'in-place-2.xml', 'in-place-3.xml']);
  const all = names.flatMap((n) => filePages(parts, n, size)!.paths);
  assert.equal(all.length, 28);
  assert.equal(new Set(all).size, 28);
});
test('has no file and no index past the end, and none for a wrong name', () => {
  for (const n of ['base-2.xml', 'base-0.xml', 'none-1.xml', 'x-1.xml', 'base-1', 'base-01.xml', 'in-1.xml']) assert.equal(filePages(parts, n, 10), null, n);
  assert.equal(indexNames(parts, 3, { size: 10, files: 2 }), null);
  assert.equal(indexNames(parts, 0), null);
  assert.equal(fileResponse('https://a.example.test', parts, 'base-9.xml').status, 404);
});
test('leaves out a number that has no page', () => {
  assert.deepEqual(filePages([{ name: 'p', count: 4, url: (i) => (i % 2 ? null : `/p/${i}`) }], 'p-1.xml')!.paths, ['/p/0', '/p/2']);
});
test('crosses rows and columns, a row at a time', () => {
  const p = crossed('x', { count: 2 }, { count: 3 }, (r, c) => `/${r}/${c}`);
  assert.deepEqual(Array.from({ length: p.count }, (_, i) => p.url(i)), ['/0/0', '/0/1', '/0/2', '/1/0', '/1/1', '/1/2']);
});
test('answers an index with the brand\'s own files first', async () => {
  const r = indexResponse('https://a.example.test', parts, 1, { first: ['/sitemaps/hubs.xml'] });
  assert.deepEqual(locsOf(await r.text()), ['hubs', 'base-1', 'in-place-1'].map((x) => `https://a.example.test/sitemaps/${x}.xml`));
  assert.match(r.headers.get('cache-control')!, /s-maxage=86400/);
});
test('makes two files at once and tells the third to come back, then opens again after a failure', async () => {
  let go = (): void => {}; const wait = new Promise<void>((r) => { go = r; });
  const slow = () => sitemapLane(async () => { await wait; return new Response('ok'); });
  const a = slow(), b = slow(), c = await slow();
  assert.equal(c.status, 503); assert.equal(c.headers.get('retry-after'), '30');
  go(); assert.equal((await a).status, 200); assert.equal((await b).status, 200);
  await assert.rejects(sitemapLane(() => { throw new Error('x'); }), /x/);
  assert.equal((await sitemapLane(() => new Response('ok'))).status, 200);
});
