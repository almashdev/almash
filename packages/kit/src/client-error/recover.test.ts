import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recoveryFor, tellIfStale, STALE_BUILD } from './recover.ts';

test('a stale server action or chunk reloads once in 10 minutes at most', () => {
  const now = 1_000_000_000;
  assert.equal(recoveryFor({ message: 'Server Action "abc" was not found on the server.' }, 0, now), 'reload');
  assert.equal(recoveryFor({ message: 'ChunkLoadError: Loading chunk 12 failed.' }, 0, now), 'reload');
  assert.equal(recoveryFor({ message: 'Minified React error #441' }, 0, now), 'reload');
  assert.equal(recoveryFor({ message: 'Failed to find Server Action "x"' }, now - 9 * 60_000, now), 'none');
  assert.equal(recoveryFor({ message: 'Cannot read properties of undefined' }, 0, now), 'none');
  assert.ok(STALE_BUILD.test('UnrecognizedActionError'));
  assert.equal(tellIfStale(new Error('Server Action "x" was not found')), false); // no window in Node: nothing opens
});
