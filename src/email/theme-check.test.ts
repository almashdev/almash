import test from 'node:test';
import assert from 'node:assert/strict';
import { themeProblems } from './theme-check.ts';

const ajar = { brand: 'ajar', name: 'Ajar', colour: '#12322B' };

test('an email in its own brand passes', () => {
  assert.deepEqual(themeProblems('<table style="color:#12322b"><tr><td>Ajar</td></tr></table>', ajar), []);
});
test('a missing name, a missing colour and another business are each reported', () => {
  assert.deepEqual(themeProblems('<p style="color:#000">Your Zillions order</p>', ajar), ['the name Ajar is not in the email', 'the brand colour #12322B is not used', 'another business is named: zillions']);
});
