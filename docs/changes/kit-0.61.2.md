# Kit 0.61.2: refund and dispute messages in one place (REQ-057, REQ-078)

- `airwallexRecordCalls(api, other)` (`@almash/kit/payments`): reads the refund or dispute again from Airwallex and answers the database call to make, `refund_event` or `dispute_event`, with its one argument `p`. Brands had their own copies, and some sent the fields without `p`, so nothing was recorded.
- `payments.sql.tmpl`, `app.refund_event`: when the bank returns a refund that was reported as made, the books stay as they are and one To do asks Finance to pay the person another way. Changing the books by itself could have sent a payout on it.
- `payments.sql.tmpl`, `app.dispute_event`: a dispute of a payment the site does not know is ignored. The Airwallex account is shared by the brands, so each brand also hears of the others' disputes.

**A brand adopts it:** install 0.61.2. In its Airwallex webhook, let `other` through (an early answer on a missing `event` skips it) and run `airwallexRecordCalls` inside `applyEventOnce`. Then read its own newest `refund_event` and `dispute_event`: a brand that already asks a person about a returned refund, or that changes its books on purpose, keeps its own way; the others get a migration with the two rules above, as in the template. Test with one signed message through the real route that reads the stored row.

Tests: `packages/kit/src/payments/airwallex.test.ts`, `packages/kit/src/sql/tests/04_payments.sql`. Rollback: the previous version.
