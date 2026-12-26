import assert from 'node:assert/strict';
import test from 'node:test';
import { foldRows } from './form-rows.ts';

test('rows open one at a time, a filled row is never hidden, and the button goes when the last row is open', () => {
  const lines = { add: 'Add a line', open: 1, rows: [['n0', 'p0'], ['n1', 'p1'], ['n2', 'p2']] }, blank = { n0: '', p0: '', n1: '', p1: '', n2: '', p2: '' };
  assert.deepEqual([...foldRows([lines], [], blank, blank).hidden], ['n1', 'p1', 'n2', 'p2']);
  assert.deepEqual(foldRows([lines], [1], blank, blank), { hidden: new Set(['n2', 'p2']), after: ['p1'] });
  assert.deepEqual(foldRows([lines], [], blank, { ...blank, n2: 'Launch plan' }), { hidden: new Set(), after: [null] });
});
