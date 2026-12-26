// Upsell nudge (kit 0.40.0, REQ-103; from the CarmaCars rental request, REQ-1065). While a price is shown, suggest the next
// cheaper step: "add N more days and the weekly rate applies". Built only from the item's real step prices and the quote's
// own total. Each step's price is what the whole stay costs once the step is reached, and a shorter stay never costs more
// than the longer one. Pure: no imports, so a website and a native app read it as it is.
export interface UpsellStep {
  /** Units (days, hours, visits) at which the step price applies. */
  at: number;
  /** What the whole stay costs at `at` units, in cents. */
  priceCents: number;
  /** The step in the buyer's words: "weekly rate". */
  name: string;
  /** Most units worth asking a buyer to add to reach this step. */
  maxAdd: number;
}
export interface Upsell { addUnits: number; toUnits: number; step: string; extraCents: number; perUnitNowCents: number; perUnitThenCents: number }
export interface UpsellUnit { one: string; many: string }
export const DAYS: UpsellUnit = { one: 'day', many: 'days' };

const fmt = (c: number) => `$${(c / 100).toLocaleString('en-CA', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

/** The weekly and monthly steps of a day-priced item (rates in cents; 0 or null when not set). */
export function dayRateSteps(r: { weekly?: number | null; monthly?: number | null }): UpsellStep[] {
  const out: UpsellStep[] = [];
  if (r.weekly && r.weekly > 0) out.push({ at: 7, priceCents: r.weekly, name: 'weekly rate', maxAdd: 3 });
  if (r.monthly && r.monthly > 0) out.push({ at: 30, priceCents: r.monthly, name: 'monthly rate', maxAdd: 9 });
  return out;
}

/**
 * units: billable units of the quote. totalCents: the quote's price for them. steps: the item's step prices.
 * maxUnits: the longest stay allowed. Returns the next step above `units` when reaching it makes each unit cheaper and
 * costs no less than now; otherwise null.
 */
export function upsell(p: { units: number; totalCents: number; steps: UpsellStep[]; maxUnits?: number }): Upsell | null {
  const { units, totalCents } = p;
  if (!(units > 0) || !(totalCents > 0)) return null;
  const next = [...p.steps].filter((s) => s.priceCents > 0).sort((a, b) => a.at - b.at).find((s) => s.at > units);
  if (!next) return null;
  if ((p.maxUnits != null && next.at > p.maxUnits) || next.at - units > next.maxAdd) return null;
  const extra = next.priceCents - totalCents;
  const now = totalCents / units; const then = next.priceCents / next.at;
  if (extra < 0 || then >= now) return null;
  return { addUnits: next.at - units, toUnits: next.at, step: next.name, extraCents: extra, perUnitNowCents: Math.round(now), perUnitThenCents: Math.round(then) };
}

/** The nudge in the buyer's words. */
export function upsellText(u: Upsell, unit: UpsellUnit = DAYS): { text: string; button: string } {
  const n = `${u.addUnits} more ${u.addUnits === 1 ? unit.one : unit.many}`;
  const more = u.extraCents > 0 ? `for ${fmt(u.extraCents)} more in total` : 'at no extra cost';
  return {
    text: `Add ${n} and the ${u.step} applies, ${more}. Each ${unit.one} costs ${fmt(u.perUnitThenCents)} instead of ${fmt(u.perUnitNowCents)}.`,
    button: `Add ${u.addUnits} ${u.addUnits === 1 ? unit.one : unit.many}`
  };
}
