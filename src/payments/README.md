# @almash/kit/payments
Stripe over fetch, no SDK. Integer cents only; every write carries an idempotency key built from the business's own ids.

- `stripe.ts`: hosted Checkout, refunds, webhook verification on the raw body (`readWebhook`).
- `adapter.ts`: `PaymentsAdapter` and `stripeAdapter`: card on file (SetupIntent), charges and deposit holds (manual capture) with an extended authorization "if available" and the fall back to a standard hold, off-session charges and holds, capture in part, release, refunds, and Connect Express (accounts, onboarding and dashboard links, transfers, reversals).
- `fake.ts`: `fakePayments()`, a provider in memory with Stripe's test cards, for tests and local work. Nothing leaves the process.
- `provider.ts`: `paymentsFromEnv(process.env)` picks the provider once and fails closed: production (`ALMASH_ENV=production`) takes only `PAYMENTS_PROVIDER=stripe` with a live key and `STRIPE_WEBHOOK_SECRET`; the fake provider and test keys are refused there, and a live key is refused everywhere else. Call it at start-up so a wrong setting stops the deploy, not a customer's payment.
- `paylink.ts`: link tokens (the database keeps only the SHA-256).
- `steps.ts`: the decisions, pure: which cards a link takes, hold steps and expiry, the split of one charge across parts, manual payment limits, and `paymentEventCalls` (a Stripe event to the database calls it makes).
- `flows.ts`: the flows over sql/payments.sql.tmpl: `createPayLink`, `settlePayLink`, `chargeCardOnFile`, `holdCardOnFile`, `renewHold` (with sql/hold-renew.sql.tmpl: a hold taken again before it lapses, or for another amount), `captureHold`, `releaseHold`, `connectOnboarding`, `connectRefresh`, `payoutSplit`, `runPayouts`.
- `airwallex-payout.ts` (0.15.0): payouts through Airwallex over sql/airwallex-payout.sql.tmpl. A payee gives a bank account (`app.payout_bank_submit`, the number encrypted by the brand), an Admin verifies it (`payout_bank_verify`) and approves a payout (`payout_approve`); `runAirwallexPayouts(api, db, { decrypt })` from the tick claims each approved payout under a lock, makes the beneficiary once, makes the transfer with the payout's own request id and records the answer. `fakePayoutsApi()` for tests. Payees with no verified account keep `queueManualPayouts`.

Wire up:
- Copy sql/payments.sql.tmpl as a migration (after platform.sql.tmpl), then sql/payments-webhook-guards.sql.tmpl. The server role reads the tables and writes only through the functions.
- Env: `PAYMENTS_PROVIDER`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `ALMASH_ENV`.
- `/api/webhooks/stripe`: `readWebhook` (Airwallex: `airwallexWebhook`), then `applyEventOnce(db, { id, type }, apply)`, where `apply` runs each of `paymentEventCalls(event)` through `repo.rpc(call.fn, call.args)` and then `settlePayLink`, with no `catch`: a failure is answered 500 and tried again. Never `app.payment_event_once` first: it marks the event done before the payment is settled. Subscribe to `STRIPE_EVENTS`.
- Airwallex refund and dispute messages (`other` of `airwallexWebhook`): the same `applyEventOnce`, running each of `airwallexRecordCalls(adapter.api, other)` through `repo.rpc(call.fn, call.args)`. The functions take one argument, `p`: without that wrapper nothing is recorded.
- The pay page `/pay/[token]`: `payLinkFacts`, Stripe's Payment Element with the intent's client secret, then `settlePayLink`.
- Staff record cash and e-transfers with `app.manual_payment_record`; set each role's limit with `app.manual_payment_limit_set` (no limit set: the role cannot record payments).
- The Admin list of processor payments the site does not know: `app.payment_unlinked_list`, `app.payment_unlinked_resolve`.
- Payouts: queue with `app.payout_queue` when the money is earned (a hold window, 3 days by default), and call `runPayouts` from the tick. A payout is sent once, only when the account can be paid, and never for a payment refunded in full or disputed. Onboarding: `connectOnboarding`, and `connectRefresh` on the return page.

Tests: `npm test` (fake provider and a mocked fetch), and `npm run test:sql`, which also runs the flows on the fake provider against the database it builds.

## When a card payment will not open (Airwallex, REQ-112)

- Pass `onRefused: cardRefusedAlert(() => db, { url, email })` to `airwallexAdapter`. With `sql/card-refused.sql.tmpl` in the database, the Admins and Finance get one urgent alert and one To do with the reference and the reason, at most once every 30 minutes a reference; `email` gets `{ title, detail, url, to }` for the brand's own template. A bank's decline is not told. Without the function only the server log has it.
- Put `reference` (or `order_number`) in the payment's metadata: it is the name staff see. A payment in the kit's `app.payment` with the same reference closes the To do; a business that records payments elsewhere calls `app.card_refused_done(key)`.
- The adapter keeps one payment open for each idempotency key: a cancelled one, another amount or an expired window is followed by one new payment whose id is made from the old one (cancelled first), so every caller gets the same one; one that was paid or authorized is always the answer. It never uses a customer id on file. A saved-card charge never goes out under a second id.
- `payWithAirwallex` posts a form that failed to `/api/client-error` (`reportPath` for another route) as `card form: ...`. `cspHeader({ airwallex: true })` allows what the form needs; a site with its own policy adds `https://o11y.airwallex.com https://bluewhale.airwallex.com` to connect-src and `https://applepay.cdn-apple.com` to script-src.

## A pay page opened again later (Airwallex, REQ-112)

- A card form lasts about 50 minutes. Never read a payment for a page with `retrieveIntent` alone: a page opened later would have no form, and "no form" is not "paid". A pay link page calls `payLinkNow(adapter, db, token, facts, settle)` and shows `intent.clientSecret` (the form), `checking` (it is being checked, please do not pay again) or `facts.status`; anything else calls `renewedIntent(adapter, intentId, key, attach)` with the key the payment was first made with. The old payment is closed before a new one is shown, and one that was paid, authorized or is with the bank is always the answer. "Paid" is said only when the payment is `succeeded` and recorded.
- The card button is `useAirwallexCard({ token, look, settle, onPaid, pay })` from `@almash/kit/payments/airwallex-card`; the business draws it. Pass the token of this drawing of the page, never one kept in a ref. An old page and a card window that stays empty for 15 seconds say so and offer one button, `LOAD_AGAIN`.
- `look.onTrouble` is called once a page when the form did not load or stayed empty. The business's server action checks its rate limit, then calls `payLinkTrouble(db, token, word, tell)` for a pay link, or `cardTroubleAlert(tell, word, { reference })` for a payment that it knows is still open (`tell`: its `cardRefusedAlert(...)`, the adapter's `onRefused`): the same alert and To do as a refused payment, one for each payment and not one for each try.
- The adapter's calls carry a signal so that the framework really sends each one: while a page is drawn, React and Next.js answer a repeated GET from memory, and a payment closed a moment ago would still look open.

## Still to pay (REQ-112)

- `payments/owed`: `OwedRow` (one open amount in the business's words), `owedTotal`, `owedDue`, and `owedBlocks` for an app that draws view documents. `payments/OwedList` draws the list on a website with the business's class names (`look`). A row with `href` links to the page that pays it, one without gets `renderPay(row)`, a form with the business's server action, and `how` replaces the button (cards are off, a payment is on its way).
- The rows come from a function in the business's database that checks whose they are. The amount is worked out again when Pay is pressed, and once more just before the money is taken.
