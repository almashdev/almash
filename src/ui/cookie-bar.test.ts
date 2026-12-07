import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cookieMode, cookieSeconds } from './cookie-bar-logic.ts';

test('a listed region gets a notice; an unknown place or another region is asked first', () => {
  assert.equal(cookieMode('CA-ON', ['CA']), 'notice');
  assert.equal(cookieMode('CA', ['CA']), 'notice');
  assert.equal(cookieMode('CA-ON', ['CA-ON']), 'notice');
  assert.equal(cookieMode('DE', ['CA']), 'ask');
  assert.equal(cookieMode(null, ['CA']), 'ask');
  assert.equal(cookieMode('CA', undefined), 'ask');
});
test('the bar never lingers', () => {
  assert.equal(cookieSeconds('ask'), 8);
  assert.equal(cookieSeconds('notice'), 5);
  assert.equal(cookieSeconds('notice', 1), 3);
  assert.equal(cookieSeconds('notice', 30), 6);
});
