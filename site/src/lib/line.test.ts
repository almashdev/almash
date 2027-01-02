import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lineE164 } from './line.ts';

test('the shared line is E.164 however it was typed, and null when it is not set', () => {
  for (const typed of ['+1 416-555-0100', '(416) 555-0100', '14165550100']) assert.equal(lineE164(typed), '+14165550100');
  for (const none of ['', null, undefined, '555']) assert.equal(lineE164(none), null);
});
