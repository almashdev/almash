# Boook build plan

Five releases. R1 is a deployable MVP that takes stay requests on property pages, with city and area SEO, first-party analytics, email, the shared phone line, hub SSO and a stay calendar that prevents double booking. R2 makes stays bookable and paid. R3 runs the properties (turnovers, check-in, damage). R4 brings property owners on board. R5 adds channels and the long tail.

| Release | Goal | Size |
|---|---|---|
| R1 | Platform base, property pages, city and area SEO, stay requests, leads, signals, stay calendar, email, phone, hub contract | L |
| R2 | Offers, instant book, nightly pricing and taxes, Stripe, damage deposit holds, rental agreement and house rules, guest portal, iCal sync with listing sites | XL |
| R3 | Operations: turnover jobs with photos and checklists, self check-in, condition reports, damage and claims, maintenance, guest ID, reviews, chat and AI answers | L |
| R4 | Property owners: application, onboarding, management agreement, owner portal, statements, payouts, photo studio, partners | L |
| R5 | OTA channel API and feeds, languages, licence forms, protection products, debits, investor (off), store app | M |

## How to read this plan

- Every feature is named by its row in the Almash repo's `docs/spec/carmacars-inventory.md` as "Row name (section)". The full list at the end walks the whole inventory column for this business: every row not marked N is placed in a release, given to the hub or infra, or skipped with a reason.
- CarmaCars paths use the inventory's short forms, all inside the attached read-only CarmaCars repo: `mig` = `supabase/migrations/` (open the file whose name starts with the number), `f/` = `web/src/features/`, `s/` = `web/src/server/`, `sa/` = `web/src/server/actions/`, `i/` = `web/src/integrations/`, `l/` = `web/src/lib/`, `api/` = `web/src/app/api/`, `wf/` = `.github/workflows/`, `ch/` = `docs/changes/`. Email codes are rows of `emails/catalogue.json`.
- Port rule for every row: CLAUDE.md "Copy from CarmaCars first". Where the kit already has the piece (the note says so), use the kit and port only what is missing.
- Each release is one branch, one combined CI run, one deploy. A release is done when its acceptance list passes on the live site and `docs/KNOWLEDGE_BASE.md` and `docs/releases/` are updated.
- Sizes: S (under a day of agent work), M (1 to 2 days), L (3 to 5 days), XL (a week or more). Ported migrations are counted roughly.
- If a SHARED_TODO item (Almash repo `docs/handoff/SHARED_TODO.md`) is not in the kit yet when a release needs it, port it locally under `src/lib/<module>-local/` and keep going.

## Before R1: existing repo check (first hour of the first session)

The Boook brand repo already has working pages. List every existing page, form, table and integration in `docs/KNOWLEDGE_BASE.md`, then mark each R1 row as "exists, upgrade", "exists, replace with port" or "new". Keep existing URLs (301 any that move). Existing properties, stays and guests move by the hub spec section 12 cutovers, with `db/migrations/0001_baseline.sql` as the exported schema if there is data to keep.

## R1: property pages and stay requests (L)

Features (inventory rows):
- Platform, security, CI, SEO, email, signals, leads, to-dos and the hub contract (the common platform set, listed in the R1 table at the end), with `orders.kind = booking`.
- Properties: Catalogue listing (14) by city, area, type, guests, dates; Item page (14) as property page; Per-item search copy (13); Fleet signature (1) rebuilds pages on change; Sample items (21) only until real properties are loaded; Address autofill (8) for property addresses (exact address never public).
- Places SEO from day one: Search terms x places (13) for cities with properties, Places gazetteer pipeline (13) loaded for those regions only, Region and scope switches (13).
- Stays: Request to book (16) as stay request (dates, guests, purpose), My request page (14), Calendar (16) per property with manual blocks, Placeholders and conflicting dates (16).
- Phone (shared line): Caller matching (10) covering guests and owners, Notes box (10), Call helper (10) Boook tab, Missed-call handling (10), Call and Text buttons (10), Number masking (10), Lead hold (10), Calls first (10).

CarmaCars files to copy: the common R1 set (`f/capture`, `s/capture.ts`, `api/capture`, `f/sales-leads`, `f/visitors`, `f/alerts`, `f/unanswered`, `f/activity`, `f/bug-report`, `f/legal`, `f/phone/{QuoButtons.tsx,quo-links.ts}`, `f/caller/CallHelper.tsx` data shape, `web/src/components/{CookieBanner,FormGuard,InfoTip,JsonLd,Faq,AnswerBlock,Crumbs,DateInput,DateRangePicker}.tsx`, `emails/{build,check,shots}.mjs`, `emails/src/*`, `web/scripts/verify-live.mjs`, `web/tests/lint/*`) plus `f/fleet`, `f/listing-page`, `f/booking` (request form), `s/request.ts`, `/my-request`, `f/calendar`, `f/places`, `web/scripts/places/{build,load}.mjs`, `/place-data`, `l/edge/fleet-sig.ts`, `f/addresses`, `api/address`, `web/scripts/gen-sample-*.mjs`. Migrations: the common set (`0013`, `0017`, `0060` visitors part, `0086`, `0090`, `0118`, `0235`, `0433`, `0440`, `0460`, `0462`, `0470`, `0601`, `0800` notes part, `0950`, `1153`, `1506` rules, `2320`, `2321`, `2520`, `2560`, `2580`, `2720`) plus `0016_request_to_book`, `0061_seo`, `0095_local_seo_places`, `0098`, `0108`, `0283_placeholder_bookings`, `0284_conflicting_dates`, `2120` addresses, `2350`, `2402_r40_seo_scope`, `2403`.

Emails: `renter_request_received` to `stay_request_received`, `renter_request_declined` to `stay_request_declined`, `renter_request_needs_info`, `renter_continue_request`, `staff_booking_request_new` to `staff_stay_request_new`, `staff_request_waiting`, `staff_calendar_conflict`, site health emails.

What changes for Boook: properties table (type, city, area, bedrooms, beds, baths, max guests, amenities, house rules, check-in and check-out times, from-price) replaces vehicles; pages `/<type>-rental/<city>` and `/<city>/<area>` only where real properties exist; LodgingBusiness or Product with offers JSON-LD per property; the calendar blocks nights (check-out day free); stay request is answered by staff (offers and payment in R2).

Acceptance (live site):
1. A stay request on a property page creates one lead and one `booking` order (status_group `new`), sends `stay_request_received`, and staff see it in the queue with the dates highlighted on the calendar.
2. A manual block and an overlapping request show the conflict plainly on the calendar and the request.
3. City and area pages exist only for places with properties, pass the SEO audit, are in the sitemap and IndexNow log; turning a city off removes its pages from the sitemap without deleting data.
4. Hub SSO with 2FA, contract test, shared-line match of a guest number to the Boook record and script tab, unassigned lead alert, one-click unsubscribe, Lighthouse at 375 px, `/api/health` schema equal to db_schema.
5. No exact address appears on any public page or in page source (test).

## R2: bookable, paid stays (XL)

Features: One offer per request (16), Choices drive charges (16), Offer expiry (16) (expired 7 days become leads), Instant book (16), Book it now (16), Booked when accepted (16), Drafts (16), Manual rentals (16) as phone bookings, Bookings > Now (16) as arrivals, in-house, departures, owed; Booking page (16), Renter walkthrough (16) as guest walkthrough, Cancellation tiers (16), Pricing: rate cards (16) nightly, weekend, cleaning fee, length-of-stay discounts; Lead-time pricing (16), Tax rules (16) accommodation tax and HST, Secondary contact (16), Wallet + calendar link (16); Calendar sync (iCal) (16) two-way with Airbnb and VRBO, Calendar feed recovery (29); Status flows (4); Stripe payments, Pay links, One card charge, Sign and pay on one page, Card payments outside, Manual payments, Payments view, Credit card required, Deposit holds (damage deposit), Refunds and disputes, Balance overdue chase, Dev fake payments (17), Expired holds fallback (29); In-house e-signature, Sign links, Agreement generation as rental agreement plus house rules, Paper signature fallback, Document store, Forms drafts (18); Customer portal (7) as guest portal with customer sign-in rows (6); Customer invoices, Reconciliation, Fee audit (22); Transactional texts, Call lanes, Email the customer from the portal (10); Staff digests, Reminders, ICS, Booking moments, One alert per booking moment (9); Auto leads, Bulk assignment, Whole person, Person timeline, Sales dashboard, No credit for support, Request-failure follow-up (12); Signed links, View-as, Approval guards, In-window access, Forced terms, Account deletion, Limited views (5); PDF, export, bookings search (8); Data health (3); Guided actions, Approvals, View-as and portals list (26).

Files: `f/offers`, `s/book-now.ts`, `f/bookings-now`, `f/booking-page`, `f/booking-sections`, `f/walkthrough`, `f/rates`, `supabase/functions/calendar-sync` (as a tick job), `api/ical/[token]`, `/admin/calendar-sync`, `s/pay-card.ts`, `s/paylink.ts`, `s/pay-token.ts`, `s/stripe-events.ts`, `s/deposit-auto.ts`, `api/jobs/deposits`, `f/money`, `s/money-steps.ts`, `sa/manual-records.ts`, `f/signing`, `s/signing/*`, `s/agreements/*`, `s/sign-requests.ts`, `f/documents`, `s/files.ts`, `i/storage/sign.ts`, `s/pdf-jobs.ts`, `f/portal`, `web/src/app/account/*`, `l/auth/*`, `f/messages`, `f/wallet`, `s/wallet.ts`, `api/booking-ics/[token]`. Migrations: `0003_pricing`, `0011_status_flows`, `0019_booking_app`, `0062_calendar_sync_recovery_uptime`, `0112_custom_price_tax`, `0129`, `0154`, `0175`, `0177`, `0185`, `0186`, `0198`, `0215_booking_calendar_wallet`, `0230`, `0241`, `0250`, `0260`, `0261`, `0262`, `0271`, `0330`, `0332`, `0360_lead_time_pricing`, `0430`, `0502`, `0540`, `0541`, `0569`, `0680`, `0720`, `0721`, `0741`, `0750`, `0873`, `1105`, `1304`, `2430`, `2650`.

Emails: `renter_offer_*` (stay_offer_*), `renter_booking_confirmed` (stay_confirmed), `renter_booking_reminder`, `renter_booking_cancelled`, `renter_booking_cancelled_by_us`, `renter_pickup_details` (check_in_details), `renter_pickup_soon` (check_in_soon), `renter_return_due` (check_out_due), `renter_return_reminder`, `renter_agreement_ready`, `renter_agreement_signed`, `renter_agreement_version`, `renter_payment_receipt`, `renter_payment_failed`, `renter_deposit_declined`, `renter_deposit_released`, `renter_refund_issued`, `renter_balance_overdue`, `renter_trip_started` (stay_started), `renter_trip_checkin` (mid-stay check-in), `renter_staff_message`, `staff_calendar_feed_failing`, `staff_calendar_conflict`, `staff_payment_failed`, `staff_dispute_opened`, `staff_cancellation_received`, `staff_approval_needed`, `staff_digest_*` per Boook role.

What changes: nights not days; cleaning fee and accommodation tax lines; damage deposit hold timed before check-in (setting); check-in details (address, access code) released only to a signed, paid stay inside the window; iCal export per property and import from each listing site; stay statuses: requested, offered, accepted, signed, paid, checked in, checked out, closed, cancelled.

Acceptance:
1. Guest requests, staff send one offer, guest accepts, signs agreement and house rules, pays on one page with a test card; the nights block on the calendar and on the iCal export within one tick.
2. A booking imported from an Airbnb iCal feed blocks the nights; a failing feed raises `staff_calendar_feed_failing`.
3. Tax lines match the city's settings to the cent (DB test for each configured city).
4. Damage deposit hold placed before check-in, never captured into revenue, released by Finance.
5. Access code and exact address are unreadable to the guest before payment and signature (DB test).

## R3: operations (L)

Features: Field jobs (20) as turnover and cleaning jobs created from stays, Field crew portal (7), Field staff manifest (27), Handover (20) as check-in and check-out inspection, Self check-in (20), Condition reports (20), Returns and overdue (20) as late check-out, Daily checks (20), Field pay and spending (20), Incidents and accidents (20), Damage and claims (20), Maintenance tracker (20), Photos stuck (29); Deposit guard (17), Extra charges after the rental (17); Incident card (18) as house manual QR; ID/licence upload + read (19) as guest ID, Identity review queue (19), Additional drivers (19) as additional guests, Renter details completion (19), Unverified requests (16), Vision: document (11), Data retention purge (4), Risk-style flags (12) as guest risk panel, Account merge (4); Edit dates, Extensions (extra nights), Change requests, Add-ons, Long rentals (monthly stays) (16); Reviews requests, Google sync, Review helper (15), Reviews on SEO pages (13); Live chat, Meta messaging, AI auto-replies (10), LLM adapter, AI budget, AI chat answers, AI lead intent, AI SEO writing queue, Claude connector (11), OAuth server, API keys, Google OAuth, Phone sign-in, Sign-in settings (6); Page families (events stays), Longer pages, Writing kit, SEO batches (13); Discount games, Phone number box, Exit intent, Greeting by name, PWA (14); Email campaigns, pacing, comeback, Promo codes, My discounts, Event pages (9, 15); Site search (8), Web push (9), Inbound email (9), Usage guard (1, 3); One-click visitor actions, Per-item interest, Live map (12); Site Call button (10).

Files: `f/field`, `f/field-portal`, `web/src/app/staff/field/*`, `f/handover`, `api/handover-photo`, `sa/self-handover.ts`, `f/returns`, `/staff/checks`, `f/field-pay`, `s/field-finance.ts`, `/account/incident`, `/admin/incidents`, `/admin/damages`, `f/maintenance`, `f/deposit-review`, `s/deposit-guard.ts`, `f/incident-cards`, `f/licence`, `s/licence-read.ts`, `i/vision/*`, `/staff/verify/[number]`, `s/portal/driver-links.ts`, `api/jobs/purge`, `f/addons`, `f/reviews`, `s/reviews/google.ts`, `f/chat`, `f/auto-reply`, `i/llm/*`, `i/ai/*`, `f/games`, `f/search`, `f/push`. Migrations: `0006`, `0008`, `0020`, `0066_add_ons`, `0071`, `0089`, `0130`, `0139`, `0146`, `0151`, `0155`, `0162`, `0165`, `0331`, `0480`, `0532`, `0542`, `0545`, `0602`, `0813`, `0844`, `0880`, `0912`, `0955`, `1010`, `1051`, `1066`, `1150`, `1200`, `1870`, `2002`, `2110`, `2300`, `0370`, `0561`, `0300`.

Emails: `staff_field_job_assigned`, `staff_field_job_changed`, `staff_field_jobs_today`, `staff_field_jobs_tomorrow`, `staff_return_findings`, `renter_damage_found`, `renter_extra_charge`, `renter_final_statement`, `renter_late_return_*` (late_check_out_*), `staff_late_return_alert`, `renter_accident_instructions` (report an issue), `staff_incident_reported`, `renter_identity_*`, `staff_identity_review`, `renter_driver_link` (guest_link), `renter_extension_*` (extra_nights_*), `renter_change_*`, `renter_review_*`, `staff_review_received`, `renter_chat_transcript`, `staff_chat_waiting`, `renter_game_code*`, `renter_promo_expiry_*`, `renter_comeback_*`, `marketing_weekly`.

What changes: a turnover job is created for every check-out with the next check-in as its deadline; checklist per property (settings); check-out photos by the crew drive the deposit review; guest ID rule per property (OPEN_QUESTIONS 5); house manual QR opens the guest's digital house manual.

Acceptance: 1. Each check-out creates one turnover job due before the next check-in; the crew completes it with photos and checklist on a phone at 375 px. 2. Damage found on check-out photos captures part of the hold after review, within limits. 3. A late check-out sends the notices and adds the fee from settings. 4. Guest ID images purge 90 days after check-out unless a claim is open.

## R4: property owners (L)

Features: Supplier application (21) as owner application, Onboarding checklist, Supplier added alone, Add items as address-first property add, Supplier terms per item, Supplier visibility rules, Listing pipeline, Listing photo studio, Drive photo import (21); Supplier pipeline, Marketplace/directory sign-ups, Social scheduler, Short social video, Marketing photo scenes, Advertising automation, Rewards (15); Sales brings in suppliers, Sales work modes, Staff gamification (12); Supplier portal (7) as owner portal, Partner portal (7); Supplier agreement set (18) as management agreement; Owner fee privacy (5); Owner trip-complete email (9); Supplier fee invoices, Supplier statements, Payouts, Booking split, Company monthly statement, Expenses, Partner invoices (22); Referral partners (24); Earnings calculator, Referral links, Guides (14); Owner's own trip, Change the item (move stay), Price limits (16); Supplier handoffs, Vehicle disable as take property offline, Field help and referrals (20); Similar items check (26); Staff assistant, AI image editing, AI social video, AI guide rewrite (11); User guides, Stuck help, Academy brand path, Role KPIs, Commissions (25, 26); Guide links in emails (9); Maps caps (3); Audits, CPU trimming, Security audit (2, 3, 5); Native app links (6).

Files: `/list-your-car/apply` (as `/list-your-property`), `sa/apply.ts`, `f/onboarding`, `s/onboarding.ts`, `f/terms`, `f/listing`, `s/listing-worker.ts`, `s/listing-photos.ts`, `i/photos/*`, `s/drive-import.ts`, `f/owner-pipeline`, `f/owner`, `web/src/app/owner/*`, `f/owner-agreement(s)`, `web/scripts/gen-owner-agreements.mjs`, `f/owner-billing`, `s/statement-mail.ts`, `api/jobs/statements`, `/admin/payouts`, `f/referral`, `f/partner-invoices`, `f/social`, `f/marketing-photos`, `f/ads`, `f/rewards`, `f/assistant`, `f/guides`, `f/kpis`. Migrations: `0007`, `0022`, `0029_owner_portal`, `0039`, `0067`, `0135`, `0156`, `0164`, `0196`, `0205`, `0214`, `0217`, `0238`, `0264`, `0281`, `0340`, `0344`, `0354`, `0546`, `0547`, `0820`, `0821`, `0823`, `1205`, `1301`, `1830_r35g_owner_fee_privacy`, `2480`, `2620`.

Emails: `owner_application_*`, `owner_account_created`, `owner_onboarding_steps`, `owner_agreement_*`, `owner_new_booking` (owner_stay_new), `owner_booking_changed`, `owner_trip_completed` (owner_stay_completed), `owner_weekly_summary`, `owner_statement_ready`, `owner_invoice_issued`, `owner_fee_invoice`, `owner_payout_sent`, `owner_bank_details_changed`, `owner_incident_opened`, `owner_incident_update`, `owner_document_due`, `owner_recruit_outreach`, `staff_owner_application_received`, `staff_statements_ready_for_approval`, `staff_payouts_due`, `partner_invoice`, `renter_vehicle_disabled` (stay_moved).

Acceptance: 1. An owner applies, signs the management agreement, adds a property address-first and sees it published after review. 2. The monthly owner statement PDF ties stays, fees, expenses and payout to the cent; Finance approves before it sends. 3. An owner never reads guest-side fees beyond their share (DB test). 4. An owner's own stay books at $0 with a badge and blocks the calendar.

## R5: channels and the long tail (M)

Features: Channel API (6) as OTA feed, Listing channels, Facebook Marketplace kits (15), Partner widget and feed, Channel partners (24), Partner rental companies, Fleet supplier route as property managers (21); AI Turo email matching and Turo/marketplace import (11, 21) as Airbnb and VRBO booking emails; Languages (13) English and French first, Vehicle catalogue pages as property-type pages, SEO data loads (neighbourhood facts) (13); Government forms filler, Registry visits (18, 21) as short-term rental licence forms where a city needs them; Coverage choice, RentalCover quotes (17), Affiliate coverage link (14) as travel insurance; Chauffeur service (16) as concierge; Tolls, tickets, fines (20) as noise and parking fines; Automatic monthly debit, Missed debit recovery, Kickbacks, Finance model (22, 29); Owner exit, Move item, Profit extras, Owner referral links (21); Investor portal and section 23 rows, Investor video, Investor search traction (off by default); Partner CRM sync (12); Store app (27).

Files: `api/channel/v1/[...path]`, `f/channel`, `docs/channel-api.md`, `api/feeds/[token]`, `/admin/marketing/channels`, `f/marketplace`, `app/partner-widget/[partner]`, `app/partner-feed/[partner]`, `f/partner`, `f/turo`, `s/turo-ai.ts`, `api/inbound/turo`, `f/i18n`, `f/official-forms`, `s/government-forms.ts`, `f/coverage`, `f/chauffeur`, `f/tolls`, `supabase/functions/owner-debit` (as a tick job), `f/profit-extras`, `f/investor`, `apps/carmacars/`. Migrations: `2304_r37_channel_api`, `0216`, `0410`, `0510`, `0710`, `0093`, `0105`, `0361`, `0063`, `0088`, `2004`, `2302`, `0047`, `0122`, `0870`, `0009`, `0037`, `0038`, `0056`, `0871`, `0543`, `0581`, `0390`.

Acceptance: 1. A partner key reads properties, rates and availability (JSON and XML), rate limited, with no personal data. 2. An Airbnb booking email creates or matches the stay within one tick. 3. Each optional feature stays off (404, not in the sitemap) until its setting is on.

## Full row list by release

Generated from the inventory: every row for this business, its release, the CarmaCars files the row cites, and what changes here.

Rows covered: 474. R1 170, R2 85, R3 78, R4 56, R5 37, Hub 33, Infra 11, Skip 4.

### Rows in R1

| Inventory row (section) | Mark | CarmaCars files to open | What to build or change here |
|---|---|---|---|
| One Next.js app for site + every portal (1) | Y | `web/src/app`, `web/README.md`, `docs/architecture.md` | One app, route groups `(site)`, `admin`, `staff`, `account`; keep the existing brand repo's pages and move them into the groups |
| Website as Node server in Docker behind Caddy (1) | Y | `infra/vps/web/{Dockerfile,site.caddy,docker-compose.yml}`, `web/scripts/vps-server.mjs`, `l/platform/{runtime,node-edge,cron-plan}.ts`, `docs/hosting/off-cloudflare.md` | `output: standalone`, `infra/docker/app.Dockerfile`, `infra/caddy/sites/biz.caddy.tmpl`; minute tick from `kit/platform` |
| Deploy pipeline (VPS) (1) | Y | `wf/deploy-vps.yml`, `scripts/deploy/{vps.sh,web-vps.sh,web-vps-remote.sh,supabase.sh,sb.sh,email-templates-sql.mjs,auth-templates.mjs,vapid.sh,quo.mjs,fee-audit.sh,owner-steps.sh,lib.sh}` | Kit `ci/ci.yml` deploy job + `infra/ci/deploy-app.sh`; drop Edge Function and VAPID push steps until used |
| Owner-steps annotation (1) | Y | mig `0321_owner_steps`, `scripts/deploy/owner-steps.sh` | Port `owner-steps.sh` and the `owner_steps` table; lists SETUP.md steps still open |
| Worker/Node smoke and bundle budget (1) | Y | `web/scripts/{worker-smoke,node-smoke,worker-size}.mjs`, `ch/10-22-worker-size.md` | Node smoke only (kit ci.yml step 7) |
| Cloudflare free tier in front (1) | Y | `infra/cloudflare/email-forwarder/`, `i/turnstile`, `f/forms/Turnstile.tsx` | Proxied DNS, Turnstile widget; email forwarder Worker in a later release (inbound email row) |
| Integration adapters with fakes (1) | Y | `i/README.md` and 17 adapters | Copy the `i/README.md` rule: interface, real, fake by dynamic import |
| Edge page cache + last-good copy (1) | Y | `l/edge/{page-cache,global-store,warm,tag-cache-gen}.ts` | `kit/platform` `LastGood` + disk cache on Node only |
| Public read cache in the database (1) | Y | mig `0533_public_read_cache`, `0534_public_read_cache_safeupdate` | Port `0533`/`0534` as one migration; drop on settings change |
| Fleet signature + public rebuild (1) | A (properties) | `l/edge/fleet-sig.ts`, `api/jobs/public-rebuild` | Properties signature rebuilds city, area and type pages when a property changes |
| Minute/5-minute cron plan + jobs-due gate (1) | Y | `l/platform/cron-plan.ts`, `l/edge/cron-gate.ts`, mig `0076_cpu_and_storage` | `kit/platform` `tick` and `due`; port `cron-plan.ts` job list idea |
| Token-gated job endpoints (1) | Y | `api/jobs/*`, `s/job-auth.ts` | One `/api/tick` with shared secret calls jobs in-process; keep `s/job-auth.ts` for any manual job route |
| Edge Functions for outside calls (1) | A (+ iCal, owner payouts) | `supabase/functions/*` | No Edge runtime (spec D2): `send-outbox` becomes `kit/email` outbox in the minute tick |
| Setup and env documentation (1) | Y | `docs/setup.md`, `docs/decisions/`, `infra/vps/web/web.env.example` | `docs/setup.md` + `.env.example` from SETUP.md |
| GeoIP and visitor place (1) | Y | `l/platform/node-edge.ts` | Cloudflare visitor location headers (spec 9 Cloudflare row) |
| CI pipeline (2) | Y | `wf/ci.yml`, `.github/ci-run.sh`, `scripts/test-merge.sh`, `docs/ci-minutes.md` | Copy kit `src/ci/ci.yml` and `seo-check.yml`; one combined run per release |
| CI minutes budget (2) | Y | `docs/ci-minutes.md` | Copy `docs/ci-minutes.md` rules |
| Migration guard (2) | Y | `scripts/check-migrations.mjs`, `docs/engineering-rules.md` | `npx almash-check-migrations` (kit), folder `db/migrations` |
| Generated DB types (2) | Y | `web/scripts/gen-types.mjs`, `l/db/types.ts` | `npm run db:types` into `src/lib/db/types.ts` |
| Schema marker (2) | Y | `l/schema-marker.ts`, `api/health` | `src/lib/schema-marker.ts` `SCHEMA_MARKER`; `x-almash-schema` header; `/api/health` via `kit/platform` |
| Release notes from change records (2) | Y | `scripts/{gen-release-notes,check-release-notes,check-change-guides}.mjs`, `docs/runbooks/release.md`, `docs/releases/` | Copy the three scripts and `docs/runbooks/release.md` |
| Post-deploy live verification (2) | Y | `web/scripts/verify-live.mjs`, `wf/verify.yml` | Port `verify-live.mjs` with this site's key pages |
| Engineering rules with checks (2) | Y | `docs/engineering-rules.md`, `web/eslint.config.mjs` | Copy `docs/engineering-rules.md` and the eslint rules |
| Text/copy checks (2) | Y | `scripts/check-text.sh`, `web/tests/lint/copylint.mjs` | `npx almash-check-text` + port `copylint.mjs` page list |
| SEO copy check (2) | Y | `scripts/check-seo-copy.mjs`, `web/tests/lint/seo-audit.mjs` | `npx almash-seo-audit` + port `check-seo-copy.mjs` banned phrases |
| Blueprint + traceability (2) | Y | `docs/blueprint/00..15, 99-traceability.md` | `docs/blueprint/` one file per area, kept short |
| Release checks migrations (2) | Y | mig `0128_release_4_checks`, `2140_wave1_integration_fixes`, `2160_wave2_integration_fixes`, `2360_r38_release_fixes`, `2426_r40_policies_audit_grants` | Every release ends with a checks migration when the run found fixes |
| Engineering prototypes (2) | Y | `prototype/`, `seo/` (DESIGN.md, PHOTOS.md, batches) | Static prototype of home and one item page before build |
| In-database site health + uptime (3) | Y | mig `0062_calendar_sync_recovery_uptime`, `0075_site_health_quiet`, `0104_audit3_fixes`; emails `staff_site_alert`, `staff_site_recovered`, `staff_job_failed` | Port job failure tracking and the `staff_job_failed`, `staff_site_alert`, `staff_site_recovered` emails |
| Scheduled jobs framework (3) | Y | mig `0001_foundation`, `0015_scheduled_jobs`, `0024_gap_fixes` | `app.job_runs` + tick; pg_cron only for pure SQL jobs |
| Outbox stale guard (3) | Y | mig `0601_outbox_stale`, `scripts/deploy/outbox-stale.sh` | Port `0601` rule into the outbox |
| Client error capture (3) | Y | `l/client-error/`, `l/chunk-guard.ts`, `api/client-error`, mig `0433_client_errors` | Port `l/client-error/`, `l/chunk-guard.ts`, `api/client-error`, `0433` |
| Load guards (busy DB) (3) | Y | mig `0106_gentle_imports`, `0111_anon_timeout_5s`, `0099_wrappers_evaluate_once`, `l/import-pace.ts`, `ch/10-22-stay-up-when-busy.md`, `ch/11-06-r27b-load-guard.md` | Port `0111_anon_timeout_5s` and `0099` wrapper rule; import pacing when imports exist |
| Database holds the rules (4) | Y | `docs/architecture.md`, `docs/data-model.md` | Rules as SQL functions; UI mirrors |
| Foundation schema (4) | Y | mig `0001_foundation` | Kit `platform.sql.tmpl` first, then port the users/settings/documents parts of `0001_foundation` that kit lacks |
| Program settings (no constants) (4) | Y | mig `0001_foundation`, `0014_reference_data`, `/admin/settings/[section]` | `app.setting` table + Admin > Settings sections |
| Reference data seed (4) | A | mig `0014_reference_data`, `supabase/seed/` | Seed this business's settings and price list |
| Audit every change (4) | Y | mig `0013_audit`, `/admin/audit` | Kit `app.audit_log` + port `0013_audit` triggers and `/admin/audit` |
| Events core (`emit_event`) (4) | Y | mig `0017_events_core` | Port `0017_events_core` (`app.emit_event`) |
| The door (single DB access seam) (4) | Y | `l/db/repo.ts`, `s/door.ts`, mig `0825_r34p_door`, `1309_r35a_door` | Kit `door.sql.tmpl` + `kit/db` `createDoor` |
| Friendly refusals (4) | Y | `l/db/{friendly,refusal}.ts` | `kit/db` friendly + refusal |
| Safe updates (4) | Y | mig `0194_self_hosted_usage_safeupdate`, `2254_safeupdate_where` | `pg_safeupdate` if the server allows it (spec extensions list); else a DB test bans unguarded UPDATE/DELETE in functions |
| FK indexes everywhere (4) | Y | mig `2252_r36b_fk_indexes`, `2160_wave2_integration_fixes`, `supabase/tests/99_r35sec_security.sql` | Port the FK index test from `99_r35sec_security.sql` |
| DB test suite (4) | Y | `scripts/test.sh`, `supabase/tests/`, `supabase/tests/shim` | `db/tests/*.sql` with kit `test-helpers.sql`; minimum `01_rls`, `02_security`, `03_internal_api` |
| Local stack (4) | Y | `web/scripts/local-db.sh`, `l/db/local.ts`, `l/auth/local.ts`, `api/rpc/[fn]`, `i/storage/local.ts` | Throwaway Postgres via `scripts/test-db.sh` pattern (hub); fake hub for SSO |
| Seed and fixtures (4) | Y | `web/scripts/seed.mjs`, `web/tests/fixtures/` | `example.test` people only |
| Test accounts fenced (4) | Y | mig `0343_test_accounts_never_credited`, `0440_test_accounts_fenced`, `1831_r35g_test_bookings` | Port `0440_test_accounts_fenced` |
| Person roles (4) | A (property owner, guest) | mig `0470_person_roles` | Port `0470_person_roles` with this business's kinds |
| Newest-first ordering (4) | Y | mig `2580_r41_newest_first`, `l/sort.ts`, `f/list-filters` | `kit/sort` |
| Live version number (4) | Y | mig `2522_r41_live_updates`, `f/live`, `l/poll/poll.ts` | `kit/live` + `app.live_topic` |
| RLS on every table (5) | Y | mig `0012_security`, `1600_r35sec_hardening`, `supabase/tests/04_rls.sql`, `99_r35sec_security.sql`, `docs/permissions.md` | Kit rule + port `04_rls.sql` and `99_r35sec_security.sql` |
| Function grants fixed in a test (5) | Y | `99_r35sec_security.sql`, mig `2426_r40_policies_audit_grants` | SECURITY DEFINER, fixed search_path, execute granted to `service_role` only; callable list pinned by test |
| Suspension kills access at once (5) | Y | `docs/permissions.md` | `app.staff.active` + hub `/staff/revoke` |
| Admin access by allow-listed address (5) | Y | mig `0054_admin_access_samples_applications`, `0882_r35t_admin_only` | Admin only from hub role `admin`; break-glass `app.local_admin` |
| Cross-site write guard (5) | Y | `l/security/request-guard.ts` | `kit/security` `requestGuard` |
| Nonce CSP + security headers (5) | Y | `l/security/csp.ts`, `web/custom-worker.ts` | `kit/security` `securityHeaders` |
| Webhook signature checks (5) | Y | `s/stripe-events.ts`, `i/payments/signature.ts`, `l/ses-sns.ts`, `api/webhooks/*` | `kit/security/webhook.ts`; SES SNS in R1, Stripe in R2 |
| Upload hardening (5) | Y | `l/file-sniff.ts`, `f/uploads` | `kit/security` upload + file-sniff |
| Rate limits (5) | Y | mig `0012_security`, `2670_r42_request_failures` | `kit/security` `rateCheck` over `app.rate_check` on every visitor write |
| Bot shield + scraper guard + crawl scope (5) | Y | `l/edge/{bot-shield,scraper-guard,crawl-scope}.ts`, mig `0324_crawler_guard_greeting`, `ch/10-30-bot-traffic.md`, `ch/11-03-crawl-scope.md` | `kit/security` `botShield` + `crawlScope` |
| Turnstile on forms (5) | Y | `f/forms/Turnstile.tsx`, `i/turnstile` | `kit/security/turnstile.ts` + port `f/forms/Turnstile.tsx` |
| Secrets server-side + vault (5) | Y | `l/env.ts`, `l/public-env.ts`, `s/crypto.ts` | `server-only`; port `l/env.ts`, `l/public-env.ts` |
| No personal data in logs/URLs (5) | Y | `docs/engineering-rules.md` | `maskPersonal`; console lint |
| Cookie notice and consent record (5) | Y | `web/src/components/CookieBanner.tsx`, test `52_cookie_notice_site_health.sql` | Port `web/src/components/CookieBanner.tsx` + consent record |
| Consents ("saved as you type") (5) | Y | mig `0004_renters`, `0094_release_3` | Port consent records from `0004_renters`/`0094_release_3`; per business only |
| Legal texts managed in DB (5) | A | mig `0051_legal_texts_fixes`, `0053_legal_review`, `2560_r41_privacy_marketing`, `f/legal`, `docs/source/website_terms_policies.md`, `/terms`, `/privacy` | Port `f/legal`, `/terms`, `/privacy`; this business's wording from `docs/source/website_terms_policies.md` as a starting draft for the lawyer |
| CASL implied consent + one-click unsubscribe (5) | Y | mig `2520_r41_marketing_everyone`, `2560_r41_privacy_marketing`, `api/unsubscribe`, `/unsubscribe`, `sa/unsubscribe.ts` | Port `2520`, `2560`, `api/unsubscribe`, `/unsubscribe`, `sa/unsubscribe.ts`; consent for this business only |
| Visit summaries retention (5) | Y | mig `0118_visitor_history`, `0121_retention_auto_services` | 13 months, port `0118`/`0121` rule |
| Magic links (6) | Y | email `account_sign_in_link`, `app/continue`, mig `0090_contact_capture` | "Continue your request" link (`app/continue`, `0090`) so a visitor finishes a request without an account |
| Role matrix (7) | A (Sales, Guest support, Ops, Finance, Property owner, Guest) | `docs/permissions.md`, mig `0012_security`, `0197_staff_portal`, `0970_r35z_roles_alerts` | Hub roles mapped to this business's roles in `/meta` |
| Admin portal (7) | A | `web/src/app/admin/*` (~140 pages), `f/admin`, mig `0030_admin_portal`, `0157_admin_portal_design`, `0500_consolidation`, `ch/11-05-fewer-pages.md` | Today, Leads, Requests, Settings first; other areas arrive with their release |
| One staff portal, role-based pages (7) | Y | `web/src/app/staff/*` (~110 pages), `f/staff`, `f/shared-pages`, mig `0197_staff_portal`, `0500_consolidation`, `0620_staff_listing_link` | `/staff` with menu by function; every Admin upgrade mirrored to each relevant staff role |
| Portal switcher (7) | Y | `app/staff/switch`, `/choose-portal`, `f/access` | Staff switch functions; customers with two roles choose a portal |
| No-access and read-only pages (7) | Y | `/admin/no-access`, `/staff/no-access`, `/investor/no-access`, `/owner/not-an-owner`, `/read-only` | Port the refusal pages |
| Portal design revamps (7) | Y | `ch/11-06-portals-revamp.md`, `ch/11-07-simple-portals.md`, mig `0600_r31_simple_guides` | Card language and simple filter bar from the start |
| Shared UI kit + tokens (8) | Y | `web/src/styles/{ui-kit,tokens}.css`, `web/src/components/ui/`, `docs/style-guide.md`, `/admin/style-guide` | `@almash/kit/ui` tokens.css + ui-kit.css; brand only by CSS variables |
| Portal UI parts (8) | Y | `web/src/components/portal-ui/` | Port `web/src/components/portal-ui/` parts not in the kit |
| App shell and nav (8) | Y | `f/app-shell`, `f/portal-nav`, `s/app-shell.ts` | `kit/ui` shell + port `f/portal-nav` |
| Form guard (8) | Y | `web/src/components/FormGuard.tsx`, `l/forms/`, `ch/11-12-r40-forms.md` | `kit/forms` + port `web/src/components/FormGuard.tsx` |
| Address autofill (8) | Y | `f/addresses`, `api/address`, `api/address/place`, `wf/addresses.yml`, `web/scripts/addresses/load.mjs`, mig `2120_r36x_ca_addresses` | Property addresses (Canadian address DB) |
| Date/range pickers, quick ranges, clock (8) | Y | `web/src/components/{DateInput,DateRangePicker,QuickRange}.tsx`, `l/{date-input,dates,clock}.ts`, mig `0189_interview_slots_dst`, `0282_text_quiet_end_clock` | Port `DateInput`, `DateRangePicker`, `QuickRange`; `kit/time` |
| Info tips (8) | Y | `web/src/components/InfoTip.tsx`, `f/info`, `ch/11-01-info-tips.md` | Port `InfoTip.tsx`, `f/info` |
| Motion and toasts (8) | Y | `l/motion.ts`, `f/motion`, `l/toast.ts`, `web/src/components/Skeleton.tsx`, `l/wait-words.ts`, mig `1055_r35s2_alert_pulse` | `kit/ui` toast + wait words; port `l/motion.ts`, `Skeleton.tsx` |
| Accessibility (8) | Y | `docs/style-guide.md`, `web/tests/e2e` | axe at 375 and 1440 in e2e |
| Phone-first rule + overflow tool (8) | Y | `web/tests/tools/overflow.mjs` | Port `web/tests/tools/overflow.mjs` |
| Admin keeps scroll (8) | Y | `ch/10-31-admin-keeps-scroll.md`, `l/nav/same-page.ts` | Port `l/nav/same-page.ts` |
| Brand kit (8) | Y | `f/brand`, `app/brand/email/[surface]`, `web/scripts/{gen-app-icons,og-image,og-pages}.mjs` | Port `f/brand`, `og-image.mjs`, `gen-app-icons.mjs` with this brand's logo |
| Outbox pattern (9) | Y | `supabase/functions/send-outbox`, mig `0018_notifications`, `0023_notification_wiring`, `0670_instant_notifications`, `0827_r34p_notify_speed`, `l/edge/notify-kick.ts` | `kit/email` outbox; instant kick for urgent rows |
| Notification catalogue (9) | A | `emails/catalogue.json`, mig `0018_notifications`, `0026_reply_to_alignment` | New `emails/catalogue.json` for this business, rows ported from CarmaCars keys listed per release |
| Hand-built email templates (9) | A | `emails/{build,check,shots}.mjs`, `emails/src/*`, `web/tests/lint/emails-db.mjs` | Port `emails/build.mjs`, `check.mjs`, `shots.mjs`, `emails/src/*` components and layout |
| Email providers + sender chain (9) | Y | `l/{email-ses,email-mail,email-combine}.ts`, `s/email-send.ts`, `i/email`, `docs/email-providers.md`, mig `0222_cloudflare_email`, `0531_email_provider_budgets`, `1750_r35_email_cloudflare_first`, `2570_r41_ses`, `2600_r41_email_route` | `kit/email` SES first, Resend fallback for transactional |
| Daily email cap + capacity (9) | Y | mig `0043_email_cap`, `0530_hotfix_load_email_alerts`, `0900_r35v_fewer_repeats`, `1501_r35c_email_capacity` | Per-business cap setting (`0043`, `1501`) |
| Bounces and complaints (9) | Y | `api/ses/events`, `l/ses-sns.ts`, mig `2630_r42_ses_events` | `/api/webhooks/ses` with `kit/email` `verifySns` |
| Email status tracking (9) | Y | `api/email-status`, `api/email/send` | Status per outbox row on the record |
| Email aliases and reply-to desks (9) | A | `docs/email-aliases.md`, mig `0026_reply_to_alignment` | Per-brand desks (hello@, bookings@, billing@, privacy@) on this domain |
| Dedupe: one message per moment (9) | Y | mig `0270_no_double_texts`, `0535_r27b_texts_emails`, `0900_r35v_fewer_repeats` | Port `0270`, `0900` rules |
| Quiet hours (customer texts) (9) | Y | mig `0282_text_quiet_end_clock`, `1871_r35gaps4_renter_text_quiet` | Hub gateway enforces 21:00 to 09:00; port `0282`/`1871` urgent exceptions as a tag |
| Plain staff emails (9) | Y | `ch/11-06-plain-staff-emails.md`, mig `0584_owner_debit_amounts` | Staff copies in plain text |
| In-app alerts bell (9) | Y | `f/alerts`, `s/alerts.ts`, `api/alerts/{latest,snooze}`, mig `0460_lead_alerts`, `0462_staff_alert_rules`, `0464_r27_alert_wiring`, `0465_staff_alerts_wired`, `docs/alerts/matrix.md`, `/admin/alerts`, `/staff/alerts` | Kit `alerts.sql.tmpl` + port `f/alerts` UI, `0460`, `0462` |
| Caller matching (10) | A (shared line) | mig `0085_quo_phone` (`app.phone_match`), `0190_quo_contacts_visitor_names` | `customers/lookup?phone=` answers from this database (E.164); hub `lookupAll` does the cross-business match (inventory 10b) |
| Notes box (renter notes) (10) | A (shared line) | `f/caller/RenterNotes.tsx`, mig `0800_r34n_caller_popup`, `2320_r37_cs_lead_hold`, `0850_r35r_activity_log` | Kit `telephony.sql.tmpl` `app.phone_note` with `brand_id`; notes show on this business's customer page |
| Call helper (scripts) (10) | A (shared line) | `f/caller/CallHelper.tsx`, `/admin/settings/call-helper`, mig `2720_r43_call_helper`, `2721_r43_call_helper_guides` | Port `0800`/`2720` data shape as this business's script tab: greetings without the business name, situations, FAQ from settings tokens |
| Missed-call handling (10) | A (shared line) | mig `0085_quo_phone`, `0950_r35y_sales_leads`, `2321_r37_calls_first`, `1061_r35k_clock_partners_unanswered`, `f/unanswered` | Missed call with no match becomes a lead tagged by the tap; port `0950` source `missed_call` |
| Call and Text buttons via Quo (10) | A | `f/phone/{QuoButtons.tsx,quo-links.ts}`, mig `0500_consolidation` | Port `f/phone/{QuoButtons.tsx,quo-links.ts}` with `from=` the shared number |
| Number masking for Sales (10) | Y | mig `0970_r35z_roles_alerts` | Port `0970` masking on every Sales read |
| Lead hold on a call (10) | Y | mig `2320_r37_cs_lead_hold` | Port `2320_r37_cs_lead_hold` |
| Calls first rule (10) | Y | mig `2321_r37_calls_first` | Port `2321` Unanswered ordering |
| Quiet hours on phone (10) | Y | mig `1871`, `1872`, `0466`, `0282` | Gateway enforces; missed-call tasks due when quiet hours end |
| First-party beacon (12) | Y | `l/track/{emit,shared}.ts`, `api/t`, mig `0060`, `0086`, `0103_live_visitors_heartbeat` | `kit/track` emit + `/api/track`; port `l/track/{emit,shared}.ts` events list |
| Live visitors (12) | Y | `f/visitors`, `/admin/visitors`, `/staff/visitors`, `/admin/live`, mig `0060`, `0103`, `0190` | Port `f/visitors`, `/admin/visitors`, `/staff/visitors` |
| Visitor signals (29 rules) (12) | A | mig `0086_live_visitor_signals`, `/admin/live/signals` | Kit `signals.sql.tmpl` + port `0086` rule table with this business's rules |
| Booking likelihood score (12) | A | mig `0086`, `0460` | Port `0086` score with this business's weights |
| Signal alerts on their own (12) | Y | mig `0814_r34o_signal_alerts` | Port `0814` |
| Visitor history (12) | Y | `/admin/live/history`, mig `0118`, `0121` | Port `/admin/live/history`, `0118` |
| Lead capture from every form (12) | Y | `f/capture`, `s/capture.ts`, `api/capture`, mig `0090`, `0344` | Port `f/capture`, `s/capture.ts`, `api/capture`, `0090`, `0344`; kit `cleanLead` |
| One Sales lead list (12) | Y | `f/sales-leads`, `/admin/sales-leads`, `/staff/sales-leads`, mig `0950` | Port `f/sales-leads`, `/admin/sales-leads`, `/staff/sales-leads`, `0950` |
| Claims with timers (12) | Y | mig `0950`, `0177` | Port `0950`, `0177` |
| Open pool (no auto-assign) (12) | Y | mig `1152`, `2428` | Port `1152`, `2428` |
| Unassigned lead alerts (12) | Y | mig `1153` | Port `1153_r35g_unassigned_lead_alerts` |
| Outcomes + attribution (12) | Y | mig `0950`, `0057` | Port `0950` outcomes; won when an order follows within 60 days |
| Lead intent score (12) | A | mig `1506`, `1703`, `f/intent` | Rules only in R1 (`1506`), AI reading in R3 |
| Lead alerts (12) | Y | mig `0460`, `0461` | Port `0460`, `0461` |
| Sales tracking + first reply target (12) | Y | mig `0057`, `0177`, `0184`, `api/staff/request-claim` | 5-minute first reply target, port `0057`, `0177` |
| SEO foundation (13) | Y | `f/seo`, `web/src/components/{JsonLd,Faq,AnswerBlock,Crumbs}.tsx`, mig `0061_seo`, `docs/blueprint/14-seo.md` | `kit/seo` (`pageMeta`, JSON-LD, robots, sitemap, og, llms); port `Faq`, `AnswerBlock`, `Crumbs` components |
| Per-item search copy (13) | A (properties) | mig `0061`, `0073`, `0074`, `0082` | One title and description per property from its data |
| Search terms x places (programmatic) (13) | A (<type> rental <city>) | `f/places`, `/car-rental/[slug]/[place]`, mig `0095`, `0098`, `0115`, `0522`, `1102`, `2402` | `/<type>-rental/<city>` and `/<city>/<area>` hubs for the cities with properties (programmatic scale-up in R5) |
| Places gazetteer pipeline (13) | Y | `web/scripts/places/{build,load}.mjs`, `wf/places.yml`, `/place-data`, mig `0095`, `0108` | Canada places for city and area pages (load only regions with properties) |
| Region and scope switches (13) | Y | mig `2350_r37_seo_market`, `2402_r40_seo_scope`, `2403` | Turn cities on or off without deleting |
| Sitemaps at scale (13) | Y | `app/sitemap*.xml`, `app/sitemap-*/*`, `app/sitemap-files/*`, mig `0107`, `0109`, `0110`, `0119`, `0124` | `kit/seo` sitemap; port precomputed files when page count passes 5,000 |
| IndexNow + crawl speed (13) | Y | mig `0124`, `0220`, `1101` | Port `0124`, `0220`, `1101` |
| Search Console API (13) | Y | `s/gsc/google.ts`, `api/google/search-console/*`, `api/jobs/gsc`, `web/scripts/gsc*.mjs`, `wf/gsc.yml`, `f/seo/{gsc-sync,actions-model,ActionsView}.ts*`, mig `1860`, `1103`, `2640`, email `staff_seo_digest` | Kit `gsc.sql.tmpl` + `seo/gsc-sync.ts` in the tick; port `ActionsView` for Admin |
| Index coverage tracking (13) | Y | mig `0564`, `1103` | Port `0564`, `1103` |
| SEO admin page (13) | Y | `/admin/marketing/seo`, `/staff/marketing/seo`, `sa/seo.ts` | Port `/admin/marketing/seo`, `/staff/marketing/seo`, `sa/seo.ts` |
| OG images (13) | Y | `web/scripts/{og-image,og-pages}.mjs` | `kit/seo` `ogHandler` |
| llms.txt for AI search (13) | Y | `app/llms.txt`, `app/llms-full.txt`, `ch/10-23-ai-search.md` | `kit/seo` `llmsTxt`, `llmsFull` |
| Redirects (13) | Y | `/rent/[hub]`, `l/redirects.test.ts` | Map the old site's URLs to the new ones with 301s; port `l/redirects.test.ts` |
| SEO audits (13) | Y | `web/tests/lint/{seo-audit,linkcheck}.mjs`, `scripts/check-seo-copy.mjs` | `almash-seo-audit` + port `linkcheck.mjs` |
| Public pages set (14) | A | `web/src/app/{about,how-it-works,faq,contact,requirements,cancellation-policy,...}`, `f/home`, mig `0027_web_app`, `0563_hero_fleet` | Home, about, how it works, FAQ, contact, terms, privacy, careers link to the hub careers site |
| Site facts (14) | Y | mig `0027` (`public.site_facts`) | Port `public.site_facts` from `0027` |
| Catalogue listing + filters (14) | A (properties) | `/cars`, `f/fleet`, mig `0102`, `0126`, `0352`, `0520`, `0035`, `0065` | Properties by city, area, type, guests, dates |
| Item page (14) | A | `/cars/[slug]`, `f/car`, `f/vehicle-page`, `f/listing-page` | Property page: photos, nightly from-price, availability calendar, house rules, map area, stay request form |
| My request page (14) | A | `/my-request`, `/book/sent/[number]` | Port `/my-request`, `/book/sent/[number]` |
| "How did you hear about us?" (15) | Y | mig `0410`, `/admin/marketing/report` | Source captured on every request (`0410`) |
| Request to book (16) | A (stay request) | `/book`, `/book/[slug]`, `f/booking`, `s/request.ts`, mig `0016`, `0019`, `0130` | Stay request: dates, guests, purpose; staff answer |
| Placeholders and conflicting dates (16) | Y | mig `0283`, `0284` | Holds and overlap warnings from day one |
| Calendar (Admin/staff) (16) | Y | `/admin/calendar`, `/staff/calendar`, `f/calendar` | Stay calendar per property with manual blocks so staff never double-book |
| Legal texts for lawyer (18) | Y | mig `0051`, `0053` | Port `0051`, `0053` collection page |
| Sample items + sample photos (21) | A | `/admin/vehicles/samples`, `web/scripts/gen-sample-*.mjs`, `app/sample-photos/studio/*`, mig `0035`, `0065` | Port sample generators so pages are never empty |
| To do (tasks) (26) | Y | `/admin/tasks`, `/staff/tasks/[id]`, mig `0020`, `0235`, `0320`, `0325` | Kit `alerts.sql.tmpl` `app.todo` + port `0020`, `0235` (close themselves), `0320`, `0325` |
| Unanswered (26) | Y | `f/unanswered`, `/admin/unanswered`, mig `1061`, `2321` | Port `f/unanswered`, `1061`, `2321` |
| Activity log (26) | Y | `f/activity`, `api/staff/activity`, mig `0850` | Kit `app.activity` + port `f/activity`, `0850` |
| Admin logs (26) | Y | `/admin/logs` | Port `/admin/logs` |
| Bug reports (26) | Y | `f/bug-report`, `api/bug-report`, `/admin/bug-reports`, `/staff/bug-reports`, mig `2340` | Port `f/bug-report`, `api/bug-report`, `2340` |
| Admin overview (26) | A | `/admin/overview` | Port `/admin/overview` with this business's figures |
| New-request pulse (26) | Y | mig `1055` | Port `1055` |
| E2E (Playwright) (28) | Y | `web/tests/e2e/`, `web/playwright.config.ts` | Playwright at 375 and 1440 with axe; staff SSO against the kit fake hub |
| Crawl as every role (28) | Y | `web/tests/lint/{crawl,crawl-roles}.mjs` | Port `crawl-roles.mjs` (kit `lint/crawl.mjs`) |
| Unit tests (Vitest) (28) | Y | `**/*.test.ts` | `node --test` or Vitest next to code |
| Lighthouse (28) | Y | `web/tests/lint/lighthouse.mjs` | Port `lighthouse.mjs` |
| Link check, SEO audit, copy lint, email DB check (28) | Y | `web/tests/lint/*` | Kit lint + port `emails-db.mjs` |
| Screenshot + overflow tools (28) | Y | `web/tests/tools/{shots,overflow}.mjs` | Port `web/tests/tools/{shots,overflow}.mjs` |
| Flaky = failure, no focused tests (28) | Y | `docs/engineering-rules.md` | Policy |
| Test data rules (28) | Y | `web/tests/fixtures/` | `example.test` only |
| In-DB site check + job failure email (29) | Y (hub watchdog, business signatures) | mig `0062`, `0075`, `0104` | With in-database site health |
| Tasks close themselves (29) | Y (hub watchdog, business signatures) | mig `0235` | With To do |
| Outbox stale + backlog release (29) | Y (hub watchdog, business signatures) | mig `0601`, `0530`, `0583` | With the outbox |
| Client errors (29) | Y (hub watchdog, business signatures) | mig `0433`, `l/chunk-guard.ts` | With client error capture |
| Email provider fallback (29) | Y (hub watchdog, business signatures) | mig `2570`, `2600` | `kit/email` chain |
| SES suppression (29) | Y (hub watchdog, business signatures) | mig `2630` | `kit/email` suppression |
| Deploy self-check (29) | Y (hub watchdog, business signatures) | `web/scripts/verify-live.mjs`, `wf/worker-rollback.yml` | `verify-live.mjs` + rollback |

### Rows in R2

| Inventory row (section) | Mark | CarmaCars files to open | What to build or change here |
|---|---|---|---|
| Self-QA checks (2) | A | `web/scripts/selfqa-checks.mjs`, `l/selfqa-checks.test.ts` | Money totals and data shapes once payments exist |
| Data health nightly (3) | Y | mig `0441_data_health`, `0442_data_health_guides`, `ch/11-07-data-health.md` | Port `0441`/`0442` checks for this business's tables |
| Status flows table + history (4) | Y (stays) | mig `0011_status_flows` | Port `0011_status_flows` engine; this business's statuses |
| Limited views (5) | Y | mig `0012_security`, `docs/permissions.md` | security_barrier views for staff who see rows but not money columns |
| Approval and money-limit guards (5) | Y | mig `0012_security`, `0011_status_flows`, `0970_r35z_roles_alerts` | Refund limits by role, no self-approval |
| In-window access (5) | A (active stay) | `docs/permissions.md` s2 | Guest support sees a guest's data only while a stay is upcoming, active or disputed |
| Signed file links (5) | Y | `i/storage/sign.ts`, `app/d/[token]`, `app/files/[kind]/[key]`, `api/storage/[...key]` | Port `i/storage/sign.ts`, `app/d/[token]` |
| View-as (read-only) (5) | Y | `l/security/view-as-guard.ts`, `s/view-as.ts`, `api/view-as/{start,exit}`, mig `0036_sign_in`, `2425_r40_view_as_unonboarded_field`, `/read-only` | Port `l/security/view-as-guard.ts`, `s/view-as.ts`, `/read-only` |
| Forced acceptance of updated terms (5) | Y | mig `0721_updated_terms_acceptance`, `f/terms`, `s/terms.ts`, `/admin/settings/terms` | Port `0721`, `f/terms`, `s/terms.ts` |
| Account deletion (5) | Y | `sa/account-deletion.ts`, mig `0390_native_apps`, `0391_native_apps_guides` | Port `sa/account-deletion.ts` with customer accounts |
| Email + password sign-in and sign-up (6) | Y | `/sign-in`, `/create-account`, `/choose-portal`, `l/auth/`, `sa/auth.ts`, mig `0036_sign_in` | Guest accounts with the guest portal |
| Password links (6) | Y | `/reset-password`, `/update-password`, `/link-expired`, `s/auth-links.ts`, email `account_password_reset` | Port `/reset-password`, `/update-password`, `/link-expired`, `s/auth-links.ts` |
| One confirmation email per sign-up (6) | Y | mig `0045_one_confirmation_email`, `scripts/deploy/auth-templates.mjs`, `/verify` | Port `0045` and `auth-templates.mjs` |
| Sessions and edge refresh (6) | Y | `l/auth/{session-cookie,edge-refresh,jwt-verify}.ts` | `kit/auth` `supabase-cookie.ts`, `supabase-jwt.ts` |
| Security notice emails (6) | Y | emails `account_security_notice`, `owner_bank_details_changed` | Port `account_security_notice` |
| Change own sign-in email (6) | Y | mig `0742_r33h_change_own_email` | Port `0742` |
| Self profile everywhere (6) | Y | mig `0812_r34o_self_profile`, `s/self-profile.ts`, `/account/profile`, `/owner/profile`, `/staff/profile`, `/investor/profile`, `/admin/settings/profile` | Port `0812`, `s/self-profile.ts` for customer portal; staff profile lives at the hub |
| After-sign-in routing (6) | Y | `s/after-sign-in.ts`, `s/portals.ts`, `app/app` | Port `s/after-sign-in.ts`, `s/portals.ts` |
| Customer (renter) portal (7) | A (stays) | `web/src/app/account/*`, `f/portal`, mig `0028_renter_portal`, `0152_renter_portal_design`, `0452_portals_guides`, `1203_r35h_still_needed`, `2422_r40_guides` | Guest portal: stay status, payment, agreement, check-in info |
| Bookings search (8) | A (stay no.) | mig `0200_bookings_search` | Search by number, name, phone, email |
| XLSX/CSV/ZIP export (8) | Y | `l/xlsx.ts`, `l/zip.ts`, `app/admin/reports/export`, `api/payments/export` | Port `l/xlsx.ts`, `l/zip.ts` |
| PDF generation (8) | Y | `s/pdf-jobs.ts`, `api/jobs/pdf`, mig `0032_pipeline_documents` | Port `s/pdf-jobs.ts`, `api/jobs/pdf`, pdf-lib |
| Limit-reached falls back to text (9) | Y | mig `0212_email_limit_texts` | Port `0212` through the hub comms gateway |
| Text alerts (customer choice) (9) | Y | mig `0096_text_alerts`, `sa/notify-channel.ts`, `/account/notifications`, `/owner/notifications` | Port `0096`, `sa/notify-channel.ts` |
| Staff digests (9) | A | emails `staff_digest_*`, `staff_weekly_summary`, `emails/src/emails/_digest.mjs`, `f/notifications`, mig `0583_email_volume` | Port `_digest.mjs` and `staff_digest_*` for this business's roles |
| One alert per booking moment (9) | A (guest not checked out) | mig `0970_r35z_roles_alerts` | Port `0970` collapse rule |
| Reminders engine (9) | Y | mig `0181_no_evening_reminder`, `0199_interview_reminder_text_only`, `2590_r41_reminders` | Port `2590_r41_reminders` |
| Calendar invites (ICS) (9) | Y | `api/booking-ics/[token]`, `api/townhall-ics`, `api/ical/[token]` | Port `api/booking-ics/[token]` |
| Booking moments messages (9) | A (check-in/out) | mig `0430_booking_moments`, emails `renter_trip_started`, `renter_trip_checkin` | Port `0430` |
| Transactional texts (10) | A (shared line) | mig `0085_quo_phone`, `0213_deposit_link_text`, `f/phone/templates.ts`, `scripts/deploy/quo.mjs` | Send through `POST hub/internal/v1/comms/text`; signed with the staff member's name; STOP is all-business (10b) |
| Call lanes (Fleet vs CS) (10) | A (ops vs guest support) | mig `0970_r35z_roles_alerts`, `/staff/fleet/calls` | Lanes by function for this business |
| Email the customer from the portal (10) | A | `f/messages`, mig `0187_portal_emails_deposits`, emails `renter_staff_message`, `insurance_staff_message` | Port `f/messages`, `0187`, `renter_staff_message` |
| Auto leads (12) | A | mig `0741`, `0950`, `2670` | Port `0741`, `0950`, `2670` sources |
| Bulk assignment (12) | Y | mig `2411_r40_leads` | Port `2411_r40_leads` bulk part |
| Whole person on the lead (12) | Y | mig `2411_r40_leads`, `0850_r35r_activity_log`, `f/activity` | Port `2411`, `0850`, `f/activity` |
| Person signals timeline (12) | Y | mig `2411_r40_leads` | Port `2411` timeline |
| Sales dashboard + leaderboard (12) | Y | `f/sales-leads/SalesDashboard.tsx`, `f/townhall/Townhall.tsx`, mig `0950`, `0970` | Port `f/sales-leads/SalesDashboard.tsx` |
| No credit for support (12) | Y | mig `2330` | Port `2330` |
| Request-failure follow-up (12) | Y | mig `2670`, `2671` | Port `2670`, `2671` |
| One offer per request (16) | A | `f/offers`, `/admin/offers/new`, `/staff/offers/new`, `/staff/quotes/new`, mig `0129`, `0177`, `1300` | Port `f/offers`, `0129`, `0177`, `1300` |
| Choices drive charges (16) | A | mig `0250`, `ch/11-04-send-an-offer-one-flow.md` | Port `0250` |
| Offer expiry, reminders, reopen (16) | A | mig `0502`, `0569`, `0741`, emails `renter_offer_*` | Port `0502`, `0569`, `0741`, `renter_offer_*` |
| Instant book / Book now choice (16) | Y | mig `1304`, `2430`, `s/book-now.ts` | Instant book per property for verified repeat guests |
| Book it now (staff override) (16) | A | mig `0770`, `0810`, `/admin/bookings/new` | Port `0770`, `/admin/bookings/new` |
| Booked when accepted (16) | A | mig `0540`, `0184` | Port `0540` |
| Drafts (finish later) (16) | Y | mig `0148` | Port `0148` |
| Manual rentals + rentals in progress (16) | A | mig `0046`, `0072`, `0195`, `/staff/field/rentals/new` | Port `0046`, `0072`, `0195` |
| Calendar sync (iCal) (16) | Y (Airbnb/VRBO) | `supabase/functions/calendar-sync`, `/admin/calendar-sync`, `api/ical/[token]`, mig `0062`, email `staff_calendar_feed_failing`, `staff_calendar_conflict` | Two-way iCal with Airbnb and VRBO (tick job, spec D2); conflicts alert |
| Bookings > Now (16) | Y | `f/bookings-now`, `s/bookings-now.ts`, `api/staff/bookings-now`, mig `0330`, `0332` | Port `f/bookings-now`, `0330`, `0332` |
| Booking page (six sections) (16) | A | `/admin/bookings/[number]`, `f/booking-page`, `f/booking-sections` | Port `f/booking-page`, `f/booking-sections` |
| Renter walkthrough + Do this next (16) | Y | `/account/bookings/[number]/walkthrough`, `f/walkthrough`, mig `0291`, `1203`, `2422` | Port `f/walkthrough`, `0291`, `1203`, `2422` |
| Cancellation tiers + non-refundable (16) | A | `/account/bookings/[number]/cancel`, mig `0003`, `0241` | Port `0003`, `0241` |
| Pricing: rate cards + overrides (16) | A (nightly) | mig `0003`, `0271`, `/admin/vehicles/bulk-rates`, `f/rates` | Nightly rates, weekend rates, cleaning fee, length-of-stay discounts |
| Lead-time pricing (16) | Y | mig `0360` | Last-minute and early-booking pricing |
| Tax rules (16) | A (accommodation tax) | mig `0112`, `0175`, `0873`, `1105` | Accommodation tax and HST per city settings |
| Secondary contact (16) | Y | mig `1302` | Port `1302` |
| Wallet + calendar link (16) | Y | `f/wallet`, `s/wallet.ts`, `app/account/bookings/[number]/wallet`, mig `0215` | Add the stay to a calendar, wallet pass |
| Stripe payments (17) | Y | `i/payments/stripe.ts`, `s/pay-card.ts`, `/account/bookings/[number]/pay`, `s/stripe-events.ts`, `api/webhooks/stripe` | `kit/payments` Checkout + port `s/pay-card.ts`, `s/stripe-events.ts`, pay page |
| Pay links (17) | Y | `/pay/[token]`, `s/{paylink,pay-token}.ts`, mig `0260` | Port `/pay/[token]`, `s/{paylink,pay-token}.ts`, `0260` |
| One card charge (17) | Y | mig `0680` | Port `0680` |
| Sign and pay on one page (17) | Y | mig `0185`, `0750` | Port `0185`, `0750` |
| Card payments outside + Stripe link (17) | Y | mig `0201`, `1081` | Port `0201`, `1081` |
| Manual payments (cash, e-Transfer) (17) | Y | mig `0044`, `0970`, `sa/manual-records.ts` | Port `0044`, `sa/manual-records.ts` |
| Payments view (Finance) (17) | Y | `/admin/payments`, `/staff/payments`, `f/money`, `api/payments/export`, mig `0151` | Port `/admin/payments`, `f/money`, `0151` |
| Credit card required + overrides (17) | Y | mig `0230` | Card on file; debit needs a higher deposit |
| Deposit holds (17) | Y (damage deposit) | `s/deposit-auto.ts`, `api/jobs/deposits`, mig `0261`, `0262`, `0541`, `0582`, `2650`, `0213` | Damage deposit hold before check-in (needs SHARED_TODO payments holds) |
| Refunds and disputes (17) | Y | mig `0005`, `0032`, `s/agreements/dispute-pack.ts`, email `renter_refund_issued`, `staff_dispute_opened` | Port `0005`, `s/agreements/dispute-pack.ts`, `renter_refund_issued`, `staff_dispute_opened` |
| Balance overdue chase (17) | Y | email `renter_balance_overdue` | Port `renter_balance_overdue` |
| Dev fake payments (17) | Y | `api/dev/fake-payments`, `i/payments/fake.ts` | `kit/payments` `FakeStripe`; port `api/dev/fake-payments` |
| In-house e-signature everywhere (18) | Y | `f/signing`, `s/signing/{certified,content,prepare}.ts`, `api/sign/prepare`, mig `0154`, `0186`, `0193`, `0720`, `0790` | Port `f/signing`, `s/signing/*`, `api/sign/prepare`, `0154`, `0186`, `0193`, `0720`, `0790` (SHARED_TODO: move to kit) |
| Sign links and sign-now (18) | Y | `/sign/agreement/[token]`, `/sign/driver/[token]`, `/sign/owner/[token]`, `/admin/bookings/[number]/sign-now`, `s/sign-requests.ts` | Port `/sign/agreement/[token]`, `s/sign-requests.ts` |
| Agreement generation, versions, wording per booking (18) | A | `s/agreements/{bundle,versions}.ts`, `s/agreement-auto.ts`, `api/jobs/agreements`, `api/agreement-version/[token]/[which]`, mig `0154`, `0178`, `0198`, `0542` | Rental agreement and house rules per stay |
| Paper signature fallback (refused) (18) | Y | mig `0044`, `0790` | Port `0044`, `0790` |
| Document store (18) | Y | `f/documents`, `s/files.ts`, `app/*/documents/[id]`, mig `0001`, `0032`, emails `owner_document_due`, `staff_expiry_watch` | Port `f/documents`, `s/files.ts` |
| Forms drafts (18) | Y | mig `0022`, `0094` | Port `0022`, `0094` |
| Reconciliation (22) | Y | `s/money-steps.ts`, `/admin/reconciliation`, `/staff/reconciliation` | Port `s/money-steps.ts`, `/admin/reconciliation` |
| Customer invoices (22) | Y | `/admin/invoices/new`, mig `1108` | Port `/admin/invoices/new`, `1108` |
| Fee audit at deploy (22) | A | `scripts/deploy/fee-audit.sh` | Port `fee-audit.sh` against this business's fee table |
| Guided actions (26) | Y | `sa/guided.ts`, mig `0078`, `ch/10-21-guided-actions.md` | Port `sa/guided.ts`, `0078` |
| Approvals (26) | Y | email `staff_approval_needed`, mig `0012` | Port `staff_approval_needed` |
| View-as and portals list (26) | Y | `/admin/portals` | Port `/admin/portals` |
| Data health nightly (29) | Y (hub watchdog, business signatures) | mig `0441` | With data health |
| Request failure retry (29) | Y (hub watchdog, business signatures) | mig `2670` | With request-failure follow-up |
| Expired holds fallback (29) | Y (hub watchdog, business signatures) | mig `2650` | With deposit holds |
| Calendar feed recovery (29) | Y (hub watchdog, business signatures) | mig `0062` | With calendar sync |

### Rows in R3

| Inventory row (section) | Mark | CarmaCars files to open | What to build or change here |
|---|---|---|---|
| Usage-based degrade to saved copy (1) | Y | mig `1860_r35g3_seo_loop`, `l/edge/page-cache.ts` | Server-side counters only (no Cloudflare usage API) |
| Usage guard (3) | Y | mig `0080_usage_guard_assistant`, `0221_usage_alert_texts`, `0320_owner_todo_usage_noise`, `0323_usage_alerts_in_app`, `f/usage`, `wf/usage.yml`, `web/scripts/cf-usage.mjs`, `api/jobs/usage`, `/admin/settings/usage` | Ledger for AI, email, maps; arrives with AI features |
| Google Maps daily caps (3) | Y | mig `0113_maps_daily_cap`, `i/maps/{budget,address-book}.ts` | Only if Google Places is used for address autofill |
| Account merge (4) | Y | mig `0955_r35y_account_merge`, email `renter_accounts_merged` | Port `0955` and email `renter_accounts_merged` |
| Data retention purge (4) | A (guest ID) | `api/jobs/purge`, mig `0071_coverage_proof`, `0121_retention_auto_services` | Guest ID images purged 90 days after check-out unless a claim is open |
| SSRF guard on partner feeds/photos (5) | Y | `ch/11-11-r35-security-audit.md`, `s/drive-import.ts` | When any outside URL is fetched (photo import, feeds) |
| Google OAuth sign-in (6) | Y | `s/oauth-sign-in.ts`, `l/auth/oauth.ts`, `app/auth/{oauth,callback}` | Port `s/oauth-sign-in.ts`, `l/auth/oauth.ts` |
| Phone sign-in by SMS code (6) | Y | mig `0091_phone_sign_in`, `s/auth-sms.ts`, `api/webhooks/auth-sms`, `sa/phone-auth.ts` | SMS code sent through the hub comms gateway on the shared line |
| Sign-in settings (6) | Y | `s/sign-in-settings.ts` | Port `s/sign-in-settings.ts` |
| OAuth server + MCP connector (6) | Y | `api/oauth/*`, `/oauth/authorize`, `api/mcp`, `f/api-access`, mig `0562_api_access`, `0732_connector_admin_actions`, `0810_r34o_book_now_connector`, `1156_r35g_connector_admin_ops`, `1873_r35gaps4_connector_claim_files` | Port `api/oauth/*`, `api/mcp`, `0562`, `0732`; tools named for this business |
| API keys (bearer) (6) | Y | mig `0562_api_access`, `sa/api-access.ts` | Port `0562`, `sa/api-access.ts` |
| Field (crew) portal (7) | A (cleaners, turnover crews) | `web/src/app/staff/field/*`, `f/field`, `f/field-portal`, mig `0159_field_portal_design`, `0930_r35x_field_work` | Cleaners and turnover crews: today's jobs with photos and checklists |
| Site search (header) (8) | Y | `f/search`, `api/search/{index,mine}`, mig `0561_site_search`, `/admin/search` | Port `f/search`, `api/search/{index,mine}`, `0561` |
| Email volume pacing (9) | Y | mig `0583_email_volume`, `ch/11-06-email-volume.md` | Port `0583` with campaigns |
| Inbound email (9) | Y | `infra/cloudflare/email-forwarder/worker.js`, `l/platform/inbound-email.ts`, `api/inbound/{ask,turo}` | Port `infra/cloudflare/email-forwarder/`, `l/platform/inbound-email.ts`, `api/inbound/ask` |
| Web push + native push (9) | Y | `f/push`, `l/push/{webpush,fcm}.ts`, `s/push.ts`, `api/jobs/push`, mig `0300_push_notifications`, `0463_customer_push_topics`, `0523_alert_prompts_app_links`, `scripts/deploy/vapid.sh` | Port `f/push`, `l/push/webpush.ts`, `0300`, `vapid.sh` |
| Customer push topics (9) | Y | mig `0463_customer_push_topics` | Port `0463` |
| Comeback emails (9) | Y | emails `renter_comeback_1w`, `renter_comeback_1m` | Port `renter_comeback_1w`, `renter_comeback_1m` |
| Site Call button (Twilio bridge) (10) | A | `s/twilio-call.ts`, `f/phone/twilio.ts`, `api/webhooks/twilio/[leg]`, mig `0970_r35z_roles_alerts`, `1880_r35_call_recordings` | Twilio bridge from the hub with the shared number as caller ID (SHARED_TODO) |
| Live chat (10) | Y | `f/chat`, `s/chat.ts`, `api/chat`, mig `0060_live_visitors_chat`, `0100_games3_chat_greeting`, `0370_live_chat_ai_autoclose`, email `renter_chat_transcript`, `staff_chat_waiting` | Port `f/chat`, `s/chat.ts`, `api/chat`, `0060`, `0370`, emails `renter_chat_transcript`, `staff_chat_waiting` |
| Meta messaging (Messenger, Instagram, WhatsApp) (10) | Y | `i/meta-messaging.ts`, `api/webhooks/meta`, mig `2110_r36x_auto_replies` | Port `i/meta-messaging.ts`, `api/webhooks/meta` |
| AI auto-replies on all channels (10) | A | `f/auto-reply/{faq.ts,AutoReplies.tsx}`, `s/auto-reply.ts`, `api/inbound/ask`, mig `2110_r36x_auto_replies`, `2515_r40_go_live_settings` | Port `f/auto-reply`, `s/auto-reply.ts`, `2110`; answers from this business's FAQ |
| LLM adapter (Workers AI) + fake (11) | Y | `i/llm/{workers-ai,fake,index}.ts` | Port `i/llm/*` |
| AI budget by feature (11) | Y | mig `0133_ai_budget_and_assistant_tools`, `i/ai/{guard,paused}.ts` | Port `0133`, `i/ai/{guard,paused}.ts` |
| Claude connector (MCP) (11) | Y | `api/mcp`, mig `0562`, `0732`, `0810`, `1156`, `1873` | With the OAuth server row |
| AI chat answers (11) | Y | `s/chat.ts`, mig `0370` | With live chat |
| AI auto-replies (11) | A | `s/auto-reply.ts` | With live chat |
| AI lead intent reading (11) | A (guests, nights, area) | `s/intent-ai.ts`, mig `1506_r35c_lead_intent`, `1703_r35fix_intent_channels` | Port `s/intent-ai.ts`, `1506`, `1703` |
| Vision: document/permit/licence reading (11) | A (ID read) | `i/vision/{gemini,workers-ai}.ts`, `s/licence-read.ts`, `api/permit/read`, `api/vin/read`, `api/staff/vision`, mig `0290`, `0602`, `0042` | Guest ID read |
| AI SEO writing queue (11) | Y | `web/scripts/seo-queue.mjs`, `wf/seo-queue.yml`, `s/seo-job.ts`, mig `1860_r35g3_seo_loop` | Port `seo-queue.mjs`, `s/seo-job.ts`, `1860` (run in the tick, not a scheduled workflow, spec D9) |
| One-click visitor actions (12) | A | mig `0086` | Port `0086` actions (invite to chat needs live chat) |
| Per-item interest (12) | A (properties) | mig `0086` | People looking now per property |
| Live map (12) | A | `f/live-map`, `/admin/live-map`, `api/staff/live-map`, `web/scripts/live-map/`, mig `0242`, `0311`, `1064`, `1080` | Port `f/live-map`, `api/staff/live-map` |
| Risk-style flags (existing) (12) | A (guest risk) | `f/licence/LicenceChecks.tsx`, mig `2300`, `0230`, `0155`, `0040`, `0441` | One guest risk panel: ID state, card checks, party risk signals, past claims |
| Page families (13) | A (events stays) | `f/{events,airports,rent-vs-own}`, `/events`, `/airport-car-rental`, `/body-shop`, `/detailing`, mig `2003`, `0121`, `0123` | Port `f/events` and `0121`/`2003` page family pattern |
| Longer pages from real data (13) | Y | mig `1100_r35m_seo_depth`, `2000_r36s_positive_copy_demand_steer` | Port `1100`, `2000` rules |
| Reviews on SEO pages (13) | Y | mig `2002_r36s_reviews_everywhere`, `web/src/components/Reviews.tsx` | Port `2002`, `Reviews.tsx`; `kit/seo` `reviews-ld.ts` only with real reviews |
| Writing kit (13) | Y | `f/kit`, `ch/10-24-writing-kit.md` | Port `f/kit` |
| SEO batches doc (13) | Y | `docs/seo-batches.md`, `seo/batches` | Port `docs/seo-batches.md` |
| Discount games (customer) (14) | A | `f/games`, `api/games`, mig `0069`, `0081`, `0100`, `0101`, `0170`, `0171`, `0172`, `0176`, `0353`, emails `renter_game_code*`, `/staff/game-leads` | Port `f/games`, `api/games`, `0069` to `0353`, emails `renter_game_code*`, `/staff/game-leads` |
| Phone number box (gate) (14) | A | `f/phone-gate`, `api/phone-gate`, mig `0280`, `0490` | Port `f/phone-gate`, `0280`, `0490` |
| Exit intent (14) | Y | mig `0101` | Port `0101` |
| Greeting by name (14) | Y | mig `0324`, `ch/11-06-greeting-name.md` | Port `0324` |
| PWA manifest + install (14) | Y | `app/manifest.webmanifest`, `app/app` | Port `app/manifest.webmanifest` |
| Email campaigns (15) | Y | `f/marketing-emails`, `/admin/marketing/emails`, `/staff/marketing/emails`, mig `2520`, `2521`, emails `marketing_weekly`, `marketing_new_vehicle` | Port `f/marketing-emails`, `2520`, `2521`, `marketing_weekly`, `marketing_new_vehicle` |
| Promo codes + expiry (15) | Y | mig `0161`, emails `renter_promo_expiry_*` | Port `0161`, `renter_promo_expiry_*` |
| My discounts (15) | Y | mig `2423`, `/account/rewards` | Port `2423`, `/account/rewards` |
| Reviews: requests (15) | Y | `f/reviews`, `api/jobs/reviews`, `/review/[token]`, mig `0146`, `1870`, emails `renter_review_*` | Port `f/reviews`, `api/jobs/reviews`, `/review/[token]`, `0146`, `1870`, `renter_review_*` |
| Reviews: Google sync + outside reviews (15) | Y | `s/reviews/google.ts`, `api/google/reviews/*`, `sa/outside-reviews.ts`, `api/review-photo`, mig `2002`, `/admin/reviews`, `/staff/reviews` | Port `s/reviews/google.ts`, `api/google/reviews/*`, `sa/outside-reviews.ts` |
| Review helper for staff (15) | Y | `sa/review-helper.ts`, `/staff/review-requests`, `/staff/review/[number]` | Port `sa/review-helper.ts`, `/staff/review-requests` |
| Event pages for marketing (15) | A | `/admin/marketing/events` | Port `/admin/marketing/events` |
| Unverified requests (16) | Y | mig `2300` | "Not bookable until your ID is verified" |
| Change requests and proposals (16) | A | `/account/bookings/[number]/change`, `s/portal/change.ts`, mig `0040`, `0502`, emails `renter_change_*` | Port `s/portal/change.ts`, `0040`, `0502`, `renter_change_*` |
| Edit dates, same rate (16) | Y | mig `1066`, `1200`, `2370` | Move dates on the same rate plan |
| Extensions (16) | Y (extra nights) | `/account/bookings/[number]/extend`, mig `0480`, `0482`, `1201`, emails `renter_extension_*` | Extra nights at the stay's rate |
| Long rentals + monthly (16) | Y (monthly stays) | mig `0139`, `0148`, `0331` | Monthly stays with split payments |
| Add-ons (16) | Y | `f/addons`, `/staff/addons`, `/account/bookings/[number]/addons/pay`, mig `0066`, `1109` | Port `f/addons`, `0066`, `1109` |
| Deposit guard + review (17) | Y | `s/deposit-guard.ts`, `f/deposit-review`, `/admin/deposit-reviews`, mig `0155`, `1010`, `0187` | Hold until the turnover crew's check-out photos are reviewed; Finance releases |
| Extra charges after the rental (17) | Y | mig `0542`, `0750`, `1402`, emails `renter_extra_charge`, `renter_final_statement` | Port `0542`, `0750`, `1402`, `renter_extra_charge`, `renter_final_statement` |
| Incident card (printable + digital) (18) | A (house manual QR) | `f/incident-cards`, `app/incident`, `/admin/vehicles/incident-cards`, mig `0813`, `1150` | House manual QR in every property |
| ID/licence upload + read (19) | Y | `f/licence`, `s/licence-read.ts`, `sa/driver-licence.ts`, `/account/bookings/[number]/verify`, mig `0602` | Port `f/licence`, `s/licence-read.ts`, `0602` as ID read |
| Identity review queue (19) | Y | `/staff/verify/[number]`, mig `0162`, `0169`, `0780`, emails `renter_identity_*`, `staff_identity_review` | Port `/staff/verify/[number]`, `0162`, `0169`, `0780`, `renter_identity_*`, `staff_identity_review` |
| Additional drivers (19) | A (additional guests) | `s/portal/driver-links.ts`, email `renter_driver_link` | Additional guests named on the stay |
| Renter details completion (19) | Y | mig `0195`, `1110` | Port `0195`, `1110` |
| Field jobs (20) | Y (turnovers) | `f/field`, `/admin/field-jobs`, `/staff/field/jobs/[id]`, mig `0006`, `0020`, `0880`, `1051`, emails `staff_field_job_*` | Turnover and cleaning jobs from stays: checklists and photos |
| Handover (check-out/check-in) (20) | Y (check-in/out inspection) | `f/handover`, `/admin/bookings/[number]/handover/[job]`, `api/handover-photo`, `api/handover/dash-read`, mig `0130`, `0263`, `0545`, `0549`, `0740`, `0770`, `0910` | Check-in and check-out inspection with photos |
| Self check-in / checkout (20) | Y (self check-in) | `/account/bookings/[number]/{pickup,checkout,condition-report}`, `sa/self-handover.ts`, mig `0545`, `0844` | Guest self check-in and check-out with photos and door code timing |
| Condition reports (20) | Y | `/admin/bookings/[number]/report`, emails `staff_return_findings`, `renter_damage_found` | Check-out report: findings, damage found email |
| Returns and overdue (20) | Y (late checkout) | `f/returns`, `f/past-trips`, `/returned/[token]`, mig `0532`, `0480`, `0970`, `1063`, emails `renter_late_return_*`, `staff_late_return_alert` | Late check-out notices and fee |
| Daily checks (20) | Y | `/staff/checks`, mig `0006` | Operations daily checklist |
| Field pay and spending (20) | Y | `f/field-pay`, `s/field-finance.ts`, `/admin/money/field-pay`, `/staff/field-spending`, mig `0151`, `0165` | Turnover crew pay rules and spending; group payroll at the hub |
| Incidents and accidents (20) | Y | `/account/incident`, `/account/bookings/[number]/accident-card`, `f/accident-card`, `api/accident-media`, `/admin/incidents`, mig `0008`, `0912`, emails `renter_accident_instructions`, `renter_breakdown_help`, `owner_incident_*`, `staff_incident_reported` | Guest reports an issue with media; owner told |
| Damage and claims (20) | Y | `/admin/damages`, mig `0008`, `1873` | Damage costing and claim ledger |
| Maintenance tracker (20) | Y (property maintenance) | `f/maintenance`, `/admin/maintenance`, mig `0089`, `2740` | Property maintenance history and next service |
| Field staff manifest (27) | A | `app/staff/field/manifest.webmanifest`, `web/scripts/gen-field-icons.mjs` | Installable crew app |
| Usage guard + degrade (29) | Y (hub watchdog, business signatures) | mig `0080`, `1860` | With usage guard |
| Photos stuck in processing (29) | Y (hub watchdog, business signatures) | mig `2372`, `2450` | With turnover photos |
| Account merge (29) | Y (hub watchdog, business signatures) | mig `0955` | With account merge |

### Rows in R4

| Inventory row (section) | Mark | CarmaCars files to open | What to build or change here |
|---|---|---|---|
| Audits as records (2) | Y | `docs/audit/`, mig `0034_audit_fixes`, `0035_launch_audit`, `0079_audit_fixes`, `0104_audit3_fixes` | Security and launch audit as a doc, fixes as a migration |
| CPU and storage trimming (3) | Y | mig `0076_cpu_and_storage`, `docs/sql/2026-10-21-audit-compaction.sql` | Audit-log compaction once volume exists |
| Owner fee privacy (5) | A (owner vs guest fees) | mig `1830_r35g_owner_fee_privacy`, `0156_owner_hide_revenue` | A property owner sees the stay total and their share, never guest-side fee detail they are not owed |
| Security audit release (5) | Y | mig `1600_r35sec_hardening`, `ch/11-11-r35-security-audit.md` | Run the `1600_r35sec_hardening` checklist against this repo |
| Native app links (6) | Y | `api/app-links/{apple,android}` | Only when a store app ships |
| Supplier (owner) portal (7) | A (property owner portal) | `web/src/app/owner/*`, `f/owner`, mig `0029_owner_portal`, `0150_owner_investor_portal_design` | Property owner portal: properties, stays, statements, payouts, documents |
| Partner portal (no sign-in key link) (7) | A (cleaners, local agents) | `/partners/portal/[id]/[key]`, `app/partner-widget/[partner]`, `app/partner-feed/[partner]`, `s/referral/portal.ts` | Local agents and cleaners who refer guests or owners |
| Owner trip-complete email (9) | A | mig `2620_r41_owner_trip_email`, emails `owner_trip_completed`, `owner_weekly_summary` | Owner emailed when the stay completes, weekly summary |
| Guide/guides links in emails (9) | A | mig `0681_licence_link_emails` | Port `0681` pattern |
| Staff assistant (floating) (11) | A | `f/assistant`, `s/assistant.ts`, `api/staff/assistant`, mig `0080`, `0133`, `0810` | Port `f/assistant`, `s/assistant.ts`; change cards for this business's actions |
| AI image editing (11) | Y (property photos) | `i/photos/{gemini,cloudflare,local}.ts`, mig `0990`, `2100`, `2200`, `2400`, `2690` | Property photo enhance and cover choice |
| AI social video (11) | Y | `f/social/video.ts`, `api/social/video`, mig `2210` | Port `f/social/video.ts`, `2210` |
| AI guide rewrite (11) | Y | `api/jobs/guide-rewrite` | With guides |
| Sales work modes (12) | A | mig `0174`, `1106`, `1107`, `/staff/sales-start` | Port `0174`, `1106`, `1107` |
| Sales brings in suppliers (12) | A (property owners) | mig `0340`, `0342`, `/staff/owner-leads` | Sales add property owner leads |
| Staff gamification (what exists) (12) | Y | see section 20 | Leaderboard from the sales dashboard; points and challenges are hub work |
| Earnings calculator (14) | Y | mig `0354`, `/list-your-car` | What a property can earn a month, for owners |
| Referral/partner links (14) | Y | `app/r/[code]`, `app/p/[code]/[slug]` | Port `app/r/[code]`, `app/p/[code]/[slug]` |
| Guides on the public site (14) | Y | `/guides`, `/guides/[slug]` | Port `/guides`, `/guides/[slug]` with `kit/guides` |
| Social scheduler (15) | Y | `f/social/SocialQueue.tsx`, `/admin/marketing/social`, `/admin/settings/meta-publishing`, `i/meta.ts`, mig `2220` | Port `f/social/SocialQueue.tsx`, `2220`, `i/meta.ts` |
| Short social video (15) | Y | `f/social/ShortVideo.tsx`, mig `2210` | Port `f/social/ShortVideo.tsx` |
| Marketing photo scenes (15) | Y | `f/marketing-photos`, `s/marketing-photos.ts`, `api/marketing-photos/[vehicle]`, mig `1053`, `2100` | Port `f/marketing-photos`, `s/marketing-photos.ts` |
| Advertising automation (15) | A | `f/ads`, `s/ads.ts`, `api/jobs/ads`, `/admin/marketing/ads`, `/admin/marketing/recruit`, mig `0167`, email `owner_recruit_outreach` | Port `f/ads`, `s/ads.ts`, `0167` |
| Marketplace/directory sign-ups (15) | A | `/admin/marketing/listings` | Port `/admin/marketing/listings` |
| Supplier pipeline (recruitment) (15) | A (property owners) | `f/owner-pipeline`, `/admin/marketing/owner-pipeline`, mig `0217`, `0344` | Every prospective property owner one lead |
| Rewards (loyalty) (15) | A | `f/rewards`, `sa/rewards.ts`, `/admin/settings/rewards`, `app/account/rewards/follow/[platform]`, mig `0214`, `1305`, `2421`, email `renter_rewards_expiring` | Port `f/rewards`, `sa/rewards.ts`, `0214`, `1305`, `2421` |
| Change the item (16) | A (move property) | mig `0910`, `1500` | Move a stay to another property |
| Price limits for dynamic pricing (16) | Y | mig `1205` | Owner min and max nightly |
| Owner's own trip (16) | Y | mig `1301` | Owner blocks their own stay at $0 |
| Supplier agreement set (18) | A (management agreement) | `f/owner-agreement(s)`, `docs/source/v2_*.md`, `web/scripts/gen-owner-agreements.mjs`, mig `0205`, `0640`, emails `owner_agreement_*`, `owner_cosigner_sign` | Management agreement per property |
| Field help and referrals (20) | A | `/staff/field/{help,referrals,sales}` | Crew help and referrals |
| Supplier handoffs (20) | Y | mig `0546` | Keys and access handed to and from the owner |
| Vehicle disable (20) | A | emails `renter_vehicle_disabled`, `staff_disable_approval_needed` | Take a property offline with approval; tell affected guests |
| Supplier application (21) | Y (property owner) | `/list-your-car/apply`, `app/list-your-car/apply/resume`, `/admin/applications`, `sa/apply.ts`, mig `0022`, `0344`, emails `owner_application_*` | Property owner application |
| Onboarding checklist (21) | Y | `f/onboarding`, `s/onboarding.ts`, mig `0022`, `0821`, `0823`, email `owner_onboarding_steps` | Port `f/onboarding`, `s/onboarding.ts`, `0821`, `0823` |
| Supplier added alone, draft items (21) | Y | mig `0264` | Port `0264` |
| Add items (VIN first, VIN list, permit photo, Drive import) (21) | A (address-first property add) | `f/supply`, `f/vin`, `i/vin.ts`, `/admin/vehicles/new`, `/admin/owners/add-car`, mig `0082`, `0087`, `0237`, `0290`, `0350`, `0560`, `0824` | Address-first property add (address autofill, then rooms, beds, photos) |
| Supplier terms per item (21) | Y | `f/terms`, mig `0067`, `0135`, `0820` | Port `f/terms`, `0067`, `0135`, `0820` |
| Supplier visibility rules (21) | A | mig `0156`, `0791`, `2371`, `2480`, `2610` | Pattern of `0156`, `2480` |
| Listing pipeline (21) | Y | `f/listing`, `s/listing-worker.ts`, `api/jobs/listing`, `/admin/listings`, mig `0032`, `0040`, `0070`, `0236`, `0432`, `0521`, `2690`, emails `staff_listing_*`, `owner_vehicle_listed` | Property listing review and publish |
| Listing photo studio (21) | Y | `f/listing/{worker,showroom,flyer,Cover,plate-auto-view,photo-sort}.ts*`, `s/{listing-photos,car-photos}.ts`, `api/listing/{cutout,plate,upload}`, mig `0566`, `0567`, `0568`, `0660`, `0700`, `0990`, `1050`, `1054`, `1056`, `2200`, `2372`, `2400`, `2440`, `2450`, `2530` | Property photos: order, cover choice, enhance |
| Drive photo import (21) | Y | `s/drive-import.ts`, `api/jobs/drive-import`, `/admin/vehicles/import-photos`, mig `0760` | Port `s/drive-import.ts`, `0760` |
| Supplier fee invoices (22) | Y | `f/owner-billing`, `/owner/invoices`, `/admin/invoices`, mig `0007`, `0067`, `0077`, `0874`, emails `owner_invoice_*`, `owner_fee_invoice`, `owner_in_arrears` | Management fee invoices to owners |
| Supplier statements (22) | Y | `s/statement-mail.ts`, `/owner/statements`, `/admin/statements`, `api/jobs/statements`, mig `0007`, `0039`, `0281`, `1155`, `1702`, emails `owner_statement_ready`, `staff_statements_ready_for_approval` | Port `s/statement-mail.ts`, `api/jobs/statements`, `0007`, `0039`, `0281`, `owner_statement_ready` |
| Payouts (22) | Y | `/admin/payouts`, `/owner/payouts`, mig `0196`, `0238`, emails `owner_payout_sent`, `staff_payouts_due` | Owner payouts (bank transfer recorded; Connect optional later) |
| Booking split (22) | Y | mig `0007` | Stay split: owner share, management fee |
| Company monthly statement (22) | Y | `/admin/reports`, `/admin/money`, mig `0037`, `docs/source/owner_billing_spec.md` | Port `/admin/reports`, `/admin/money` |
| Expenses (22) | Y | `/admin/expenses` | Port `/admin/expenses` |
| Partner invoices (22) | A | `f/partner-invoices`, `api/partner-invoice/[token]`, `api/staff/partner-invoice`, mig `0547`, email `partner_invoice` | Port `f/partner-invoices`, `0547`, `partner_invoice` |
| Referral partners (24) | A (local agents) | `f/referral`, `f/referral-agreement`, `/admin/referral-partners`, `app/admin/referral-partners/[id]/flyer`, `/partners/body-shops`, `/partners/tow-trucks`, mig `0164`, `2361`, `2424` | Port `f/referral`, `f/referral-agreement`, `0164`, `2361`, `2424` |
| Academy (25) | Y | `f/academy`, `s/academy.ts`, `/admin/academy`, `/staff/academy`, `api/academy/video`, mig `0207`, `0208`, `0731`, `0802`, `0840`, `0842`, `2301`, `2151` | Core academy at the hub; this business writes its brand path content |
| Role KPIs + scorecards (25) | A | `f/kpis`, `/admin/kpis`, `/staff/scorecard`, `/admin/staff/[id]/scorecard`, mig `1504` | Port `f/kpis`, `1504` with this business's KPIs |
| Commissions (25) | A | `/admin/money/commissions`, `/staff/my-sales`, mig `0058`, `0059`, `0340`, `1109`, `2330`, emails `staff_commission_*` | Port `/admin/money/commissions`, `0058`, `0059`, `2330` |
| "Stuck?" help (26) | Y | `f/help`, `api/help`, mig `0510` | Port `f/help`, `0510` |
| User guides that update themselves (26) | Y | `f/guides`, `s/guides.ts`, `docs/guides/{content,src,pdf,portal-facts.md}`, `web/scripts/{guide-*,guides-pdf,seed-guides,portal-facts}.mjs`, `wf/guides.yml`, `guides-pdf.yml`, `api/jobs/guide-*`, `app/guide-pdf/[portal]`, `/admin/settings/guides`, mig `0044`, `0049`, `0050`, `0055`, `0059`, `0168` | Port `f/guides`, `s/guides.ts`, guide scripts; `kit/guides` renderer |
| Similar items check (26) | Y | `/admin/similar-cars`, mig `0040`, `0041` | Duplicate property detection |

### Rows in R5

| Inventory row (section) | Mark | CarmaCars files to open | What to build or change here |
|---|---|---|---|
| Channel API for distribution partners (6) | A (OTAs: Airbnb/Booking feeds) | `api/channel/v1/[...path]`, `f/channel`, `docs/channel-api.md`, mig `2304_r37_channel_api` | Feed to distribution partners (OTAs) |
| Investor portal (7) | A | `web/src/app/investor/*`, `f/investor`, mig `0031_staff_investor_portals`, `0150_owner_investor_portal_design` | Off by default |
| AI Turo email matching (11) | A (Airbnb emails) | `s/turo-ai.ts`, mig `0088` | Airbnb and VRBO booking emails matched to properties |
| Partner CRM sync (12) | A | `f/partner-crm`, `i/crm`, `api/jobs/partner-crm`, mig `0147` | Only if a partner asks for it |
| Vehicle catalogue pages (13) | A (property-type pages) | `/cars/[slug]/[...rest]`, `/t/[...seg]`, `/buy/[[...seg]]`, `/rent-vs-own/*`, `/makes`, `web/scripts/catalog/`, `wf/catalog.yml`, mig `0097`, `0123`, `0520` | Property-type pages pattern |
| SEO data loads (13) | A (neighbourhood data) | `web/scripts/{seo-data,seo-import}.mjs`, `web/scripts/seo-photos/`, `wf/seo-data.yml`, `seo-import.yml`, `seo-photos.yml`, mig `0149`, `2001` | Neighbourhood facts from free sources with attribution |
| Languages (18) (13) | Y | `/[lang]/*`, `f/i18n`, `web/scripts/seo-i18n.mjs`, `wf/seo-i18n.yml`, mig `2004`, `2302` | English and French first, others where demand exists |
| Investor search traction (13) | A | mig `1507` | With investor portal |
| Affiliate coverage link (14) | A (travel insurance) | `app/go/coverage`, `/admin/settings/coverage-affiliate` | Travel insurance affiliate |
| Facebook Marketplace kits (15) | A | `f/marketplace`, `s/marketplace-zip.ts`, `/admin/marketing/marketplace`, `/staff/marketplace`, mig `0410`, `0510`, `docs/runbooks/marketplace.md` | Monthly-stay posts |
| Listing channels (15) | A (OTAs) | `/admin/marketing/channels`, `api/feeds/[token]`, mig `0216` | OTA checklist and feeds |
| Investor video (15) | A | `web/scripts/investor-video/`, `wf/investor-video.yml`, `docs/investor-video/` | Only with the investor portal |
| Chauffeur service (16) | A (concierge) | `/chauffeur`, `f/chauffeur`, mig `0093` | Concierge request pattern |
| Coverage choice + card coverage (17) | A (damage protection) | `f/coverage`, `f/protection`, `/credit-card-rental-coverage`, mig `0071`, `0131`, `0203`, `0890`, `1400`, `1401`, `2540`, `2541`, `2673` | Damage protection plan, if a partner is signed |
| RentalCover quotes (17) | A | `s/rentalcover.ts`, `i/rentalcover`, mig `1202` | Third-party damage protection quotes |
| Government forms filler (18) | A (STR licence forms) | `f/official-forms`, `s/government-forms.ts`, `web/scripts/forms-*.mjs`, `wf/forms-fetch.yml`, `docs/forms/official-forms.json`, mig `0047`, `0122`, `0822`, `0870`, `1000` | Short-term rental licence forms where a city requires them |
| Tolls, tickets, fines (20) | A (noise/parking fines) | `f/tolls`, `/admin/tolls/*`, `api/staff/toll-read/[id]/file`, mig `0009`, `0021`, `0042`, emails `owner_toll_ticket`, `staff_toll_ticket_*`, `renter_named_to_authority` | Noise and parking fines matched to the stay |
| Fleet supplier route (21) | A (property managers) | mig `0710` | Port `0710` |
| Partner rental companies (21) | A | `f/partner`, `/admin/partners`, mig `0093`, `0105`, `0361` | Port `f/partner`, `0093`, `0105`, `0361` |
| Move item to another owner (21) | Y | mig `0240` (guides), `0820` | Port `0820` |
| Owner exit, buyout, mode change (21) | Y | mig `0002`, emails `owner_exit_*`, `owner_mode_change_notice`, `staff_exit_notice_received` | Port `0002`, `owner_exit_*` |
| Profit extras for supplier (21) | Y | `f/profit-extras`, mig `0581` | Port `f/profit-extras`, `0581` |
| Owner referral links (21) | Y | mig `0543`, `/owner/referral-agreement/[id]` | Port `0543` |
| Registry visits / gov forms for supplier (21) | A (STR registration) | emails `owner_registry_visit`, `owner_form_*`, `/owner/documents/*` | STR registration steps per city |
| Turo/marketplace import (21) | A (Airbnb mails) | `f/turo`, `/staff/turo`, `scripts/turo-gmail.gs`, `api/inbound/turo`, `api/jobs/turo-rematch`, mig `0063`, `0088` | Airbnb and VRBO booking emails imported |
| Automatic monthly debit (PAD) (22) | Y | `supabase/functions/owner-debit`, `/admin/debits`, mig `0037`, `0038`, `0056`, `0204`, `0584`, `0871`, emails `owner_debit_*`, `owner_pad_confirmed`, `staff_owner_debit_*` | Owner pre-authorized debit |
| Kickbacks and repair costs in profit (22) | A | `/admin/money/kickbacks`, `api/staff/profit-extras`, mig `0581` | Port `/admin/money/kickbacks`, `0581` |
| Finance model sheets (22) | A | `f/finance-model`, `s/finance-model.ts`, `/admin/money/model`, `app/admin/money/model/excel`, mig `0420` | Port `f/finance-model`, `0420` |
| Investor register + contracts (23) | A | `/admin/investors`, mig `0010`, `0210`, `docs/source/v2_investment.md`, emails `investor_*` | Off by default |
| Investor deck (23) | A | `f/deck`, `/investor/deck`, `/admin/investors/deck`, mig `0083`, `0851` | Off by default |
| Live model sheets (23) | A | `f/investor-model`, `s/investor-model.ts`, `/investor/model`, mig `0420`, `1850` | Off by default |
| Investor statements + docs + signing (23) | Y | `/investor/statements`, `/investor/sign`, `app/investor/statements/year/[year]` | Off by default |
| Investor updates (23) | Y | `/investor/updates`, mig `0580` | Off by default |
| Partner widget and feed (24) | Y | `app/partner-widget/[partner]`, `app/partner-feed/[partner]`, `s/partner-feed.ts` | Port `app/partner-widget/[partner]`, `app/partner-feed/[partner]` |
| Channel partners (distribution) (24) | A | `f/channel`, `/admin/settings/partners` | Port `f/channel`, `/admin/settings/partners` |
| Store app (Capacitor) (27) | A | `apps/carmacars/`, `wf/apps.yml`, `docs/apps/`, `l/native/`, mig `0390` | Capacitor shell for guests and crews |
| Missed debit recovery (29) | Y (hub watchdog, business signatures) | mig `0871` | With automatic debit |

### Provided by the Almash hub (this repo only wires the contract)

| Inventory row (section) | Mark | CarmaCars files to open | What to build or change here |
|---|---|---|---|
| Self-heal that learns (3) | Y | `wf/self-heal.yml`, `.github/self-heal/{heal.mjs,runbook.json}`, `l/self-heal/decide.ts`, `docs/runbook-outage.md` | One runbook at the hub; this business adds its signature names to `.github/self-heal/runbook.json` equivalent at the hub |
| Phone line check (3) | Y | `wf/quo-check.yml` | The hub owns the Quo line |
| Two-step sign-in (TOTP) (6) | Y | `/two-step`, `/two-step/setup`, `l/auth/totp.ts`, `ch/10-21-passwords-cookies-health.md` | Staff 2FA at the hub (aal2 in the SSO assertion); customer TOTP optional later |
| Phone without SMS (abroad) (6) | Y | mig `0843_hotfix_contact_phone` | Staff phones live at the hub |
| Staff quiet hours + focus mode (9) | Y | mig `0466_staff_alerts_features`, `1872_r35gaps4_staff_quiet_texts_emails` | Per-person quiet hours live with the staff record at the hub; business tags urgency |
| Quo webhook intake (10) | A (shared line) | `api/webhooks/quo`, `f/phone/webhook.ts`, mig `0085_quo_phone`, `0270`, `0535` | Quo webhooks land at the hub (spec 9); this business receives forwarded events and exposes `/internal/v1/customers/lookup?phone=` |
| Caller pop-up (incoming call) (10) | A (shared line) | `f/caller/{CallerPopup.tsx,model.ts,caller.css}`, `api/staff/phone`, mig `0800_r34n_caller_popup`, `0970_r35z_roles_alerts`, `ch/11-08-r34-caller-popup.md`, e2e `caller-popup.spec.ts` | Pop-up lives at the hub; this business supplies its record card (open items, balance) through `customers/lookup` |
| Pop-up behaviour (10) | Y | `f/caller/CallerPopup.tsx`, `ch/11-12-r43-call-helper.md` | Hub `CallPopup.tsx` |
| After-call summary (10) | A (shared line) | mig `0085_quo_phone`, `1880_r35_call_recordings`, `s/twilio-call.ts`, `i/transcribe`, `api/staff/phone/recording` | Quo summary at the hub; this business shows it on the person timeline |
| Texts inbox (Texts and calls) (10) | A (shared line) | `f/phone/{PhoneInbox,InboxTabs,PhoneTimeline}.tsx`, `/admin/messages`, `/staff/messages`, mig `0085`, `0500_consolidation` | One thread per number at the hub; this business links to it |
| Quo contacts sync (10) | A | `f/phone/quo-contacts.ts`, `api/jobs/phone`, mig `0190_quo_contacts_visitor_names` | Contacts sync runs at the hub |
| Caller's own mobile (10) | Y | `f/phone/my-number.ts`, mig `2460_r40_caller_mobile`, `2461_r40_calls_guides` | Staff mobile at the hub |
| Call transcription + summaries (11) | Y | `i/transcribe/workers-ai.ts`, mig `1880` | Quo transcripts at the hub |
| AI interview scoring (11) | Y | `s/interviews.ts`, `api/careers/interview/[token]`, mig `0380`, `0585`, `2590`, `2672`, `2680`, `2695` | One hiring hub |
| Staff agreements auto (18) | Y | `f/person-agreements`, `s/staff-agreement-auto.ts`, `web/scripts/gen-person-agreements.mjs`, mig `1060`, `2470`, `docs/source/va_agreement.md` | Staff agreements belong to the hub hiring flow |
| Field shifts and picker (20) | Y | `f/staff-schedule`, `/staff/field/shifts`, mig `0931`, `1770`, `2250` | Schedules and shifts at the hub (group staff); business reads on-duty list |
| Clock in/out with location (20) | Y | `f/staff-clock`, mig `0881`, `1061` | Clock at the hub |
| Careers site + applications (25) | Y | `/careers`, `/careers/[slug]/apply`, `f/careers`, `s/careers.ts`, mig `0173`, `0179`, `0180`, `0219`, `1067`, `docs/source/va_hiring_package.md` | One hiring hub (`hub/src/lib/hiring`); this site links to it |
| Scoring and stages (25) | Y | `/admin/hiring`, `sa/hiring.ts`, mig `0173`, `0226`, emails `applicant_*` | Hub hiring |
| Interview booking (25) | Y | `/careers/book/[token]`, `/careers/book/[token]/confirm`, mig `0179`, `0189`, `0199`, `0211`, `0229`, `1068`, `2590` | Hub hiring |
| Google Meet interviews (25) | Y | `f/meet`, `s/meet/google.ts`, `api/google/calendar/*`, `api/jobs/meet`, mig `2303` | Hub hiring |
| AI interviews (25) | Y | `/careers/interview/[token]`, `s/interviews.ts`, `api/jobs/interviews`, mig `0380`, `0585`, `2590`, `2672`, `2680`, `2695`, `ch/11-06-interview-microphone.md` | Hub hiring |
| One-step Hire (25) | Y | `s/hire.ts`, `s/invite.ts`, mig `0730`, `0970` | Hub hire creates the membership; `POST /staff/sync` reaches this business |
| Staff onboarding gate (25) | Y | `f/staff-onboarding`, `/staff/welcome`, `sa/welcome.ts`, mig `1060`, `1151`, `1154`, `2251`, `2373`, `2470`, email `staff_agreement_reminder` | Gate at the hub before any membership is active |
| Townhall (25) | Y | `f/townhall`, `/admin/townhall`, `/staff/townhall`, `api/townhall-ics`, `api/townhall-join`, mig `1062`, `1068`, `1505`, `2590` | Group townhall with a slide per brand from `/internal/v1/changes` |
| Schedules (25) | Y | `f/staff-schedule`, `/admin/schedules`, `/staff/schedule`, mig `1502`, `2250` | At the hub; `/internal/v1/staff` reports `on_shift` |
| Clock, breaks, inactivity (25) | Y | `f/staff-clock`, `/admin/timesheet`, `/staff/timesheet`, `/staff/hours`, mig `1061`, `1800`, email `staff_inactivity_warning` | At the hub |
| Payroll (25) | Y | `f/payroll`, `/staff/payroll`, `sa/staff-pay.ts`, mig `0931`, `1503`, email `staff_pay_statement` | Group payroll |
| Staff gamification (25) | Y | `f/sales-leads/SalesDashboard.tsx`, `f/kpis` | Points and challenges are new hub work |
| Team group messages (25) | Y | email `staff_team_group` | `staff_team_group` from the hub |
| Staff list and per-person pages (25) | Y | `/admin/staff`, `/admin/staff/[id]/sales` | Hub Staff page; this business serves `/internal/v1/staff` |
| Who has not signed (25) | Y | `f/manual` | Hub hiring |
| Self-heal runbook signatures (29) | Y (hub watchdog, business signatures) | `.github/self-heal/{runbook.json,heal.mjs}`, `l/self-heal/decide.ts`, `wf/self-heal.yml` | Add this business's signatures to the hub runbook |

### Provided by almash `infra/` (copy the template, nothing to build)

| Inventory row (section) | Mark | CarmaCars files to open | What to build or change here |
|---|---|---|---|
| Self-hosted Supabase on a VPS (1) | Y | `infra/vps/` (`bootstrap.sh`, `cloud-init.yaml`, `supabase/docker-compose.yml`, `bin/`), mig `0194_self_hosted_usage_safeupdate` | Slim set from `infra/compose/biz` (auth, rest, storage); no Kong, no Edge runtime (spec D2) |
| VPS provisioning, copy and cutover (1) | Y | `wf/vps-provision.yml`, `vps-copy.yml`, `vps-cutover.yml`, `infra/vps/CUTOVER.md`, `infra/vps/scripts/{copy,cutover,sequences.sql,filter-data.py}` | `almash db create <slug>` and spec 12 cutovers A and B replace these workflows; port only `filter-data.py` ideas if old data is filtered |
| VPS operations workflow (1) | Y | `wf/vps-ops.yml`, `infra/vps/scripts/{backend.sh,make-env.sh,jwt-keys.mjs,auth-env.mjs}` | `infra/bin/almash` named operations; no per-business ops workflow |
| Encrypted secrets in the repo (1) | Y | `scripts/secrets/sops-init.sh`, `docs/runbooks/sops-secrets.md`, `infra/vps/bin/secret` | Secrets live in `/opt/almash/env/<slug>.env` and GitHub environment `production` (spec 10.2) |
| Encrypted nightly backup + restore test (3) | Y | `wf/backup.yml`, `scripts/backup/{backup,restore-test,prune-reports,keep}.sh`, `docs/backups.md` | `infra/systemd/almash-backup.*` covers every database |
| WAL archiving + point-in-time restore test (3) | Y | `wf/vps-backup.yml`, `infra/vps/bin/{walg,walg-base,wal-push,wal-archive,walg-restore-test,backup-configure}`, `infra/vps/systemd/*`, `ch/10-30-backup-wal-size.md` | wal-g timers in `infra/systemd` |
| Storage (files) backup (3) | Y | `infra/vps/bin/storage-backup`, `systemd/carmacars-storage-backup.*`, `infra/vps/scripts/backup-retention.sh` | `almash-files-backup.*` covers `data/storage/<slug>` |
| VPS health probe (3) | Y | `wf/vps-health.yml`, `infra/vps/health/`, `infra/vps/bin/health-local` | `almash-health.timer` |
| Outage runbook (3) | Y | `docs/runbook-outage.md` | `docs/runbooks/` in the almash repo; add a business section |
| VPS health (5 min) (29) | Y (hub watchdog, business signatures) | `wf/vps-health.yml`, `infra/vps/health/` | Server timer |
| Backups restore-tested (29) | Y (hub watchdog, business signatures) | `wf/backup.yml`, `wf/vps-backup.yml` | Server timers |

### Not built (reason given)

| Inventory row (section) | Mark | CarmaCars files to open | What to build or change here |
|---|---|---|---|
| Cloudflare Worker target (OpenNext) (1) | Y | `web/custom-worker.ts`, `web/wrangler.jsonc`, `web/open-next.config.ts`, `scripts/deploy/{cloudflare.sh,wrangler-config.mjs,keep-assets.mjs,open-next/}` | Spec D1: Node standalone in Docker only |
| Dual hosting switch (1) | Y | `l/platform/runtime.ts`, `docs/hosting/off-cloudflare.md` | Spec D1: one hosting target, no `HOSTING_TARGET` |
| Worker rollback, tail and logs (1) | Y | `wf/worker-rollback.yml`, `worker-tail.yml`, `cf-logs.yml`, `web/scripts/{cf-errors,cf-traffic,cf-analytics}.mjs` | Rollback is `ci.yml` workflow_dispatch `rollback` (previous image) |
| AI car value estimate (11) | A (property value N/A) | `f/car-value`, `api/jobs/car-values`, mig `1202` | n/a for properties |
