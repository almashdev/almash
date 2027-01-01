import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DOUBLE_PRESS_MS, onePress } from './one-press.ts';

test('a double press sends a form once; another button, another form or a later press is sent', () => {
  const again = onePress(), form = {}, other = {}, send = {}, draft = {};
  assert.equal(again(form, send, 1000), false, 'the first press');
  assert.equal(again(form, send, 1150), true, 'the second press of a double press');
  assert.equal(again(form, draft, 1200), false, 'another button of the form');
  assert.equal(again(other, send, 1210), false, 'another form');
  assert.equal(again(form, draft, 1200 + DOUBLE_PRESS_MS), false, 'tried again a moment later');
});
