import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { askInAddress, askOutcome, askView, countWords, isAskPage, laterChoices, type Ask } from './model.ts';
import { askAction, type AskDeps } from './server.ts';
import { askBusy, holdAsk, setAskCall, setAskQuiet } from '../native-app/ask-open.ts';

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
test('the agents may use the step ask_check', () => assert.match(readFileSync(new URL('../agents/route.ts', import.meta.url), 'utf8'), /'ask_check'/));
