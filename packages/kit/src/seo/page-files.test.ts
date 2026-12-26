import { describe, expect, it } from 'vitest';
import { crossed, filePages, fileResponse, fileTotal, indexNames, indexResponse, indexTotal, sitemapLane, type PagePart } from './page-files.ts';
import { locsOf } from './sitemap.ts';

const run = (name: string, count: number): PagePart => ({ name, count, url: (i) => `/${name}/${i}` });
const parts = [run('base', 3), run('in-place', 25), run('none', 0)];

describe('sitemap files worked out from their number', () => {
  it('names every page once, across files and indexes', () => {
    const size = 10, files = 2;
    expect(fileTotal(parts, size)).toBe(4);
    expect(indexTotal(parts, { size, files })).toBe(2);
    const names = [1, 2].flatMap((n) => indexNames(parts, n, { size, files })!);
    expect(names).toEqual(['base-1.xml', 'in-place-1.xml', 'in-place-2.xml', 'in-place-3.xml']);
    const all = names.flatMap((n) => filePages(parts, n, size)!.paths);
    expect(all).toHaveLength(28);
    expect(new Set(all).size).toBe(28);
  });
  it('has no file and no index past the end, and none for a wrong name', () => {
    for (const n of ['base-2.xml', 'base-0.xml', 'none-1.xml', 'x-1.xml', 'base-1', 'base-01.xml', 'in-1.xml']) expect(filePages(parts, n, 10), n).toBeNull();
    expect(indexNames(parts, 3, { size: 10, files: 2 })).toBeNull();
    expect(indexNames(parts, 0)).toBeNull();
    expect(fileResponse('https://a.example.test', parts, 'base-9.xml').status).toBe(404);
  });
  it('leaves out a number that has no page', () => {
    expect(filePages([{ name: 'p', count: 4, url: (i) => (i % 2 ? null : `/p/${i}`) }], 'p-1.xml')!.paths).toEqual(['/p/0', '/p/2']);
  });
  it('crosses rows and columns, a row at a time', () => {
    const p = crossed('x', { count: 2 }, { count: 3 }, (r, c) => `/${r}/${c}`);
    expect(Array.from({ length: p.count }, (_, i) => p.url(i))).toEqual(['/0/0', '/0/1', '/0/2', '/1/0', '/1/1', '/1/2']);
  });
  it('answers an index with the brand\'s own files first', async () => {
    const r = indexResponse('https://a.example.test', parts, 1, { first: ['/sitemaps/hubs.xml'] });
    expect(locsOf(await r.text())).toEqual(['hubs', 'base-1', 'in-place-1'].map((x) => `https://a.example.test/sitemaps/${x}.xml`));
    expect(r.headers.get('cache-control')).toContain('s-maxage=86400');
  });
  it('makes two files at once and tells the third to come back, then opens again after a failure', async () => {
    let go = (): void => {}; const wait = new Promise<void>((r) => { go = r; });
    const slow = () => sitemapLane(async () => { await wait; return new Response('ok'); });
    const a = slow(), b = slow(), c = await slow();
    expect(c.status).toBe(503); expect(c.headers.get('retry-after')).toBe('30');
    go(); expect((await a).status).toBe(200); expect((await b).status).toBe(200);
    await expect(sitemapLane(() => { throw new Error('x'); })).rejects.toThrow('x');
    expect((await sitemapLane(() => new Response('ok'))).status).toBe(200);
  });
});
