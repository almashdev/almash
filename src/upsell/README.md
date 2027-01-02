# @almash/kit/upsell

A nudge under a price: "Add 2 more days and the weekly rate applies, for $50 more in total. Each day costs $42.86 instead of $50." (kit 0.40.0, REQ-103; CarmaCars REQ-1065.)

Wire it: `upsell({ units, totalCents, steps, maxUnits })` with the quote's own units and total and the item's real step prices (`dayRateSteps({ weekly, monthly })` for day rates, or your own `UpsellStep[]`). It returns null unless the next step makes each unit cheaper and costs no less than now. `upsellText(u, unit)` gives the words and the button label. `<UpsellNudge u onAdd />` from `@almash/kit/upsell/nudge` draws it under the price; `onAdd(n)` moves the end date by n. A native app calls the same functions, or the server's quote answer carries `nudge`. Never compute prices in the browser: pass the quote's total as given.
