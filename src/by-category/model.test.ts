import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kindBlock, kindLine, type Kind } from './model.ts';

const k = (o: Partial<Kind>): Kind => ({ code: 'tee', label: 'T-shirt', open: true, from_cents: 1250, per: 'each', href: '/product/t-shirt', ...o });
test('the price line: known, not known yet, nothing to sell', () => {
  assert.equal(kindLine(k({})), 'From $12.50 each');
  assert.equal(kindLine(k({ from_cents: 120000, per: undefined })), 'From $1,200');
  assert.equal(kindLine(k({ from_cents: null })), 'We confirm the price first');
  assert.equal(kindLine(k({ open: false })), 'Nothing available right now');   // never a price for what cannot be sold
});
test('in the app a kind with nothing to sell cannot be pressed', () => {
  const b = kindBlock([k({ line: 'We pick the brand' }), k({ code: 'hat', label: 'Hat', open: false })], 'Pick a kind') as { items: { to?: unknown; detail?: string }[] };
  assert.deepEqual(b.items.map((i) => [i.to ?? null, i.detail]), [['/product/t-shirt', 'We pick the brand. From $12.50 each'], [null, 'Nothing available right now']]);
});
