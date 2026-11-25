# CarmaCars port log

Each time CarmaCars ships, the fixes that belong to the shared platform are ported here (the kit, the hub, the site) and this log says through which CarmaCars commit. Read it first the next time: port only what CarmaCars changed after the commit below. Each business repo keeps its own log.

**Ported through CarmaCars `carmacars/carmacars` origin/r50-int `f363f2ab` and origin/r51-booking `a3aa34c9` (2026-11-24): release 50 (hotfix 3650, 3700 to 3820) and release 51 booking (3900). Not yet: origin/r51-guide (`eb44daf1`, Guide me, 3950).** Before this: `ac859ff3` (hotfix 3420, 3430, release 49), then release 48 (`docs/changes/*r48*`, `docs/almash-port/progress.md`).

## 2026-11-25 port, round 3 (investor portal, academy, sweeps)

**Round 3 ported CarmaCars origin/r50-investor-docs `609d10db` (4300, 4301), origin/main `424b8e28` (300 ms), `243ac107` (disabled hints) and `a810549a` (4200: academy jokes), 2026-11-25.**

| Item | Here |
|---|---|
| Investor portal (4300, 4301) | done in the kit (the master copy): `investor/` (sign-in by a one-time emailed link, the Documents library with versions and 5-minute signed links, What's new from the release notes with the deny list, branded emails, the Admin screens) and `sql/investor-portal.sql.tmpl` with `sql/tests/13_investor_portal.sql`; every business wired it (see each repo's log). n/a for the hub and the site: Almash has no investor documents set. |
| Academy: one joke option per question (4200) | done: `learn/content.ts` refuses a question without one; the site's academy has them (`0020_learn_content.sql`). |
| Academy: a visual in every section (4201) | pending: needs screenshots of the live screens. |
| Monthly check-in visits (4000) | n/a: no rentals here. |
| Admin connector read tools (3870, 3871) | n/a: no connector here. |
| Every disabled button has a hint | done: the hub and the site; the kit `Act` button takes `disabledHint`. |
| Every animation at or under 300 ms | done: the hub, the site and the kit `ui-kit.css`. |

## 2026-11-24 port, round 2 (the rest of release 50)

**Round 2 ported through CarmaCars origin/main `376600b3` (`424b8e28`: the production card provider is Helcim) and origin/r50-investor-docs `609d10db` (read, not ported yet), 2026-11-24.**

The kit (vendored, `packages/kit/VENDORED_FROM`) now has: Helcim as the only card processor (`cardProvider` never returns Stripe; production unset means helcim, off until its keys exist; no Stripe origin in the CSP or the payment permission), `queueManualPayouts` with `sql/manual-payout.sql.tmpl` (a payout due becomes an Admin To do; marking it done records it sent by hand), `bug-report/` with `sql/bug-report.sql.tmpl` (button, form, page capture, redacted logs, server checks, the Admin inbox, the hub inbox kind `bug_report`, the copy above every pop-up and the left-edge tab under 48rem), `guide-me/` with `sql/guide-me.sql.tmpl` (engine, coach, link, step file check, preference and run tracking for staff and every portal's people), and `photos/` with `sql/photo-render.sql.tmpl` (render chain, gate, three tries, timeouts counted, spend cap, flags; the real photo stays until a render passes).

| Item | Here |
|---|---|
| Helcim everywhere, nothing on Stripe | done in the kit (the master copy): `payments/provider.ts`, `security/csp.ts`, tests; the hub and the site take no payments. |
| Report a bug | done: the hub (header, `/bug-reports`, `0016`) and the site's staff portal (header, `/staff/bug-reports`, `0019`, new reports in the hub inbox). Above pop-ups and the left-edge tab come with the kit button. |
| Guide me | done: the hub (3 workflows) and the site (2), preference and runs, `docs/guide-me-coverage.md`. |
| Photo pipeline | n/a: no photos here (the kit module is built: `photos/`, `sql/photo-render.sql.tmpl`). |
| Every disabled button has a hint | done on the hub Inbox and action dialogs; the site-wide sweep is the next pass. |
| Monthly check-in visits (r50 4000) | pending: next pass. |
| Academy: one joke answer per question, a visual in every section (4201) | pending: next pass. |
| Admin connector read tools (comms, recordings, ID checks, invoices with HST, signed photo links, payer matching) | pending: next pass. |
| Investor portal: Documents library and What's new for investors (r50-investor-docs 4300, 4301) | pending: the branch was pushed during this round; it needs its own pass (an investor portal where none exists). |
| Gallery counts renders toward the phone gate | pending: next pass. |

## 2026-11-24 port (release 50, release 51 booking)

The kit (platform repo `almash-rebuild`, vendored here, patch note in `packages/kit/VENDORED_FROM`) carries the shared parts: `payments/provider.ts` (`cardProvider`, `cardSetupFromEnv`, `offPayments`, `CardsOffError`), `payments/helcim*.ts` (the Helcim adapter, API client, fake, confirm and webhook handlers, HelcimPay.js browser helper; unit tests in `helcim.test.ts`), `payments/etransfer.ts` (the e-Transfer steps), `sql/helcim.sql.tmpl` (the Helcim store, SQL test `08_helcim.sql`), Helcim in `security/csp.ts`, `runPayouts` leaving payouts queued when the processor has no Connect, `ui/BugOverPopup.tsx` with `ui/bug-overlay.ts`, and the approval kinds `reimbursement` (money, decided in the portal) and `booking_request` in `internal/bridge.ts`. The hub's Admin inbox and its morning and end-of-day digests take any approval kind a business sends (`hub.approval.kind`, digests group by kind), and the inbox labels the two new ones.

| Item | Here |
|---|---|
| Card processor seam (Helcim, Stripe, off, fake; e-Transfer when off) | n/a: the hub and the site take no payments. |
| Field and staff expenses: whose money paid | n/a: no expense uploads. |
| Photos: one studio look, processed renders on hero and home, no heavy decoding in a request | n/a: no product, listing or vehicle photos. |
| Sign before transfer, owner documents prefilled | n/a: no owners or listers. |
| Book instantly or Request to book | n/a: no bookings (the hub lists booking requests a business sends: `booking_request`). |
| Report a bug clickable above every pop-up | skipped: the hub and the site have no Report a bug button yet (the reference bug report, release 37, was never ported to the hub); the kit `BugOverPopup` is ready to mount beside it. |
| Guide me (r51-guide) | skipped: r51-guide was not ported in this pass. It needs its own release: the coach engine and component go into the kit first, then each business writes step files for its own key workflows and puts the step anchors on its live screens. |
