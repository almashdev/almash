# Kit 0.60.0: What's new is read to the end, and every release brings its guides (REQ-127)

- What's new: the button works once the notes were scrolled to the end; before that Esc, the back gesture and the backdrop do nothing. Every unseen note is shown, not only the newest. Notes are marked as seen on dismissal, not when the pop-up opens. The focus starts on the title.
- `almash-learn check` compares the change with its base: new or removed routes and labels need a changed guide, a new What's new release and a release note (the investor deck reads those), and the academy where a section still names a removed label. `Guide: none, <reason>` (also What's new, Deck, Academy) excuses one.
- An academy section whose slug disappears fails the check: staff who passed it would have to do it again.

A brand gets it with the version bump and changes no app code. Its browser tests that close the pop-up scroll first: `tests/browser/{desks,extras,flow,shops}.spec.ts` and `scripts/academy-shots.mjs` (Ajar), `tests/e2e/agents.spec.ts` (BuyBack), `tests/e2e/{helpers,quote-details.spec}.ts` (CleanGuys), `tests/e2e/{helpers,chat.spec,whats-new.spec}.ts` (TokenRocket), `tests/e2e/staff.spec.ts` (AdRunners).
No data changed. After the bump each staff member sees once every note that was never marked as seen for them.
