import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveOpen } from './portal-open.ts';

const portals = [{ id: 'a', tabs: [{ id: 'x' }, { id: 'y' }] }, { id: 'b', tabs: [{ id: 'z' }] }];
test('resolveOpen picks the portal and tab', () => {
  assert.deepEqual(resolveOpen(portals, { portal: 'a', tab: 'y', n: 1 }), { pid: 'a', tid: 'y' });
  assert.deepEqual(resolveOpen(portals, { portal: 'b', tab: 'nope', n: 2 }), { pid: 'b', tid: '' });
  assert.equal(resolveOpen(portals, { portal: 'c', n: 3 }), null);
});
