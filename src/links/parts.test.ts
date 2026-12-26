import assert from 'node:assert/strict';
import { test } from 'node:test';
import { linkParts } from './parts.ts';

const links = (s: string) => linkParts(s).filter((p) => p.href).map((p) => p.href);
test('addresses become links and no word is lost', () => {
  const s = 'The plan: https://example.test/plan?a=1&b=2#top. Notes (https://example.test/a_(b)) and http://x.test, thanks';
  assert.deepEqual(links(s), ['https://example.test/plan?a=1&b=2#top', 'https://example.test/a_(b)', 'http://x.test']);
  assert.equal(linkParts(s).map((p) => p.text).join(''), s);
});
test('only web addresses: a script, a bare name and plain words stay words', () => {
  for (const s of ['javascript:alert(1)', 'example.test', 'xhttps://a.test', 'https://', '', 'Hello']) assert.deepEqual([links(s), linkParts(s).map((p) => p.text).join('')], [[], s]);
});
