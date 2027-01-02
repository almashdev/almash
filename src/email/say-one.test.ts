import test from 'node:test';
import assert from 'node:assert/strict';
import { joinDue } from './combine.ts';
import { sayOne } from './say-one.ts';

test('one thing is said as one (REQ-156)', () => {
  for (const [from, to] of [
    ['The link works for 1 days.', 'The link works for 1 day.'],
    ['You earned 1 points', 'You earned 1 point'],
    ['1 points are ready, 1 cards were frozen', '1 point is ready, 1 card was frozen'],
    ['within 1 business days', 'within 1 business day'],
    ['We added 1 Zillions Rewards points.', 'We added 1 Zillions Rewards point.'],
    ['sent to 1 people', 'sent to 1 person'],
    ['1 week(s) more, 2 week(s) less', '1 week more, 2 weeks less'],
    ['It was declined, but nothing was charged..', 'It was declined, but nothing was charged.'],
    ['$2000.00 and $12345', '$2,000.00 and $12,345'],
    ['Revenue: 12000.00 CAD', 'Revenue: 12,000.00 CAD'],
    ['You have 1480 points and 2500 Zillions Rewards points', 'You have 1,480 points and 2,500 Zillions Rewards points'],
    ['<p>Wait 1 hours</p>', '<p>Wait 1 hour</p>']
  ] as const) assert.equal(sayOne(from), to);
});
test('a number that is not one thing stays', () => {
  for (const t of ['11 days', '2.1 days', '$1 points', 'On January 1 hours change', 'Step 1 points the way', '1 day', 'wait...', 'a 1,001 points code', 'https://x.example.test/1 days', 'AR-1 days', '6000.37 USDC', 'In 2027 points end', '$2,000.00', '$60.00', 'order 10042', 'Order #1042 points', 'Booking 1042 CAD', 'From 2027 Rewards points', "1 weeks' notice", '1 sales tax']) assert.equal(sayOne(t), t);
});
test('puts right every email on its way out', () => {
  const r = joinDue([{ to: 'a@example.test', category: 'transactional', attempts: 0, subject: '1 updates', html: '<p><a href="/q?a=$12000">1 days left</a></p>', text: '1 days left' }]);
  assert.deepEqual([r[0]!.row.subject, r[0]!.row.html, r[0]!.row.text], ['1 update', '<p><a href="/q?a=$12000">1 day left</a></p>', '1 day left']);
});
