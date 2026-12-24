# Kit: card payments that will not open, and phone apps that never close on an error (REQ-112)

- New `card-refused.sql.tmpl` and `cardRefusedAlert`: when Airwallex refuses to open a payment, the Admins and Finance get an urgent alert and a To do with the reference and the reason, at most once every 30 minutes a reference, and the Admins an email in the brand's template.
- The Airwallex adapter recovers a used request id, opens a new payment when the amount changed, never uses a customer id on file, and names the saved card in both fields the API versions read.
- A card form that fails to open or finish reports `card form: ...` to the site's error list. The security policy allows the form's log, device check and Apple Pay hosts, only on a site with Airwallex on.
- Native apps: `startErrorReports`, `ScreenGuard`, `Part` and the `almash-native-words` check. The view screen and the portal shell are guarded already.
- A brand adds the SQL as its own migration and wires `onRefused`; its app adds the guard and the check. Nothing changes until then, except the adapter, the policy and the form reports.
- One payment is open at a time for an idempotency key: a cancelled one is never handed to a form, and the next one's id is made from it, so every caller gets the same one. An old payment that cannot be cancelled stops the new one. A saved-card charge that went through and is asked again reads as paid.
- New `payments-webhook-guards.sql.tmpl` and `applyEventOnce`: a webhook event is done only once it was applied, else it is tried again. An authorization that was let go, and a payment the site knows by now, leave the list of unlinked payments. The brand calls `applyEventOnce` with no `catch` round the settling.
- The refused-card To do closes on money taken or a hold the customer placed, not on a saved card, an authorization not taken yet, a hold on the saved card or an old payment recorded again.

Test: src/payments/flows.pg.test.ts, src/sql/tests/32_payments_webhook_guards.sql, src/payments/card-refused.test.ts, src/sql/tests/31_card_refused.sql, src/security/security.test.ts, src/client-error/client-error.test.ts, src/native-app/report-error.test.ts
