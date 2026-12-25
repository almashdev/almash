import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planAction, planLines, planMoney, planNotice, type Plan, type PlanData, type PlanSubscription } from './model.ts';
import { renewDue } from './run.ts';

const free: Plan = { key: 'free', family: 'site', name: 'Free', blurb: '', price_cents: 0, period: 'month', active: true, features: [], limits: { items: 10 } };
const pro: Plan = { ...free, key: 'pro', name: 'Pro', price_cents: 1500, features: ['own_domain', 'no_badge'], limits: { items: null } };
const sub = (o: Partial<PlanSubscription> = {}): PlanSubscription => ({ plan: 'pro', status: 'active', source: 'card', price_cents: 1500, period: 'month', period_end: '2027-01-24T17:00:00Z', cancel_at_period_end: false, grace_until: null, paying: false, live: true, ...o });
const data = (s: PlanSubscription | null, o: Partial<PlanData> = {}): PlanData => ({ on: true, currency: 'cad', grace_days: 7, plans: [free, pro], current: s ? 'pro' : 'free', subscription: s, card: { brand: 'visa', last4: '4242' }, receipts: [], ...o });

test('prices drop empty cents', () => { assert.equal(planMoney(1500), '$15'); assert.equal(planMoney(1550), '$15.50'); assert.equal(planMoney(0), '$0'); });
test('a card lists its limits and every feature of the family, had or not', () => {
  assert.deepEqual(planLines(free, [free, pro]).map((l) => l.has), [true, true, false, false]);
  assert.deepEqual(planLines(pro, [free, pro]).map((l) => l.has), [true, true, true, true]);
  assert.match(planLines(pro, [free, pro])[1]!.text, /As many items/);
});
test('each state offers one thing at most', () => {
  const acts = (d: PlanData) => [planAction(d, free), planAction(d, pro)];
  assert.deepEqual(acts(data(null)), [null, 'choose']);
  assert.deepEqual(acts(data(null, { on: false })), [null, null]);
  assert.deepEqual(acts(data(sub())), ['cancel', null]);
  assert.deepEqual(acts(data(sub({ cancel_at_period_end: true }))), [null, 'resume']);
  assert.deepEqual(acts(data(sub({ status: 'past_due' }))), ['cancel', 'pay']);
  assert.deepEqual(acts(data(sub({ source: 'granted' }))), [null, null]);
  assert.deepEqual(acts(data(sub({ paying: true }))), [null, null]);
});
test('the notice says what happens next', () => {
  assert.equal(planNotice(data(null)), null);
  assert.equal(planNotice(data(sub()))!.text, 'Pro renews on January 24, 2027 from your card ending in 4242.');
  assert.match(planNotice(data(sub({ status: 'past_due', grace_until: '2027-01-31T17:00:00Z' })))!.text, /stays on until January 31, 2027/);
  assert.match(planNotice(data(sub({ cancel_at_period_end: true })))!.text, /Nothing more is charged/);
});
test('with cards off the tick claims nothing', async () => {
  const calls: string[] = [];
  const r = await renewDue({ rpc: async (fn: string) => { calls.push(fn); return { ended: 1, settled: 0 } as never; } }, { charge: null });
  assert.deepEqual([calls, r.ended], [['plan_sweep'], 1]);
});
