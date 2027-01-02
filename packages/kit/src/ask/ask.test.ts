import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ASK_OUT_MS, askInAddress, askOutcome, askReads, askView, countWords, isAskPage, laterChoices, type Ask } from './model.ts';
import { ASK_HOLDS, ASK_WAITS, busyNow } from './busy.ts';
import { askAction, type AskDeps } from './server.ts';
import { askBusy, askError, askSaving, holdAsk, setAskCall, setAskPay, setAskQuiet } from '../native-app/ask-open.ts';

const q = (id: string, o: Partial<Ask> = {}): Ask => ({ id, title: id, options: [], status: 'open', opens: true, ...o });
const at = Date.parse('2026-03-02T15:00:00Z'), idle = { busy: false, aside: [], onPage: false } as const;

test('a question covers the screen until it is answered or put off', () => {
  assert.deepEqual(askView([q('a'), q('b')], at, idle), { mode: 'full', q: q('a'), more: 1 });
  assert.equal(askView([q('a', { status: 'answered' }), q('b', { status: 'ended' })], at, idle).mode, 'none');
  const off = [q('a', { off_until: '2026-03-02T15:30:00Z' })];
  assert.equal(askView(off, at, idle).mode, 'none');
  assert.equal(askView(off, at + 31 * 60_000, idle).mode, 'full');
});
test('it never covers the screen of somebody it was not asked of', () => assert.equal(askView([q('a', { opens: false })], at, idle).mode, 'none'));
test('typing or a call: one line. A signature or a handover: nothing. Its own page: nothing over it', () => {
  assert.equal(askView([q('a')], at, { ...idle, busy: true }).mode, 'bar');
  assert.equal(askView([q('a')], at, { ...idle, busy: 'hold' }).mode, 'none');
  assert.equal(askView([q('a')], at, { ...idle, onPage: true }).mode, 'none');
  assert.equal(askView([q('a')], at, { ...idle, aside: ['a'] }).mode, 'bar');
});
test('the one on the screen stays there when a newer one comes first in the list', () => assert.equal(askView([q('new'), q('old')], at, { ...idle, shown: 'old' }).q?.id, 'old'));
test('when somebody else was first, the screen says who and what', () => {
  assert.equal(askOutcome([q('a', { status: 'answered', answered_by: 'Zoe', answer_text: 'Yes' })], 'a', at), 'Zoe answered this first: Yes');
  assert.match(askOutcome([q('a', { status: 'answered', mine: true, own: true })], 'a', at) ?? '', /To do list/);
  assert.equal(askOutcome([q('a', { status: 'ended', ended_why: 'The order was cancelled' })], 'a', at), 'No answer is needed any more: the order was cancelled.');
  assert.equal(askOutcome([q('a')], 'a', at), null);
});
test('the alert names exactly one question, and only a real id', () => {
  assert.equal(askInAddress('/admin/ask?q=8D1E5F0A-0000-4000-8000-000000000001'), '8d1e5f0a-0000-4000-8000-000000000001');
  assert.equal(askInAddress('?q=javascript:1'), null);
  assert.ok(isAskPage('/staff/ask') && isAskPage('/admin/ask?q=1') && !isAskPage('/admin/tasks'));
});
test('the times to ask again come from the settings', () => {
  assert.deepEqual(laterChoices({ later: [30, 60, 120], morning: '08:30' }).map((x) => `${x.in} ${x.label}`), ['30 In 30 minutes', '60 In 1 hour', '120 In 2 hours', 'morning At 8:30 am']);
  assert.equal(countWords({ on: true, today: 1, open: 2, days: [], agents: [] }), 'The agents asked one question today, 2 still wait.');
});
test('the route passes on what it knows and hides a fault', async () => {
  const got: unknown[] = [];
  const d = (fail?: unknown): AskDeps => ({ read: async (w, p) => { got.push([w, p]); return 1; }, act: async (w, p) => { if (fail) throw fail; got.push([w, p]); return 1; } });
  await askAction(d(), { action: 'do', do: 'answer', id: 'a', key: 'o1', via: 'chatapp', staff: 'x' });
  await askAction(d(), { action: 'do', do: 'later', id: 'a', in: 30 });
  assert.deepEqual(got, [['answer', { id: 'a', key: 'o1', via: 'web' }], ['later', { id: 'a', in: '30' }]]);
  assert.equal((await askAction(d(Object.assign(new Error('Zoe answered this first: Yes'), { code: 'P0001' })), { action: 'do', do: 'answer' })).error, 'Zoe answered this first: Yes');
  const log = console.error; console.error = () => {};
  assert.equal((await askAction(d(new Error('relation x')), { action: 'do', do: 'answer' })).error, 'That did not work. Try again.');
  console.error = log;
  assert.equal((await askAction(d(), { action: 'do', do: 'drop' })).ok, false);
});
test('in the app: a call or the keyboard is one line; a signature or a customer with the device is nothing', () => {
  const free = { typing: false, sheet: false };
  assert.equal(askBusy(free), false);
  assert.equal(askBusy({ typing: true, sheet: false }), true);
  setAskCall(true); assert.equal(askBusy(free), true);
  const go = holdAsk(); assert.equal(askBusy(free), 'hold'); go(); go(); setAskCall(false); assert.equal(askBusy(free), false);
  setAskQuiet(true); assert.equal(askBusy(free), 'hold'); setAskQuiet(false);
});
test('on the website: a frame, an error, a save or a window is one line; a payment or a signature is nothing', () => {
  const page = (o: { at?: object | null; has?: string[]; windows?: object[] } = {}) => ({ activeElement: o.at ?? null, querySelector: (s: string) => (o.has?.some((x) => s.split(', ').includes(x)) ? {} : null), querySelectorAll: () => o.windows ?? [] });
  const s = { typed: false, holds: ASK_HOLDS, onCall: false }, self = { open: false, contains: () => false }, on = { open: true, contains: () => false };
  assert.equal(busyNow(page({ at: { tagName: 'BODY' } }), self, s), false);
  assert.equal(busyNow(page({ at: { tagName: 'IFRAME' } }), self, s), true);
  assert.equal(busyNow(page({ at: { tagName: 'INPUT', type: 'checkbox' } }), self, s), false);
  for (const x of ASK_WAITS.split(', ')) { assert.equal(busyNow(page({ has: [x] }), self, s), true, x); assert.equal(busyNow(page({ has: [x] }), on, s), false, x); }
  for (const x of ['[data-testid="airwallex-dialog"]', '.StripeElement', '[data-pay-hold]', '.sd-pad']) assert.equal(busyNow(page({ has: [x] }), self, s), 'hold', x);
  assert.equal(busyNow(page({ has: ['.sd-pad'] }), on, { ...s, typed: true }), false);
  assert.equal(busyNow(page({ windows: [{}] }), self, s), true);
  const ui = readFileSync(new URL('../ui/pill.ts', import.meta.url), 'utf8');
  assert.ok(ui.includes('root.dataset.tone = tone') && ui.includes("className = 'pill'") && ui.includes("'is-out'"), 'the pill still says what it is the way ASK_WAITS reads it');
  assert.match(readFileSync(new URL('../payments/airwallex-browser.ts', import.meta.url), 'utf8'), /testid = 'airwallex-dialog'/);
});
test('signed out it asks now and then, and at once when the person comes back', () => {
  assert.ok(askReads(0, at, false));
  assert.ok(!askReads(at, at + 15_000, false));
  assert.ok(askReads(at, at + 15_000, true) && askReads(at, at + ASK_OUT_MS, false));
});
test('in the app: a payment is nothing, a save or a fresh error is one line, and neither takes an open question away', () => {
  const free = { typing: false, sheet: false };
  setAskPay(true); assert.equal(askBusy(free), 'hold'); setAskPay(false); assert.equal(askBusy(free), false);
  const done = askSaving(); assert.equal(askBusy(free), true); assert.equal(askBusy({ ...free, open: true }), false); done(); done(); assert.equal(askBusy(free), false);
  askError(at); assert.equal(askBusy(free, at + 5000), true); assert.equal(askBusy({ ...free, open: true }, at + 5000), false); assert.equal(askBusy(free, at + 6001), false);
});
test('the answer of an Admin that staff may not read: only who answered', () => assert.equal(askOutcome([q('a', { status: 'answered', answered_by: 'Zoe', answer_text: null })], 'a', at), 'Zoe answered this first.'));
test('the agents may use the step ask_check', () => assert.match(readFileSync(new URL('../agents/route.ts', import.meta.url), 'utf8'), /'ask_check'/));
