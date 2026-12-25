import { test } from 'node:test';
import assert from 'node:assert/strict';
import { greetingForm, greetingWords, runGreetings, type GreetingRow } from './model.ts';

const row = (email: string, more: Partial<GreetingRow> = {}): GreetingRow => ({ run_id: 'r', email, name: 'Ann', dedupe: `greeting:r:${email}`, holiday: 'Thanksgiving', greeting: 'Happy Thanksgiving',
  message: 'we are thankful for you.', solemn: false, points: 100, offer: { code: 'THANKSGIVINGGIFT30', bps: 500, max_cents: 5000, ends_on: '2030-10-28' }, ...more });

test('an email says the gift it carries, and nothing it does not', () => {
  const w = greetingWords(row('a'));
  assert.deepEqual([w.subject, w.hello, w.message, w.points], ['Happy Thanksgiving', 'Hi Ann,', 'We are thankful for you.', '100 points']);
  assert.equal(w.code?.saves, '5% off, up to $50');
  assert.match(w.code!.until, /Oct 28, 2030/);
  assert.deepEqual([greetingWords(row('a', { points: 0, offer: {} })).code, greetingWords(row('a', { points: 0, name: null })).points, greetingWords(row('a', { name: ' ' })).hello], [null, null, 'Hi there,']);
});
test('a day of remembrance never carries a gift', () => {
  const w = greetingWords(row('a', { solemn: true }));
  assert.deepEqual([w.code, w.points], [null, null]);
});
test('an email that could not be queued stays for the next minute; the rest go', async () => {
  const done: string[] = [];
  const d = { open: async () => 'open', next: async () => [row('a'), row('b')], queue: async (r: GreetingRow) => { if (r.email === 'a') throw new Error('no'); }, done: async (_: string, e: string) => { done.push(e); } };
  assert.deepEqual([await runGreetings(d), done], [{ queued: 1, failed: 1 }, ['b']]);
  await assert.rejects(runGreetings({ ...d, next: async () => [row('a')] }), /No greeting could be queued/);
});
test('the form: money in cents, percent in hundredths, an empty number is refused', () => {
  const f = new FormData();
  for (const [k, v] of Object.entries({ enabled: 'on', discount: '7.5', most: '40', days: '10', points: '50' })) f.set(k, v);
  assert.deepEqual(greetingForm(f), { enabled: true, discount_bps: 750, max_discount_cents: 4000, valid_days: 10, points: 50 });
  f.set('points', '');
  assert.throws(() => greetingForm(f), /Fill in/);
});
