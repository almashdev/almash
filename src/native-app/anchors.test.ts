import test from 'node:test';
import assert from 'node:assert/strict';
import { anchorIndex, localAnchor, splitHash } from './anchors.ts';
test('split and local anchors', () => {
  assert.deepEqual(splitHash('/pricing#faq'), { path: '/pricing', hash: 'faq' });
  assert.equal(localAnchor('#faq', '/pricing'), 'faq');
  assert.equal(localAnchor('/pricing#faq', '/pricing?x=1'), 'faq');
  assert.equal(localAnchor('/other#faq', '/pricing'), null);
  assert.equal(localAnchor('/pricing', '/pricing'), null);
});
test('anchor index with a title offset', () => {
  const blocks = [{ t: 'p', text: 'a' }, { t: 'h2', text: 'b', id: 'faq' }] as never;
  assert.equal(anchorIndex(blocks, 'faq', 1), 2);
  assert.equal(anchorIndex(blocks, 'nope'), -1);
});
