import assert from 'node:assert/strict';
import { it } from 'node:test';
import { keepsPlace, pageRefuses } from './keep-place.ts';

it('a sent form keeps its place, unless the page has something to say or is another page (REQ-135)', () => {
  const sent = { path: '/staff/turnovers/1', y: 494, at: 1000 }, now = { path: sent.path, y: 129, at: 1070, news: false };
  assert.equal(keepsPlace(sent, now), true);
  assert.equal(keepsPlace(sent, { ...now, news: true }), false);
  assert.equal(keepsPlace(sent, { ...now, path: '/staff' }), false);
  assert.equal(keepsPlace(sent, { ...now, y: 600 }), false);
  assert.equal(keepsPlace(sent, { ...now, at: 12_000 }), false);
  assert.equal(keepsPlace(null, now), false);
});

it('the same refusal twice in a row counts each time when the address says so (REQ-135)', () => {
  for (const s of ['?error=1', '?a=1&problem=x', '?ok=0', '?ok=0&m=Choose']) assert.equal(pageRefuses(s), true, s);
  for (const s of ['', '?ok=1&m=Saved', '?ok=01', '?book=0', '?tab=error']) assert.equal(pageRefuses(s), false, s);
});
