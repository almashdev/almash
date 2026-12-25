# Kit 0.61.1: refund and dispute messages in one place (REQ-057, REQ-078)

- `airwallexRecordCalls(api, other)` (`@almash/kit/payments`): reads the refund or dispute again from Airwallex and answers the database call to make, `refund_event` or `dispute_event`, with its one argument `p`. Brands had their own copies, and some sent the fields without `p`, so nothing was recorded.
- `payments.sql.tmpl`, `app.refund_event`: a refund that was reported as made and is refused by the bank later becomes failed, and the payment no longer counts it as given back.

**A brand adopts it:** install 0.61.1; run `airwallexRecordCalls` inside `applyEventOnce` in its Airwallex webhook; add a migration that patches its own `refund_event`: `and status <> 'succeeded'` becomes `and (status <> 'succeeded' or v_status = 'failed')`; test it with a signed message through the real route that reads the stored row.

Tests: `packages/kit/src/payments/airwallex.test.ts`, `packages/kit/src/sql/tests/04_payments.sql`. Rollback: the previous version.
