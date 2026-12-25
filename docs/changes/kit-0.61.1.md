# Kit 0.61.1: pages that never reload in a loop, readable text on very large screens, card messages in one place

- `client-error/recover.ts` and `client-error/StaleGuard.tsx`, one copy for every brand. Before, a page that kept failing reloaded itself every minute, without end where the browser keeps no session storage, and an error in the background reloaded a page somebody was using. Now only the error page reloads, once in 10 minutes. Anywhere else a line says the site was just updated, with a Refresh button.
- `ui/tokens.css`: over about 2300 px wide the root text size grows with the screen, up to 24 px.
- Server: `server-dns` has the action `email-text`: Cloudflare stops rewriting email addresses in the pages, which drew each page twice. `apply` does it too.

**A brand adopts it:** install 0.61.1; in the root layout use `StaleGuard` from `@almash/kit/client-error/StaleGuard`; in `error.tsx` use `recoverInBrowser` from `@almash/kit/client-error`; where `reloadIfStale` was called use `tellIfStale`; delete `src/lib/client-error/recover.ts` and its guard. A brand that does not import `ui/tokens.css` copies the one rule for large screens, and gives its page column a width in rem, not px.

Tests: `packages/kit/src/client-error/recover.test.ts` (moved from the hub). Rollback: the previous version.

## Refund and dispute messages in one place (REQ-057, REQ-078)

- `airwallexRecordCalls(api, other)` (`@almash/kit/payments`): reads the refund or dispute again from Airwallex and answers the database call to make, `refund_event` or `dispute_event`, with its one argument `p`. Brands had their own copies, and some sent the fields without `p`, so nothing was recorded.
- `payments.sql.tmpl`, `app.refund_event`: when the bank returns a refund that was reported as made, the books stay as they are and one To do asks Finance to pay the person another way. Changing the books by itself could have sent a payout on it.
- `payments.sql.tmpl`, `app.dispute_event`: a dispute of a payment the site does not know is ignored. The Airwallex account is shared by the brands, so each brand also hears of the others' disputes.

**A brand adopts it:** install 0.61.1. In its Airwallex webhook, let `other` through (an early answer on a missing `event` skips it) and run `airwallexRecordCalls` inside `applyEventOnce`. Then read its own newest `refund_event` and `dispute_event`: a brand that already asks a person about a returned refund, or that changes its books on purpose, keeps its own way; the others get a migration with the two rules above, as in the template. Test with one signed message through the real route that reads the stored row.

Tests: `packages/kit/src/payments/airwallex.test.ts`, `packages/kit/src/sql/tests/04_payments.sql`. Rollback: the previous version.
