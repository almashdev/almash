import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NUDGES, nudgeAllowed, nudgeWait } from './nudge-plan.ts';

test('the chat speaks first up to four times in a visit: after 45 seconds, then 2, 4 and 6 minutes after the one before', () => {
  const start = 1_000_000;
  assert.equal(nudgeWait({ start, n: 0, last: 0 }, start), 45_000);
  assert.equal(nudgeWait({ start, n: 0, last: 0 }, start + 60_000), 0, 'the next page does not start the wait again');
  assert.deepEqual([1, 2, 3].map((n) => nudgeWait({ start, n, last: start }, start)), [120_000, 240_000, 360_000]);
  assert.equal(nudgeWait({ start, n: NUDGES, last: start }, start + 9e6), null);
  assert.equal(nudgeWait({ start, n: 1, last: start, done: true }, start + 9e6), null, 'No thanks ends it');
});
test('never in a portal, and never while somebody signs in, books, pays or signs', () => {
  for (const p of ['/', '/services/window-cleaning', '/places/toronto', '/bookshelf-rental']) assert.equal(nudgeAllowed(p), true, p);
  for (const p of ['/staff', '/account/rentals', '/book/loft', '/checkout', '/items/12/book', '/sign-in', '/offer/abc', '/admin/agents']) assert.equal(nudgeAllowed(p), false, p);
});
