import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultPull, onRelease, pullPhase, resist, trayIndex, type PullConfig } from './pull-actions.ts';

const c: PullConfig = { ...defaultPull, hasSearch: true, actions: [{ id: 'search', label: 'Search' }, { id: 'new', label: 'New' }, { id: 'now', label: 'Now' }] };
const top = { atTop: true, modal: false };

test('never triggers away from the top or inside a modal', () => {
  assert.equal(pullPhase(c, 200, 999, { atTop: false, modal: false }), 'idle');
  assert.equal(pullPhase(c, 200, 999, { atTop: true, modal: true }), 'idle');
});
test('phases by distance and hold', () => {
  assert.equal(pullPhase(c, 20, 0, top), 'pulling');
  assert.equal(pullPhase(c, 80, 0, top), 'refresh');
  assert.equal(pullPhase(c, 160, 100, top), 'refresh');
  assert.equal(pullPhase(c, 160, 300, top), 'tray');
});
test('a list without actions never opens a tray', () => {
  assert.equal(pullPhase({ ...c, actions: [] }, 300, 999, top), 'refresh');
});
test('release outcomes', () => {
  assert.deepEqual(onRelease(c, 'refresh', 90, 0, 300), { kind: 'refresh' });
  assert.deepEqual(onRelease(c, 'pulling', 50, 0, 300), { kind: 'search' });
  assert.deepEqual(onRelease(c, 'pulling', 10, 0, 300), { kind: 'none' });
  assert.deepEqual(onRelease(c, 'tray', 160, 150, 300), { kind: 'action', id: 'new' });
  assert.deepEqual(onRelease({ ...c, hasSearch: false }, 'pulling', 50, 0, 300), { kind: 'none' });
});
test('tray slots clamp', () => {
  assert.equal(trayIndex(-5, 300, 3), 0);
  assert.equal(trayIndex(999, 300, 3), 2);
  assert.equal(trayIndex(10, 0, 3), -1);
});
test('resistance grows slower than the finger', () => {
  assert.ok(resist(100) < 100);
  assert.ok(resist(400) < 220);
  assert.equal(resist(-3), 0);
});
