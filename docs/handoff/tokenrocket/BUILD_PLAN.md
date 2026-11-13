# TokenRocket build plan

Four releases. R1 is a deployable MVP that takes project enquiries, with SEO, first-party analytics, email, the shared phone line and hub SSO. R2 turns enquiries into signed, paid projects. R3 grows traffic and partners. R4 adds compliance, crypto payments and depth.

| Release | Goal | Size |
|---|---|---|
| R1 | Platform base + public site + enquiries, leads, signals, email, phone, SEO, hub contract | L |
| R2 | Proposals, statements of work, e-sign, Stripe, invoices, client portal | L |
| R3 | Content and programmatic SEO, reviews, chat and AI answers, campaigns, social, referral partners, games | L |
| R4 | Crypto payments, KYC and compliance gate, investor portal (off), assistant, guides, KPIs, audits | M |

## How to read this plan

- Every feature is named by its row in the Almash repo's `docs/spec/carmacars-inventory.md` as "Row name (section)". The full list at the end walks the whole inventory column for this business: every row not marked N is placed in a release, given to the hub or infra, or skipped with a reason.
- CarmaCars paths use the inventory's short forms, all inside the attached read-only CarmaCars repo: `mig` = `supabase/migrations/` (open the file whose name starts with the number), `f/` = `web/src/features/`, `s/` = `web/src/server/`, `sa/` = `web/src/server/actions/`, `i/` = `web/src/integrations/`, `l/` = `web/src/lib/`, `api/` = `web/src/app/api/`, `wf/` = `.github/workflows/`, `ch/` = `docs/changes/`. Email codes are rows of `emails/catalogue.json`.
- Port rule for every row: CLAUDE.md "Copy from CarmaCars first". Where the kit already has the piece (the note says so), use the kit and port only what is missing.
- Each release is one branch, one combined CI run, one deploy. A release is done when its acceptance list passes on the live site and `docs/KNOWLEDGE_BASE.md` and `docs/releases/` are updated.
- Sizes: S (under a day of agent work), M (1 to 2 days), L (3 to 5 days), XL (a week or more). Ported migrations are counted roughly.
- If a SHARED_TODO item (Almash repo `docs/handoff/SHARED_TODO.md`) is not in the kit yet when a release needs it, port it locally under `src/lib/<module>-local/` and keep going.

## Before R1: existing repo check (first hour of the first session)

The TokenRocket brand repo already has working pages. List every existing page, form, table and integration in `docs/KNOWLEDGE_BASE.md`, then mark each R1 row below as "exists, upgrade", "exists, replace with port" or "new". Keep existing public pages and their URLs (301 any that move). Existing data on the old shared project moves by the hub spec section 12 cutovers (A: app to the server, B: data), with `db/migrations/0001_baseline.sql` as the exported schema if there is data to keep; otherwise start at `0001_platform.sql`.

## R1: MVP that takes enquiries (L)

Features (inventory rows):
- Platform: One Next.js app (1), Website as Node server in Docker behind Caddy (1), Deploy pipeline (1), CI pipeline (2), Migration guard (2), Schema marker (2), Post-deploy live verification (2), Foundation schema (4), The door (4), Audit every change (4), Events core (4), RLS on every table (5), Function grants fixed in a test (5), Nonce CSP + security headers (5), Rate limits (5), Turnstile on forms (5), Bot shield (5), Client error capture (3), In-database site health (3).
- Hub: Role matrix (7), One staff portal (7), Admin portal (7) with Today, Leads, Enquiries, Settings; hub SSO and the internal API v1 with `orders.kind = enquiry`.
- Public site: Public pages set (14), Site facts (14), Catalogue listing (14) as services and packages, Item page (14) as service page, My request page (14), Request to book (16) as the proposal request form, "How did you hear about us?" (15), Sample items (21) until case studies exist, Cookie notice (5), Legal texts managed in DB (5), Consents (5), CASL implied consent + one-click unsubscribe (5).
- Signals and leads: First-party beacon (12), Live visitors (12), Visitor signals (12), Booking likelihood score (12), Signal alerts (12), Visitor history (12), Lead capture from every form (12), One Sales lead list (12), Claims with timers (12), Open pool (12), Unassigned lead alerts (12), Outcomes + attribution (12), Lead intent score (12, rules only), Lead alerts (12), Sales tracking + first reply target (12).
- To-dos and alerts: To do (26), Unanswered (26), Activity log (26), In-app alerts bell (9), New-request pulse (26), Bug reports (26), Admin overview (26).
- Email: Outbox pattern (9), Notification catalogue (9), Hand-built email templates (9), Email providers + sender chain (9), Daily email cap (9), Bounces and complaints (9), Dedupe (9), Email aliases (9), Quiet hours (9).
- Phone (shared line): Caller matching (10) via `customers/lookup?phone=`, Notes box (10), Call helper (10) TokenRocket tab, Missed-call handling (10), Call and Text buttons via Quo (10), Number masking for Sales (10), Lead hold on a call (10), Calls first rule (10).
- SEO: SEO foundation (13), Per-item search copy (13), Sitemaps (13), IndexNow (13), Search Console API (13), Index coverage tracking (13), SEO admin page (13), OG images (13), llms.txt (13), Redirects (13), SEO audits (13).

CarmaCars files to copy (beyond the kit): `f/capture`, `s/capture.ts`, `api/capture`, `f/sales-leads`, `f/visitors`, `f/alerts`, `f/unanswered`, `f/activity`, `f/bug-report`, `f/caller/CallHelper.tsx` (script data shape only; the pop-up is the hub's), `f/phone/{QuoButtons.tsx,quo-links.ts}`, `f/legal`, `web/src/components/{CookieBanner,FormGuard,InfoTip,JsonLd,Faq,AnswerBlock,Crumbs}.tsx`, `f/booking` (request form part), `/my-request`, `emails/{build,check,shots}.mjs`, `emails/src/*`, `web/scripts/verify-live.mjs`, `web/tests/lint/*`. Migrations to port (renumbered): `0017_events_core`, `0013_audit`, `0016_request_to_book` (request part only), `0060_live_visitors_chat` (visitors part), `0086_live_visitor_signals`, `0090_contact_capture`, `0118_visitor_history`, `0235_tasks_close_themselves`, `0433` client errors, `0440_test_accounts_fenced`, `0460_lead_alerts`, `0462_staff_alert_rules`, `0470_person_roles`, `0601_outbox_stale`, `0800_r34n_caller_popup` (notes part), `0950_r35y_sales_leads`, `1153_r35g_unassigned_lead_alerts`, `1506_r35c_lead_intent` (rules), `2320_r37_cs_lead_hold`, `2321_r37_calls_first`, `2520_r41_marketing_everyone`, `2560_r41_privacy_marketing`, `2580_r41_newest_first`, `2720_r43_call_helper`.

Emails (catalogue codes to port and rename): `renter_request_received` to `enquiry_received`, `renter_continue_request` to `enquiry_continue`, `staff_booking_request_new` to `staff_enquiry_new`, `staff_request_waiting` to `staff_enquiry_waiting`, `staff_site_alert`, `staff_site_recovered`, `staff_job_failed`, `account_sign_in_link` (continue link).

What changes for TokenRocket: enquiry fields are goals, chain, services wanted, budget band, launch date, project links; intent rules read budget band, launch date closeness, services count and return visits; signals use pages, not cars; no address fields; time zone `America/Toronto` for staff, visitor-local times in copy; sanctioned-country refusal at the form (settings list).

Acceptance (all on the live site):
1. An enquiry sent from the service page and from the contact page each creates one lead and one enquiry, the visitor gets `enquiry_received`, staff get `staff_enquiry_new`, and an unclaimed lead raises the unassigned alert after the setting's minutes.
2. A staff member signs in only through the hub with 2FA; a suspended member loses access within one request; the break-glass sign-in works and is audited.
3. `npx almash-contract-test` against production passes; the hub Today page shows TokenRocket's to-dos and leads.
4. A call from a number that matches a TokenRocket lead shows the TokenRocket record and script tab in the hub pop-up; a missed call from an unknown number creates a call-back to-do; no greeting or text names the business.
5. `almash-seo-audit` passes; Search Console shows the sitemap submitted; IndexNow ping logged on publish; `llms.txt` served.
6. Live visitors shows the test visit with its source and intent; nothing third-party is loaded on public pages.
7. An email to a hard-bouncing address suppresses it; the unsubscribe link works in one click and records TokenRocket-only consent.
8. Lighthouse budget green at 375 px; `/api/health` shows schema equal to db_schema.

## R2: proposals, agreements, payments, client portal (L)

Features: One offer per request (16) as one proposal per enquiry, Choices drive charges (16) as packages and add-ons, Offer expiry, reminders, reopen (16), Book it now (16), Booked when accepted (16), Drafts (16), Manual rentals (16) as manual projects, Calendar (16) of milestones, Bookings > Now (16) as Projects now, Booking page (16) as project page, Renter walkthrough (16) as client onboarding, Change requests (16) as scope changes, Cancellation tiers (16), Pricing (16), Add-ons (16), Tax rules (16), Secondary contact (16); Status flows (4) for projects; Stripe payments (17), Pay links (17), One card charge (17), Sign and pay on one page (17), Card payments outside (17), Manual payments (17), Payments view (17), Refunds and disputes (17), Balance overdue chase (17), Dev fake payments (17); In-house e-signature (18), Sign links (18), Agreement generation (18) as SOW, Paper signature fallback (18), Document store (18), Forms drafts (18); Customer portal (7) as client portal; customer sign-in rows (6); Customer invoices (22), Reconciliation (22), Fee audit (22); PDF generation (8), XLSX export (8), Signed file links (5), View-as (5), Approval and money-limit guards (5), In-window access (5), Forced acceptance of updated terms (5), Account deletion (5); Auto leads (12), Bulk assignment (12), Whole person on the lead (12), Person signals timeline (12), Sales dashboard (12), No credit for support (12), Request-failure follow-up (12); Transactional texts (10), Call lanes (10), Email the customer from the portal (10); Staff digests (9), Reminders engine (9), ICS (9), Booking moments messages (9) as milestones; Data health nightly (3); Guided actions, Approvals (26).

Files: `f/offers`, `s/request.ts`, `s/book-now.ts` (staff override only), `f/booking-page`, `f/booking-sections`, `f/walkthrough`, `f/bookings-now`, `s/portal/change.ts`, `f/addons`, `f/rates`, `f/signing`, `s/signing/*`, `s/agreements/*`, `s/agreement-auto.ts`, `s/sign-requests.ts`, `f/documents`, `s/files.ts`, `i/storage/sign.ts`, `s/pdf-jobs.ts`, `s/pay-card.ts`, `s/paylink.ts`, `s/pay-token.ts`, `s/stripe-events.ts`, `f/money`, `sa/manual-records.ts`, `s/money-steps.ts`, `f/portal`, `web/src/app/account/*`, `l/auth/*`, `s/after-sign-in.ts`, `f/messages`, `f/terms`, `s/terms.ts`, `l/xlsx.ts`. Migrations: `0003_pricing`, `0011_status_flows`, `0019_booking_app`, `0129_offers_and_rentals`, `0154_agreement_accuracy`, `0177_one_offer_per_request`, `0185_paid_before_signing`, `0186_esign_no_code_discount_scope`, `0198_agreement_wording`, `0250_choices_drive_charges`, `0260_pay_link_confirms`, `0441_data_health`, `0502_reopen_offer_and_change_while_out`, `0540_booked_when_accepted`, `0680_one_card_charge`, `0720_no_paper_signatures`, `0721_updated_terms_acceptance`, `0741_r33h_expired_offers_become_leads`, `0750_r33i_sign_pay_deposits` (sign and pay part), `1108` invoices, `2411_r40_leads`, `2670_r42_request_failures`.

Emails: `renter_offer_ready` to `proposal_ready`, `renter_offer_reminder`, `renter_offer_expired`, `renter_offer_withdrawn` (proposal_*), `renter_agreement_ready`, `renter_agreement_signed` (sow_*), `renter_payment_receipt`, `renter_payment_failed`, `renter_refund_issued`, `renter_balance_overdue`, `renter_change_*` (scope_change_*), `renter_staff_message`, `account_password_reset`, `account_security_notice`, `renter_account_created` (client_account_created), `staff_offer_approved_paid`, `staff_change_request_received`, `staff_payment_failed`, `staff_dispute_opened`, `staff_approval_needed`, `staff_digest_*` for sales, delivery, finance, admin.

What changes: proposal lines are packages and add-ons from the price list; deposit percentage on acceptance as a setting; milestones replace pickup and return; project statuses: enquiry, proposal sent, accepted, signed, paid deposit, live, delivered, closed, cancelled; HST only for Canadian clients; prices in the billing currency setting (OPEN_QUESTIONS 1).

Acceptance:
1. Staff send one proposal for an enquiry; a second staff member cannot send another; the client accepts, signs the SOW and pays the deposit on one page with a Stripe test card; the project shows booked everywhere at acceptance.
2. A proposal not accepted in 7 days expires, sends `proposal_expired` and becomes a lead.
3. Stripe test webhook with a wrong signature gets 400; a replayed event applies once.
4. The client portal shows the project, signed SOW (certified copy PDF), invoices and messages; a client cannot read another client's project (DB test).
5. Refund above the Finance limit needs Admin approval; self-approval refused.
6. A transactional text goes through the hub gateway signed with the staff name.

## R3: growth (L)

Features: Search terms x places (13) as service x chain pages, SEO data loads (13), Page families (13) as events and conferences, Longer pages from real data (13), Region and scope switches (13), Writing kit (13), SEO batches doc (13), Reviews on SEO pages (13); Reviews: requests, Google sync, Review helper (15); Email campaigns (15), Email volume pacing (9), Comeback emails (9), Social scheduler (15), Short social video (15), Event pages for marketing (15), Promo codes, My discounts (15); Discount games (14), Phone number box (14), Exit intent (14), Greeting by name (14), PWA manifest (14), Referral/partner links (14), Guides on the public site (14); Live chat (10), Meta messaging (10), AI auto-replies (10, 11), LLM adapter (11), AI budget by feature (11), AI chat answers (11), AI lead intent reading (11), AI SEO writing queue (11), AI image editing (11), AI social video (11), Claude connector and OAuth server + MCP, API keys (6, 11); Usage guard (3), Usage-based degrade (1), Site search (8), Web push and Customer push topics (9), Inbound email (9), Google OAuth sign-in, Phone sign-in by SMS code, Sign-in settings (6); One-click visitor actions (12), Live map (12) worldwide; Account merge (4); Long rentals (16) as retainers, Extensions (16) as scope add-ons; Referral partners (24), Partner portal (7), Partner invoices (22); Site Call button (10) once the hub bridge exists.

Files: `f/places` (term pages only, no gazetteer), `f/kit`, `f/events`, `web/scripts/{seo-queue,seo-data,seo-import}.mjs`, `s/seo-job.ts`, `f/reviews`, `s/reviews/google.ts`, `sa/outside-reviews.ts`, `sa/review-helper.ts`, `web/src/components/Reviews.tsx`, `f/marketing-emails`, `f/social`, `f/games`, `api/games`, `f/phone-gate`, `f/chat`, `s/chat.ts`, `f/auto-reply`, `s/auto-reply.ts`, `i/llm/*`, `i/ai/*`, `s/intent-ai.ts`, `i/meta-messaging.ts`, `api/mcp`, `api/oauth/*`, `f/api-access`, `f/search`, `f/push`, `l/push/webpush.ts`, `f/usage`, `f/referral`, `f/referral-agreement`, `f/partner-invoices`, `s/referral/portal.ts`. Migrations: `0069`, `0081`, `0100`, `0101`, `0146_review_requests`, `0161`, `0164_referral_partners`, `0300_push_notifications`, `0324`, `0370_live_chat_ai_autoclose`, `0080`, `0133`, `0547`, `0561_site_search`, `0562_api_access`, `0583_email_volume`, `0955_r35y_account_merge`, `1860_r35g3_seo_loop`, `1870_r35gaps4_review_preask`, `2002_r36s_reviews_everywhere`, `2110_r36x_auto_replies`, `2220_r36b_social_scheduler`, `2402_r40_seo_scope`, `2520`/`2521` campaigns.

Emails: `renter_review_*` (review_*), `renter_google_review_request`, `renter_game_code*` (game_code*), `renter_promo_expiry_*`, `renter_comeback_1w`, `renter_comeback_1m`, `renter_chat_transcript`, `staff_chat_waiting`, `staff_review_received`, `staff_seo_digest`, `marketing_weekly` (newsletter), `partner_invoice`, `renter_accounts_merged`, `staff_usage_alert`.

What changes: page terms are services x chains (no places); AI answers are labelled AI, never give investment advice, and hand off on any token price question; partner commissions per partner type (KOL, launchpad, agency) as settings.

Acceptance: 1. Every new page passes the SEO audit and copy-lint, and appears in the sitemap and IndexNow log. 2. A review request goes out after delivery and the review shows on the service page with markup only when real. 3. A chat question about pricing gets an AI answer from the FAQ, a question about a token's price is handed to staff. 4. A partner link `/r/<code>` credits the partner on the resulting project and its invoice lists the commission. 5. AI usage stops at the daily allowance and the feature shows "paused".

## R4: compliance, crypto, depth (M)

Features: Stripe payments (17) crypto option, Tax rules (16) crypto part, ID/licence upload + read (19) as KYC, Identity review queue (19), Renter details completion (19), Unverified requests (16), Vision: document (11), Data retention purge (4), Risk-style flags (12) as a KYC/AML panel; Investor portal (7) and Investor rows (23), Investor search traction (13), Investor video (15) (all off by default); Staff assistant (11), AI guide rewrite (11), User guides (26), "Stuck?" help (26), Guides links in emails (9), Academy (25) brand path, Role KPIs (25), Commissions (25), Sales work modes (12), Staff gamification (12), Partner CRM sync (12); Company monthly statement, Expenses, Kickbacks, Finance model (22); Languages (13), Address autofill (8), Google Maps caps (3), Marketing photo scenes, Advertising automation, Listing channels, directory sign-ups (15), Rewards (15); Daily checks (20), Wallet + calendar link (16), Native app links (6); Audits as records (2), CPU trimming (3), Security audit release (5).

Files: `f/licence`, `s/licence-read.ts`, `i/vision/*`, `api/jobs/purge`, `f/investor`, `f/deck`, `f/assistant`, `s/assistant.ts`, `f/guides`, `s/guides.ts`, `f/help`, `f/kpis`, `f/finance-model`, `f/i18n`, `f/ads`, `f/rewards`, `f/wallet`. Migrations: `0071` (purge), `0162`, `0602_licence_reader`, `2300_r37_unverified_requests`, `0010`, `0083`, `0420`, `1504`, `0058`, `0059`, `2004_r36s_languages_sitemaps`, `1600_r35sec_hardening` (checklist).

Emails: `renter_identity_needed`, `renter_identity_approved`, `renter_identity_rejected`, `staff_identity_review`, `staff_commission_*`, `investor_*` (only if turned on).

What changes: crypto payments per OPEN_QUESTIONS 2 (invoice shows the company wallet and a unique amount; Finance confirms the transaction id; the payment ledger records chain, token, amount and CAD value at receipt); KYC behind a setting and only for services that need it.

Acceptance: 1. A crypto-paid invoice is recorded with chain, token, transaction id and CAD value, and the money summary in the hub counts it under `other`. 2. With KYC on for a service, a proposal cannot be accepted until the KYC is approved; ID images purge on schedule. 3. With the investor portal off, no investor route answers (404) and none is in the sitemap. 4. The security audit checklist is green and filed in `docs/audit/`.

## Full row list by release

Generated from the inventory: every row for this business, its release, the CarmaCars files the row cites, and what changes here.

Rows covered: 401. R1 163, R2 80, R3 62, R4 45, Hub 34, Infra 11, Skip 6.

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
| Minute/5-minute cron plan + jobs-due gate (1) | Y | `l/platform/cron-plan.ts`, `l/edge/cron-gate.ts`, mig `0076_cpu_and_storage` | `kit/platform` `tick` and `due`; port `cron-plan.ts` job list idea |
| Token-gated job endpoints (1) | Y | `api/jobs/*`, `s/job-auth.ts` | One `/api/tick` with shared secret calls jobs in-process; keep `s/job-auth.ts` for any manual job route |
| Edge Functions for outside calls (1) | Y (send-outbox) | `supabase/functions/*` | No Edge runtime (spec D2): `send-outbox` becomes `kit/email` outbox in the minute tick |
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
| Person roles (4) | A (client) | mig `0470_person_roles` | Port `0470_person_roles` with this business's kinds |
| Newest-first ordering (4) | Y | mig `2580_r41_newest_first`, `l/sort.ts`, `f/list-filters` | `kit/sort` |
| Live version number (4) | Y | mig `2522_r41_live_updates`, `f/live`, `l/poll/poll.ts` | `kit/live` + `app.live_topic` |
| RLS on every table (5) | Y | mig `0012_security`, `1600_r35sec_hardening`, `supabase/tests/04_rls.sql`, `99_r35sec_security.sql`, `docs/permissions.md` | Kit rule + port `04_rls.sql` and `99_r35sec_security.sql` |
| Function grants fixed in a test (5) | Y | `99_r35sec_security.sql`, mig `2426_r40_policies_audit_grants` | SECURITY DEFINER, fixed search_path, execute granted to `service_role` only; callable list pinned by test |
| Suspension kills access at once (5) | Y | `docs/permissions.md` | `app.staff.active` + hub `/staff/revoke` |
| Admin access by allow-listed address (5) | Y | mig `0054_admin_access_samples_applications`, `0882_r35t_admin_only` | Admin only from hub role `admin`; break-glass `app.local_admin` |
| Cross-site write guard (5) | Y | `l/security/request-guard.ts` | `kit/security` `requestGuard` |
| Nonce CSP + security headers (5) | Y | `l/security/csp.ts`, `web/custom-worker.ts` | `kit/security` `securityHeaders` |
| Webhook signature checks (5) | Y | `s/stripe-events.ts`, `i/payments/signature.ts`, `l/ses-sns.ts`, `api/webhooks/*` | SES SNS in R1, Stripe in R2 |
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
| Role matrix (7) | A (Sales, Delivery, Finance, Client) | `docs/permissions.md`, mig `0012_security`, `0197_staff_portal`, `0970_r35z_roles_alerts` | Hub roles mapped to this business's roles in `/meta` |
| Admin portal (7) | A | `web/src/app/admin/*` (~140 pages), `f/admin`, mig `0030_admin_portal`, `0157_admin_portal_design`, `0500_consolidation`, `ch/11-05-fewer-pages.md` | Today, Leads, Requests, Settings first; other areas arrive with their release |
| One staff portal, role-based pages (7) | Y | `web/src/app/staff/*` (~110 pages), `f/staff`, `f/shared-pages`, mig `0197_staff_portal`, `0500_consolidation`, `0620_staff_listing_link` | `/staff` with menu by function; every Admin upgrade mirrored to each relevant staff role |
| Portal switcher (7) | Y | `app/staff/switch`, `/choose-portal`, `f/access` | Staff switch functions; customers with two roles choose a portal |
| No-access and read-only pages (7) | Y | `/admin/no-access`, `/staff/no-access`, `/investor/no-access`, `/owner/not-an-owner`, `/read-only` | Port the refusal pages |
| Portal design revamps (7) | Y | `ch/11-06-portals-revamp.md`, `ch/11-07-simple-portals.md`, mig `0600_r31_simple_guides` | Card language and simple filter bar from the start |
| Shared UI kit + tokens (8) | Y | `web/src/styles/{ui-kit,tokens}.css`, `web/src/components/ui/`, `docs/style-guide.md`, `/admin/style-guide` | `@almash/kit/ui` tokens.css + ui-kit.css; brand only by CSS variables |
| Portal UI parts (8) | Y | `web/src/components/portal-ui/` | Port `web/src/components/portal-ui/` parts not in the kit |
| App shell and nav (8) | Y | `f/app-shell`, `f/portal-nav`, `s/app-shell.ts` | `kit/ui` shell + port `f/portal-nav` |
| Form guard (8) | Y | `web/src/components/FormGuard.tsx`, `l/forms/`, `ch/11-12-r40-forms.md` | `kit/forms` + port `web/src/components/FormGuard.tsx` |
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
| Per-item search copy (13) | A (services) | mig `0061`, `0073`, `0074`, `0082` | One title and description per service and package from data |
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
| Catalogue listing + filters (14) | A (packages) | `/cars`, `f/fleet`, mig `0102`, `0126`, `0352`, `0520`, `0035`, `0065` | Services and packages list |
| Item page (14) | A | `/cars/[slug]`, `f/car`, `f/vehicle-page`, `f/listing-page` | Service page: what is included, timeline, case studies, FAQ, enquiry form |
| My request page (14) | A | `/my-request`, `/book/sent/[number]` | Port `/my-request`, `/book/sent/[number]` |
| "How did you hear about us?" (15) | Y | mig `0410`, `/admin/marketing/report` | Source captured on every request (`0410`) |
| Request to book (16) | A (proposal request) | `/book`, `/book/[slug]`, `f/booking`, `s/request.ts`, mig `0016`, `0019`, `0130` | Proposal request form: goals, chain, budget band, launch date; saved as lead + enquiry |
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
| Status flows table + history (4) | Y (projects) | mig `0011_status_flows` | Port `0011_status_flows` engine; this business's statuses |
| Limited views (5) | Y | mig `0012_security`, `docs/permissions.md` | security_barrier views for staff who see rows but not money columns |
| Approval and money-limit guards (5) | Y | mig `0012_security`, `0011_status_flows`, `0970_r35z_roles_alerts` | Refund limits by role, no self-approval |
| In-window access (5) | A (live project) | `docs/permissions.md` s2 | Staff see a customer only while their item is open |
| Signed file links (5) | Y | `i/storage/sign.ts`, `app/d/[token]`, `app/files/[kind]/[key]`, `api/storage/[...key]` | Port `i/storage/sign.ts`, `app/d/[token]` |
| View-as (read-only) (5) | Y | `l/security/view-as-guard.ts`, `s/view-as.ts`, `api/view-as/{start,exit}`, mig `0036_sign_in`, `2425_r40_view_as_unonboarded_field`, `/read-only` | Port `l/security/view-as-guard.ts`, `s/view-as.ts`, `/read-only` |
| Forced acceptance of updated terms (5) | Y | mig `0721_updated_terms_acceptance`, `f/terms`, `s/terms.ts`, `/admin/settings/terms` | Port `0721`, `f/terms`, `s/terms.ts` |
| Account deletion (5) | Y | `sa/account-deletion.ts`, mig `0390_native_apps`, `0391_native_apps_guides` | Port `sa/account-deletion.ts` with customer accounts |
| Email + password sign-in and sign-up (6) | Y | `/sign-in`, `/create-account`, `/choose-portal`, `l/auth/`, `sa/auth.ts`, mig `0036_sign_in` | Customer accounts on this business's own Auth (spec D5); staff never sign in here |
| Password links (6) | Y | `/reset-password`, `/update-password`, `/link-expired`, `s/auth-links.ts`, email `account_password_reset` | Port `/reset-password`, `/update-password`, `/link-expired`, `s/auth-links.ts` |
| One confirmation email per sign-up (6) | Y | mig `0045_one_confirmation_email`, `scripts/deploy/auth-templates.mjs`, `/verify` | Port `0045` and `auth-templates.mjs` |
| Sessions and edge refresh (6) | Y | `l/auth/{session-cookie,edge-refresh,jwt-verify}.ts` | `kit/auth` `supabase-cookie.ts`, `supabase-jwt.ts` |
| Security notice emails (6) | Y | emails `account_security_notice`, `owner_bank_details_changed` | Port `account_security_notice` |
| Change own sign-in email (6) | Y | mig `0742_r33h_change_own_email` | Port `0742` |
| Self profile everywhere (6) | Y | mig `0812_r34o_self_profile`, `s/self-profile.ts`, `/account/profile`, `/owner/profile`, `/staff/profile`, `/investor/profile`, `/admin/settings/profile` | Port `0812`, `s/self-profile.ts` for customer portal; staff profile lives at the hub |
| After-sign-in routing (6) | Y | `s/after-sign-in.ts`, `s/portals.ts`, `app/app` | Port `s/after-sign-in.ts`, `s/portals.ts` |
| Customer (renter) portal (7) | A (projects, deliverables) | `web/src/app/account/*`, `f/portal`, mig `0028_renter_portal`, `0152_renter_portal_design`, `0452_portals_guides`, `1203_r35h_still_needed`, `2422_r40_guides` | Client portal: projects, deliverables, documents, messages, invoices |
| Bookings search (8) | A (project no.) | mig `0200_bookings_search` | Search by number, name, phone, email |
| XLSX/CSV/ZIP export (8) | Y | `l/xlsx.ts`, `l/zip.ts`, `app/admin/reports/export`, `api/payments/export` | Port `l/xlsx.ts`, `l/zip.ts` |
| PDF generation (8) | Y | `s/pdf-jobs.ts`, `api/jobs/pdf`, mig `0032_pipeline_documents` | Port `s/pdf-jobs.ts`, `api/jobs/pdf`, pdf-lib |
| Limit-reached falls back to text (9) | Y | mig `0212_email_limit_texts` | Port `0212` through the hub comms gateway |
| Text alerts (customer choice) (9) | Y | mig `0096_text_alerts`, `sa/notify-channel.ts`, `/account/notifications`, `/owner/notifications` | Port `0096`, `sa/notify-channel.ts` |
| Staff digests (9) | A | emails `staff_digest_*`, `staff_weekly_summary`, `emails/src/emails/_digest.mjs`, `f/notifications`, mig `0583_email_volume` | Port `_digest.mjs` and `staff_digest_*` for this business's roles |
| One alert per booking moment (9) | A (milestone late) | mig `0970_r35z_roles_alerts` | Port `0970` collapse rule |
| Reminders engine (9) | Y | mig `0181_no_evening_reminder`, `0199_interview_reminder_text_only`, `2590_r41_reminders` | Port `2590_r41_reminders` |
| Calendar invites (ICS) (9) | Y | `api/booking-ics/[token]`, `api/townhall-ics`, `api/ical/[token]` | ICS for kickoff and milestone calls |
| Booking moments messages (9) | A (milestone) | mig `0430_booking_moments`, emails `renter_trip_started`, `renter_trip_checkin` | Port `0430` |
| Transactional texts (10) | A (shared line) | mig `0085_quo_phone`, `0213_deposit_link_text`, `f/phone/templates.ts`, `scripts/deploy/quo.mjs` | Send through `POST hub/internal/v1/comms/text`; signed with the staff member's name; STOP is all-business (10b) |
| Call lanes (Fleet vs CS) (10) | A (delivery vs sales) | mig `0970_r35z_roles_alerts`, `/staff/fleet/calls` | Lanes by function for this business |
| Email the customer from the portal (10) | A | `f/messages`, mig `0187_portal_emails_deposits`, emails `renter_staff_message`, `insurance_staff_message` | Port `f/messages`, `0187`, `renter_staff_message` |
| Auto leads (12) | A | mig `0741`, `0950`, `2670` | Port `0741`, `0950`, `2670` sources |
| Bulk assignment (12) | Y | mig `2411_r40_leads` | Port `2411_r40_leads` bulk part |
| Whole person on the lead (12) | Y | mig `2411_r40_leads`, `0850_r35r_activity_log`, `f/activity` | Port `2411`, `0850`, `f/activity` |
| Person signals timeline (12) | Y | mig `2411_r40_leads` | Port `2411` timeline |
| Sales dashboard + leaderboard (12) | Y | `f/sales-leads/SalesDashboard.tsx`, `f/townhall/Townhall.tsx`, mig `0950`, `0970` | Port `f/sales-leads/SalesDashboard.tsx` |
| No credit for support (12) | Y | mig `2330` | Port `2330` |
| Request-failure follow-up (12) | Y | mig `2670`, `2671` | Port `2670`, `2671` |
| One offer per request (16) | A | `f/offers`, `/admin/offers/new`, `/staff/offers/new`, `/staff/quotes/new`, mig `0129`, `0177`, `1300` | One proposal per enquiry, history with revert |
| Choices drive charges (16) | A | mig `0250`, `ch/11-04-send-an-offer-one-flow.md` | Package and add-on choices set the proposal lines |
| Offer expiry, reminders, reopen (16) | A | mig `0502`, `0569`, `0741`, emails `renter_offer_*` | Proposal reminder, expiry, withdrawn; expired 7 days become leads |
| Book it now (staff override) (16) | A | mig `0770`, `0810`, `/admin/bookings/new` | Port `0770`, `/admin/bookings/new` |
| Booked when accepted (16) | A | mig `0540`, `0184` | Port `0540` |
| Drafts (finish later) (16) | Y | mig `0148` | Port `0148` |
| Manual rentals + rentals in progress (16) | A | mig `0046`, `0072`, `0195`, `/staff/field/rentals/new` | Staff create a project by hand (referral, call) |
| Calendar (Admin/staff) (16) | A | `/admin/calendar`, `/staff/calendar`, `f/calendar` | Project milestones calendar |
| Bookings > Now (16) | A | `f/bookings-now`, `s/bookings-now.ts`, `api/staff/bookings-now`, mig `0330`, `0332` | Projects now: kicking off, live, waiting on client, owed |
| Booking page (six sections) (16) | A | `/admin/bookings/[number]`, `f/booking-page`, `f/booking-sections` | Project page in sections: scope, money, documents, messages, history |
| Renter walkthrough + Do this next (16) | A (onboarding steps) | `/account/bookings/[number]/walkthrough`, `f/walkthrough`, mig `0291`, `1203`, `2422` | Client onboarding steps: sign SOW, pay deposit, share brand assets, kickoff call |
| Change requests and proposals (16) | A | `/account/bookings/[number]/change`, `s/portal/change.ts`, mig `0040`, `0502`, emails `renter_change_*` | Scope change request and proposal |
| Cancellation tiers + non-refundable (16) | A | `/account/bookings/[number]/cancel`, mig `0003`, `0241` | Cancellation and refund rules per package |
| Pricing: rate cards + overrides (16) | A (packages) | mig `0003`, `0271`, `/admin/vehicles/bulk-rates`, `f/rates` | Package price list and per-client overrides |
| Add-ons (16) | Y | `f/addons`, `/staff/addons`, `/account/bookings/[number]/addons/pay`, mig `0066`, `1109` | Extras on a proposal (AMA, KOL push, paid ads management) |
| Tax rules (16) | A (crypto tax) | mig `0112`, `0175`, `0873`, `1105` | HST on Canadian clients; zero-rated exports where they apply; crypto payments recorded at the CAD value on receipt |
| Secondary contact (16) | Y | mig `1302` | Port `1302` |
| Stripe payments (17) | Y (+crypto option new) | `i/payments/stripe.ts`, `s/pay-card.ts`, `/account/bookings/[number]/pay`, `s/stripe-events.ts`, `api/webhooks/stripe` | Cards via `kit/payments`; crypto payment option in R4 (OPEN_QUESTIONS) |
| Pay links (17) | Y | `/pay/[token]`, `s/{paylink,pay-token}.ts`, mig `0260` | Port `/pay/[token]`, `s/{paylink,pay-token}.ts`, `0260` |
| One card charge (17) | Y | mig `0680` | Port `0680` |
| Sign and pay on one page (17) | Y | mig `0185`, `0750` | Port `0185`, `0750` |
| Card payments outside + Stripe link (17) | Y | mig `0201`, `1081` | Port `0201`, `1081` |
| Manual payments (cash, e-Transfer) (17) | Y | mig `0044`, `0970`, `sa/manual-records.ts` | Port `0044`, `sa/manual-records.ts` |
| Payments view (Finance) (17) | Y | `/admin/payments`, `/staff/payments`, `f/money`, `api/payments/export`, mig `0151` | Port `/admin/payments`, `f/money`, `0151` |
| Refunds and disputes (17) | Y | mig `0005`, `0032`, `s/agreements/dispute-pack.ts`, email `renter_refund_issued`, `staff_dispute_opened` | Port `0005`, `s/agreements/dispute-pack.ts`, `renter_refund_issued`, `staff_dispute_opened` |
| Balance overdue chase (17) | Y | email `renter_balance_overdue` | Port `renter_balance_overdue` |
| Dev fake payments (17) | Y | `api/dev/fake-payments`, `i/payments/fake.ts` | `kit/payments` `FakeStripe`; port `api/dev/fake-payments` |
| In-house e-signature everywhere (18) | Y | `f/signing`, `s/signing/{certified,content,prepare}.ts`, `api/sign/prepare`, mig `0154`, `0186`, `0193`, `0720`, `0790` | Port `f/signing`, `s/signing/*`, `api/sign/prepare`, `0154`, `0186`, `0193`, `0720`, `0790` (SHARED_TODO: move to kit) |
| Sign links and sign-now (18) | Y | `/sign/agreement/[token]`, `/sign/driver/[token]`, `/sign/owner/[token]`, `/admin/bookings/[number]/sign-now`, `s/sign-requests.ts` | Port `/sign/agreement/[token]`, `s/sign-requests.ts` |
| Agreement generation, versions, wording per booking (18) | A (SOW) | `s/agreements/{bundle,versions}.ts`, `s/agreement-auto.ts`, `api/jobs/agreements`, `api/agreement-version/[token]/[which]`, mig `0154`, `0178`, `0198`, `0542` | Statement of work and service agreement from the proposal |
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

### Rows in R3

| Inventory row (section) | Mark | CarmaCars files to open | What to build or change here |
|---|---|---|---|
| Usage-based degrade to saved copy (1) | Y | mig `1860_r35g3_seo_loop`, `l/edge/page-cache.ts` | Server-side counters only (no Cloudflare usage API) |
| Usage guard (3) | Y | mig `0080_usage_guard_assistant`, `0221_usage_alert_texts`, `0320_owner_todo_usage_noise`, `0323_usage_alerts_in_app`, `f/usage`, `wf/usage.yml`, `web/scripts/cf-usage.mjs`, `api/jobs/usage`, `/admin/settings/usage` | Ledger for AI, email, maps; arrives with AI features |
| Account merge (4) | Y | mig `0955_r35y_account_merge`, email `renter_accounts_merged` | Port `0955` and email `renter_accounts_merged` |
| SSRF guard on partner feeds/photos (5) | Y | `ch/11-11-r35-security-audit.md`, `s/drive-import.ts` | When any outside URL is fetched (photo import, feeds) |
| Google OAuth sign-in (6) | Y | `s/oauth-sign-in.ts`, `l/auth/oauth.ts`, `app/auth/{oauth,callback}` | Port `s/oauth-sign-in.ts`, `l/auth/oauth.ts` |
| Phone sign-in by SMS code (6) | Y | mig `0091_phone_sign_in`, `s/auth-sms.ts`, `api/webhooks/auth-sms`, `sa/phone-auth.ts` | SMS code sent through the hub comms gateway on the shared line |
| Sign-in settings (6) | Y | `s/sign-in-settings.ts` | Port `s/sign-in-settings.ts` |
| OAuth server + MCP connector (6) | Y | `api/oauth/*`, `/oauth/authorize`, `api/mcp`, `f/api-access`, mig `0562_api_access`, `0732_connector_admin_actions`, `0810_r34o_book_now_connector`, `1156_r35g_connector_admin_ops`, `1873_r35gaps4_connector_claim_files` | Port `api/oauth/*`, `api/mcp`, `0562`, `0732`; tools named for this business |
| API keys (bearer) (6) | Y | mig `0562_api_access`, `sa/api-access.ts` | Port `0562`, `sa/api-access.ts` |
| Partner portal (no sign-in key link) (7) | A (KOL/affiliates) | `/partners/portal/[id]/[key]`, `app/partner-widget/[partner]`, `app/partner-feed/[partner]`, `s/referral/portal.ts` | KOLs, launchpads and affiliates see their referrals by keyed link |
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
| AI lead intent reading (11) | A (chain, budget, launch date) | `s/intent-ai.ts`, mig `1506_r35c_lead_intent`, `1703_r35fix_intent_channels` | Port `s/intent-ai.ts`, `1506`, `1703` |
| AI image editing (11) | A (promo art) | `i/photos/{gemini,cloudflare,local}.ts`, mig `0990`, `2100`, `2200`, `2400`, `2690` | Promo art for client campaigns (internal use) |
| AI social video (11) | Y | `f/social/video.ts`, `api/social/video`, mig `2210` | Short videos for TokenRocket's own socials |
| AI SEO writing queue (11) | Y | `web/scripts/seo-queue.mjs`, `wf/seo-queue.yml`, `s/seo-job.ts`, mig `1860_r35g3_seo_loop` | Port `seo-queue.mjs`, `s/seo-job.ts`, `1860` (run in the tick, not a scheduled workflow, spec D9) |
| One-click visitor actions (12) | A | mig `0086` | Port `0086` actions (invite to chat needs live chat) |
| Live map (12) | A | `f/live-map`, `/admin/live-map`, `api/staff/live-map`, `web/scripts/live-map/`, mig `0242`, `0311`, `1064`, `1080` | Visitors worldwide (not a GTA map) |
| Search terms x places (programmatic) (13) | A (<chain> token launch) | `f/places`, `/car-rental/[slug]/[place]`, mig `0095`, `0098`, `0115`, `0522`, `1102`, `2402` | `/<service>/<chain>` pages (token launch on Solana, community growth on Base); no city pages |
| Region and scope switches (13) | Y | mig `2350_r37_seo_market`, `2402_r40_seo_scope`, `2403` | Port `2350`, `2402`, `2403` |
| SEO data loads (13) | A (chain data) | `web/scripts/{seo-data,seo-import}.mjs`, `web/scripts/seo-photos/`, `wf/seo-data.yml`, `seo-import.yml`, `seo-photos.yml`, mig `0149`, `2001` | Chain facts from free public sources with attribution |
| Page families (13) | A (events/conferences) | `f/{events,airports,rent-vs-own}`, `/events`, `/airport-car-rental`, `/body-shop`, `/detailing`, mig `2003`, `0121`, `0123` | Events and conferences pages (web3 events, launch calendars) |
| Longer pages from real data (13) | Y | mig `1100_r35m_seo_depth`, `2000_r36s_positive_copy_demand_steer` | Port `1100`, `2000` rules |
| Reviews on SEO pages (13) | Y | mig `2002_r36s_reviews_everywhere`, `web/src/components/Reviews.tsx` | Port `2002`, `Reviews.tsx`; `kit/seo` `reviews-ld.ts` only with real reviews |
| Writing kit (13) | Y | `f/kit`, `ch/10-24-writing-kit.md` | Port `f/kit` |
| SEO batches doc (13) | Y | `docs/seo-batches.md`, `seo/batches` | Port `docs/seo-batches.md` |
| Discount games (customer) (14) | A | `f/games`, `api/games`, mig `0069`, `0081`, `0100`, `0101`, `0170`, `0171`, `0172`, `0176`, `0353`, emails `renter_game_code*`, `/staff/game-leads` | Port `f/games`, `api/games`, `0069` to `0353`, emails `renter_game_code*`, `/staff/game-leads` |
| Phone number box (gate) (14) | A | `f/phone-gate`, `api/phone-gate`, mig `0280`, `0490` | Port `f/phone-gate`, `0280`, `0490` |
| Exit intent (14) | Y | mig `0101` | Port `0101` |
| Greeting by name (14) | Y | mig `0324`, `ch/11-06-greeting-name.md` | Port `0324` |
| Referral/partner links (14) | Y | `app/r/[code]`, `app/p/[code]/[slug]` | `/r/<code>` for KOL and affiliate referrals |
| PWA manifest + install (14) | Y | `app/manifest.webmanifest`, `app/app` | Port `app/manifest.webmanifest` |
| Guides on the public site (14) | Y | `/guides`, `/guides/[slug]` | Web3 launch guides as content marketing |
| Email campaigns (15) | Y | `f/marketing-emails`, `/admin/marketing/emails`, `/staff/marketing/emails`, mig `2520`, `2521`, emails `marketing_weekly`, `marketing_new_vehicle` | Port `f/marketing-emails`, `2520`, `2521`, `marketing_weekly`, `marketing_new_vehicle` |
| Social scheduler (15) | Y | `f/social/SocialQueue.tsx`, `/admin/marketing/social`, `/admin/settings/meta-publishing`, `i/meta.ts`, mig `2220` | TokenRocket's own X, Instagram, TikTok, LinkedIn queue |
| Short social video (15) | Y | `f/social/ShortVideo.tsx`, mig `2210` | From case-study images |
| Promo codes + expiry (15) | Y | mig `0161`, emails `renter_promo_expiry_*` | Port `0161`, `renter_promo_expiry_*` |
| My discounts (15) | Y | mig `2423`, `/account/rewards` | Port `2423`, `/account/rewards` |
| Reviews: requests (15) | Y | `f/reviews`, `api/jobs/reviews`, `/review/[token]`, mig `0146`, `1870`, emails `renter_review_*` | Port `f/reviews`, `api/jobs/reviews`, `/review/[token]`, `0146`, `1870`, `renter_review_*` |
| Reviews: Google sync + outside reviews (15) | Y | `s/reviews/google.ts`, `api/google/reviews/*`, `sa/outside-reviews.ts`, `api/review-photo`, mig `2002`, `/admin/reviews`, `/staff/reviews` | Port `s/reviews/google.ts`, `api/google/reviews/*`, `sa/outside-reviews.ts` |
| Review helper for staff (15) | Y | `sa/review-helper.ts`, `/staff/review-requests`, `/staff/review/[number]` | Port `sa/review-helper.ts`, `/staff/review-requests` |
| Event pages for marketing (15) | A | `/admin/marketing/events` | Port `/admin/marketing/events` |
| Extensions (16) | A (scope add) | `/account/bookings/[number]/extend`, mig `0480`, `0482`, `1201`, emails `renter_extension_*` | Scope add-on offers for live projects |
| Long rentals + monthly (16) | A (retainers) | mig `0139`, `0148`, `0331` | Monthly retainers with recurring invoices |
| Partner invoices (22) | A | `f/partner-invoices`, `api/partner-invoice/[token]`, `api/staff/partner-invoice`, mig `0547`, email `partner_invoice` | KOL and launchpad commission invoices |
| Referral partners (24) | A (KOLs, launchpads) | `f/referral`, `f/referral-agreement`, `/admin/referral-partners`, `app/admin/referral-partners/[id]/flyer`, `/partners/body-shops`, `/partners/tow-trucks`, mig `0164`, `2361`, `2424` | KOLs, launchpads, agencies: commission % or flat, sourced-by credit |
| Usage guard + degrade (29) | Y (hub watchdog, business signatures) | mig `0080`, `1860` | With usage guard |
| Photos stuck in processing (29) | Y (hub watchdog, business signatures) | mig `2372`, `2450` | With AI image editing |
| Account merge (29) | Y (hub watchdog, business signatures) | mig `0955` | With account merge |

### Rows in R4

| Inventory row (section) | Mark | CarmaCars files to open | What to build or change here |
|---|---|---|---|
| Audits as records (2) | Y | `docs/audit/`, mig `0034_audit_fixes`, `0035_launch_audit`, `0079_audit_fixes`, `0104_audit3_fixes` | Security and launch audit as a doc, fixes as a migration |
| Google Maps daily caps (3) | Y | mig `0113_maps_daily_cap`, `i/maps/{budget,address-book}.ts` | Only if address autofill uses Google Places for global clients |
| CPU and storage trimming (3) | Y | mig `0076_cpu_and_storage`, `docs/sql/2026-10-21-audit-compaction.sql` | Audit-log compaction once volume exists |
| Data retention purge (4) | A (KYC if any) | `api/jobs/purge`, mig `0071_coverage_proof`, `0121_retention_auto_services` | KYC files only, if KYC is turned on |
| Security audit release (5) | Y | mig `1600_r35sec_hardening`, `ch/11-11-r35-security-audit.md` | Run the `1600_r35sec_hardening` checklist against this repo |
| Native app links (6) | Y | `api/app-links/{apple,android}` | Only when a store app ships |
| Investor portal (7) | A (token-raise backers) | `web/src/app/investor/*`, `f/investor`, mig `0031_staff_investor_portals`, `0150_owner_investor_portal_design` | Token-raise backers; off by default (OPEN_QUESTIONS) |
| Address autofill (8) | A (global clients) | `f/addresses`, `api/address`, `api/address/place`, `wf/addresses.yml`, `web/scripts/addresses/load.mjs`, mig `2120_r36x_ca_addresses` | Free-text international address; Canadian autofill only for Canadian clients |
| Guide/guides links in emails (9) | A | mig `0681_licence_link_emails` | Port `0681` pattern |
| Staff assistant (floating) (11) | A | `f/assistant`, `s/assistant.ts`, `api/staff/assistant`, mig `0080`, `0133`, `0810` | Port `f/assistant`, `s/assistant.ts`; change cards for this business's actions |
| Vision: document/permit/licence reading (11) | A (KYC docs) | `i/vision/{gemini,workers-ai}.ts`, `s/licence-read.ts`, `api/permit/read`, `api/vin/read`, `api/staff/vision`, mig `0290`, `0602`, `0042` | KYC document read, only if KYC is turned on |
| AI guide rewrite (11) | Y | `api/jobs/guide-rewrite` | With guides |
| Risk-style flags (existing) (12) | A (KYC/AML) | `f/licence/LicenceChecks.tsx`, mig `2300`, `0230`, `0155`, `0040`, `0441` | One risk panel per person (new, inventory 30) |
| Sales work modes (12) | A | mig `0174`, `1106`, `1107`, `/staff/sales-start` | Port `0174`, `1106`, `1107` |
| Staff gamification (what exists) (12) | Y | see section 20 | Leaderboard from the sales dashboard; points and challenges are hub work |
| Partner CRM sync (12) | A | `f/partner-crm`, `i/crm`, `api/jobs/partner-crm`, mig `0147` | Only if a partner asks for it |
| Languages (18) (13) | Y | `/[lang]/*`, `f/i18n`, `web/scripts/seo-i18n.mjs`, `wf/seo-i18n.yml`, mig `2004`, `2302` | English first; add languages only where client demand exists |
| Investor search traction (13) | A | mig `1507` | With the investor portal |
| Marketing photo scenes (15) | A | `f/marketing-photos`, `s/marketing-photos.ts`, `api/marketing-photos/[vehicle]`, mig `1053`, `2100` | Case-study cards with live figures |
| Advertising automation (15) | A | `f/ads`, `s/ads.ts`, `api/jobs/ads`, `/admin/marketing/ads`, `/admin/marketing/recruit`, mig `0167`, email `owner_recruit_outreach` | Port `f/ads`, `s/ads.ts`, `0167` |
| Listing channels (15) | A (directories) | `/admin/marketing/channels`, `api/feeds/[token]`, mig `0216` | Agency directories (Clutch-style) checklist |
| Marketplace/directory sign-ups (15) | A | `/admin/marketing/listings` | Port `/admin/marketing/listings` |
| Rewards (loyalty) (15) | A | `f/rewards`, `sa/rewards.ts`, `/admin/settings/rewards`, `app/account/rewards/follow/[platform]`, mig `0214`, `1305`, `2421`, email `renter_rewards_expiring` | Repeat-client perks; off by default |
| Investor video (15) | A | `web/scripts/investor-video/`, `wf/investor-video.yml`, `docs/investor-video/` | With the investor portal |
| Unverified requests (16) | A (KYC) | mig `2300` | "Not started until KYC is approved" only for regions or services that need it |
| Wallet + calendar link (16) | Y | `f/wallet`, `s/wallet.ts`, `app/account/bookings/[number]/wallet`, mig `0215` | Calendar link for kickoff |
| ID/licence upload + read (19) | A (KYC) | `f/licence`, `s/licence-read.ts`, `sa/driver-licence.ts`, `/account/bookings/[number]/verify`, mig `0602` | KYC upload and read, behind a setting |
| Identity review queue (19) | A | `/staff/verify/[number]`, mig `0162`, `0169`, `0780`, emails `renter_identity_*`, `staff_identity_review` | KYC review queue |
| Renter details completion (19) | A | mig `0195`, `1110` | Client company and signatory details |
| Daily checks (20) | Y | `/staff/checks`, mig `0006` | Delivery team daily checklist |
| Drive photo import (21) | Y | `s/drive-import.ts`, `api/jobs/drive-import`, `/admin/vehicles/import-photos`, mig `0760` | Port `s/drive-import.ts`, `0760` |
| Company monthly statement (22) | Y | `/admin/reports`, `/admin/money`, mig `0037`, `docs/source/owner_billing_spec.md` | Monthly statement and reports |
| Expenses (22) | Y | `/admin/expenses` | Expense log (ad spend, KOL fees) |
| Kickbacks and repair costs in profit (22) | A | `/admin/money/kickbacks`, `api/staff/profit-extras`, mig `0581` | Partner commissions in profit per project |
| Finance model sheets (22) | A | `f/finance-model`, `s/finance-model.ts`, `/admin/money/model`, `app/admin/money/model/excel`, mig `0420` | Company model |
| Investor register + contracts (23) | A | `/admin/investors`, mig `0010`, `0210`, `docs/source/v2_investment.md`, emails `investor_*` | Off by default |
| Investor deck (23) | A | `f/deck`, `/investor/deck`, `/admin/investors/deck`, mig `0083`, `0851` | Off by default |
| Live model sheets (23) | A | `f/investor-model`, `s/investor-model.ts`, `/investor/model`, mig `0420`, `1850` | Off by default |
| Investor statements + docs + signing (23) | Y | `/investor/statements`, `/investor/sign`, `app/investor/statements/year/[year]` | Off by default |
| Investor updates (23) | Y | `/investor/updates`, mig `0580` | Off by default |
| Academy (25) | Y | `f/academy`, `s/academy.ts`, `/admin/academy`, `/staff/academy`, `api/academy/video`, mig `0207`, `0208`, `0731`, `0802`, `0840`, `0842`, `2301`, `2151` | Core academy at the hub; this business writes its brand path content |
| Role KPIs + scorecards (25) | A | `f/kpis`, `/admin/kpis`, `/staff/scorecard`, `/admin/staff/[id]/scorecard`, mig `1504` | Port `f/kpis`, `1504` with this business's KPIs |
| Commissions (25) | A | `/admin/money/commissions`, `/staff/my-sales`, mig `0058`, `0059`, `0340`, `1109`, `2330`, emails `staff_commission_*` | Port `/admin/money/commissions`, `0058`, `0059`, `2330` |
| "Stuck?" help (26) | Y | `f/help`, `api/help`, mig `0510` | Port `f/help`, `0510` |
| User guides that update themselves (26) | Y | `f/guides`, `s/guides.ts`, `docs/guides/{content,src,pdf,portal-facts.md}`, `web/scripts/{guide-*,guides-pdf,seed-guides,portal-facts}.mjs`, `wf/guides.yml`, `guides-pdf.yml`, `api/jobs/guide-*`, `app/guide-pdf/[portal]`, `/admin/settings/guides`, mig `0044`, `0049`, `0050`, `0055`, `0059`, `0168` | Port `f/guides`, `s/guides.ts`, guide scripts; `kit/guides` renderer |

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
| Field pay and spending (20) | A | `f/field-pay`, `s/field-finance.ts`, `/admin/money/field-pay`, `/staff/field-spending`, mig `0151`, `0165` | Group payroll; contractor pay at the hub |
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
| Missed debit recovery (29) | Y (hub watchdog, business signatures) | mig `0871` | n/a: no debits |
| Expired holds fallback (29) | Y (hub watchdog, business signatures) | mig `2650` | n/a: no deposit holds |
| Calendar feed recovery (29) | Y (hub watchdog, business signatures) | mig `0062` | n/a: no calendar feeds |
