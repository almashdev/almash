import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromOwnPage } from './own-page.ts';

const page = { 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 27_0 like Mac OS X)', 'accept-language': 'en-CA', origin: 'https://shop.example.test', host: 'shop.example.test', 'sec-fetch-site': 'same-origin' };
const ask = (over: Record<string, string>) => fromOwnPage(new Headers({ ...page, ...over }));
test('a browser on the site\'s own page passes, also behind a proxy', () => {
  assert.equal(ask({}), true);
  assert.equal(ask({ host: 'web:3000', 'x-forwarded-host': 'shop.example.test' }), true);
  assert.equal(ask({ 'sec-fetch-site': '' }), true);
});
test('another site, a script, a headless browser and a crawler do not', () => {
  const refused: Record<string, string>[] = [{ origin: 'https://other.example.test' }, { origin: 'null' }, { origin: '' }, { 'sec-fetch-site': 'cross-site' }, { 'user-agent': 'curl/8.0' },
    { 'user-agent': 'Mozilla/5.0 HeadlessChrome/140' }, { 'user-agent': 'Mozilla/5.0 (compatible; Somebot/1.0)' }, { 'accept-language': '' }];
  for (const over of refused) assert.equal(ask(over), false, JSON.stringify(over));
});
