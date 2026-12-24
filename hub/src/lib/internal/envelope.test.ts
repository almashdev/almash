import { test } from 'node:test';
import assert from 'node:assert/strict';
import { envelopeBody } from './envelope.ts';
import { exchangeCode } from '../../../../packages/kit/src/sso/flow.ts';

// The kit's own reader against the hub's own answer: a fake hub with a different shape hid that staff could not sign in.
test('a business reads the assertion out of the answer the hub really sends', async () => {
  const code = 'a'.repeat(43);
  assert.equal(await exchangeCode(async () => envelopeBody({ assertion: 'x.y.z' }), code), 'x.y.z');
});
test('the session check is readable at the top level and under data', () => {
  const b = envelopeBody({ active: true, role: 'sales' }) as { active?: boolean; data: { active: boolean } };
  assert.equal(b.active, true); assert.equal(b.data.active, true);
});
test('a list stays under data only', () => {
  assert.deepEqual(Object.keys(envelopeBody([1, 2])).sort(), ['as_of', 'data', 'next_cursor']);
});
