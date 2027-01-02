export const DAYS = { one: 'day', many: 'days' };
const fmt = (c) => `$${(c / 100).toLocaleString('en-CA', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
/** The weekly and monthly steps of a day-priced item (rates in cents; 0 or null when not set). */
export function dayRateSteps(r) {
    const out = [];
    if (r.weekly && r.weekly > 0)
        out.push({ at: 7, priceCents: r.weekly, name: 'weekly rate', maxAdd: 3 });
    if (r.monthly && r.monthly > 0)
        out.push({ at: 30, priceCents: r.monthly, name: 'monthly rate', maxAdd: 9 });
    return out;
}
/**
 * units: billable units of the quote. totalCents: the quote's price for them. steps: the item's step prices.
 * maxUnits: the longest stay allowed. Returns the next step above `units` when reaching it makes each unit cheaper and
 * costs no less than now; otherwise null.
 */
export function upsell(p) {
    const { units, totalCents } = p;
    if (!(units > 0) || !(totalCents > 0))
        return null;
    const next = [...p.steps].filter((s) => s.priceCents > 0).sort((a, b) => a.at - b.at).find((s) => s.at > units);
    if (!next)
        return null;
    if ((p.maxUnits != null && next.at > p.maxUnits) || next.at - units > next.maxAdd)
        return null;
    const extra = next.priceCents - totalCents;
    const now = totalCents / units;
    const then = next.priceCents / next.at;
    if (extra < 0 || then >= now)
        return null;
    return { addUnits: next.at - units, toUnits: next.at, step: next.name, extraCents: extra, perUnitNowCents: Math.round(now), perUnitThenCents: Math.round(then) };
}
/** The nudge in the buyer's words. */
export function upsellText(u, unit = DAYS) {
    const n = `${u.addUnits} more ${u.addUnits === 1 ? unit.one : unit.many}`;
    const more = u.extraCents > 0 ? `for ${fmt(u.extraCents)} more in total` : 'at no extra cost';
    return {
        text: `Add ${n} and the ${u.step} applies, ${more}. Each ${unit.one} costs ${fmt(u.perUnitThenCents)} instead of ${fmt(u.perUnitNowCents)}.`,
        button: `Add ${u.addUnits} ${u.addUnits === 1 ? unit.one : unit.many}`
    };
}
