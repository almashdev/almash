import assert from 'node:assert/strict';
import { it } from 'node:test';
import { keepsPlace } from './keep-place.ts';

it('a sent form keeps its place, unless the page has something to say or is another page (REQ-135)', () => {
  const sent = { path: '/staff/turnovers/1', y: 494, at: 1000 }, now = { path: sent.path, y: 129, at: 1070, news: false };
  assert.equal(keepsPlace(sent, now), true);
  assert.equal(keepsPlace(sent, { ...now, news: true }), false);
  assert.equal(keepsPlace(sent, { ...now, path: '/staff' }), false);
  assert.equal(keepsPlace(sent, { ...now, y: 600 }), false);
  assert.equal(keepsPlace(sent, { ...now, at: 12_000 }), false);
  assert.equal(keepsPlace(null, now), false);
});
