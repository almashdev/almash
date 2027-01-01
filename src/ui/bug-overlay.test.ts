import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tabTop } from './bug-overlay.ts';

test('the Report a bug tab of a phone stands outside the pop-up', () => {
  assert.equal(tabTop({ top: 315, bottom: 527 }, 390, 844), 267);
  assert.equal(tabTop({ top: 10, bottom: 500 }, 390, 844), 504);
  assert.equal(tabTop({ top: 10, bottom: 834 }, 390, 844), undefined);
  assert.equal(tabTop({ top: 315, bottom: 527 }, 1440, 900), undefined);
});
