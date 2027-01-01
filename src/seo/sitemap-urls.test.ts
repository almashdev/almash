import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error a plain script of the kit's bin folder
import { sitemapUrls } from '../../bin/sitemap-urls.mjs';

test('a sitemap refused once after a deploy is asked for again; one that stays refused gives no page and says why', async () => {
  const site = (refused: number) => { let n = 0; return async (u: string) => (u.endsWith('/sitemap.xml') ? (n++ < refused ? new Response('', { status: 503 }) : new Response('<urlset><url><loc>https://x.test/a</loc></url></urlset>')) : new Response('', { status: 404 })); };
  const said: string[] = []; const now = (f: () => void) => { f(); return 0; };
  const m = [mock.method(console, 'error', (t: string) => { said.push(t); }), mock.method(globalThis, 'setTimeout', ((f: () => void, ms: number) => (ms < 60000 ? now(f) : 0)) as never)];
  const was = globalThis.fetch;
  try {
    globalThis.fetch = site(1) as never; assert.deepEqual(await sitemapUrls('https://x.test'), ['https://x.test/a']);
    globalThis.fetch = site(9) as never; assert.deepEqual(await sitemapUrls('https://x.test'), []);
  } finally { globalThis.fetch = was; m.forEach((x) => x.mock.restore()); }
  assert.equal(said.length, 4); assert.match(said[0]!, /503/);
});
