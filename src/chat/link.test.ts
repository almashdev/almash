import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chatInAddress } from './link.ts';

test('an alert link opens its own chat, anything else opens the list', () => {
  const id = '3f0c1d2e-1111-4222-8333-444455556666';
  assert.equal(chatInAddress(`?c=${id}`), id);
  assert.equal(chatInAddress(`?x=1&c=${id.toUpperCase()}`), id);
  for (const s of ['', '?c=', '?c=12', "?c=' or 1=1", `?chat=${id}`]) assert.equal(chatInAddress(s), null);
});
