import test from 'node:test';
import assert from 'node:assert/strict';
import { amountField } from './amounts.ts';

test('a comma amount in a website form is put right, and everything else is left alone', () => {
  const cases: Record<string, string | null> = { '12,50': '12.50', ',50': '.50', '$1,250': '1250', '1,250.50': '1250.50', '1,234,567': '1234567', '-5,25': '-5.25', '$40': '40', '12.50': null, '1250': null, '': null, '1,2,3': null, '5, 10': null, 'about 5,50': null, ',': null };
  for (const [typed, want] of Object.entries(cases)) assert.equal(amountField(typed), want, typed);
});
