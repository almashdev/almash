import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NUDGES, nudgeAllowed, nudgeButton, nudgeCovers, nudgeWait } from './nudge-plan.ts';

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

test('the bubble gives way to a field or a send button it would lie over, and only to that', () => {
  const bubble = { left: 100, top: 500, right: 370, bottom: 650 }, at = (left: number, top: number, w = 120, h = 44) => ({ left, top, right: left + w, bottom: top + h });
  assert.equal(nudgeCovers(bubble, [at(20, 480)]), true, 'a button half under it');
  assert.equal(nudgeCovers(bubble, [at(0, 440), at(20, 650), at(370, 520)]), false, 'above, below and beside it');
  assert.equal(nudgeCovers(bubble, [at(150, 550, 0, 0)]), false, 'a field that is not shown');
});

test("the page's own button counts, also as a link; a text link and a whole card do not", () => {
  assert.equal(nudgeButton(48, 'rgb(0, 120, 120)', 0), true, 'filled');
  assert.equal(nudgeButton(48, 'oklch(0.52 0.11 193)', 0), true, 'filled, in a newer colour');
  assert.equal(nudgeButton(48, 'rgba(0, 0, 0, 0)', 1), true, 'only a border');
  assert.equal(nudgeButton(48, 'rgba(0, 0, 0, 0)', 0), false, 'a link in a list');
  assert.equal(nudgeButton(320, 'rgb(255, 255, 255)', 1), false, 'a card');
});
