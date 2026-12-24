# Kit 0.50.0: the second round of reference platform changes (REQ-112, REQ-103)

A brand takes the bump and its migration in ONE deploy: `runAirwallexPayouts` calls `app.payout_awx_fit`, which the migration adds.

- **Payouts** (`airwallex-payout-proven.sql.tmpl`): in the form Airwallex accepted on the first real ones. Payout calls name API version 2026-08-21, the payee carries its country and bank name, one routing number is used only when Airwallex asks for it, a company goes as a company. The wallet is read first and pays what fits, oldest approval first. A payout stopped by a refund is told once. Payout To dos close themselves.
- **Card payments** (`card-refused.sql.tmpl`, `payments-webhook-guards.sql.tmpl`): see kit-cards-dec24.md. A webhook whose settle failed is tried again. A cancelled authorization leaves the unlinked list. One open payment per thing.
- **Lens**: page copies are no longer blank, stylesheets are not masked, short batches with clicks are kept.
- **Chat** (`chat-waiting.sql.tmpl`): a known answer is given while the chat waits for a person.
- **Academy** (`learn-new-section.sql.tmpl`): a new section does not lock staff who had finished.
- **Forms** (`forms/keep`): what a visitor typed is kept for a day and cleared on send.
- **Lead email** (`lead-email.sql.tmpl`, `email`, `ui/lead-email-box`): staff email a lead from the site.
- **Alerts** (`alert-who.sql.tmpl`): one person's alerts are joined by browser, email and phone.
- **Saves show at once**: the door clears shared reads after a save.
- **Phone apps** (`native-app/problem`, `almash-native-words`): an error never closes the app.
- **Class names**: kit `ad-*` is now `adm-*`; ad blockers hid the old ones. A brand that styles them renames in the same commit.
- **Mail check**: `almash-check-mail-auth --mail-from <host>`, run after every brand deploy as a warning.
- **Customer lookup**: an optional `company` (hub 0032 shows it on the call pop-up and in the Quo contact).

Test: `npm test` and `npm run test:sql` in packages/kit; new SQL tests 30 to 37.
