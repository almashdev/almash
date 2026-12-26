import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comparePages, pageSections, sharedShare, siteBlocks } from './shared-text.ts';

const page = (town: string, fact: string) => `<html><body><header>Menu</header><main><h1>Tents in ${town}</h1><p>${fact}</p><h2>How it works</h2><p>Send a request, agree on a time and pick it up.</p><script>var x = 'no'</script></main><footer>Foot</footer></body></html>`;

test('only the main content counts, one part for each h2, and tags split words', () => {
  assert.deepEqual(pageSections(page('Ajax', 'Rain &amp; sun<br>today')), ['tents in ajax rain & sun today', 'how it works send a request, agree on a time and pick it up.']);
});

test('the share is of the first page\'s phrases', () => {
  assert.equal(sharedShare('one two three four', 'one two three four five six'), 1);
  assert.equal(sharedShare('one two three four', 'one two three nine'), 0.5);
  assert.equal(sharedShare('one two', 'one two'), 0);
});

test('a block on most kinds of page is the site\'s, not the page\'s own text', () => {
  const how = 'how it works send a request, agree on a time and pick it up.';
  const pages = ['a', 'a', 'b', 'b', 'c', 'c'].map((kind, i) => ({ kind, sections: [`own words of page ${i} here`, how] }));
  assert.deepEqual([...siteBlocks(pages)], [how]);
  assert.equal(siteBlocks(pages.slice(0, 4)).size, 0);
  const x = { path: '/x', sections: pageSections(page('Ajax', 'The lake shore park has forty fire pits for campers')) };
  const y = { path: '/y', sections: pageSections(page('Milton', 'Escarpment trails start behind the old quarry road')) };
  assert.equal(comparePages(x, y, new Set([how])).own, 0);
  assert.ok(comparePages(x, y).whole > 0.4);
});
