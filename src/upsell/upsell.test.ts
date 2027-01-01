import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayRateSteps, upsell, upsellText } from './index.ts';

const steps = dayRateSteps({ weekly: 30000, monthly: 90000 });
const base = { steps, maxUnits: 30 };

test('5 days at $50: add 2 days and the weekly rate applies, with the real extra cost', () => {
  const u = upsell({ units: 5, totalCents: 25000, ...base });
  assert.deepEqual(u, { addUnits: 2, toUnits: 7, step: 'weekly rate', extraCents: 5000, perUnitNowCents: 5000, perUnitThenCents: 4286 });
  assert.match(upsellText(u!).text, /Add 2 more days and the weekly rate applies, for \$50 more in total\. Each day costs \$42\.86 instead of \$50\./);
});
test('a capped 6 day stay: one more day costs nothing more', () => {
  const u = upsell({ units: 6, totalCents: 30000, ...base });
  assert.equal(u?.extraCents, 0);
  assert.match(upsellText(u!).text, /no extra cost/);
  assert.equal(upsellText(u!).button, 'Add 1 day');
});
test('25 days: the monthly rate is the next step', () => {
  const u = upsell({ units: 25, totalCents: 85000, ...base });
  assert.equal(u?.step, 'monthly rate');
  assert.equal(u?.addUnits, 5);
  assert.equal(u?.extraCents, 5000);
});
test('no nudge when far from the step, past the longest stay, without a price, or when the unit does not get cheaper', () => {
  assert.equal(upsell({ units: 2, totalCents: 10000, ...base }), null);
  assert.equal(upsell({ units: 5, totalCents: 25000, ...base, maxUnits: 6 }), null);
  assert.equal(upsell({ units: 5, totalCents: 25000, steps: dayRateSteps({ weekly: null, monthly: null }), maxUnits: 30 }), null);
  assert.equal(upsell({ units: 5, totalCents: 20000, steps: dayRateSteps({ weekly: 50000 }), maxUnits: 30 }), null);
  assert.equal(upsell({ units: 30, totalCents: 90000, ...base }), null);
  assert.equal(upsell({ units: 0, totalCents: 0, ...base }), null);
});
test('another unit and step: 3 hours then the half day price', () => {
  const u = upsell({ units: 3, totalCents: 9000, steps: [{ at: 4, priceCents: 10000, name: 'half day price', maxAdd: 2 }] });
  assert.match(upsellText(u!, { one: 'hour', many: 'hours' }).text, /Add 1 more hour and the half day price applies, for \$10 more in total\. Each hour costs \$25 instead of \$30\./);
});
