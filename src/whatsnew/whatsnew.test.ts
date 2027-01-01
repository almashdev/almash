import test from 'node:test';
import assert from 'node:assert/strict';
import { atEnd, checkNotes, markSeen, pickRelease, prettyDate, type ReleaseNote } from './notes.ts';

const n = (release: string, date: string): ReleaseNote => ({ release, date, summary: 'Faster pages.', items: ['One thing'] });

test('every unseen note opens, newest first, and nothing opens once all are seen', () => {
  const r1 = n('r1', '2026-11-01'), r3 = n('r3', '2026-12-05'), r2 = n('r2', '2026-11-20');
  const notes = [r1, r3, r2];
  assert.deepEqual(pickRelease(notes, []), { latest: { ...r3, older: [r2, r1] }, autoOpen: true });
  assert.deepEqual(pickRelease(notes, ['r1', 'r2']), { latest: r3, autoOpen: true });
  assert.deepEqual(pickRelease(notes, ['r3', 'r1']), { latest: r2, autoOpen: true }, 'a late note with an older date is not missed');
  assert.deepEqual(pickRelease(notes, ['r1', 'r2', 'r3']), { latest: r3, autoOpen: false });
  assert.equal(pickRelease([], []), null);
});
test('the end is reached by scrolling, or at once when the notes fit', () => {
  assert.equal(atEnd({ scrollTop: 0, clientHeight: 400, scrollHeight: 400 }), true);
  assert.equal(atEnd({ scrollTop: 0, clientHeight: 400, scrollHeight: 900 }), false);
  assert.equal(atEnd({ scrollTop: 498.6, clientHeight: 400, scrollHeight: 900 }), true);
  assert.equal(atEnd({ scrollTop: 0, clientHeight: 0, scrollHeight: 0 }), false, 'a closed dialog has no size');
});
test('two notes on one day: the higher id is newer', () => {
  assert.equal(pickRelease([n('r2', '2026-12-05'), n('r3', '2026-12-05')], [])!.latest.release, 'r3');
});
test('checkNotes accepts a good list and names every problem', () => {
  assert.deepEqual(checkNotes([n('r1', '2026-11-01')]), []);
  const bad = checkNotes([n('R 1', '11/01'), { release: 'r2', date: '2026-11-01', summary: ' ', items: [] }, n('r2', '2026-11-02'), { release: 'r4', date: '2026-11-01', summary: `a ${String.fromCharCode(0x2014)} b`, items: ['x'] }]);
  assert.equal(bad.length, 6);
});
test('prettyDate', () => { assert.equal(prettyDate('2026-12-05'), 'December 5, 2026'); assert.equal(prettyDate('soon'), 'soon'); });
test('dismissed notes are saved in one call when the brand takes them all', () => {
  const one: string[] = [], all: string[][] = [];
  markSeen(['r3', 'r2'], (r) => one.push(r), (r) => all.push(r));
  assert.deepEqual([one, all], [[], [['r3', 'r2']]]);
  markSeen(['r3', 'r2'], (r) => one.push(r));
  assert.deepEqual(one, ['r3', 'r2']);
});

test('it waits on a page where something is under way, and on the business\'s own pages (REQ-112)', async () => {
  const { mustWait } = await import('./notes.ts');
  for (const p of ['/offer/abc', '/staff/offers/12', '/sign/x', '/account/orders/4/pay', '/checkout', '/account/verify?x=1', '/staff/check-ins/9', '/staff/handover']) assert.equal(mustWait(p), true, p);
  for (const p of ['/staff', '/staff/offers', '/staff/quotes', '/admin/payouts', '/staff/signals', '/staff/check-ins', '/account/bookings']) assert.equal(mustWait(p), false, p);
  assert.equal(mustWait('/staff/jobs/7', ['/staff/jobs/']), true);
  assert.equal(mustWait('/staff/jobsheet', ['/staff/jobs']), false);
});
