# Airwallex in the kit (REQ-064)

One joint Almash Airwallex account serves every brand. Kit 0.4.9 adds the adapter, ported from CarmaCars REQ-741 (migration 5730 on CarmaCars release/train2).

## What the kit gives a brand
- `airwallexAdapter(airwallexApi({clientId, apiKey, env}), {descriptor, brand, customerPrefix})`: a `PaymentsAdapter` (charges, holds, partial capture, release, saved-card charges, refunds). Connect payouts are not offered: payouts stay an Admin To do.
- `cardSetupFromEnv(env, helcim, fetcher, airwallex)`: `PAYMENTS_PROVIDER=airwallex` (the default in production) is on only with `AIRWALLEX_CLIENT_ID` and `AIRWALLEX_API_KEY`. `AIRWALLEX_WEBHOOK_SECRET` is needed for the webhook; `AIRWALLEX_ENV=demo` uses the sandbox. Outside production the sandbox is always used.
- `airwallexConfirm` and `airwallexWebhook` (pure handlers, like the Helcim ones) and `payWithAirwallex(token, {brand, color})` for the browser (`@almash/kit/payments/airwallex-browser`).
- The webhook returns a Stripe-shaped event so the brand's existing `paymentEventCalls` settle code runs unchanged. Refund and dispute events come back as `other` for the brand to record once each.

## Per brand wiring (each brand PR)
1. Pass the adapter factory to `cardSetupFromEnv`; pick the descriptor (the joint company name on the statement, or the brand's own).
2. Mount `POST /api/payments/airwallex/confirm` and `POST /api/webhooks/airwallex` next to the Helcim routes, with the brand's same-origin guard, rate limit and event claim table.
3. Swap the pay page's card box to `payWithAirwallex`; docs name Airwallex, not Stripe or Helcim.
4. Owner steps (the owner): scoped API key with the server IP allowed, the webhook URL and secret in each brand's GitHub secrets, Apple Pay domain file after deploy. See CarmaCars docs/ops/airwallex-setup.md.

## Kit versions Dec 6
0.4.9 Airwallex adapter, 0.4.10 CSP option for Airwallex (PR 95) and button motion (PR 101), 0.4.11 crawler watch (PR 98, 99) and the elastic switch (PR 102). Two changes shared a number by mistake, so 0.4.12 is the first version that holds all of them: vendor 0.4.12 (or the commit that bumped it).
