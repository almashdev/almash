import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitsPill } from './fits-pill.ts';

test('a short confirmation goes in the pill; a long one or one a person copies stays on the page (REQ-095)', () => {
  assert.ok(fitsPill('Saved.'));
  assert.ok(fitsPill('Your choices are saved. We send one email a day.'));
  for (const t of ['x '.repeat(56), 'Your code is SAVE-10. Enter it at checkout.', 'Copy this link now: https://a.example.test/i/1', 'New key: ak_live_example', 'Copy it: 0123456789abcdef01234567']) assert.ok(!fitsPill(t), t);
});
