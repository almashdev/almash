# CarmaCars port log

Each time CarmaCars ships, the fixes that belong to the shared platform are ported here (the kit, the hub, the site) and this log says through which CarmaCars commit. Read it first the next time: port only what CarmaCars changed after the commit below. Each business repo keeps its own log.

**Ported through CarmaCars `carmacars/carmacars` origin/r50-int `f363f2ab` and origin/r51-booking `a3aa34c9` (2026-11-24): release 50 (hotfix 3650, 3700 to 3820) and release 51 booking (3900). Not yet: origin/r51-guide (`eb44daf1`, Guide me, 3950).** Before this: `ac859ff3` (hotfix 3420, 3430, release 49), then release 48 (`docs/changes/*r48*`, `docs/almash-port/progress.md`).

## 2026-11-25 port, round 4 (calendar invites, in-site calls, townhall slides, step pipeline, check-ins, academy visuals)

**Round 4 ported CarmaCars origin/r50-int `adb3c5c2` (4000 to 4002, 4200 and 4201 visuals, 4510 to 4513, 4600, 4620, 5000, 5010, 5011), 2026-11-25.** Kit 0.1.8 (the master copy): `calendar/`, `calls/`, `learn` visuals and the joke rule, `sql/checkins.sql.tmpl`, `sql/steps.sql.tmpl`, with unit and SQL tests.

| Item | Here |
|---|---|
| Academy: a See it visual in every section (4201) | kit done: `learn/visuals.tsx`, `learn/icons.ts`, the check (two pictures at least, alt text, known icons, webp under /academy of 150 KB or less). The site's academy got its See it lessons too (the kit check requires them): every section (6), `site/db/migrations/0021_learn_content.sql`. No annotated screens yet (they need captures of the running build). |
| Academy jokes: one per question where it fits (owner rule 2026-11-24) | kit done: `joke` is optional, never the answer, never shared between questions, under 90 characters. The site: the pool is gone; 7 of 36 questions have their own joke. |
| Calendar invites by email (5000) | done in the hub (0017): the weekly staff meeting series to every team member (invite, updates, a skipped week struck out, CANCEL when someone leaves) and interview invites with the candidate's own link (moves, cancels); `.ics` from kit `calendar`, attached by the outbox sender; Add to calendar on `/meeting`. |
| In-site calls (5010, 5011) | done in the hub behind the kit provider seam, off until the shared LiveKit is configured: `/meeting/live`, `/hiring/interview/<id>`, the candidate's `/meet/i/<link>`, attendance by itself, Admin live list, outside link fallback. `infra/livekit/` holds the shared server template (one key pair per build). |
| Townhall deck slides (4600, 4620) | done: no business had a townhall, so the hub runs one weekly staff meeting for all Almash staff (the owner's wish), with visitors trend, top incident (or an Admin's pick), disputes, birthdays, a line per team member, bugs fixed with reporter shout-outs, tech updates. |
| Owner/supplier step pipeline (4510 to 4513) | kit done (`sql/steps.sql.tmpl`, `steps/model.ts` with its test); wired in boook (owners) and ajar (listers); n/a for the hub (no owners). |
| Monthly check-in visits (4000 to 4002) | kit done (`sql/checkins.sql.tmpl`); n/a for the hub. |
| Connector read tools | n/a. |
| Checks | hub DB suite on a fresh database: all passed (19 files); hub unit tests 80 passed; hub `tsc` clean; hub `next build` passed locally once (then removed); kit unit tests 277 passed; kit SQL: the new suites pass. Left as found: kit SQL `10_bug_report` (one assertion) and `12_photo_render` (three) read RLS tables as the server role, which the plain test database does not let bypass RLS. |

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
