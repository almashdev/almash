import assert from 'node:assert/strict';
import test from 'node:test';
import { owedBlocks, owedDue, owedTotal, type OwedRow } from './owed.ts';

const money = (c: number) => `$${(c / 100).toFixed(2)}`, day = (d: string) => d;
const a: OwedRow = { key: 'a', title: 'Order 12', cents: 1250, currency: 'CAD', dueOn: '2026-12-30' };
const b: OwedRow = { key: 'b', title: 'Invoice 4', cents: 500, currency: 'cad', dueOn: '2026-12-01', overdue: true, how: 'Your payment is being checked.' };

test('the total is there for two rows or more, in one currency', () => {
  assert.equal(owedTotal([]), null);
  assert.equal(owedTotal([a]), null);
  assert.deepEqual(owedTotal([a, b]), { cents: 1750, currency: 'CAD' });
  assert.equal(owedTotal([a, { ...b, currency: 'USD' }]), null);
});
test('a due day says when it has passed', () => {
  assert.equal(owedDue(a, day), 'Due 2026-12-30');
  assert.equal(owedDue(b, day), 'Overdue since 2026-12-01');
  assert.equal(owedDue({ ...a, dueOn: null }, day), '');
});
test('in the app: nothing owed draws nothing, and a row with its own words has no button', () => {
  const o = { money, day, to: (r: OwedRow) => `/pay/${r.key}` };
  assert.deepEqual(owedBlocks([], o), []);
  const [panel] = owedBlocks([a, b], o);
  assert.ok(panel?.t === 'panel');
  assert.equal(panel.title, 'Still to pay: $17.50');
  assert.deepEqual(panel.blocks.filter((x) => x.t === 'button'), [{ t: 'button', label: 'Pay $12.50', kind: 'primary', to: '/pay/a' }]);
});
