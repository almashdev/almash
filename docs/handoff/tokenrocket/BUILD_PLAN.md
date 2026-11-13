# TokenRocket build plan

Four releases plus the apps release R2a (owner rule 2026-11-13). R1 is a deployable MVP that takes project enquiries, with SEO, first-party analytics, email, the shared phone line and hub SSO. R2 turns enquiries into signed, paid projects. R3 grows traffic and partners. R4 adds compliance, crypto payments and depth.

| Release | Goal | Size |
|---|---|---|
| R1 | Platform base + public site + enquiries, leads, signals, email, phone, SEO, hub contract | L |
| R2 | Proposals, statements of work, e-sign, Stripe, invoices, client portal | L |
| R2a | iOS and Android apps for clients (owner rule 2026-11-13) | M |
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

`EXISTING.md` (this folder) already lists every existing page, form, integration, env var name, content asset and problem, and BUILD_PLAN marks each row's Status. R1 starts with these steps, in order:

1. Import the existing repo into the new layout: the home page sections, rocket and star-field components, copy, logo and fonts move into `src/app/(site)` and `src/features/site/` unchanged, in one commit; the page builds and looks the same at 375 and 1440 (screenshot pair). The anchors `#services`, `#process`, `#results`, `#about`, `#contact` keep working.
2. Remove what EXISTING.md marks for removal (direct Resend route, unused shadcn files and hooks, Vercel analytics) in a second commit.
3. Then layer the platform: kit tokens with the existing colours, kit SQL templates, hub SSO, capture, outbox, SEO. The contact form keeps its fields and copy and posts to capture.
4. Rows with Status "Exists: upgrade" start from the existing code; "Copy from CarmaCars" rows port as before; "Existing-site rows" near the end are part of R1.

The TokenRocket brand repo already has working pages. List every existing page, form, table and integration in `docs/KNOWLEDGE_BASE.md`, then mark each R1 row below as "exists, upgrade", "exists, replace with port" or "new". Keep existing public pages and their URLs (301 any that move). Existing data on the old shared project moves by the hub spec section 12 cutovers (A: app from Vercel to the Cloudflare Worker, then delete the Vercel project; B: data), with `db/migrations/0001_baseline.sql` as the exported schema if there is data to keep; otherwise start at `0001_platform.sql`.

## R1: MVP that takes enquiries (L)

- **Branded email theme** (CLAUDE.md, "Email branding"): every email in this business's own brand from the first send.

Features (inventory rows):
- Platform: One Next.js app (1), Website as a Cloudflare Worker (OpenNext) (1), Deploy pipeline (1), CI pipeline (2), Migration guard (2), Schema marker (2), Post-deploy live verification (2), Foundation schema (4), The door (4), Audit every change (4), Events core (4), RLS on every table (5), Function grants fixed in a test (5), Nonce CSP + security headers (5), Rate limits (5), Turnstile on forms (5), Bot shield (5), Client error capture (3), In-database site health (3).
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

## R2a: iOS and Android apps (owner rule, 2026-11-13) (M)

Owner decision 2026-11-13: every business gets real iOS and Android apps. This release ships right after R2, the first release with customer accounts, so the app has something to sign in to. It is a copy of CarmaCars' store app with TokenRocket's branding (CLAUDE.md "Apps (owner rule)").

**Goal.** TokenRocket on the App Store and Google Play as one app for clients and staff: a Capacitor shell around the site's `/app`, so every later site release reaches the app at once.

**Copy from CarmaCars.** `apps/carmacars/` (`capacitor.config.ts`, `scripts/{gen-assets,native-setup,check-app}.mjs`, `scripts/ios-project.rb`, `store/ios/en-CA`, `store/android/en-CA`, `www/` offline screen), `.github/workflows/apps.yml`, `docs/apps/{publish,store-listing}.md`, `web/src/lib/native/{bridge,camera,shell}.ts` (+ tests), `web/src/server/app-shell.ts`, `web/src/features/app-shell/*` (AppShell, AppShellMount, AppProfile, AppUnlockCard, DeleteAccountCard, ShareButton), `l/push/fcm.ts`, `api/app-links/{apple,android}`, mig `0390_native_apps`, `0391_native_apps_guides`. Inventory rows: Store app (Capacitor) (27), Native app links (6) (both moved here), plus Web push + native push (9) and Account deletion (5), already shipped in the earlier release, wired to the app.

**What changes for TokenRocket.**

- Folder `apps/tokenrocket/`, app name `TokenRocket`, bundle and package id `ca.tokenrocket.app`, user agent `TokenRocketApp/1 ios|android`, Android alert channel "TokenRocket alerts". Icons, splash, Play feature graphic generated by `gen-assets.mjs` from the brand kit (no CarmaCars marks).
- Deep links and universal links for `tokenrocket.ca`: `/account/*`, `/proposal/*`, `/services/*`, `/guides/*`. `/.well-known/apple-app-site-association` and `assetlinks.json` from repository variables `APP_APPLE_TEAM_ID` and `APP_ANDROID_CERT_SHA256` (404 until set).
- Native camera: photos and scans of documents for the client portal and, from R4, KYC documents.
- Push (FCM, APNs through Firebase): proposal ready, proposal signed, invoice due, payment received, milestone done, deliverable to approve, new message. Off until the Firebase service account is in the server env as `FCM_SERVICE_ACCOUNT`; browser push unaffected.
- Inside the app: hide footer link lists, provider sign-in buttons and Add-to-Home-Screen steps (`data-shell="app"`), App lock with Face ID / Touch ID / fingerprint, offline screen with Try again, share sheet on public pages, in-app banner for alerts. No crypto payment, wallet or token feature inside the app (store rules): crypto invoices open the site page in the browser; card payments stay inside the app as CarmaCars does. The inventory marks Store app N for TokenRocket; the owner rule of 2026-11-13 overrides it.
- Store listings in `apps/tokenrocket/store/{ios,android}/en-CA` and `docs/apps/store-listing.md`: name, subtitle, description and keywords written in TokenRocket's voice from the site copy, privacy labels and data safety (no tracking), age rating, screenshot plan at 375 and tablet, review notes with a demo account on `example.test`.
- Builds by `apps.yml`, run manually only: Android signed bundle to Internal testing, iPhone to TestFlight with cloud signing; a platform with missing secrets is skipped with a notice. `check-app.mjs` runs in the one CI run (config, offline screen, icon sizes, listing limits, no keys in the folder).
- Developer accounts: Almash Corp's Apple Developer and Google Play organisation accounts (OPEN_QUESTIONS); owner steps in SETUP.md.

**Acceptance.**

1. `check-app.mjs` passes in CI; no key, keystore or Firebase file is committed.
2. A TestFlight build and an Internal testing build install, open `/app`, sign in by email, show the right portal, and work offline with the Try again screen.
3. A tapped push opens the right page; a `tokenrocket.ca` link opens the app on both phones.
4. Delete my account works in the app; App lock asks on open and after 5 minutes away.
5. Store listing drafts pass the length limits and contain no other brand's name.

**Inventory rows.**

| Inventory row (section) | Status | Mark | CarmaCars files to open | What to build or change here |
|---|---|---|---|---|
| Store app (Capacitor) (27) | Copy from CarmaCars | N, owner rule adds it | `apps/carmacars/`, `wf/apps.yml`, `docs/apps/`, `l/native/`, mig `0390` | One TokenRocket app for clients, see above |
| Native app links (6) | Copy from CarmaCars | Y | `api/app-links/{apple,android}` | Ships with the app |

## R3: growth (L)

Features: Search terms x places (13) as service x chain pages, SEO data loads (13), Page families (13) as events and conferences, Longer pages from real data (13), Region and scope switches (13), Writing kit (13), SEO batches doc (13), Reviews on SEO pages (13); Reviews: requests, Google sync, Review helper (15); Email campaigns (15), Email volume pacing (9), Comeback emails (9), Social scheduler (15), Short social video (15), Event pages for marketing (15), Promo codes, My discounts (15); Discount games (14), Phone number box (14), Exit intent (14), Greeting by name (14), PWA manifest (14), Referral/partner links (14), Guides on the public site (14); Live chat (10), Meta messaging (10), AI auto-replies (10, 11), LLM adapter (11), AI budget by feature (11), AI chat answers (11), AI lead intent reading (11), AI SEO writing queue (11), AI image editing (11), AI social video (11), Claude connector and OAuth server + MCP, API keys (6, 11); Usage guard (3), Usage-based degrade (1), Site search (8), Web push and Customer push topics (9), Inbound email (9), Google OAuth sign-in, Phone sign-in by SMS code, Sign-in settings (6); One-click visitor actions (12), Live map (12) worldwide; Account merge (4); Long rentals (16) as retainers, Extensions (16) as scope add-ons; Referral partners (24), Partner portal (7), Partner invoices (22); Site Call button (10) once the hub bridge exists.

Files: `f/places` (term pages only, no gazetteer), `f/kit`, `f/events`, `web/scripts/{seo-queue,seo-data,seo-import}.mjs`, `s/seo-job.ts`, `f/reviews`, `s/reviews/google.ts`, `sa/outside-reviews.ts`, `sa/review-helper.ts`, `web/src/components/Reviews.tsx`, `f/marketing-emails`, `f/social`, `f/games`, `api/games`, `f/phone-gate`, `f/chat`, `s/chat.ts`, `f/auto-reply`, `s/auto-reply.ts`, `i/llm/*`, `i/ai/*`, `s/intent-ai.ts`, `i/meta-messaging.ts`, `api/mcp`, `api/oauth/*`, `f/api-access`, `f/search`, `f/push`, `l/push/webpush.ts`, `f/usage`, `f/referral`, `f/referral-agreement`, `f/partner-invoices`, `s/referral/portal.ts`. Migrations: `0069`, `0081`, `0100`, `0101`, `0146_review_requests`, `0161`, `0164_referral_partners`, `0300_push_notifications`, `0324`, `0370_live_chat_ai_autoclose`, `0080`, `0133`, `0547`, `0561_site_search`, `0562_api_access`, `0583_email_volume`, `0955_r35y_account_merge`, `1860_r35g3_seo_loop`, `1870_r35gaps4_review_preask`, `2002_r36s_reviews_everywhere`, `2110_r36x_auto_replies`, `2220_r36b_social_scheduler`, `2402_r40_seo_scope`, `2520`/`2521` campaigns.

Emails: `renter_review_*` (review_*), `renter_google_review_request`, `renter_game_code*` (game_code*), `renter_promo_expiry_*`, `renter_comeback_1w`, `renter_comeback_1m`, `renter_chat_transcript`, `staff_chat_waiting`, `staff_review_received`, `staff_seo_digest`, `marketing_weekly` (newsletter), `partner_invoice`, `renter_accounts_merged`, `staff_usage_alert`.

What changes: page terms are services x chains (no places); AI answers are labelled AI, never give investment advice, and hand off on any token price question; partner commissions per partner type (KOL, launchpad, agency) as settings.

Acceptance: 1. Every new page passes the SEO audit and copy-lint, and appears in the sitemap and IndexNow log. 2. A review request goes out after delivery and the review shows on the service page with markup only when real. 3. A chat question about pricing gets an AI answer from the FAQ, a question about a token's price is handed to staff. 4. A partner link `/r/<code>` credits the partner on the resulting project and its invoice lists the commission. 5. AI usage stops at the daily allowance and the feature shows "paused".

## R4: compliance, crypto, depth (M)

Features: Stripe payments (17) crypto option, Tax rules (16) crypto part, ID/licence upload + read (19) as KYC, Identity review queue (19), Renter details completion (19), Unverified requests (16), Vision: document (11), Data retention purge (4), Risk-style flags (12) as a KYC/AML panel; Investor portal (7) and Investor rows (23), Investor search traction (13), Investor video (15) (all off by default); Staff assistant (11), AI guide rewrite (11), User guides (26), "Stuck?" help (26), Guides links in emails (9), Academy (25) brand path, Role KPIs (25), Commissions (25), Sales work modes (12), Staff gamification (12), Partner CRM sync (12); Company monthly statement, Expenses, Kickbacks, Finance model (22); Languages (13), Address autofill (8), Google Maps caps (3), Marketing photo scenes, Advertising automation, Listing channels, directory sign-ups (15), Rewards (15); Daily checks (20), Wallet + calendar link (16); Audits as records (2), CPU trimming (3), Security audit release (5).

Files: `f/licence`, `s/licence-read.ts`, `i/vision/*`, `api/jobs/purge`, `f/investor`, `f/deck`, `f/assistant`, `s/assistant.ts`, `f/guides`, `s/guides.ts`, `f/help`, `f/kpis`, `f/finance-model`, `f/i18n`, `f/ads`, `f/rewards`, `f/wallet`. Migrations: `0071` (purge), `0162`, `0602_licence_reader`, `2300_r37_unverified_requests`, `0010`, `0083`, `0420`, `1504`, `0058`, `0059`, `2004_r36s_languages_sitemaps`, `1600_r35sec_hardening` (checklist).

Emails: `renter_identity_needed`, `renter_identity_approved`, `renter_identity_rejected`, `staff_identity_review`, `staff_commission_*`, `investor_*` (only if turned on).

What changes: crypto payments per OPEN_QUESTIONS 2 (invoice shows the company wallet and a unique amount; Finance confirms the transaction id; the payment ledger records chain, token, amount and CAD value at receipt); KYC behind a setting and only for services that need it.

Acceptance: 1. A crypto-paid invoice is recorded with chain, token, transaction id and CAD value, and the money summary in the hub counts it under `other`. 2. With KYC on for a service, a proposal cannot be accepted until the KYC is approved; ID images purge on schedule. 3. With the investor portal off, no investor route answers (404) and none is in the sitemap. 4. The security audit checklist is green and filed in `docs/audit/`.

## Full row list by release

Generated from the inventory: every row for this business, its release, the CarmaCars files the row cites, and what changes here.

Rows covered: 788 (787 from the inventory, plus Store app (Capacitor) added by the owner rule). R1 294, R2 184, R2a 2, R3 124, R4 93, Hub 69, Infra 13, Skip 9. Every row carries a **Status** against the existing site (`EXISTING.md`): "Exists: keep", "Exists: upgrade (what)", "Copy from CarmaCars", "New", or for hub, infra and skipped rows "New: hub provides", "New: infra template", "Not ported".

### Rows in R1

| Inventory row (section) | Status | Mark | CarmaCars files to open | What to build or change here |
|---|---|---|---|---|
| One Next.js app for site + every portal (1) | Exists: upgrade (import the existing App Router site as the `(site)` route group, keep its pages and URLs; add the portals) | Y | `web/src/app`, `web/README.md`, `docs/architecture.md` | One app, route groups `(site)`, `admin`, `staff`, `account`; keep the existing brand repo's pages and move them into the groups |
| Website as a Cloudflare Worker (OpenNext) (1) | Copy from CarmaCars | Y | `web/open-next.config.ts`, `web/wrangler.jsonc`, `web/custom-worker.ts`, `l/platform/{runtime,cron-plan}.ts`, `docs/hosting/` | OpenNext Worker `tokenrocket-prod` per `wrangler.jsonc`; the minute tick is the Worker cron trigger |
| Deploy pipeline (Cloudflare Worker) (1) | Copy from CarmaCars | Y | `wf/ci.yml` deploy job, `scripts/deploy/{cloudflare.sh,wrangler-config.mjs,keep-assets.mjs,supabase.sh,sb.sh,email-templates-sql.mjs,auth-templates.mjs,email-binding.sh,vapid.sh,quo.mjs,fee-audit.sh,owner-steps.sh,lib.sh}` | Modelled on CarmaCars `ci.yml` deploy job + `scripts/deploy/cloudflare.sh`; secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` only; drop Edge Function and VAPID push steps until used |
| Owner-steps annotation (1) | Copy from CarmaCars | Y | mig `0321_owner_steps`, `scripts/deploy/owner-steps.sh` | Port `owner-steps.sh` and the `owner_steps` table; lists SETUP.md steps still open |
| Worker smoke and bundle budget (1) | Copy from CarmaCars | Y | `web/scripts/{worker-smoke,node-smoke,worker-size}.mjs`, `ch/10-22-worker-size.md` | Worker smoke in workerd plus the Worker size budget, as CarmaCars `ci.yml` |
| Cloudflare free tier in front (1) | Copy from CarmaCars | Y | `infra/cloudflare/email-forwarder/`, `i/turnstile`, `f/forms/Turnstile.tsx` | Proxied DNS, Turnstile widget; email forwarder Worker in a later release (inbound email row) |
| Integration adapters with fakes (1) | Copy from CarmaCars | Y | `i/README.md` and 17 adapters | Copy the `i/README.md` rule: interface, real, fake by dynamic import |
| Edge page cache + last-good copy (1) | Copy from CarmaCars | Y | `l/edge/{page-cache,global-store,warm,tag-cache-gen}.ts` | Copy as is: Worker edge copy (`custom-worker.ts`) with the OpenNext KV and R2 page cache |
| Public read cache in the database (1) | Copy from CarmaCars | Y | mig `0533_public_read_cache`, `0534_public_read_cache_safeupdate` | Port `0533`/`0534` as one migration; drop on settings change |
| Minute/5-minute cron plan + jobs-due gate (1) | Copy from CarmaCars | Y | `l/platform/cron-plan.ts`, `l/edge/cron-gate.ts`, mig `0076_cpu_and_storage` | `kit/platform` `tick` and `due`; port `cron-plan.ts` job list idea |
| Token-gated job endpoints (1) | Copy from CarmaCars | Y | `api/jobs/*`, `s/job-auth.ts` | One `/api/tick` with shared secret calls jobs in-process; keep `s/job-auth.ts` for any manual job route |
| Edge Functions for outside calls (1) | Copy from CarmaCars | Y (send-outbox) | `supabase/functions/*` | No Edge runtime (spec D2): `send-outbox` becomes `kit/email` outbox in the minute tick |
| Setup and env documentation (1) | Copy from CarmaCars | Y | `docs/setup.md`, `docs/decisions/`, `infra/vps/web/web.env.example` | `docs/setup.md` + `.env.example` from SETUP.md |
| GeoIP and visitor place (1) | Copy from CarmaCars | Y | `l/platform/node-edge.ts` | Visitor location from `request.cf` in the Worker, as CarmaCars |
| CI pipeline (2) | Copy from CarmaCars | Y | `wf/ci.yml`, `.github/ci-run.sh`, `scripts/test-merge.sh`, `docs/ci-minutes.md` | Copy kit `src/ci/ci.yml` and `seo-check.yml`; one combined run per release |
| CI minutes budget (2) | Copy from CarmaCars | Y | `docs/ci-minutes.md` | Copy `docs/ci-minutes.md` rules |
| Migration guard (2) | Copy from CarmaCars | Y | `scripts/check-migrations.mjs`, `docs/engineering-rules.md` | `npx almash-check-migrations` (kit), folder `db/migrations` |
| Generated DB types (2) | Copy from CarmaCars | Y | `web/scripts/gen-types.mjs`, `l/db/types.ts` | `npm run db:types` into `src/lib/db/types.ts` |
| Schema marker (2) | Copy from CarmaCars | Y | `l/schema-marker.ts`, `api/health` | `src/lib/schema-marker.ts` `SCHEMA_MARKER`; `x-almash-schema` header; `/api/health` via `kit/platform` |
| Release notes from change records (2) | Copy from CarmaCars | Y | `scripts/{gen-release-notes,check-release-notes,check-change-guides}.mjs`, `docs/runbooks/release.md`, `docs/releases/` | Copy the three scripts and `docs/runbooks/release.md` |
| Post-deploy live verification (2) | Copy from CarmaCars | Y | `web/scripts/verify-live.mjs`, `wf/verify.yml` | Port `verify-live.mjs` with this site's key pages |
| Engineering rules with checks (2) | Copy from CarmaCars | Y | `docs/engineering-rules.md`, `web/eslint.config.mjs` | Copy `docs/engineering-rules.md` and the eslint rules |
| Text/copy checks (2) | Copy from CarmaCars | Y | `scripts/check-text.sh`, `web/tests/lint/copylint.mjs` | `npx almash-check-text` + port `copylint.mjs` page list |
| SEO copy check (2) | Copy from CarmaCars | Y | `scripts/check-seo-copy.mjs`, `web/tests/lint/seo-audit.mjs` | `npx almash-seo-audit` + port `check-seo-copy.mjs` banned phrases |
| Blueprint + traceability (2) | Copy from CarmaCars | Y | `docs/blueprint/00..15, 99-traceability.md` | `docs/blueprint/` one file per area, kept short |
| Release checks migrations (2) | Copy from CarmaCars | Y | mig `0128_release_4_checks`, `2140_wave1_integration_fixes`, `2160_wave2_integration_fixes`, `2360_r38_release_fixes`, `2426_r40_policies_audit_grants` | Every release ends with a checks migration when the run found fixes |
| Engineering prototypes (2) | Copy from CarmaCars | Y | `prototype/`, `seo/` (DESIGN.md, PHOTOS.md, batches) | Static prototype of home and one item page before build |
| In-database site health + uptime (3) | Copy from CarmaCars | Y | mig `0062_calendar_sync_recovery_uptime`, `0075_site_health_quiet`, `0104_audit3_fixes`; emails `staff_site_alert`, `staff_site_recovered`, `staff_job_failed` | Port job failure tracking and the `staff_job_failed`, `staff_site_alert`, `staff_site_recovered` emails |
| Scheduled jobs framework (3) | Copy from CarmaCars | Y | mig `0001_foundation`, `0015_scheduled_jobs`, `0024_gap_fixes` | `app.job_runs` + tick; pg_cron only for pure SQL jobs |
| Outbox stale guard (3) | Copy from CarmaCars | Y | mig `0601_outbox_stale`, `scripts/deploy/outbox-stale.sh` | Port `0601` rule into the outbox |
| Client error capture (3) | Copy from CarmaCars | Y | `l/client-error/`, `l/chunk-guard.ts`, `api/client-error`, mig `0433_client_errors` | Port `l/client-error/`, `l/chunk-guard.ts`, `api/client-error`, `0433` |
| Load guards (busy DB) (3) | Copy from CarmaCars | Y | mig `0106_gentle_imports`, `0111_anon_timeout_5s`, `0099_wrappers_evaluate_once`, `l/import-pace.ts`, `ch/10-22-stay-up-when-busy.md`, `ch/11-06-r27b-load-guard.md` | Port `0111_anon_timeout_5s` and `0099` wrapper rule; import pacing when imports exist |
| Database holds the rules (4) | Copy from CarmaCars | Y | `docs/architecture.md`, `docs/data-model.md` | Rules as SQL functions; UI mirrors |
| Foundation schema (4) | Copy from CarmaCars | Y | mig `0001_foundation` | Kit `platform.sql.tmpl` first, then port the users/settings/documents parts of `0001_foundation` that kit lacks |
| Program settings (no constants) (4) | Copy from CarmaCars | Y | mig `0001_foundation`, `0014_reference_data`, `/admin/settings/[section]` | `app.setting` table + Admin > Settings sections |
| Reference data seed (4) | Copy from CarmaCars | A | mig `0014_reference_data`, `supabase/seed/` | Seed this business's settings and price list |
| Audit every change (4) | Copy from CarmaCars | Y | mig `0013_audit`, `/admin/audit` | Kit `app.audit_log` + port `0013_audit` triggers and `/admin/audit` |
| Events core (`emit_event`) (4) | Copy from CarmaCars | Y | mig `0017_events_core` | Port `0017_events_core` (`app.emit_event`) |
| The door (single DB access seam) (4) | Copy from CarmaCars | Y | `l/db/repo.ts`, `s/door.ts`, mig `0825_r34p_door`, `1309_r35a_door` | Kit `door.sql.tmpl` + `kit/db` `createDoor` |
| Friendly refusals (4) | Copy from CarmaCars | Y | `l/db/{friendly,refusal}.ts` | `kit/db` friendly + refusal |
| Safe updates (4) | Copy from CarmaCars | Y | mig `0194_self_hosted_usage_safeupdate`, `2254_safeupdate_where` | `pg_safeupdate` if the server allows it (spec extensions list); else a DB test bans unguarded UPDATE/DELETE in functions |
| FK indexes everywhere (4) | Copy from CarmaCars | Y | mig `2252_r36b_fk_indexes`, `2160_wave2_integration_fixes`, `supabase/tests/99_r35sec_security.sql` | Port the FK index test from `99_r35sec_security.sql` |
| DB test suite (4) | Copy from CarmaCars | Y | `scripts/test.sh`, `supabase/tests/`, `supabase/tests/shim` | `db/tests/*.sql` with kit `test-helpers.sql`; minimum `01_rls`, `02_security`, `03_internal_api` |
| Local stack (4) | Copy from CarmaCars | Y | `web/scripts/local-db.sh`, `l/db/local.ts`, `l/auth/local.ts`, `api/rpc/[fn]`, `i/storage/local.ts` | Throwaway Postgres via `scripts/test-db.sh` pattern (hub); fake hub for SSO |
| Seed and fixtures (4) | Copy from CarmaCars | Y | `web/scripts/seed.mjs`, `web/tests/fixtures/` | `example.test` people only |
| Test accounts fenced (4) | Copy from CarmaCars | Y | mig `0343_test_accounts_never_credited`, `0440_test_accounts_fenced`, `1831_r35g_test_bookings` | Port `0440_test_accounts_fenced` |
| Person roles (4) | Copy from CarmaCars | A (client) | mig `0470_person_roles` | Port `0470_person_roles` with this business's kinds |
| Newest-first ordering (4) | Copy from CarmaCars | Y | mig `2580_r41_newest_first`, `l/sort.ts`, `f/list-filters` | `kit/sort` |
| Live version number (4) | Copy from CarmaCars | Y | mig `2522_r41_live_updates`, `f/live`, `l/poll/poll.ts` | `kit/live` + `app.live_topic` |
| RLS on every table (5) | Copy from CarmaCars | Y | mig `0012_security`, `1600_r35sec_hardening`, `supabase/tests/04_rls.sql`, `99_r35sec_security.sql`, `docs/permissions.md` | Kit rule + port `04_rls.sql` and `99_r35sec_security.sql` |
| Function grants fixed in a test (5) | Copy from CarmaCars | Y | `99_r35sec_security.sql`, mig `2426_r40_policies_audit_grants` | SECURITY DEFINER, fixed search_path, execute granted to `service_role` only; callable list pinned by test |
| Suspension kills access at once (5) | Copy from CarmaCars | Y | `docs/permissions.md` | `app.staff.active` + hub `/staff/revoke` |
| Admin access by allow-listed address (5) | Copy from CarmaCars | Y | mig `0054_admin_access_samples_applications`, `0882_r35t_admin_only` | Admin only from hub role `admin`; break-glass `app.local_admin` |
| Cross-site write guard (5) | Copy from CarmaCars | Y | `l/security/request-guard.ts` | `kit/security` `requestGuard` |
| Nonce CSP + security headers (5) | Copy from CarmaCars | Y | `l/security/csp.ts`, `web/custom-worker.ts` | `kit/security` `securityHeaders` |
| Webhook signature checks (5) | Copy from CarmaCars | Y | `s/stripe-events.ts`, `i/payments/signature.ts`, `l/ses-sns.ts`, `api/webhooks/*` | SES SNS in R1, Stripe in R2 |
| Upload hardening (5) | Copy from CarmaCars | Y | `l/file-sniff.ts`, `f/uploads` | `kit/security` upload + file-sniff |
| Rate limits (5) | Copy from CarmaCars | Y | mig `0012_security`, `2670_r42_request_failures` | `kit/security` `rateCheck` over `app.rate_check` on every visitor write |
| Bot shield + scraper guard + crawl scope (5) | Copy from CarmaCars | Y | `l/edge/{bot-shield,scraper-guard,crawl-scope}.ts`, mig `0324_crawler_guard_greeting`, `ch/10-30-bot-traffic.md`, `ch/11-03-crawl-scope.md` | `kit/security` `botShield` + `crawlScope` |
| Turnstile on forms (5) | Copy from CarmaCars | Y | `f/forms/Turnstile.tsx`, `i/turnstile` | `kit/security/turnstile.ts` + port `f/forms/Turnstile.tsx` |
| Secrets server-side + vault (5) | Copy from CarmaCars | Y | `l/env.ts`, `l/public-env.ts`, `s/crypto.ts` | `server-only`; port `l/env.ts`, `l/public-env.ts` |
| No personal data in logs/URLs (5) | Copy from CarmaCars | Y | `docs/engineering-rules.md` | `maskPersonal`; console lint |
| Cookie notice and consent record (5) | Copy from CarmaCars | Y | `web/src/components/CookieBanner.tsx`, test `52_cookie_notice_site_health.sql` | Port `web/src/components/CookieBanner.tsx` + consent record |
| Consents ("saved as you type") (5) | Copy from CarmaCars | Y | mig `0004_renters`, `0094_release_3` | Port consent records from `0004_renters`/`0094_release_3`; per business only |
| Legal texts managed in DB (5) | Copy from CarmaCars | A | mig `0051_legal_texts_fixes`, `0053_legal_review`, `2560_r41_privacy_marketing`, `f/legal`, `docs/source/website_terms_policies.md`, `/terms`, `/privacy` | Port `f/legal`, `/terms`, `/privacy`; this business's wording from `docs/source/website_terms_policies.md` as a starting draft for the lawyer |
| CASL implied consent + one-click unsubscribe (5) | Copy from CarmaCars | Y | mig `2520_r41_marketing_everyone`, `2560_r41_privacy_marketing`, `api/unsubscribe`, `/unsubscribe`, `sa/unsubscribe.ts` | Port `2520`, `2560`, `api/unsubscribe`, `/unsubscribe`, `sa/unsubscribe.ts`; consent for this business only |
| Visit summaries retention (5) | Copy from CarmaCars | Y | mig `0118_visitor_history`, `0121_retention_auto_services` | 13 months, port `0118`/`0121` rule |
| Magic links (6) | Copy from CarmaCars | Y | email `account_sign_in_link`, `app/continue`, mig `0090_contact_capture` | "Continue your request" link (`app/continue`, `0090`) so a visitor finishes a request without an account |
| Role matrix (7) | Copy from CarmaCars | A (Sales, Delivery, Finance, Client) | `docs/permissions.md`, mig `0012_security`, `0197_staff_portal`, `0970_r35z_roles_alerts` | Hub roles mapped to this business's roles in `/meta` |
| Admin portal (7) | Copy from CarmaCars | A | `web/src/app/admin/*` (~140 pages), `f/admin`, mig `0030_admin_portal`, `0157_admin_portal_design`, `0500_consolidation`, `ch/11-05-fewer-pages.md` | Today, Leads, Requests, Settings first; other areas arrive with their release |
| One staff portal, role-based pages (7) | Copy from CarmaCars | Y | `web/src/app/staff/*` (~110 pages), `f/staff`, `f/shared-pages`, mig `0197_staff_portal`, `0500_consolidation`, `0620_staff_listing_link` | `/staff` with menu by function; every Admin upgrade mirrored to each relevant staff role |
| Portal switcher (7) | Copy from CarmaCars | Y | `app/staff/switch`, `/choose-portal`, `f/access` | Staff switch functions; customers with two roles choose a portal |
| No-access and read-only pages (7) | Copy from CarmaCars | Y | `/admin/no-access`, `/staff/no-access`, `/investor/no-access`, `/owner/not-an-owner`, `/read-only` | Port the refusal pages |
| Portal design revamps (7) | Copy from CarmaCars | Y | `ch/11-06-portals-revamp.md`, `ch/11-07-simple-portals.md`, mig `0600_r31_simple_guides` | Card language and simple filter bar from the start |
| Shared UI kit + tokens (8) | Copy from CarmaCars | Y | `web/src/styles/{ui-kit,tokens}.css`, `web/src/components/ui/`, `docs/style-guide.md`, `/admin/style-guide` | `@almash/kit/ui` tokens.css + ui-kit.css; brand only by CSS variables |
| Portal UI parts (8) | Copy from CarmaCars | Y | `web/src/components/portal-ui/` | Port `web/src/components/portal-ui/` parts not in the kit |
| App shell and nav (8) | Copy from CarmaCars | Y | `f/app-shell`, `f/portal-nav`, `s/app-shell.ts` | `kit/ui` shell + port `f/portal-nav` |
| Form guard (8) | Copy from CarmaCars (form has no guard today) | Y | `web/src/components/FormGuard.tsx`, `l/forms/`, `ch/11-12-r40-forms.md` | `kit/forms` + port `web/src/components/FormGuard.tsx` |
| Date/range pickers, quick ranges, clock (8) | Copy from CarmaCars | Y | `web/src/components/{DateInput,DateRangePicker,QuickRange}.tsx`, `l/{date-input,dates,clock}.ts`, mig `0189_interview_slots_dst`, `0282_text_quiet_end_clock` | Port `DateInput`, `DateRangePicker`, `QuickRange`; `kit/time` |
| Info tips (8) | Copy from CarmaCars | Y | `web/src/components/InfoTip.tsx`, `f/info`, `ch/11-01-info-tips.md` | Port `InfoTip.tsx`, `f/info` |
| Motion and toasts (8) | Copy from CarmaCars | Y | `l/motion.ts`, `f/motion`, `l/toast.ts`, `web/src/components/Skeleton.tsx`, `l/wait-words.ts`, mig `1055_r35s2_alert_pulse` | `kit/ui` toast + wait words; port `l/motion.ts`, `Skeleton.tsx` |
| Accessibility (8) | Copy from CarmaCars | Y | `docs/style-guide.md`, `web/tests/e2e` | axe at 375 and 1440 in e2e |
| Phone-first rule + overflow tool (8) | Copy from CarmaCars | Y | `web/tests/tools/overflow.mjs` | Port `web/tests/tools/overflow.mjs` |
| Admin keeps scroll (8) | Copy from CarmaCars | Y | `ch/10-31-admin-keeps-scroll.md`, `l/nav/same-page.ts` | Port `l/nav/same-page.ts` |
| Brand kit (8) | Exists: upgrade (rocket mark, logo PNG, Space Grotesk + Space Mono, dark star field, red glow; move into kit tokens) | Y | `f/brand`, `app/brand/email/[surface]`, `web/scripts/{gen-app-icons,og-image,og-pages}.mjs` | Port `f/brand`, `og-image.mjs`, `gen-app-icons.mjs` with this brand's logo |
| Outbox pattern (9) | Exists: upgrade (direct Resend send in `app/api/contact` becomes the outbox) | Y | `supabase/functions/send-outbox`, mig `0018_notifications`, `0023_notification_wiring`, `0670_instant_notifications`, `0827_r34p_notify_speed`, `l/edge/notify-kick.ts` | `kit/email` outbox; instant kick for urgent rows |
| Notification catalogue (9) | Copy from CarmaCars | A | `emails/catalogue.json`, mig `0018_notifications`, `0026_reply_to_alignment` | New `emails/catalogue.json` for this business, rows ported from CarmaCars keys listed per release |
| Hand-built email templates (9) | Copy from CarmaCars | A | `emails/{build,check,shots}.mjs`, `emails/src/*`, `web/tests/lint/emails-db.mjs` | Port `emails/build.mjs`, `check.mjs`, `shots.mjs`, `emails/src/*` components and layout |
| Email providers + sender chain (9) | Copy from CarmaCars | Y | `l/{email-ses,email-mail,email-combine}.ts`, `s/email-send.ts`, `i/email`, `docs/email-providers.md`, mig `0222_cloudflare_email`, `0531_email_provider_budgets`, `1750_r35_email_cloudflare_first`, `2570_r41_ses`, `2600_r41_email_route` | `kit/email` SES first, Resend fallback for transactional Order since `2600`: Amazon SES first, then Resend's free plan; Cloudflare sending is off by default; marketing uses Resend only. |
| Daily email cap + capacity (9) | Copy from CarmaCars | Y | mig `0043_email_cap`, `0530_hotfix_load_email_alerts`, `0900_r35v_fewer_repeats`, `1501_r35c_email_capacity` | Per-business cap setting (`0043`, `1501`) |
| Bounces and complaints (9) | Copy from CarmaCars | Y | `api/ses/events`, `l/ses-sns.ts`, mig `2630_r42_ses_events` | `/api/webhooks/ses` with `kit/email` `verifySns` |
| Email status tracking (9) | Copy from CarmaCars | Y | `api/email-status`, `api/email/send` | Status per outbox row on the record |
| Email aliases and reply-to desks (9) | Copy from CarmaCars | A | `docs/email-aliases.md`, mig `0026_reply_to_alignment` | Per-brand desks (hello@, bookings@, billing@, privacy@) on this domain |
| Dedupe: one message per moment (9) | Copy from CarmaCars | Y | mig `0270_no_double_texts`, `0535_r27b_texts_emails`, `0900_r35v_fewer_repeats` | Port `0270`, `0900` rules |
| Quiet hours (customer texts) (9) | Copy from CarmaCars | Y | mig `0282_text_quiet_end_clock`, `1871_r35gaps4_renter_text_quiet` | Hub gateway enforces 21:00 to 09:00; port `0282`/`1871` urgent exceptions as a tag |
| Plain staff emails (9) | Copy from CarmaCars | Y | `ch/11-06-plain-staff-emails.md`, mig `0584_owner_debit_amounts` | Staff copies in plain text |
| In-app alerts bell (9) | Copy from CarmaCars | Y | `f/alerts`, `s/alerts.ts`, `api/alerts/{latest,snooze}`, mig `0460_lead_alerts`, `0462_staff_alert_rules`, `0464_r27_alert_wiring`, `0465_staff_alerts_wired`, `docs/alerts/matrix.md`, `/admin/alerts`, `/staff/alerts` | Kit `alerts.sql.tmpl` + port `f/alerts` UI, `0460`, `0462` |
| Caller matching (10) | Copy from CarmaCars | A (shared line) | mig `0085_quo_phone` (`app.phone_match`), `0190_quo_contacts_visitor_names` | `customers/lookup?phone=` answers from this database (E.164); hub `lookupAll` does the cross-business match (inventory 10b) |
| Notes box (renter notes) (10) | Copy from CarmaCars | A (shared line) | `f/caller/RenterNotes.tsx`, mig `0800_r34n_caller_popup`, `2320_r37_cs_lead_hold`, `0850_r35r_activity_log` | Kit `telephony.sql.tmpl` `app.phone_note` with `brand_id`; notes show on this business's customer page |
| Call helper (scripts) (10) | Copy from CarmaCars | A (shared line) | `f/caller/CallHelper.tsx`, `/admin/settings/call-helper`, mig `2720_r43_call_helper`, `2721_r43_call_helper_guides` | Port `0800`/`2720` data shape as this business's script tab: greetings without the business name, situations, FAQ from settings tokens |
| Missed-call handling (10) | Copy from CarmaCars | A (shared line) | mig `0085_quo_phone`, `0950_r35y_sales_leads`, `2321_r37_calls_first`, `1061_r35k_clock_partners_unanswered`, `f/unanswered` | Missed call with no match becomes a lead tagged by the tap; port `0950` source `missed_call` |
| Call and Text buttons via Quo (10) | Copy from CarmaCars | A | `f/phone/{QuoButtons.tsx,quo-links.ts}`, mig `0500_consolidation` | Port `f/phone/{QuoButtons.tsx,quo-links.ts}` with `from=` the shared number |
| Number masking for Sales (10) | Copy from CarmaCars | Y | mig `0970_r35z_roles_alerts` | Port `0970` masking on every Sales read |
| Lead hold on a call (10) | Copy from CarmaCars | Y | mig `2320_r37_cs_lead_hold` | Port `2320_r37_cs_lead_hold` |
| Calls first rule (10) | Copy from CarmaCars | Y | mig `2321_r37_calls_first` | Port `2321` Unanswered ordering |
| Quiet hours on phone (10) | Copy from CarmaCars | Y | mig `1871`, `1872`, `0466`, `0282` | Gateway enforces; missed-call tasks due when quiet hours end |
| First-party beacon (12) | Exists: upgrade (replace Vercel Analytics and Speed Insights with the beacon) | Y | `l/track/{emit,shared}.ts`, `api/t`, mig `0060`, `0086`, `0103_live_visitors_heartbeat` | `kit/track` emit + `/api/track`; port `l/track/{emit,shared}.ts` events list |
| Live visitors (12) | Copy from CarmaCars | Y | `f/visitors`, `/admin/visitors`, `/staff/visitors`, `/admin/live`, mig `0060`, `0103`, `0190` | Port `f/visitors`, `/admin/visitors`, `/staff/visitors` |
| Visitor signals (29 rules) (12) | Copy from CarmaCars | A | mig `0086_live_visitor_signals`, `/admin/live/signals` | Kit `signals.sql.tmpl` + port `0086` rule table with this business's rules |
| Booking likelihood score (12) | Copy from CarmaCars | A | mig `0086`, `0460` | Port `0086` score with this business's weights |
| Signal alerts on their own (12) | Copy from CarmaCars | Y | mig `0814_r34o_signal_alerts` | Port `0814` |
| Visitor history (12) | Copy from CarmaCars | Y | `/admin/live/history`, mig `0118`, `0121` | Port `/admin/live/history`, `0118` |
| Lead capture from every form (12) | Exists: upgrade (contact form emails one mailbox through Resend and stores nothing; capture into the TokenRocket DB first, same fields) | Y | `f/capture`, `s/capture.ts`, `api/capture`, mig `0090`, `0344` | Port `f/capture`, `s/capture.ts`, `api/capture`, `0090`, `0344`; kit `cleanLead` |
| One Sales lead list (12) | Copy from CarmaCars | Y | `f/sales-leads`, `/admin/sales-leads`, `/staff/sales-leads`, mig `0950` | Port `f/sales-leads`, `/admin/sales-leads`, `/staff/sales-leads`, `0950` |
| Claims with timers (12) | Copy from CarmaCars | Y | mig `0950`, `0177` | Port `0950`, `0177` |
| Open pool (no auto-assign) (12) | Copy from CarmaCars | Y | mig `1152`, `2428` | Port `1152`, `2428` |
| Unassigned lead alerts (12) | Copy from CarmaCars | Y | mig `1153` | Port `1153_r35g_unassigned_lead_alerts` |
| Outcomes + attribution (12) | Copy from CarmaCars | Y | mig `0950`, `0057` | Port `0950` outcomes; won when an order follows within 60 days |
| Lead intent score (12) | Copy from CarmaCars | A | mig `1506`, `1703`, `f/intent` | Rules only in R1 (`1506`), AI reading in R3 |
| Lead alerts (12) | Copy from CarmaCars | Y | mig `0460`, `0461` | Port `0460`, `0461` |
| Sales tracking + first reply target (12) | Copy from CarmaCars | Y | mig `0057`, `0177`, `0184`, `api/staff/request-claim` | 5-minute first reply target, port `0057`, `0177` |
| SEO foundation (13) | Exists: upgrade (root metadata, Organization + WebSite + ItemList JSON-LD exist; fix the missing OG image, add robots, sitemap, Service/Breadcrumb JSON-LD) | Y | `f/seo`, `web/src/components/{JsonLd,Faq,AnswerBlock,Crumbs}.tsx`, mig `0061_seo`, `docs/blueprint/14-seo.md` | `kit/seo` (`pageMeta`, JSON-LD, robots, sitemap, og, llms); port `Faq`, `AnswerBlock`, `Crumbs` components |
| Per-item search copy (13) | Copy from CarmaCars | A (services) | mig `0061`, `0073`, `0074`, `0082` | One title and description per service and package from data |
| Sitemaps at scale (13) | Copy from CarmaCars | Y | `app/sitemap*.xml`, `app/sitemap-*/*`, `app/sitemap-files/*`, mig `0107`, `0109`, `0110`, `0119`, `0124` | `kit/seo` sitemap; port precomputed files when page count passes 5,000 |
| IndexNow + crawl speed (13) | Copy from CarmaCars | Y | mig `0124`, `0220`, `1101` | Port `0124`, `0220`, `1101` |
| Search Console API (13) | Copy from CarmaCars | Y | `s/gsc/google.ts`, `api/google/search-console/*`, `api/jobs/gsc`, `web/scripts/gsc*.mjs`, `wf/gsc.yml`, `f/seo/{gsc-sync,actions-model,ActionsView}.ts*`, mig `1860`, `1103`, `2640`, email `staff_seo_digest` | Kit `gsc.sql.tmpl` + `seo/gsc-sync.ts` in the tick; port `ActionsView` for Admin |
| Index coverage tracking (13) | Copy from CarmaCars | Y | mig `0564`, `1103` | Port `0564`, `1103` |
| SEO admin page (13) | Copy from CarmaCars | Y | `/admin/marketing/seo`, `/staff/marketing/seo`, `sa/seo.ts` | Port `/admin/marketing/seo`, `/staff/marketing/seo`, `sa/seo.ts` |
| OG images (13) | Copy from CarmaCars | Y | `web/scripts/{og-image,og-pages}.mjs` | `kit/seo` `ogHandler` |
| llms.txt for AI search (13) | Copy from CarmaCars | Y | `app/llms.txt`, `app/llms-full.txt`, `ch/10-23-ai-search.md` | `kit/seo` `llmsTxt`, `llmsFull` |
| Redirects (13) | Copy from CarmaCars | Y | `/rent/[hub]`, `l/redirects.test.ts` | Map the old site's URLs to the new ones with 301s; port `l/redirects.test.ts` |
| SEO audits (13) | Copy from CarmaCars | Y | `web/tests/lint/{seo-audit,linkcheck}.mjs`, `scripts/check-seo-copy.mjs` | `almash-seo-audit` + port `linkcheck.mjs` |
| Public pages set (14) | Copy from CarmaCars | A | `web/src/app/{about,how-it-works,faq,contact,requirements,cancellation-policy,...}`, `f/home`, mig `0027_web_app`, `0563_hero_fleet` | Home, about, how it works, FAQ, contact, terms, privacy, careers link to the hub careers site |
| Site facts (14) | Copy from CarmaCars | Y | mig `0027` (`public.site_facts`) | Port `public.site_facts` from `0027` |
| Catalogue listing + filters (14) | Exists: upgrade (six service cards on the home page become the services list) | A (packages) | `/cars`, `f/fleet`, mig `0102`, `0126`, `0352`, `0520`, `0035`, `0065` | Services and packages list |
| Item page (14) | Exists: upgrade (services are cards only; add one page per service, keep the home cards) | A | `/cars/[slug]`, `f/car`, `f/vehicle-page`, `f/listing-page` | Service page: what is included, timeline, case studies, FAQ, enquiry form |
| My request page (14) | Copy from CarmaCars | A | `/my-request`, `/book/sent/[number]` | Port `/my-request`, `/book/sent/[number]` |
| "How did you hear about us?" (15) | Copy from CarmaCars | Y | mig `0410`, `/admin/marketing/report` | Source captured on every request (`0410`) |
| Request to book (16) | Exists: upgrade (the "Start a Project" enquiry form (name, email, project, stage, budget, timeline, message) becomes the enquiry request) | A (proposal request) | `/book`, `/book/[slug]`, `f/booking`, `s/request.ts`, mig `0016`, `0019`, `0130` | Proposal request form: goals, chain, budget band, launch date; saved as lead + enquiry |
| Legal texts for lawyer (18) | Copy from CarmaCars | Y | mig `0051`, `0053` | Port `0051`, `0053` collection page |
| Sample items + sample photos (21) | Copy from CarmaCars | A | `/admin/vehicles/samples`, `web/scripts/gen-sample-*.mjs`, `app/sample-photos/studio/*`, mig `0035`, `0065` | Port sample generators so pages are never empty |
| To do (tasks) (26) | Copy from CarmaCars | Y | `/admin/tasks`, `/staff/tasks/[id]`, mig `0020`, `0235`, `0320`, `0325` | Kit `alerts.sql.tmpl` `app.todo` + port `0020`, `0235` (close themselves), `0320`, `0325` |
| Unanswered (26) | Copy from CarmaCars | Y | `f/unanswered`, `/admin/unanswered`, mig `1061`, `2321` | Port `f/unanswered`, `1061`, `2321` |
| Activity log (26) | Copy from CarmaCars | Y | `f/activity`, `api/staff/activity`, mig `0850` | Kit `app.activity` + port `f/activity`, `0850` |
| Admin logs (26) | Copy from CarmaCars | Y | `/admin/logs` | Port `/admin/logs` |
| Bug reports (26) | Copy from CarmaCars | Y | `f/bug-report`, `api/bug-report`, `/admin/bug-reports`, `/staff/bug-reports`, mig `2340` | Port `f/bug-report`, `api/bug-report`, `2340` |
| Admin overview (26) | Copy from CarmaCars | A | `/admin/overview` | Port `/admin/overview` with this business's figures |
| New-request pulse (26) | Copy from CarmaCars | Y | mig `1055` | Port `1055` |
| E2E (Playwright) (28) | Copy from CarmaCars | Y | `web/tests/e2e/`, `web/playwright.config.ts` | Playwright at 375 and 1440 with axe; staff SSO against the kit fake hub |
| Crawl as every role (28) | Copy from CarmaCars | Y | `web/tests/lint/{crawl,crawl-roles}.mjs` | Port `crawl-roles.mjs` (kit `lint/crawl.mjs`) |
| Unit tests (Vitest) (28) | Copy from CarmaCars | Y | `**/*.test.ts` | `node --test` or Vitest next to code |
| Lighthouse (28) | Copy from CarmaCars | Y | `web/tests/lint/lighthouse.mjs` | Port `lighthouse.mjs` |
| Link check, SEO audit, copy lint, email DB check (28) | Copy from CarmaCars | Y | `web/tests/lint/*` | Kit lint + port `emails-db.mjs` |
| Screenshot + overflow tools (28) | Copy from CarmaCars | Y | `web/tests/tools/{shots,overflow}.mjs` | Port `web/tests/tools/{shots,overflow}.mjs` |
| Flaky = failure, no focused tests (28) | Copy from CarmaCars | Y | `docs/engineering-rules.md` | Policy |
| Test data rules (28) | Copy from CarmaCars | Y | `web/tests/fixtures/` | `example.test` only |
| In-DB site check + job failure email (29) | Copy from CarmaCars | Y (hub watchdog, business signatures) | mig `0062`, `0075`, `0104` | With in-database site health |
| Tasks close themselves (29) | Copy from CarmaCars | Y (hub watchdog, business signatures) | mig `0235` | With To do |
| Outbox stale + backlog release (29) | Copy from CarmaCars | Y (hub watchdog, business signatures) | mig `0601`, `0530`, `0583` | With the outbox |
| Client errors (29) | Copy from CarmaCars | Y (hub watchdog, business signatures) | mig `0433`, `l/chunk-guard.ts` | With client error capture |
| Email provider fallback (29) | Copy from CarmaCars | Y (hub watchdog, business signatures) | mig `2570`, `2600` | `kit/email` chain |
| SES suppression (29) | Copy from CarmaCars | Y (hub watchdog, business signatures) | mig `2630` | `kit/email` suppression |
| Deploy self-check (29) | Copy from CarmaCars | Y (hub watchdog, business signatures) | `web/scripts/verify-live.mjs`, `wf/worker-rollback.yml` | `verify-live.mjs` + rollback |
| Build without database timeouts, schema marker (1) | Copy from CarmaCars | Y | mig `0063`, `web/src/lib/db/postgrest.ts` | Take as is; rename CarmaCars nouns. |
| Listing row cache and post-deploy warming (1) | Copy from CarmaCars | Y | mig `0102` | Take as is; rename CarmaCars nouns. |
| Stale-on-error serving and fail-fast reads (1) | Copy from CarmaCars | Y | mig `0106`, `web/src/lib/import-pace.ts`, `web/src/lib/db/postgrest.ts` | Take as is; rename CarmaCars nouns. |
| Site self-check report (2) | Copy from CarmaCars | Y | mig `2400_r39_showroom_photos`, `web/scripts/verify-live.mjs`, `web/scripts/selfqa-checks.mjs` | Take as is; rename CarmaCars nouns. |
| CI on a public repository (2) | Copy from CarmaCars | Y | `.github/workflows/ci.yml`, `docs/ci-minutes.md`, `web/scripts/verify-live.mjs` | Take as is; rename CarmaCars nouns. |
| Guide-per-change CI rule (2) | Copy from CarmaCars | Y | `scripts/check-change-guides.mjs` | Take as is; rename CarmaCars nouns. |
| Friendly database errors (2) | Copy from CarmaCars | A | `web/src/server/door.ts`, `friendly.ts`, `friendly.test.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Deploy resolves owner steps and secrets (2) | Copy from CarmaCars | Y | mig `0321`, `0322`, `scripts/deploy/{supabase.sh,vapid.sh,email-binding.sh,owner-steps.sh}`, `l/deploy-scripts.test.ts`, suite `99_owner_todo_usage_noise.sql` | Take as is; rename CarmaCars nouns. |
| Uptime check settings (3) | Copy from CarmaCars | Y | mig `0062_calendar_sync_recovery_uptime` and `0063` (settings `uptime_enabled`, `uptime_interval_minutes`, `uptime_fail_threshold`, `uptime_page_alert_minutes`, `uptime_email_alert_minutes`, `uptime_stripe_alert_minutes`, `uptime_max_alert_emails`, `uptime_alert_cooldown_minutes`, `uptime_quiet_from_hour`, `uptime_quiet_until_hour`, `uptime_quiet_outage_minutes`, `uptime_backup_max_hours`, `uptime_keep_days`) | Take as is; rename CarmaCars nouns. |
| Housekeeping jobs (0024) (3) | Copy from CarmaCars | Y | mig `0024_gap_fixes` (`app.job_slot`, `app.job_rate_limit_purge`, `app.job_form_drafts_purge`, `app.job_lapse_extensions`, `app.job_listing_sweep`, `app.job_publish_listings`, `app.schedule_listing_publish`), cron `carmacars-*` (20 jobs where pg_cron exists) | Take as is; rename CarmaCars nouns. |
| Site check mechanics and alert rules (3) | Copy from CarmaCars | Y | mig `0062`, `api/health` | Take as is; rename CarmaCars nouns. |
| Site-check hardening, Workers AI guard, import caps (3) | Copy from CarmaCars | Y | mig `0104`, `0097` | Take as is; rename CarmaCars nouns. |
| Emails card and Cloudflare binding check (3) | Copy from CarmaCars | Y | `app.cf_email_setup`, `scripts/deploy/email-binding.sh`, `f/usage`, mig `0322` | Take as is; rename CarmaCars nouns. |
| Guide upkeep trigger (3) | Copy from CarmaCars | Y | `.github/workflows/guides.yml`, `f/guides/upkeep.ts` (`rewriteTargets`), `web/scripts/guide-upkeep.mjs` | Take as is; rename CarmaCars nouns. |
| Test bookings marked and deleted with the car (4) | Copy from CarmaCars | A (projects) | mig `1831_r35g_test_bookings`, `0046_supply_manual_rentals`, table `deleted_booking_requests` | Adapt: projects; rename CarmaCars nouns. |
| Data health checks (17) (4) | Copy from CarmaCars | A (own checks) | mig `0441_data_health` (`app.data_health`, `data_health_fix`), `ch/11-07-data-health.md`, Admin Today card | Adapt: own checks; rename CarmaCars nouns. |
| Encrypted pay identity (SIN, void cheque) (5) | Copy from CarmaCars | Y | mig `0931_r35x_field_shifts_pay` (`staff_pay_identity`), `0730`, `0022` (same pattern as payout accounts), `l/security/` | Take as is; rename CarmaCars nouns. |
| Public sign-in code limits (5) | Copy from CarmaCars | Y | mig `0091_phone_sign_in` (`signin_phone_*`, `signin_confirm_*`), `0154` (`esign_code_minutes`), `s/auth-sms.ts` | Take as is; rename CarmaCars nouns. |
| Never-send-twice guard on staff and customer messages (5) | Copy from CarmaCars | Y | mig `0900_r35v_fewer_repeats` (`notify_repeat_window_minutes` 30, `notify_merge_window_minutes` 2, `notify_reminder_confirm_gap_hours` 12), `l/email-combine.ts`, `ch/11-08-r35-fewer-repeat-messages.md` | Take as is; rename CarmaCars nouns. |
| Company address on documents (5) | Copy from CarmaCars | Y | mig `0079` | Take as is; rename CarmaCars nouns. |
| Microphone allowed for the site's own pages (5) | Copy from CarmaCars | Y | `l/security/csp.ts`, `web/scripts/serve.mjs`, security blueprint | Take as is; rename CarmaCars nouns. |
| Scraper guard on long-tail pages (5) | Copy from CarmaCars | Y | `web/custom-worker.ts`, `l/edge/{scraper-guard,bot-shield,crawlers}.ts`, `wf/cf-logs.yml`, `ch/2026-11-06-r27b-load-guard.md`, `ch/2026-11-06-r27b-load-texts-emails.md` | Take as is; rename CarmaCars nouns. |
| Database capacity for staff: public slots and cached-only mode (5) | Copy from CarmaCars | Y | mig `0535`, `web/custom-worker.ts`, `l/edge/scraper-guard.ts`, `wf/vps-health.yml` | Take as is; rename CarmaCars nouns. |
| Image optimizer path closed (5) | Exists: keep (`images.unoptimized` already on); keep it closed | Y | mig `1600`, `l/file-sniff.ts`, `99_r35sec_security.sql` | Take as is; rename CarmaCars nouns. |
| Admin portal menu and To do (7) | Copy from CarmaCars | A | mig `0053`/`0054`, `ch/2026-10-16-legal-review-admin-redesign.md` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Portal cleanup: shared frame (7) | Copy from CarmaCars | A | `web/src/features/portal/Chrome.tsx` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Portal design system rules (7) | Copy from CarmaCars | A | `web/src/components/portal-ui/`, `portal-ui.css`, `pt--lux`, `pt--renter`, mig `0150`, `0152` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Assistant portal To do (Next up and lanes) (7) | Copy from CarmaCars | A | mig `0158_va_portal_design` (guides only), `f/va/{QueueHome,FleetDay,lanes,carboard}.ts(x)`, `components/portal-ui/WaitTimer.tsx`, `styles/va.css` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Which staff agreement a person signs (7) | Copy from CarmaCars | A | mig `0197`, `f/person-agreements/model.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Booking page "Next step" and More actions menu (7) | Copy from CarmaCars | Y | `f/admin/{next-step.ts,NextStep.tsx}`, `next-step.test.ts`, e2e `offers-and-rentals.spec.ts` | Take as is; rename CarmaCars nouns. |
| Page groups, sections and the revamped look (7) | Copy from CarmaCars | A | `f/admin/{hubs,revamp,settings-index/groups,ui}.ts(x)`, `f/staff/nav.ts`, mig `0450_row_car_photos`, `0451_fewer_pages_guides`, e2e `fewer-pages.spec.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Bookings area structure (Now / All bookings) (7) | Copy from CarmaCars | A | `ch/2026-11-06-bookings-now` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Customer portal menus: at most five links, merged tabs (7) | Copy from CarmaCars | Y | `f/portal-nav/tabs.ts` (`movedTo`), `f/portal/menu.ts`, `f/owner/menu.ts`, `f/investor/menu.ts`, `tests/e2e/portals-revamp.spec.ts`, `ch/2026-11-06-portals-revamp.md` | Take as is; rename CarmaCars nouns. |
| Portal homes: next thing first (7) | Copy from CarmaCars | Y | `f/portal/now.ts` (`NowPanel`), `f/portal-nav/tabs.test.ts`, `ch/2026-11-06-portals-revamp.md` | Take as is; rename CarmaCars nouns. |
| View as matches the person's own portal (7) | Copy from CarmaCars | Y | mig `0325`, `tests/e2e/signin.spec.ts` | Take as is; rename CarmaCars nouns. |
| Staff parity and Visitors tabs (7) | Copy from CarmaCars | Y | mig `0500`, `0501`, `99_consolidation.sql`, `f/admin/hubs.test.ts`, `f/staff/nav.test.ts` | Take as is; rename CarmaCars nouns. |
| Choose a portal and no renter portal for Admins (7) | Copy from CarmaCars | Y | `f/access/PortalChooser.tsx`, `cc_last_portal` | Take as is; rename CarmaCars nouns. |
| One shared page per object, one filter rule (7) | Copy from CarmaCars | Y | `f/booking-page`, `f/vehicle-page`, `f/listing-page`, `f/requests-page`, `f/list-filters`, mig `0600`, `0620`, `tests/e2e/shared-pages.spec.ts` | Take as is; rename CarmaCars nouns. |
| Small pop-ups on a schedule: 'What's new' (8) | Copy from CarmaCars | Y | mig `2730_r43_whats_new`, `f/whats-new`, `s/whats-new.ts`, `l/whats-new.ts`, `sa/whats-new.ts`, `docs/releases/` | Take as is; rename CarmaCars nouns. |
| Sort control on every list (8) | Copy from CarmaCars | Y | mig `2580_r41_newest_first`, `l/sort.ts`, `f/list-filters` | Take as is; rename CarmaCars nouns. |
| Motion layer (8) | Copy from CarmaCars | Y | mig `0070`, `web/tests/e2e/motion.spec.ts` | Take as is; rename CarmaCars nouns. |
| Photos shrunk in the browser before upload (8) | Copy from CarmaCars | Y | `l/image-shrink.ts` (unit tests) | Take as is; rename CarmaCars nouns. |
| Staff screen polling pace (8) | Copy from CarmaCars | Y | `l/poll/poll.ts`, `ch/2026-11-06-owner-todo-usage-noise.md` | Take as is; rename CarmaCars nouns. |
| Error page says whose problem it is (8) | Copy from CarmaCars | Y | `app/error.tsx`, `app/global-error.tsx`, `l/client-error/ErrorPanel.tsx`, `recover.ts` | Take as is; rename CarmaCars nouns. |
| No jump to the top on same-page clicks (8) | Copy from CarmaCars | Y | `components/{Link,GetForm,QuickRange,DateInput,DateRangePicker}.tsx`, `l/nav/same-page.ts`, `l/nav/nav.test.ts` | Take as is; rename CarmaCars nouns. |
| One primary action, the rest under More (8) | Copy from CarmaCars | Y | `f/admin/{MoreMenu.tsx,jumpPages.ts}`, `components/BrandMark.tsx`, classes `hd-act`/`hd-lbl` | Take as is; rename CarmaCars nouns. |
| Moments of motion (8) | Copy from CarmaCars | Y | mig `1055`, `src/features/motion` | Take as is; rename CarmaCars nouns. |
| Booking and checklist progress motion (8) | Copy from CarmaCars | Y | mig `2130`, `features/motion/Progress.tsx` | Take as is; rename CarmaCars nouns. |
| Notification timing settings (9) | Copy from CarmaCars | Y | mig `0018_notifications` (`notify_*`), `0430_booking_moments` (`notify_pickup_soon_hours` 2, `notify_return_soon_hours` 3, `notify_late_first_minutes` 15, `notify_pickup_unrecorded_minutes` 30, `notify_not_back_minutes` 15), `/admin/settings` Text alerts + Program > Email and notifications | Take as is; rename CarmaCars nouns. |
| Email capacity wording (9) | Copy from CarmaCars | Y | mig `1501_r35c_email_capacity`, `0043_email_cap` (`notify_count_auth_emails`), `0531`, `1750_r35_email_cloudflare_first` (`notify_cf_daily_budget`, `cf_email_enabled`), `2570_r41_ses` (`email_ses_daily_max`, `email_ses_marketing`), `2600`, `f/usage` (`emailCapLabel`) | Take as is; rename CarmaCars nouns. |
| Email footer contact values (9) | Copy from CarmaCars | Y | mig `2427_r40_outbox_contact_values`, `1851_r35g2_phone_number`, `emails/build.mjs` | Take as is; rename CarmaCars nouns. |
| Event to outbox engine (9) | Copy from CarmaCars | Y | mig `0018_notifications`, `0023_notification_wiring`, `0017` (`app.emit_event`), tables `notification_outbox`, `notification_catalogue`, `staff_digest_items`, `notifications`, `notification_preferences` | Take as is; rename CarmaCars nouns. |
| Send priority classes and daily cap rules (9) | Copy from CarmaCars | Y | mig `0018` (`notify_daily_cap`, `notify_monthly_cap`, `notify_class_limits`, `notify_marketing_*`, `notify_backoff_minutes`, `notify_sending_lock_minutes`, `notify_max_attempts`), `0043_email_cap`; function `app.outbox_claim` | Take as is; rename CarmaCars nouns. |
| Notification exception thresholds (9) | Copy from CarmaCars | Y | mig `0018`, `0023_notification_wiring` (`app.notify_followups`) | Take as is; rename CarmaCars nouns. |
| Email duplicate-avoidance wiring rules (9) | Copy from CarmaCars | Y | mig `0023`, `0018`, `ch/0018_notifications.md` | Take as is; rename CarmaCars nouns. |
| Reply-to resolution order (9) | Copy from CarmaCars | A | mig `0025`, `0026_reply_to_alignment` (`email_aliases`, `email_reply_to`, `app.email_reply_to_for`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Hand-added charge line emails (9) | Copy from CarmaCars | Y | mig `0024_gap_fixes` (`app.manual_charge_after`, `app.ntf_payload_base`) | Take as is; rename CarmaCars nouns. |
| Marketing waits for the mailing address (9) | Copy from CarmaCars | Y | mig `0034_audit_fixes`, `0035_launch_audit` (`app.outbox_claim`, `public.server_unsubscribe`) | Take as is; rename CarmaCars nouns. |
| Staff reply and renter reply on a booking (9) | Copy from CarmaCars | Y | mig `0033_gap_close` (`app.staff_send_message`, `public.renter_send_message`, `public.my_booking_messages`) | Take as is; rename CarmaCars nouns. |
| Text alert opt-out confirmations and quiet hours (9) | Copy from CarmaCars | Y | mig `0096` | Take as is; rename CarmaCars nouns. |
| Unstaffed-function emails go to Admins in their digest (9) | Copy from CarmaCars | Y | mig `0322`/`0583`, `app.staff_fallback_urgent`, `ch/2026-11-06-owner-todo-usage-noise.md` | Take as is; rename CarmaCars nouns. |
| Cloudflare-first email budget release (9) | Copy from CarmaCars | Y | mig `0535`, `send-outbox` Edge Function | Take as is; rename CarmaCars nouns. |
| Notification speed: settings read once (9) | Copy from CarmaCars | Y | mig `0827` | Take as is; rename CarmaCars nouns. |
| Quiet-hours summary (9) | Copy from CarmaCars | Y | mig `0970` | Take as is; rename CarmaCars nouns. |
| Text template and missed-call settings (10) | Copy from CarmaCars | A (shared line) | mig `0085_quo_phone` (`phone_sms_*`, `phone_missed_call_*`, `phone_ai_*`, `phone_link_visitors`), `0096` (`sms_*`, STOP/START confirm texts), `0190` (`phone_quo_contacts`), `0500` (`phone_quo_buttons`) | Adapt: shared line; rename CarmaCars nouns. |
| Text button sends once (10) | Copy from CarmaCars | Y | mig `0535` (`app.phone_compose`), `QuoButtons.tsx`, `/api/staff/phone`, `s/phone.ts`, `l/postgrest.ts`, `friendly.ts` | Take as is; rename CarmaCars nouns. |
| Visitor signal thresholds as settings (12) | Copy from CarmaCars | Y | mig `0060_live_visitors_chat` (`visitor_live_minutes`, `visitor_spree_cars`, `visitor_spree_minutes`, `visitor_returning_visits`, `visitor_offer_no_answer_hours`, `visitor_proposal_opens`, `visitor_pay_left_minutes`, `visitor_request_stopped_minutes`, `visitor_followup_tasks`), `0103` (`visitor_heartbeat_seconds`) | Take as is; rename CarmaCars nouns. |
| Lead alert burst and money alert rules (12) | Copy from CarmaCars | Y | mig `0460_lead_alerts` (`notify_lead_new`, `notify_lead_burst_count`, `notify_lead_burst_minutes`), `0462` (`alert_money_threshold_cents`, `alert_escalate_minutes`, `alert_brief_enabled`), `0465` (`alert_complaint_words`), `0466` (`alert_burst_count`) | Take as is; rename CarmaCars nouns. |
| Returning customer goes to their last salesperson (12) | Copy from CarmaCars | A (proposals) | mig `1152_r35g_leads_open_list`, `2750_r43_sales_chat_ownership` (`bookings.sales_staff_id`), `0177` (`request_claim_minutes` 20, `request_sales_after_minutes` 15) | Adapt: proposals; rename CarmaCars nouns. |
| Next lead order and old leads (12) | Copy from CarmaCars | Y | mig `1152`, `2428_r40_old_leads_in_pool`, `0950` (`app.sl_open_pool`), `2411_r40_leads` | Take as is; rename CarmaCars nouns. |
| Lead intent score settings (12) | Copy from CarmaCars | Y | mig `1506_r35c_lead_intent` (`app.intent_extract`, `intent_scores`, `app.job_intent`, `intent_hot_score`, `intent_warm_score`), `1703_r35fix_intent_channels`, `s/intent-ai.ts`, `f/intent` | Take as is; rename CarmaCars nouns. |
| My sales figures and first-reply target (12) | Copy from CarmaCars | Y | mig `0057` (`app.sales_figures`, `app.sales_revenue_cents`, `request_response_target_minutes`), `/va/my-sales`, `/admin/staff/[id]/sales` | Take as is; rename CarmaCars nouns. |
| What is recorded, privacy of visitor signals (12) | Copy from CarmaCars | Y | mig `0060_live_visitors_chat`, `web/src/lib/track/shared.ts` | Take as is; rename CarmaCars nouns. |
| Beacon path and rate limits (12) | Copy from CarmaCars | Y | mig `0060` | Take as is; rename CarmaCars nouns. |
| Visitor follow-up tasks (12) | Copy from CarmaCars | Y | mig `0060` | Take as is; rename CarmaCars nouns. |
| Contact capture rules (what, when, limits) (12) | Copy from CarmaCars | Y | mig `0090_contact_capture`, `useCapture`, `api/capture` | Take as is; rename CarmaCars nouns. |
| Account opened by a captured form (12) | Copy from CarmaCars | Y | mig `0090` | Take as is; rename CarmaCars nouns. |
| Unverified session (cc-pending) threat model (12) | Copy from CarmaCars | Y | mig `0090` | Take as is; rename CarmaCars nouns. |
| "Continue your request" email and retention (12) | Copy from CarmaCars | Y | mig `0090` | Take as is; rename CarmaCars nouns. |
| Extra tracking events for signals (analytics consent only) (12) | Copy from CarmaCars | Y | mig `0086`, `web/src/lib/track/shared.ts` | Take as is; rename CarmaCars nouns. |
| Live heartbeat and "on the site now" (12) | Copy from CarmaCars | Y | mig `0103_live_visitors_heartbeat` | Take as is; rename CarmaCars nouns. |
| Name a live visitor (12) | Copy from CarmaCars | A | mig `0190_quo_contacts_visitor_names` (`app.visitor_who`, `app.visitor_chat_name`, `app.assert_live_staff`, `live_name`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Live chat counts, alerts and auto-close (12) | Copy from CarmaCars | Y | mig `0370`, `0371`, `app.job_chat_auto_close`, `chat_counts` | Take as is; rename CarmaCars nouns. |
| Visitors page (Live now, History, map) and Show contact (12) | Copy from CarmaCars | A | mig `0311`, `/admin/visitors`, `f/live/contact.ts`, `f/live-map/model.ts`, suites `live-map.spec.ts`, `visitor-history.spec.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Sales bring in car owners and earn a requested commission (12) | Copy from CarmaCars | A | mig `0340`, `0341`, `f/sales/SalesOwners.tsx`, `s/actions/sales-owners.ts`, `va_read sales_owners`, `va_do sales_owner_invite`/`sales_owner_commission_request`, `admin_do owner_recruit_decide`, job `carmacars-owner-recruit` (hourly) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Sales see only their own owner leads (12) | Copy from CarmaCars | A | mig `0342` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Owner leads from the application as it is filled in (12) | Copy from CarmaCars | A | mig `0344`, `f/owner/apply-schema.ts`, `/list-your-car/apply`, `99_owner_unfinished_applications.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Missed calls and Hot visitors become leads (12) | Copy from CarmaCars | Y | mig `0950`, `0969`, `app.job_capture` | Take as is; rename CarmaCars nouns. |
| Leads open to every salesperson: pacing and cap (12) | Copy from CarmaCars | Y | mig `1152`, `app.sl_cap` | Take as is; rename CarmaCars nouns. |
| Search growth loop settings (13) | Copy from CarmaCars | Y | mig `1860_r35g3_seo_loop` (`seo_click_goal`, `seo_low_ctr_pct`, `seo_low_ctr_min_impressions`, `seo_digest_on`), `2350` (`seo_striking_min_pos`, `_max_pos`), `2640` (`gsc_sync_on`, `gsc_rewrite_on`, `gsc_rewrite_daily_max`, `gsc_inspect_daily_max`), `1103`, `web/scripts/gsc-coverage.mjs`, `gsc-search.mjs`, email `staff_seo_digest` | Take as is; rename CarmaCars nouns. |
| IndexNow and sitemap limits (13) | Copy from CarmaCars | Y | mig `0097` (`indexnow_*`), `1101_r35m_indexnow_backoff`, `0095` (`place_sitemap_file_urls`, `place_hubs_index`) | Take as is; rename CarmaCars nouns. |
| Editable site settings and content blocks (13) | Copy from CarmaCars | A | mig `0022` (`site_settings`, `site_content_blocks`, `app.public_site_settings`, `app.public_site_content`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Car copy written by itself: facts, structure, checks (13) | Copy from CarmaCars | Y | mig `0061_seo`, `web/src/features/seo/copy.ts`, `CarCopyPanel` | Take as is; rename CarmaCars nouns. |
| Guides (articles) and technical SEO details (13) | Copy from CarmaCars | Y | mig `0061`, `0068`, `web/tests/lint/seo-audit.mjs` | Take as is; rename CarmaCars nouns. |
| Vehicle page sitemaps, IndexNow sweep, cost guardrails (13) | Copy from CarmaCars | Y | mig `0097`, `web/src/lib/edge/page-cache.ts` | Take as is; rename CarmaCars nouns. |
| IndexNow back-off and hub sitemap (13) | Copy from CarmaCars | Y | mig `0104_audit3_fixes`, `0102`, `web/src/server/seo-job.ts` | Take as is; rename CarmaCars nouns. |
| Partner car titles, gearbox/colour case, trim address (13) | Copy from CarmaCars | Y | mig `0104` | Take as is; rename CarmaCars nouns. |
| Intent landing pages and matching rules (13) | Copy from CarmaCars | Y | mig `0095`, `web/src/features/seo/` | Take as is; rename CarmaCars nouns. |
| AI crawler robots, llms.txt facts, answer blocks (13) | Copy from CarmaCars | Y | `web/src/features/seo/crawlers.ts`, `facts.ts`, `llms.ts`, `web/src/components/AnswerBlock.tsx` | Take as is; rename CarmaCars nouns. |
| Root-level sitemaps and Search Console submission plan (13) | Copy from CarmaCars | Y | mig `0124`, `.github/workflows/gsc.yml`, `web/scripts/gsc.mjs` | Take as is; rename CarmaCars nouns. |
| Stable public fleet order (13) | Copy from CarmaCars | Y | mig `0126_fleet_order` | Take as is; rename CarmaCars nouns. |
| Search scope Full/Core and the crawler CPU guard (13) | Copy from CarmaCars | Y | mig none for the scope (`program_settings.search_scope`), `l/edge/crawl-scope.ts`, `l/edge/bot-shield.ts`, `/admin/settings` Vehicle pages | Take as is; rename CarmaCars nouns. |
| Index coverage buckets and IndexNow sizes (13) | Copy from CarmaCars | Y | mig `1101`, `1103`, `features/seo/coverage.ts` | Take as is; rename CarmaCars nouns. |
| Positive SEO copy rule and car data (13) | Copy from CarmaCars | Y | mig `2000`, `2001` | Take as is; rename CarmaCars nouns. |
| Languages: how they are built (13) | Copy from CarmaCars | Y | mig `2004` | Take as is; rename CarmaCars nouns. |
| Booking request form limits (14) | Copy from CarmaCars | A (enquiries) | mig `0019_booking_app` (`booking_min_notice_minutes`, `booking_open_request_limit`, `max_additional_drivers`, `max_baby_seats`, `request_note_max_chars`, `info_request_reply_hours`), `2670_r42_request_failures` | Adapt: enquiries; rename CarmaCars nouns. |
| Site facts from settings (14) | Copy from CarmaCars | A | mig `0027_web_app` (`public.site_facts`, `public.handover_places`, `public.delivery_origin`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Sample photos for cars without photos (14) | Copy from CarmaCars | Y | mig `0054`, `0065` | Take as is; rename CarmaCars nouns. |
| Real cars look like sample cars (page format) (14) | Copy from CarmaCars | Y | mig `0073_real_car_listing_format`, `0074_car_seo_unique`, `web/src/app/cars/[slug]/page.tsx` | Take as is; rename CarmaCars nouns. |
| Studio stand-in images for real cars (14) | Copy from CarmaCars | Y | mig `0073`, `web/src/features/listing/worker.ts` | Take as is; rename CarmaCars nouns. |
| Car card photo hover and swipe (14) | Copy from CarmaCars | Y | `l/card-photos.ts`, `Effects`, `.car-card__deck`, `tests/e2e/card-photos.spec.ts` | Take as is; rename CarmaCars nouns. |
| Renter quick links and licence link in emails (14) | Copy from CarmaCars | A | mig `0681`, `f/portal/quick-links.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Logo watermark on public car photos (14) | Copy from CarmaCars | A | `pages.css`, `f/brand/draw-logo.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Customer reviews added from outside, with ratings on pages (14) | Copy from CarmaCars | Y | mig `2002` | Take as is; rename CarmaCars nouns. |
| Legal name alone on invoices, receipts and statements (18) | Copy from CarmaCars | A | mig `0321`, `0322`, `f/documents/pdf.ts`, `pdf-company.test.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Retire and delete a car (21) | Copy from CarmaCars | Y | mig `0046` | Take as is; rename CarmaCars nouns. |
| Staff home address (required) (21) | Copy from CarmaCars | Y | mig `0059` (`app.staff_home_address_save`, `home_address_save`), `/va/profile` | Take as is; rename CarmaCars nouns. |
| Trim lists, gearbox and seats confirmation (21) | Copy from CarmaCars | Y | mig `0094` release 3, `web/src/features/vin/vin.ts` | Take as is; rename CarmaCars nouns. |
| Photos made in the Worker, not the image service (21) | Copy from CarmaCars | Y | mig `1050`, `f/listing/worker.ts`, `i/photos/local.ts` | Take as is; rename CarmaCars nouns. |
| Unanswered queue (26) | Copy from CarmaCars | Y | mig `1061_r35k_clock_partners_unanswered` (`unanswered_sla_minutes`), `2321_r37_calls_first`, `/admin/unanswered`, `/staff/unanswered`, `f/unanswered` | Take as is; rename CarmaCars nouns. |
| Bug report (26) | Copy from CarmaCars | Y | mig `2340_r37_bug_reports`, `sa/bug-reports.ts`, `f/bug-report`, `api/bug-report` | Take as is; rename CarmaCars nouns. |
| Release 'What's new' feed for staff (26) | Copy from CarmaCars | Y | mig `2730_r43_whats_new`, `docs/releases/*.md`, `scripts/gen-release-notes.mjs` | Take as is; rename CarmaCars nouns. |
| Scheduled operations jobs (26) | Copy from CarmaCars | Y | mig `0020` (`app.job_ops_watch`, `app.job_deposits_due`, `app.job_expiry_watch`, `app.job_reconcile`), `0015` | Take as is; rename CarmaCars nouns. |
| Staff scorecard (26) | Copy from CarmaCars | Y | mig `0033` (`app.staff_scorecard`), `/va/scorecard`, `/admin/staff/[id]/scorecard` | Take as is; rename CarmaCars nouns. |
| Renter document review without a task (26) | Copy from CarmaCars | Y | mig `0078` | Take as is; rename CarmaCars nouns. |
| Nobody real on staff yet and tasks close by rule (26) | Copy from CarmaCars | Y | mig `0078` | Take as is; rename CarmaCars nouns. |
| To do grouping and stale duplicate flags (26) | Copy from CarmaCars | Y | mig `0104` | Take as is; rename CarmaCars nouns. |
| Staff To do without stale or duplicate tasks (26) | Copy from CarmaCars | Y | mig `0325`, `app.task_merge_new`, `l/portal-ui/time.ts` | Take as is; rename CarmaCars nouns. |
| Address autofill and official-form coverage tests (28) | Copy from CarmaCars | Y | `f/forms/address-coverage.test.ts`, `f/official-forms/not-mapped.ts`, `f/blindspot/boxes.ts` | Take as is; rename CarmaCars nouns. |
| Time-of-day-proof database tests (28) | Copy from CarmaCars | Y | `supabase/tests/99_now_board.sql`, `99_lead_time_partner_pricing.sql` | Take as is; rename CarmaCars nouns. |
| No sideways scroll crawl (28) | Copy from CarmaCars | Y | `web/src/styles/core.css`, `web/tests/lint/crawl-roles.mjs` | Take as is; rename CarmaCars nouns. |

### Rows in R2

| Inventory row (section) | Status | Mark | CarmaCars files to open | What to build or change here |
|---|---|---|---|---|
| Self-QA checks (2) | Copy from CarmaCars | A | `web/scripts/selfqa-checks.mjs`, `l/selfqa-checks.test.ts` | Money totals and data shapes once payments exist |
| Data health nightly (3) | Copy from CarmaCars | Y | mig `0441_data_health`, `0442_data_health_guides`, `ch/11-07-data-health.md` | Port `0441`/`0442` checks for this business's tables |
| Status flows table + history (4) | Copy from CarmaCars | Y (projects) | mig `0011_status_flows` | Port `0011_status_flows` engine; this business's statuses |
| Limited views (5) | Copy from CarmaCars | Y | mig `0012_security`, `docs/permissions.md` | security_barrier views for staff who see rows but not money columns |
| Approval and money-limit guards (5) | Copy from CarmaCars | Y | mig `0012_security`, `0011_status_flows`, `0970_r35z_roles_alerts` | Refund limits by role, no self-approval |
| In-window access (5) | Copy from CarmaCars | A (live project) | `docs/permissions.md` s2 | Staff see a customer only while their item is open |
| Signed file links (5) | Copy from CarmaCars | Y | `i/storage/sign.ts`, `app/d/[token]`, `app/files/[kind]/[key]`, `api/storage/[...key]` | Port `i/storage/sign.ts`, `app/d/[token]` |
| View-as (read-only) (5) | Copy from CarmaCars | Y | `l/security/view-as-guard.ts`, `s/view-as.ts`, `api/view-as/{start,exit}`, mig `0036_sign_in`, `2425_r40_view_as_unonboarded_field`, `/read-only` | Port `l/security/view-as-guard.ts`, `s/view-as.ts`, `/read-only` |
| Forced acceptance of updated terms (5) | Copy from CarmaCars | Y | mig `0721_updated_terms_acceptance`, `f/terms`, `s/terms.ts`, `/admin/settings/terms` | Port `0721`, `f/terms`, `s/terms.ts` |
| Account deletion (5) | Copy from CarmaCars | Y | `sa/account-deletion.ts`, mig `0390_native_apps`, `0391_native_apps_guides` | Port `sa/account-deletion.ts` with customer accounts |
| Email + password sign-in and sign-up (6) | Copy from CarmaCars | Y | `/sign-in`, `/create-account`, `/choose-portal`, `l/auth/`, `sa/auth.ts`, mig `0036_sign_in` | Customer accounts on this business's own Auth (spec D5); staff never sign in here |
| Password links (6) | Copy from CarmaCars | Y | `/reset-password`, `/update-password`, `/link-expired`, `s/auth-links.ts`, email `account_password_reset` | Port `/reset-password`, `/update-password`, `/link-expired`, `s/auth-links.ts` |
| One confirmation email per sign-up (6) | Copy from CarmaCars | Y | mig `0045_one_confirmation_email`, `scripts/deploy/auth-templates.mjs`, `/verify` | Port `0045` and `auth-templates.mjs` |
| Sessions and edge refresh (6) | Copy from CarmaCars | Y | `l/auth/{session-cookie,edge-refresh,jwt-verify}.ts` | `kit/auth` `supabase-cookie.ts`, `supabase-jwt.ts` |
| Security notice emails (6) | Copy from CarmaCars | Y | emails `account_security_notice`, `owner_bank_details_changed` | Port `account_security_notice` |
| Change own sign-in email (6) | Copy from CarmaCars | Y | mig `0742_r33h_change_own_email` | Port `0742` |
| Self profile everywhere (6) | Copy from CarmaCars | Y | mig `0812_r34o_self_profile`, `s/self-profile.ts`, `/account/profile`, `/owner/profile`, `/staff/profile`, `/investor/profile`, `/admin/settings/profile` | Port `0812`, `s/self-profile.ts` for customer portal; staff profile lives at the hub |
| After-sign-in routing (6) | Copy from CarmaCars | Y | `s/after-sign-in.ts`, `s/portals.ts`, `app/app` | Port `s/after-sign-in.ts`, `s/portals.ts` |
| Customer (renter) portal (7) | Copy from CarmaCars | A (projects, deliverables) | `web/src/app/account/*`, `f/portal`, mig `0028_renter_portal`, `0152_renter_portal_design`, `0452_portals_guides`, `1203_r35h_still_needed`, `2422_r40_guides` | Client portal: projects, deliverables, documents, messages, invoices |
| Bookings search (8) | Copy from CarmaCars | A (project no.) | mig `0200_bookings_search` | Search by number, name, phone, email |
| XLSX/CSV/ZIP export (8) | Copy from CarmaCars | Y | `l/xlsx.ts`, `l/zip.ts`, `app/admin/reports/export`, `api/payments/export` | Port `l/xlsx.ts`, `l/zip.ts` |
| PDF generation (8) | Copy from CarmaCars | Y | `s/pdf-jobs.ts`, `api/jobs/pdf`, mig `0032_pipeline_documents` | Port `s/pdf-jobs.ts`, `api/jobs/pdf`, pdf-lib |
| Limit-reached falls back to text (9) | Copy from CarmaCars | Y | mig `0212_email_limit_texts` | Port `0212` through the hub comms gateway |
| Text alerts (customer choice) (9) | Copy from CarmaCars | Y | mig `0096_text_alerts`, `sa/notify-channel.ts`, `/account/notifications`, `/owner/notifications` | Port `0096`, `sa/notify-channel.ts` |
| Staff digests (9) | Copy from CarmaCars | A | emails `staff_digest_*`, `staff_weekly_summary`, `emails/src/emails/_digest.mjs`, `f/notifications`, mig `0583_email_volume` | Port `_digest.mjs` and `staff_digest_*` for this business's roles |
| One alert per booking moment (9) | Copy from CarmaCars | A (milestone late) | mig `0970_r35z_roles_alerts` | Port `0970` collapse rule |
| Reminders engine (9) | Copy from CarmaCars | Y | mig `0181_no_evening_reminder`, `0199_interview_reminder_text_only`, `2590_r41_reminders` | Port `2590_r41_reminders` |
| Calendar invites (ICS) (9) | Copy from CarmaCars | Y | `api/booking-ics/[token]`, `api/townhall-ics`, `api/ical/[token]` | ICS for kickoff and milestone calls |
| Booking moments messages (9) | Copy from CarmaCars | A (milestone) | mig `0430_booking_moments`, emails `renter_trip_started`, `renter_trip_checkin` | Port `0430` |
| Transactional texts (10) | Copy from CarmaCars | A (shared line) | mig `0085_quo_phone`, `0213_deposit_link_text`, `f/phone/templates.ts`, `scripts/deploy/quo.mjs` | Send through `POST hub/internal/v1/comms/text`; signed with the staff member's name; STOP is all-business (10b) |
| Call lanes (Fleet vs CS) (10) | Copy from CarmaCars | A (delivery vs sales) | mig `0970_r35z_roles_alerts`, `/staff/fleet/calls` | Lanes by function for this business |
| Email the customer from the portal (10) | Copy from CarmaCars | A | `f/messages`, mig `0187_portal_emails_deposits`, emails `renter_staff_message`, `insurance_staff_message` | Port `f/messages`, `0187`, `renter_staff_message` |
| Auto leads (12) | Copy from CarmaCars | A | mig `0741`, `0950`, `2670` | Port `0741`, `0950`, `2670` sources |
| Bulk assignment (12) | Copy from CarmaCars | Y | mig `2411_r40_leads` | Port `2411_r40_leads` bulk part |
| Whole person on the lead (12) | Copy from CarmaCars | Y | mig `2411_r40_leads`, `0850_r35r_activity_log`, `f/activity` | Port `2411`, `0850`, `f/activity` |
| Person signals timeline (12) | Copy from CarmaCars | Y | mig `2411_r40_leads` | Port `2411` timeline |
| Sales dashboard + leaderboard (12) | Copy from CarmaCars | Y | `f/sales-leads/SalesDashboard.tsx`, `f/townhall/Townhall.tsx`, mig `0950`, `0970` | Port `f/sales-leads/SalesDashboard.tsx` |
| No credit for support (12) | Copy from CarmaCars | Y | mig `2330` | Port `2330` |
| Request-failure follow-up (12) | Copy from CarmaCars | Y | mig `2670`, `2671` | Port `2670`, `2671` |
| One offer per request (16) | Copy from CarmaCars | A | `f/offers`, `/admin/offers/new`, `/staff/offers/new`, `/staff/quotes/new`, mig `0129`, `0177`, `1300` | One proposal per enquiry, history with revert |
| Choices drive charges (16) | Copy from CarmaCars | A | mig `0250`, `ch/11-04-send-an-offer-one-flow.md` | Package and add-on choices set the proposal lines |
| Offer expiry, reminders, reopen (16) | Copy from CarmaCars | A | mig `0502`, `0569`, `0741`, emails `renter_offer_*` | Proposal reminder, expiry, withdrawn; expired 7 days become leads |
| Book it now (staff override) (16) | Copy from CarmaCars | A | mig `0770`, `0810`, `/admin/bookings/new` | Port `0770`, `/admin/bookings/new` |
| Booked when accepted (16) | Copy from CarmaCars | A | mig `0540`, `0184` | Port `0540` |
| Drafts (finish later) (16) | Copy from CarmaCars | Y | mig `0148` | Port `0148` |
| Manual rentals + rentals in progress (16) | Copy from CarmaCars | A | mig `0046`, `0072`, `0195`, `/staff/field/rentals/new` | Staff create a project by hand (referral, call) |
| Calendar (Admin/staff) (16) | Copy from CarmaCars | A | `/admin/calendar`, `/staff/calendar`, `f/calendar` | Project milestones calendar |
| Bookings > Now (16) | Copy from CarmaCars | A | `f/bookings-now`, `s/bookings-now.ts`, `api/staff/bookings-now`, mig `0330`, `0332` | Projects now: kicking off, live, waiting on client, owed |
| Booking page (six sections) (16) | Copy from CarmaCars | A | `/admin/bookings/[number]`, `f/booking-page`, `f/booking-sections` | Project page in sections: scope, money, documents, messages, history |
| Renter walkthrough + Do this next (16) | Copy from CarmaCars | A (onboarding steps) | `/account/bookings/[number]/walkthrough`, `f/walkthrough`, mig `0291`, `1203`, `2422` | Client onboarding steps: sign SOW, pay deposit, share brand assets, kickoff call |
| Change requests and proposals (16) | Copy from CarmaCars | A | `/account/bookings/[number]/change`, `s/portal/change.ts`, mig `0040`, `0502`, emails `renter_change_*` | Scope change request and proposal |
| Cancellation tiers + non-refundable (16) | Copy from CarmaCars | A | `/account/bookings/[number]/cancel`, mig `0003`, `0241` | Cancellation and refund rules per package |
| Pricing: rate cards + overrides (16) | Copy from CarmaCars | A (packages) | mig `0003`, `0271`, `/admin/vehicles/bulk-rates`, `f/rates` | Package price list and per-client overrides |
| Add-ons (16) | Copy from CarmaCars | Y | `f/addons`, `/staff/addons`, `/account/bookings/[number]/addons/pay`, mig `0066`, `1109` | Extras on a proposal (AMA, KOL push, paid ads management) |
| Tax rules (16) | Copy from CarmaCars | A (crypto tax) | mig `0112`, `0175`, `0873`, `1105` | HST on Canadian clients; zero-rated exports where they apply; crypto payments recorded at the CAD value on receipt |
| Secondary contact (16) | Copy from CarmaCars | Y | mig `1302` | Port `1302` |
| Stripe payments (17) | Copy from CarmaCars | Y (+crypto option new) | `i/payments/stripe.ts`, `s/pay-card.ts`, `/account/bookings/[number]/pay`, `s/stripe-events.ts`, `api/webhooks/stripe` | Cards via `kit/payments`; crypto payment option in R4 (OPEN_QUESTIONS) |
| Pay links (17) | Copy from CarmaCars | Y | `/pay/[token]`, `s/{paylink,pay-token}.ts`, mig `0260` | Port `/pay/[token]`, `s/{paylink,pay-token}.ts`, `0260` |
| One card charge (17) | Copy from CarmaCars | Y | mig `0680` | Port `0680` |
| Sign and pay on one page (17) | Copy from CarmaCars | Y | mig `0185`, `0750` | Port `0185`, `0750` |
| Card payments outside + Stripe link (17) | Copy from CarmaCars | Y | mig `0201`, `1081` | Port `0201`, `1081` |
| Manual payments (cash, e-Transfer) (17) | Copy from CarmaCars | Y | mig `0044`, `0970`, `sa/manual-records.ts` | Port `0044`, `sa/manual-records.ts` |
| Payments view (Finance) (17) | Copy from CarmaCars | Y | `/admin/payments`, `/staff/payments`, `f/money`, `api/payments/export`, mig `0151` | Port `/admin/payments`, `f/money`, `0151` |
| Refunds and disputes (17) | Copy from CarmaCars | Y | mig `0005`, `0032`, `s/agreements/dispute-pack.ts`, email `renter_refund_issued`, `staff_dispute_opened` | Port `0005`, `s/agreements/dispute-pack.ts`, `renter_refund_issued`, `staff_dispute_opened` |
| Balance overdue chase (17) | Copy from CarmaCars | Y | email `renter_balance_overdue` | Port `renter_balance_overdue` |
| Dev fake payments (17) | Copy from CarmaCars | Y | `api/dev/fake-payments`, `i/payments/fake.ts` | `kit/payments` `FakeStripe`; port `api/dev/fake-payments` |
| In-house e-signature everywhere (18) | Copy from CarmaCars | Y | `f/signing`, `s/signing/{certified,content,prepare}.ts`, `api/sign/prepare`, mig `0154`, `0186`, `0193`, `0720`, `0790` | Port `f/signing`, `s/signing/*`, `api/sign/prepare`, `0154`, `0186`, `0193`, `0720`, `0790` (SHARED_TODO: move to kit) |
| Sign links and sign-now (18) | Copy from CarmaCars | Y | `/sign/agreement/[token]`, `/sign/driver/[token]`, `/sign/owner/[token]`, `/admin/bookings/[number]/sign-now`, `s/sign-requests.ts` | Port `/sign/agreement/[token]`, `s/sign-requests.ts` |
| Agreement generation, versions, wording per booking (18) | Copy from CarmaCars | A (SOW) | `s/agreements/{bundle,versions}.ts`, `s/agreement-auto.ts`, `api/jobs/agreements`, `api/agreement-version/[token]/[which]`, mig `0154`, `0178`, `0198`, `0542` | Statement of work and service agreement from the proposal |
| Paper signature fallback (refused) (18) | Copy from CarmaCars | Y | mig `0044`, `0790`, mig `0720` | No paper signature for anyone since `0720` (`app.no_paper_guard` refuses it); every agreement goes through e-signature; old paper records stay readable and voidable. |
| Document store (18) | Copy from CarmaCars | Y | `f/documents`, `s/files.ts`, `app/*/documents/[id]`, mig `0001`, `0032`, emails `owner_document_due`, `staff_expiry_watch` | Port `f/documents`, `s/files.ts` |
| Forms drafts (18) | Copy from CarmaCars | Y | mig `0022`, `0094` | Port `0022`, `0094` |
| Reconciliation (22) | Copy from CarmaCars | Y | `s/money-steps.ts`, `/admin/reconciliation`, `/staff/reconciliation` | Port `s/money-steps.ts`, `/admin/reconciliation` |
| Customer invoices (22) | Copy from CarmaCars | Y | `/admin/invoices/new`, mig `1108` | Port `/admin/invoices/new`, `1108` |
| Fee audit at deploy (22) | Copy from CarmaCars | A | `scripts/deploy/fee-audit.sh` | Port `fee-audit.sh` against this business's fee table |
| Guided actions (26) | Copy from CarmaCars | Y | `sa/guided.ts`, mig `0078`, `ch/10-21-guided-actions.md` | Port `sa/guided.ts`, `0078` |
| Approvals (26) | Copy from CarmaCars | Y | email `staff_approval_needed`, mig `0012` | Port `staff_approval_needed` |
| View-as and portals list (26) | Copy from CarmaCars | Y | `/admin/portals` | Port `/admin/portals` |
| Data health nightly (29) | Copy from CarmaCars | Y (hub watchdog, business signatures) | mig `0441` | With data health |
| Request failure retry (29) | Copy from CarmaCars | Y (hub watchdog, business signatures) | mig `2670` | With request-failure follow-up |
| Staff inactivity lock (5) | Copy from CarmaCars | Y | mig `1060_r35k_staff_onboarding` (`staff_inactive_lock_days` 10, `staff_inactive_warn_days` 7, `app.job_staff_inactivity`, `staff_profiles.last_seen_at`, `lock_reason`), `1062`, email `staff_inactivity_warning`, alert `staff_inactive_locked` | Take as is; rename CarmaCars nouns. |
| Drive API key kept hidden (5) | Copy from CarmaCars | Y | mig `0781` | Take as is; rename CarmaCars nouns. |
| One door for portals and second-factor rule (6) | Copy from CarmaCars | Y | mig `0030_admin_portal`, `0031_staff_investor_portals` (`app.door`, `app.admin_begin`, `app.admin_do`, `app.admin_save`, `app.admin_list`, `app.admin_read`, `request_response_target_minutes` 120) | Take as is; rename CarmaCars nouns. |
| Assistant portal limits (6) | Copy from CarmaCars | Y | mig `0031` (`app.va_list`, `app.va_read`, `app.va_do`, `app.va_guard_booking_edit`, `app.investor_do`, `staff_blocked_terms`, `task_rules approve_refund`/`investor_request`) | Take as is; rename CarmaCars nouns. |
| Function switcher and portals a person has (6) | Copy from CarmaCars | Y | mig `0033_gap_close`, `0036_sign_in` (`app.view_as_start`, `app.person_portals`, `app.admin_invite_account`, `app.admin_account_link`, `app.verify_accounts`, `app.admin_rail_counts`), `ch/2026-10-14-sign-in.md` | Take as is; rename CarmaCars nouns. |
| Renter account registration (6) | Copy from CarmaCars | Y | mig `0027_web_app`, `0028_renter_portal`, `0034` | Take as is; rename CarmaCars nouns. |
| Session refresh, landing and link handling (6) | Copy from CarmaCars | Y | `web/src/lib/auth/edge-refresh.ts`, mig `0036_sign_in`, `ch/2026-10-14-sign-in.md` | Take as is; rename CarmaCars nouns. |
| Show/Hide password and region cookie notice (6) | Copy from CarmaCars | Y | mig `0075_site_health_quiet`, `CookieBanner.tsx`, `custom-worker.ts` | Take as is; rename CarmaCars nouns. |
| Sign without confirming the account; fix a wrong phone while signing (6) | Copy from CarmaCars | Y | mig `0183`, `f/signing/EsignFlow.tsx` | Take as is; rename CarmaCars nouns. |
| Everyone's profile: display name and legal-name change (6) | Copy from CarmaCars | Y | mig `0812`, `f/portal/SelfProfile.tsx` | Take as is; rename CarmaCars nouns. |
| Finance works the Partners section (6) | Copy from CarmaCars | Y | mig `1061` | Take as is; rename CarmaCars nouns. |
| Outbox decisions, consent and suppression (9) | Copy from CarmaCars | Y | mig `0018` (`app.has_marketing_consent`, `app.email_suppressed`, `app.unsubscribe`, `app.outbox_record_bounce`) | Take as is; rename CarmaCars nouns. |
| Notification jobs and run keys (9) | Copy from CarmaCars | Y | mig `0023_notification_wiring` (`app.job_notify_reminders`, `app.job_notify_scheduled`) | Take as is; rename CarmaCars nouns. |
| Text alert routing rules (9) | Copy from CarmaCars | Y | mig `0096_text_alerts`, `web/src/features/phone/` | Take as is; rename CarmaCars nouns. |
| Alerts asked at the right moment (9) | Copy from CarmaCars | Y | mig `0523` | Take as is; rename CarmaCars nouns. |
| Who a booking is credited to (sales credit) (12) | Copy from CarmaCars | Y | mig `0057_sales_tracking`, `0058_staff_commissions` (`app.sales_reassign`, `app.ops58`) | Take as is; rename CarmaCars nouns. |
| People are tagged by what they are, not as renters (12) | Copy from CarmaCars | Y | mig `0470`, `99_person_roles.sql` | Take as is; rename CarmaCars nouns. |
| Offer lifetime and reminders (16) | Copy from CarmaCars | Y | mig `0016_request_to_book` (`offer_expiry_hours`), `0018` (`notify_offer_reminder_hours`, `notify_offer_halfway_below_hours`), `0064` (`stale_request_expire`, `stale_request_email_renter`), `0569`, `0741` | Take as is; rename CarmaCars nouns. |
| Recovery emails (abandoned steps) (16) | Copy from CarmaCars | Y | mig `0062` (`recovery_emails_enabled`, `recovery_request_hours`, `recovery_offer_hours`, `recovery_pay_minutes`, `recovery_change_hours`, `recovery_second_hours`, `recovery_max_emails`, `recovery_send_from_hour`, `recovery_send_until_hour`), emails `renter_recovery_request`, `_offer`, `_pay`, `_change` | Take as is; rename CarmaCars nouns. |
| Request that fails is kept (16) | Copy from CarmaCars | Y | mig `2670_r42_request_failures` (`app.request_refusal`, `booking_request_failures`, `server_booking_request_failed`, `server_request_failures`), `2672`, `ch/11-12-r42-request-failures.md` | Take as is; rename CarmaCars nouns. |
| Price and policy defaults (16) | Copy from CarmaCars | A | mig `0271_weekend_above_daily` (`weekend_premium_bps`), `0079` (`cancel_refund_*`), `0241` (`non_refundable_min_days`), `0058` (`custom_price_max_discount_bps`), `0064` (`default_km_allowance_per_day`), `0161` (`promo_default_valid_days`), `0230` (`card_types_accepted`), `1304` (`instant_book_repeat_enabled`, `instant_book_min_rentals`), `2430` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Booking status machine and database guards (16) | Copy from CarmaCars | A | mig `0016_request_to_book` (`app.booking_before_write`, `app.request_booking`, `app.adjust_booking`, `app.reprice_booking`, `app.send_offer`, `app.approve_offer`, `app.request_offer_change`, `app.decline_booking_request`, `app.withdraw_offer`), `ch/0016_request_to_book.md` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Offer versions and booking history (16) | Copy from CarmaCars | A | mig `0016` (`booking_offers`, `booking_events`, `app.log_booking_event`, `app.issue_offer`, `app.close_offer`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Expired offer closes the request, staff can reopen (16) | Copy from CarmaCars | Y | mig `0016_request_to_book` (`offer_expiry_hours` 24, `app.job_offers_expire`), `0025_owner_answers` (`app.expire_offers`, `app.reopen_expired_request`) | Take as is; rename CarmaCars nouns. |
| Confirming one booking pushes competitors back (16) | Copy from CarmaCars | A | mig `0016` (`app.booking_request_after`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Calendar blocking switch (16) | Copy from CarmaCars | A | mig `0016` (`bookings.blocks_calendar*`, `app.set_blocks_calendar`, `vehicle_calendar_blocks.removed_*`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Availability, public calendar and master calendar (16) | Copy from CarmaCars | A | mig `0016` (`calendar_entries` view, `app.master_calendar`, `app.public_vehicle_calendar`), test `supabase/tests/04_rls.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Promo codes (rules) (16) | Copy from CarmaCars | Y | mig `0016` (`promo_codes`, `promo_redemptions`, `app.promo_code_problem`, `app.apply_promo_code`, `app.remove_promo_code`, `app.promo_discount_cents`, charge types `promo_discount`, `staff_discount`) | Take as is; rename CarmaCars nouns. |
| Reviews (submission rules) (16) | Copy from CarmaCars | Y | mig `0016` (`reviews`, `app.submit_review`, `app.public_reviews`, `app.guard_review`) | Take as is; rename CarmaCars nouns. |
| Booking numbers and permission rules for the flow (16) | Copy from CarmaCars | Y | mig `0016` (`booking_number_seq`, RLS on the seven new tables, `renter_bookings`/`owner_bookings` views) | Take as is; rename CarmaCars nouns. |
| Public request submission (one transaction) (16) | Copy from CarmaCars | A | mig `0019_booking_app` (`app.submit_booking_request`, `bookings.request_key`, `request_details`), `ch/0019_booking_app.md` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Request rate limits (16) | Copy from CarmaCars | Y | mig `0019` (`app.rate_limit`, `app.request_ip`, `app.public_rate_check`) | Take as is; rename CarmaCars nouns. |
| Quote and availability search (16) | Copy from CarmaCars | A | mig `0019` (`app.price_quote`, `app.quote_booking`, `app.search_available`, `app.age_band`), `public` wrappers `quote_booking`, `search_available` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Browser vs server action split (16) | Copy from CarmaCars | Y | mig `0019` section 1, `supabase/tests/04_rls.sql` | Take as is; rename CarmaCars nouns. |
| Agreement opening and signature records (16) | Copy from CarmaCars | A | mig `0019` (`app.open_rental_agreement`, `app.record_signature`, `app.complete_signature_request`, `app.attach_signed_agreement`, `rental_agreement_number_seq`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Confirmation under a vehicle lock (16) | Copy from CarmaCars | Y | mig `0019` (`app.record_booking_payment`, `app.confirm_unpaid_booking`, `app.booking_payment_capture_failed`, `webhook_events`) | Take as is; rename CarmaCars nouns. |
| Questions from staff on a request (16) | Copy from CarmaCars | A | mig `0019` (`booking_info_requests`, `app.ask_booking_info`, `app.reply_booking_info`, `app.close_booking_info`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Renter cancel, extend and change rules (as built) (16) | Copy from CarmaCars | A | mig `0019` (`app.cancel_booking`, `app.request_extension`, `app.apply_booking_change`, `booking_change_requests`), `0020` task triggers | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| One task per event (merged design) (16) | Copy from CarmaCars | Y | `ch/0019_0020_integration.md`, mig `0019`, `0020` | Take as is; rename CarmaCars nouns. |
| Timing answers as defaults (16) | Copy from CarmaCars | A | mig `0025` (`booking_min_notice_minutes`, `turnaround_buffer_minutes`, `take_deposit_lead_minutes`, `app.add_opening_minutes`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Vehicle classes, deposit tiers, km choices (16) | Copy from CarmaCars | A | mig `0025` (`vehicle_classes`, `vehicle_class_links`, `deposit_tiers`, `km_allowance_choices`, `app.set_vehicle_classes`, `app.rate_card_choices`, `app.set_vehicle_deposit`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Review request hold on problem bookings (16) | Copy from CarmaCars | Y | mig `0025` (`review_request_decisions`, `app.booking_review_problems`, `app.decide_review_request`, trigger `marketing_sends_review_guard`) | Take as is; rename CarmaCars nouns. |
| Staff-proposed booking change and amendment (16) | Copy from CarmaCars | A | mig `0040_operations_gaps` (`app.propose_booking_change`, `app.job_booking_changes`, `app.open_booking_amendment`, `app.sign_booking_amendment`, `app.attach_signed_amendment`), `web/src/features/agreement/amendment.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Add a rental by hand (rules) (16) | Copy from CarmaCars | A | mig `0046`, `0049` (`/admin/bookings/new`, `/va/.../new`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Add-ons catalogue (rules) (16) | Copy from CarmaCars | Y | mig `0066_add_ons` (`addons`, `app.addons_resolve`, `booking_addons`, `booking_line_items.booking_addon_id`) | Take as is; rename CarmaCars nouns. |
| Add-ons on a booking and money (16) | Copy from CarmaCars | Y | mig `0066` | Take as is; rename CarmaCars nouns. |
| Recovery email rules (consent, stops, quiet) (16) | Copy from CarmaCars | Y | mig `0062` (`recovery_emails`, `app.job_booking_recovery`) | Take as is; rename CarmaCars nouns. |
| Pickup fee default (16) | Copy from CarmaCars | Y | mig `0079` | Take as is; rename CarmaCars nouns. |
| Listing gates relaxed (no roadblocks) (16) | Copy from CarmaCars | Y | mig `0070_listing_no_roadblocks` | Take as is; rename CarmaCars nouns. |
| Draft autosave and Unfinished rentals (16) | Copy from CarmaCars | Y | mig `0148_long_rentals_2` (`rental_drafts`), door `ops_read drafts/draft_get`, `ops_do draft_save/draft_close` | Take as is; rename CarmaCars nouns. |
| Merge duplicate renters (16) | Copy from CarmaCars | Y | mig `0148`, door `ops_read renter_duplicates`, `ops_do renter_merge` | Take as is; rename CarmaCars nouns. |
| Offer sign-in link for unconfirmed renters (16) | Copy from CarmaCars | Y | mig `0148` (`app.offer_continue_link`, 0090 link) | Take as is; rename CarmaCars nouns. |
| Staff-made offer housekeeping (16) | Copy from CarmaCars | A | mig `0148` (`app.booking_price_spec`), `deliveryDistance` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Request claim ("I'm answering this") (16) | Copy from CarmaCars | A | mig `0177_one_offer_per_request` (`request_claims`, `app.request_answer_guard`), `f/offers/claim.ts`, suite `99_offer_claims.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| One answer enforced in the database (16) | Copy from CarmaCars | A | mig `0177` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Sales wait before answering (16) | Copy from CarmaCars | A | mig `0177`, Program settings > Booking requests and offers | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Why the answer buttons are off (16) | Copy from CarmaCars | A | `ch/2026-10-28-sales-request-answer`, `f/offers/claim.test.ts`, e2e `sales-request-offer.spec.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Sales opens a booking waiting for payment (16) | Copy from CarmaCars | A | mig `0184_sales_sees_pending_payment` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Amounts typed before or after tax (16) | Copy from CarmaCars | A | mig `0175_tax_included_prices` (`app.price_lines.rate_sheet_rental_cents`, `app.price_quote` staff options, `price_tax` included/plus from 0112), `f/sales/taxIncluded.ts`, `TaxModeToggle.tsx` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Discounts apply to the rental charge only (16) | Copy from CarmaCars | A | mig `0186_esign_no_code_discount_scope` (`app.price_lines`, `app.promo_discount_cents`, `app.preview_extension`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Staff assistant tax-included arguments (16) | Copy from CarmaCars | A | `f/assistant`, `ch/2026-10-27-tax-included-prices` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Bookings list: waiting for payment first (16) | Copy from CarmaCars | A | `ch/2026-10-30-bookings-waiting-for-payment` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Renters complete the agreement's missing details (16) | Copy from CarmaCars | A | mig `0195`, `f/portal/CompleteDetails.tsx`, `renter-details.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Bookings search details (16) | Copy from CarmaCars | A | `app.bookings_search`, door `ops_read bookings_search`, `/staff/bookings`, suite `99_bookings_search.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Review screen mode conversion fix (16) | Copy from CarmaCars | A | `f/sales/taxIncluded.ts` (`convertBoxes`), `f/admin/BookingReview.tsx`, e2e `release-21b.spec.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Send an offer as seven steps (16) | Copy from CarmaCars | A | mig `0250_choices_drive_charges` (SCHEMA_MARKER 0250), `f/offers/{OfferComposer,model}.ts(x)`, `f/admin/BookingReview.tsx`, `f/supply/ManualRentalForm.tsx`, `missingFields` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Requests and offers queue and All bookings rows (16) | Copy from CarmaCars | A | mig `0332`, `0333`, `f/bookings-now/{parts,RequestsQueue,BookingRows}.tsx`, `app.booking_cards` (`ops_read booking_cards`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Duplicate expired requests are archived (16) | Copy from CarmaCars | A | mig `0780` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Filter chips and Requests numbers (16) | Copy from CarmaCars | Y | `ListFilters`, `chipHref`, mig `0741` | Take as is; rename CarmaCars nouns. |
| Change the car before pickup (16) | Copy from CarmaCars | A | mig `0910`, `app.car_change`, `99_r35w_booking_ops.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Sales gets a renter ready (16) | Copy from CarmaCars | A | mig `1106`, `features/booking-page/readiness.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Pay again and Apple Pay note (17) | Copy from CarmaCars | Y | `s/pay-token.ts`, `s/pay-card.ts`, `ch/10-31-pay-again-after-refusal.md`, `ch/10-31-apply-pay-note.md`, `ch/11-04-pay-link-confirms.md` | Take as is; rename CarmaCars nouns. |
| Link outside payment to a booking (17) | Copy from CarmaCars | Y | mig `1081_r35l_stripe_link`, `s/stripe-events.ts`, `ch/11-08-r35-live-map-speed-stripe-link.md` | Take as is; rename CarmaCars nouns. |
| Card payment guard settings (17) | Copy from CarmaCars | Y | mig `0129` (`stripe_moto_enabled`), `0230`, `0262_debit_deposit`, `0750`, `2650`, `s/pay-card.ts` | Take as is; rename CarmaCars nouns. |
| Issue an approved refund (17) | Copy from CarmaCars | Y | mig `0032` (`app.refund_issue_begin`, `app.refund_issue_finish`, `app.deposit_preview`) | Take as is; rename CarmaCars nouns. |
| Generated documents and who may download (17) | Copy from CarmaCars | Y | mig `0032` (`generated_documents`, `app.pdf_facts`, `app.file_access`, `app.file_record`), routes `/files/<kind>/<record>`, `/d/<token>` | Take as is; rename CarmaCars nouns. |
| Paid before signing (rules) (17) | Copy from CarmaCars | Y | mig `0185_paid_before_signing` | Take as is; rename CarmaCars nouns. |
| Card payment hotfix (extended authorization refusal) (17) | Copy from CarmaCars | Y | `ch/2026-10-30-card-hold-no-extended-authorization`, `s/pay-card.ts`, `i/payments/stripe` | Take as is; rename CarmaCars nouns. |
| Staff pay links take the booking's cards (17) | Copy from CarmaCars | Y | mig `0213`, `s/pay-card.ts` | Take as is; rename CarmaCars nouns. |
| Text first by default (17) | Copy from CarmaCars | Y | mig `0213`, `0212`, `f/offers/model.ts`, `OfferComposer.tsx` | Take as is; rename CarmaCars nouns. |
| Pay link paid in full confirms the booking (17) | Copy from CarmaCars | Y | mig `0260` | Take as is; rename CarmaCars nouns. |
| Booking Money tab: Rental charges and Security deposit (17) | Copy from CarmaCars | A | mig `0582`, `f/money/{BookingMoney.tsx,money-panels.ts}`, e2e `booking-money-panels.spec.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Deposits stay holds, with re-authorize (17) | Copy from CarmaCars | Y | mig `0541`, `f/payments/stripe.ts` | Take as is; rename CarmaCars nouns. |
| Charge the renter and deposit reasons (17) | Copy from CarmaCars | Y | mig `0750`, `f/booking-page/BookingPage.tsx`, `f/money/charge-reasons` | Take as is; rename CarmaCars nouns. |
| Expired deposit holds (17) | Copy from CarmaCars | Y | mig `0750` | Take as is; rename CarmaCars nouns. |
| Debit deposit processing fee (17) | Copy from CarmaCars | Y | mig `0750` | Take as is; rename CarmaCars nouns. |
| Finance countdowns (17) | Copy from CarmaCars | Y | mig `1010`, `app.drr_countdowns` | Take as is; rename CarmaCars nouns. |
| Booking-level agreement versions (18) | Copy from CarmaCars | Y | mig `0542`, `0900` (`app.agreement_changes`), `0154` (`agreement_claim_check`, `esign_strict`, `esign_typed_fallback`, `esign_code_required`, `esign_code_minutes`), `s/signature-lines.ts` | Take as is; rename CarmaCars nouns. |
| Signatures on paper (18) | Copy from CarmaCars | Y | mig `0044` (`paper_signatures`, `app.record_paper_signature`) | Take as is; rename CarmaCars nouns. |
| Signing without crashing: prepare per document, copies as jobs (18) | Copy from CarmaCars | Y | mig `0077`, `/api/sign/prepare`, `/api/jobs/pdf` | Take as is; rename CarmaCars nouns. |
| E-sign steps for every signature (18) | Copy from CarmaCars | Y | mig `0193_esign_everywhere`, `f/signing/{terms,EsignFlow,PackageSignForm,certificate}.ts(x)`, `s/actions/esign.ts`, `s/signing/certified.ts`, email `document_signing_code`, suite `99_esign_everywhere.sql` | Take as is; rename CarmaCars nouns. |
| E-sign one-time code optional (18) | Copy from CarmaCars | Y | mig `0186`, `0154`, `f/signing/EsignFlow.tsx`, `certificate.ts` | Take as is; rename CarmaCars nouns. |
| Edit the agreement (every printed field) (18) | Copy from CarmaCars | Y | mig `0183_staff_docs_insurer_agreement` | Take as is; rename CarmaCars nouns. |
| Agreement wording per booking (Edit the wording) (18) | Copy from CarmaCars | A | mig `0198_agreement_wording`, `booking_clause_overrides`, `agreement_clauses`, `f/agreement/wording.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Payment detail block on invoices (22) | Copy from CarmaCars | Y | mig `1108_r35x_invoices_unreturned` (`cc_pay_*`, `bs_pay_*`, `bs_billing_*`), `0547` (`partner_invoice_*`), `f/insurers`, `f/partner-invoices` | Take as is; rename CarmaCars nouns. |
| Payroll run (22) | Copy from CarmaCars | Y | mig `1503_r35c_payroll` (`va_salary_defaults`, `va_salary_currency`, `payroll_submit`, `payroll_adjust`, `payroll_pay_all`, `my_pay_stubs`), `0165`, `f/payroll`, `/admin/money/field-pay`, `/staff/payroll`, email `staff_pay_statement` | Take as is; rename CarmaCars nouns. |
| Field pay rules (22) | Copy from CarmaCars | Y | mig `0165_field_pay_class_rules_mode` (`field_default_hourly_cents`, `field_overtime_*`, `field_vacation_pay_bps`, `field_shift_max_hours`), `0881_r35t_clock_location` | Take as is; rename CarmaCars nouns. |
| Rates and fees admin functions (22) | Copy from CarmaCars | A | mig `0020` (`app.set_rate_card`, `app.set_vehicle_fee_override`, `app.booking_fee_term`, `app.snapshot_booking_fee_terms`, `app.preview_bulk_rate_change`, `app.apply_bulk_rate_change`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Record a manual payment and void (22) | Copy from CarmaCars | Y | mig `0044` (`app.record_manual_payment`, `app.void_manual_payment`, `manual_payments`), emails `owner_payment_recorded`, `owner_payment_reversed` | Take as is; rename CarmaCars nouns. |
| Pay for add-ons online (no card on file) (22) | Copy from CarmaCars | Y | mig `0079` | Take as is; rename CarmaCars nouns. |
| No HST on the owner Insurance Fee or Registration Fee (22) | Copy from CarmaCars | Y | mig `0873`, `0874`, `1105` | Take as is; rename CarmaCars nouns. |
| Task rules and queues (26) | Copy from CarmaCars | Y | mig `0020` (`task_rules`, `quick_replies`, `app.raise_task`, `app.complete_task`, `app.snooze_task`, `app.wake_tasks`, `app.escalate_task`, views `work_queue`, `va_*_queue`, `admin_queue`) | Take as is; rename CarmaCars nouns. |
| Guided To do prompts (26) | Copy from CarmaCars | Y | mig `0078` | Take as is; rename CarmaCars nouns. |
| Staff assistant: model, tools and confirm flow (26) | Copy from CarmaCars | Y | mig `0080`, `web/src/features/assistant/tools.ts`, `api/staff/assistant` | Take as is; rename CarmaCars nouns. |

### Rows in R3

| Inventory row (section) | Status | Mark | CarmaCars files to open | What to build or change here |
|---|---|---|---|---|
| Usage-based degrade to saved copy (1) | Copy from CarmaCars | Y | mig `1860_r35g3_seo_loop`, `l/edge/page-cache.ts` | Worker and Cloudflare usage counters, as CarmaCars (`cf-analytics`) |
| Usage guard (3) | Copy from CarmaCars | Y | mig `0080_usage_guard_assistant`, `0221_usage_alert_texts`, `0320_owner_todo_usage_noise`, `0323_usage_alerts_in_app`, `f/usage`, `wf/usage.yml`, `web/scripts/cf-usage.mjs`, `api/jobs/usage`, `/admin/settings/usage` | Ledger for AI, email, maps; arrives with AI features |
| Account merge (4) | Copy from CarmaCars | Y | mig `0955_r35y_account_merge`, email `renter_accounts_merged` | Port `0955` and email `renter_accounts_merged` |
| SSRF guard on partner feeds/photos (5) | Copy from CarmaCars | Y | `ch/11-11-r35-security-audit.md`, `s/drive-import.ts` | When any outside URL is fetched (photo import, feeds) |
| Google OAuth sign-in (6) | Copy from CarmaCars | Y | `s/oauth-sign-in.ts`, `l/auth/oauth.ts`, `app/auth/{oauth,callback}` | Port `s/oauth-sign-in.ts`, `l/auth/oauth.ts` |
| Phone sign-in by SMS code (6) | Copy from CarmaCars | Y | mig `0091_phone_sign_in`, `s/auth-sms.ts`, `api/webhooks/auth-sms`, `sa/phone-auth.ts` | SMS code sent through the hub comms gateway on the shared line |
| Sign-in settings (6) | Copy from CarmaCars | Y | `s/sign-in-settings.ts` | Port `s/sign-in-settings.ts` |
| OAuth server + MCP connector (6) | Copy from CarmaCars | Y | `api/oauth/*`, `/oauth/authorize`, `api/mcp`, `f/api-access`, mig `0562_api_access`, `0732_connector_admin_actions`, `0810_r34o_book_now_connector`, `1156_r35g_connector_admin_ops`, `1873_r35gaps4_connector_claim_files` | Port `api/oauth/*`, `api/mcp`, `0562`, `0732`; tools named for this business |
| API keys (bearer) (6) | Copy from CarmaCars | Y | mig `0562_api_access`, `sa/api-access.ts` | Port `0562`, `sa/api-access.ts` |
| Partner portal (no sign-in key link) (7) | Copy from CarmaCars | A (KOL/affiliates) | `/partners/portal/[id]/[key]`, `app/partner-widget/[partner]`, `app/partner-feed/[partner]`, `s/referral/portal.ts` | KOLs, launchpads and affiliates see their referrals by keyed link |
| Site search (header) (8) | Copy from CarmaCars | Y | `f/search`, `api/search/{index,mine}`, mig `0561_site_search`, `/admin/search` | Port `f/search`, `api/search/{index,mine}`, `0561` |
| Email volume pacing (9) | Copy from CarmaCars | Y | mig `0583_email_volume`, `ch/11-06-email-volume.md` | Port `0583` with campaigns |
| Inbound email (9) | Copy from CarmaCars | Y | `infra/cloudflare/email-forwarder/worker.js`, `l/platform/inbound-email.ts`, `api/inbound/{ask,turo}` | Port `infra/cloudflare/email-forwarder/`, `l/platform/inbound-email.ts`, `api/inbound/ask` |
| Web push + native push (9) | Copy from CarmaCars | Y | `f/push`, `l/push/{webpush,fcm}.ts`, `s/push.ts`, `api/jobs/push`, mig `0300_push_notifications`, `0463_customer_push_topics`, `0523_alert_prompts_app_links`, `scripts/deploy/vapid.sh` | Port `f/push`, `l/push/webpush.ts`, `0300`, `vapid.sh` |
| Customer push topics (9) | Copy from CarmaCars | Y | mig `0463_customer_push_topics` | Port `0463` |
| Comeback emails (9) | Copy from CarmaCars | Y | emails `renter_comeback_1w`, `renter_comeback_1m` | Port `renter_comeback_1w`, `renter_comeback_1m` |
| Site Call button (Twilio bridge) (10) | Copy from CarmaCars | A | `s/twilio-call.ts`, `f/phone/twilio.ts`, `api/webhooks/twilio/[leg]`, mig `0970_r35z_roles_alerts`, `1880_r35_call_recordings` | Twilio bridge from the hub with the shared number as caller ID (SHARED_TODO) |
| Live chat (10) | Copy from CarmaCars | Y | `f/chat`, `s/chat.ts`, `api/chat`, mig `0060_live_visitors_chat`, `0100_games3_chat_greeting`, `0370_live_chat_ai_autoclose`, email `renter_chat_transcript`, `staff_chat_waiting` | Port `f/chat`, `s/chat.ts`, `api/chat`, `0060`, `0370`, emails `renter_chat_transcript`, `staff_chat_waiting` |
| Meta messaging (Messenger, Instagram, WhatsApp) (10) | Copy from CarmaCars | Y | `i/meta-messaging.ts`, `api/webhooks/meta`, mig `2110_r36x_auto_replies` | Port `i/meta-messaging.ts`, `api/webhooks/meta` |
| AI auto-replies on all channels (10) | Copy from CarmaCars | A | `f/auto-reply/{faq.ts,AutoReplies.tsx}`, `s/auto-reply.ts`, `api/inbound/ask`, mig `2110_r36x_auto_replies`, `2515_r40_go_live_settings` | Port `f/auto-reply`, `s/auto-reply.ts`, `2110`; answers from this business's FAQ |
| LLM adapter (Workers AI) + fake (11) | Copy from CarmaCars | Y | `i/llm/{workers-ai,fake,index}.ts` | Port `i/llm/*` |
| AI budget by feature (11) | Copy from CarmaCars | Y | mig `0133_ai_budget_and_assistant_tools`, `i/ai/{guard,paused}.ts` | Port `0133`, `i/ai/{guard,paused}.ts` |
| Claude connector (MCP) (11) | Copy from CarmaCars | Y | `api/mcp`, mig `0562`, `0732`, `0810`, `1156`, `1873` | With the OAuth server row |
| AI chat answers (11) | Copy from CarmaCars | Y | `s/chat.ts`, mig `0370` | With live chat |
| AI auto-replies (11) | Copy from CarmaCars | A | `s/auto-reply.ts` | With live chat |
| AI lead intent reading (11) | Copy from CarmaCars | A (chain, budget, launch date) | `s/intent-ai.ts`, mig `1506_r35c_lead_intent`, `1703_r35fix_intent_channels` | Port `s/intent-ai.ts`, `1506`, `1703` |
| AI image editing (11) | Copy from CarmaCars | A (promo art) | `i/photos/{gemini,cloudflare,local}.ts`, mig `0990`, `2100`, `2200`, `2400`, `2690` | Promo art for client campaigns (internal use) |
| AI social video (11) | Copy from CarmaCars | Y | `f/social/video.ts`, `api/social/video`, mig `2210` | Short videos for TokenRocket's own socials |
| AI SEO writing queue (11) | Copy from CarmaCars | Y | `web/scripts/seo-queue.mjs`, `wf/seo-queue.yml`, `s/seo-job.ts`, mig `1860_r35g3_seo_loop` | Port `seo-queue.mjs`, `s/seo-job.ts`, `1860` (run in the tick, not a scheduled workflow, spec D9) |
| One-click visitor actions (12) | Copy from CarmaCars | A | mig `0086` | Port `0086` actions (invite to chat needs live chat) |
| Live map (12) | Copy from CarmaCars | A | `f/live-map`, `/admin/live-map`, `api/staff/live-map`, `web/scripts/live-map/`, mig `0242`, `0311`, `1064`, `1080` | Visitors worldwide (not a GTA map) Admin only, always dark, two-step sign-in (`0242`, `0243`, `0311`); the early GTA-only description is superseded. |
| Search terms x places (programmatic) (13) | Copy from CarmaCars | A (<chain> token launch) | `f/places`, `/car-rental/[slug]/[place]`, mig `0095`, `0098`, `0115`, `0522`, `1102`, `2402` | `/<service>/<chain>` pages (token launch on Solana, community growth on Base); no city pages |
| Region and scope switches (13) | Copy from CarmaCars | Y | mig `2350_r37_seo_market`, `2402_r40_seo_scope`, `2403` | Port `2350`, `2402`, `2403` |
| SEO data loads (13) | Copy from CarmaCars | A (chain data) | `web/scripts/{seo-data,seo-import}.mjs`, `web/scripts/seo-photos/`, `wf/seo-data.yml`, `seo-import.yml`, `seo-photos.yml`, mig `0149`, `2001` | Chain facts from free public sources with attribution |
| Page families (13) | Copy from CarmaCars | A (events/conferences) | `f/{events,airports,rent-vs-own}`, `/events`, `/airport-car-rental`, `/body-shop`, `/detailing`, mig `2003`, `0121`, `0123` | Events and conferences pages (web3 events, launch calendars) |
| Longer pages from real data (13) | Copy from CarmaCars | Y | mig `1100_r35m_seo_depth`, `2000_r36s_positive_copy_demand_steer` | Port `1100`, `2000` rules |
| Reviews on SEO pages (13) | Copy from CarmaCars | Y | mig `2002_r36s_reviews_everywhere`, `web/src/components/Reviews.tsx` | Port `2002`, `Reviews.tsx`; `kit/seo` `reviews-ld.ts` only with real reviews |
| Writing kit (13) | Copy from CarmaCars | Y | `f/kit`, `ch/10-24-writing-kit.md` | Port `f/kit` |
| SEO batches doc (13) | Copy from CarmaCars | Y | `docs/seo-batches.md`, `seo/batches` | Port `docs/seo-batches.md` |
| Discount games (customer) (14) | Copy from CarmaCars | A | `f/games`, `api/games`, mig `0069`, `0081`, `0100`, `0101`, `0170`, `0171`, `0172`, `0176`, `0353`, emails `renter_game_code*`, `/staff/game-leads` | Port `f/games`, `api/games`, `0069` to `0353`, emails `renter_game_code*`, `/staff/game-leads` Defaults per `0081`: first game after 1 car page or 15 seconds; the 14-day dismissed wait is gone (`game_dismiss_days` keeps the drawn prize 14 days). |
| Phone number box (gate) (14) | Copy from CarmaCars | A | `f/phone-gate`, `api/phone-gate`, mig `0280`, `0490` | Port `f/phone-gate`, `0280`, `0490` |
| Exit intent (14) | Copy from CarmaCars | Y | mig `0101` | Port `0101` |
| Greeting by name (14) | Copy from CarmaCars | Y | mig `0324`, `ch/11-06-greeting-name.md` | Admin To do greeting name only (Settings > My profile stores `users.greeting_name`, mig `0324`); it is not a returning-visitor greeting (that is `0100`/`0060`, see Live chat). |
| Referral/partner links (14) | Copy from CarmaCars | Y | `app/r/[code]`, `app/p/[code]/[slug]` | `/r/<code>` for KOL and affiliate referrals |
| PWA manifest + install (14) | Copy from CarmaCars | Y | `app/manifest.webmanifest`, `app/app` | Port `app/manifest.webmanifest` |
| Guides on the public site (14) | Copy from CarmaCars | Y | `/guides`, `/guides/[slug]` | Web3 launch guides as content marketing |
| Email campaigns (15) | Copy from CarmaCars | Y | `f/marketing-emails`, `/admin/marketing/emails`, `/staff/marketing/emails`, mig `2520`, `2521`, emails `marketing_weekly`, `marketing_new_vehicle` | Port `f/marketing-emails`, `2520`, `2521`, `marketing_weekly`, `marketing_new_vehicle` |
| Social scheduler (15) | Copy from CarmaCars | Y | `f/social/SocialQueue.tsx`, `/admin/marketing/social`, `/admin/settings/meta-publishing`, `i/meta.ts`, mig `2220` | TokenRocket's own X, Instagram, TikTok, LinkedIn queue |
| Short social video (15) | Copy from CarmaCars | Y | `f/social/ShortVideo.tsx`, mig `2210` | From case-study images |
| Promo codes + expiry (15) | Copy from CarmaCars | Y | mig `0161`, emails `renter_promo_expiry_*` | Port `0161`, `renter_promo_expiry_*` |
| My discounts (15) | Copy from CarmaCars | Y | mig `2423`, `/account/rewards` | Port `2423`, `/account/rewards` |
| Reviews: requests (15) | Copy from CarmaCars | Y | `f/reviews`, `api/jobs/reviews`, `/review/[token]`, mig `0146`, `1870`, emails `renter_review_*` | Port `f/reviews`, `api/jobs/reviews`, `/review/[token]`, `0146`, `1870`, `renter_review_*` |
| Reviews: Google sync + outside reviews (15) | Copy from CarmaCars | Y | `s/reviews/google.ts`, `api/google/reviews/*`, `sa/outside-reviews.ts`, `api/review-photo`, mig `2002`, `/admin/reviews`, `/staff/reviews` | Port `s/reviews/google.ts`, `api/google/reviews/*`, `sa/outside-reviews.ts` |
| Review helper for staff (15) | Copy from CarmaCars | Y | `sa/review-helper.ts`, `/staff/review-requests`, `/staff/review/[number]` | Port `sa/review-helper.ts`, `/staff/review-requests` |
| Event pages for marketing (15) | Copy from CarmaCars | A | `/admin/marketing/events` | Port `/admin/marketing/events` |
| Extensions (16) | Copy from CarmaCars | A (scope add) | `/account/bookings/[number]/extend`, mig `0480`, `0482`, `1201`, emails `renter_extension_*` | Scope add-on offers for live projects |
| Long rentals + monthly (16) | Copy from CarmaCars | A (retainers) | mig `0139`, `0148`, `0331` | Monthly retainers with recurring invoices |
| Partner invoices (22) | Copy from CarmaCars | A | `f/partner-invoices`, `api/partner-invoice/[token]`, `api/staff/partner-invoice`, mig `0547`, email `partner_invoice` | KOL and launchpad commission invoices |
| Referral partners (24) | Copy from CarmaCars | A (KOLs, launchpads) | `f/referral`, `f/referral-agreement`, `/admin/referral-partners`, `app/admin/referral-partners/[id]/flyer`, `/partners/body-shops`, `/partners/tow-trucks`, mig `0164`, `2361`, `2424` | KOLs, launchpads, agencies: commission % or flat, sourced-by credit |
| Usage guard + degrade (29) | Copy from CarmaCars | Y (hub watchdog, business signatures) | mig `0080`, `1860` | With usage guard |
| Photos stuck in processing (29) | Copy from CarmaCars | Y (hub watchdog, business signatures) | mig `2372`, `2450` | With AI image editing |
| Account merge (29) | Copy from CarmaCars | Y (hub watchdog, business signatures) | mig `0955` | With account merge |
| Retention windows as settings (3) | Copy from CarmaCars | Y | mig `0024_gap_fixes` (`housekeeping_hour`, `rate_limit_keep_hours`), `0060` (`visitor_events_keep_days`, `chat_keep_days`), `0118` (`visitor_sessions_keep_days`, `visitor_daily_keep_days`), `0085` (`phone_keep_months`), `0173` (`hiring_retention_months`), `0063` (`turo_email_keep_days`), `0585` (`hiring_ai_video_days`), `0022` (`form_submitted_keep_days`, `form_draft_days`), `api/jobs/purge` | Take as is; rename CarmaCars nouns. |
| Database size and usage thresholds (3) | Copy from CarmaCars | Y | mig `0104_audit3_fixes`, `0095_local_seo_places`, `0097`, `0320`, `0324`, `0080` (`usage_alert_max_emails`), `0043` (`notify_cap_warn_bps`), `1860` (`usage_cached_pct`), `f/usage` | Take as is; rename CarmaCars nouns. |
| Usage guard ledger and per-service rules (0080 defaults) (3) | Copy from CarmaCars | Y | mig `0080_usage_guard_assistant`, `.github/workflows/usage.yml` | Take as is; rename CarmaCars nouns. |
| Usage figures for a self-hosted server (3) | Copy from CarmaCars | Y | mig `0194_self_hosted_usage_safeupdate` | Take as is; rename CarmaCars nouns. |
| Usage banners in money (3) | Copy from CarmaCars | Y | mig `0320`, `0322`, `0323` (`app.usage_money`, `app.usage_quiet`), `f/usage/cloudflare.ts` (workersInvocationsAdaptive `cpuTimeUs`), `supabase/tests/99_owner_todo_usage_noise.sql`, `60_usage_guard_assistant.sql` | Take as is; rename CarmaCars nouns. |
| Sign-in method settings (6) | Copy from CarmaCars | Y | mig `0091`, `0019` (`require_staff_two_step`), `s/sign-in-settings.ts`, `/admin/settings` | Take as is; rename CarmaCars nouns. |
| API access limits (6) | Copy from CarmaCars | Y | mig `0562_api_access` (`api_access_enabled`, `api_calls_per_minute`), `0216` (`channel_feed_hourly_max`), `s/job-auth.ts`, `sa/api-access.ts`, `f/api-access` | Take as is; rename CarmaCars nouns. |
| Phone sign-in: hook, intent and linking rules (6) | Copy from CarmaCars | Y | mig `0091_phone_sign_in`, `web/src/features/auth/sms-hook.ts`, `web/src/server/actions/phone-auth.ts` | Take as is; rename CarmaCars nouns. |
| Claude connector: previews then confirms (6) | Copy from CarmaCars | Y | mig `0732`, `f/api-access/tools.ts`, `tests/e2e/mcp-connector.spec.ts` | Take as is; rename CarmaCars nouns. |
| Self-hosted fonts, no third-party requests (8) | Exists: keep (next/font already self-hosts the fonts at build) | Y | `web/src/app/fonts.ts`, `web/src/fonts/` | Take as is; rename CarmaCars nouns. |
| Emails carry no numbered-company name (9) | Copy from CarmaCars | A | `emails/src/brand.mjs`, `emails/src/layout.mjs`, `emails/check.mjs`, mig `0023` (`notify_photo_base_url`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Email cap protects sign-in emails (9) | Copy from CarmaCars | Y | mig `0043_email_cap` (`app.auth_emails_today`, `app.outbox_defer`, `app.email_usage`, `notify_class_limits`, `notify_cap_warn_bps`), `supabase/functions/send-outbox` | Take as is; rename CarmaCars nouns. |
| Statement and invoice emails with PDFs (9) | Copy from CarmaCars | Y | mig `0032_pipeline_documents`, `0033_gap_close` (`app.statement_mail_due`, `app.statement_mail_release`, `app.outbox_file_refs`, `app.send_insurer_invoice_email`), `web/src/server/statement-mail.ts`, `/api/jobs/statements` | Take as is; rename CarmaCars nouns. |
| No typed days or amounts in emails (9) | Copy from CarmaCars | Y | mig `0051` (`app.ntf_setting_words`), `supabase/seed/0051_gen_catalogue.mjs` | Take as is; rename CarmaCars nouns. |
| AI auto-reply settings (10) | Copy from CarmaCars | Y | mig `2110_r36x_auto_replies` (`auto_reply_*`), `2515_r40_go_live_settings`, `2751_r43_auto_reply_after_staff`, `s/auto-reply.ts`, `f/auto-reply`, `api/webhooks/meta` | Take as is; rename CarmaCars nouns. |
| Live chat staff handling and settings (10) | Copy from CarmaCars | Y | mig `0060` | Take as is; rename CarmaCars nouns. |
| AI feature switches and daily limits (11) | Copy from CarmaCars | Y | mig `0133_ai_budget_and_assistant_tools` (`ai_assistant_reserve_bps`, `ai_background_bps`, `ai_release_hour`), `0370` (`ai_live_bps`), `0060`, `0061`, `0032`, `0042`, `0085`, `0290`, `0560`, `s/intent-ai.ts` | Take as is; rename CarmaCars nouns. |
| AI model choice as a setting (11) | Copy from CarmaCars | Y | mig `0042` (`ai_vision_model`, `ai_vision_fallback_model`), `0060` (`chat_ai_model`), `0380` (`hiring_ai_transcribe_model`), `0990` (`listing_showroom_ai_model`), `2110` (`auto_reply_model`), `0080` (`assistant_claude_model`) | Take as is; rename CarmaCars nouns. |
| Live chat assistant: model, tools, guardrails, budget (11) | Copy from CarmaCars | Y | mig `0060`, `web/src/features/chat/guardrails.ts`, `/api/chat` | Take as is; rename CarmaCars nouns. |
| Live chat assistant budget and cheaper replies (11) | Copy from CarmaCars | Y | mig `0370`, `0371`, `s/chat.ts`, `f/chat/{reply-path,guardrails}.ts`, suites `99_live_chat_autoclose.sql`, `85_ai_budget_assistant_tools.sql` | Take as is; rename CarmaCars nouns. |
| Short social video details and post scheduler (11) | Copy from CarmaCars | Y | mig `2210`, `2220` | Take as is; rename CarmaCars nouns. |
| Live visitor staff view and one-click actions (12) | Copy from CarmaCars | Y | mig `0086` (`app.ops86`, `/api/staff/live`) | Take as is; rename CarmaCars nouns. |
| Service synonyms: 'Also searched as' (13) | Copy from CarmaCars | A (services) | mig `2402_r40_seo_scope`, `2403`, `l/edge/`, `custom-worker.ts`, `ch/11-12-r40*` | Adapt: services; rename CarmaCars nouns. |
| Comparison and 'renting vs owning' pages (13) | Copy from CarmaCars | A (compare vs agencies) | `app/rent-vs-own`, `f/rent-vs-own`, `f/seo`, mig `2003_r36s_page_families`, `1204`, `ch/11-11-r36-seo-growth.md` | Adapt: compare vs agencies; rename CarmaCars nouns. |
| Landing pages (places and uses) (13) | Copy from CarmaCars | Y | mig `0061`, `0068_seo_speed`, `web/scripts/content/seo-content.json` | Take as is; rename CarmaCars nouns. |
| Vehicle pages data sources and trims (13) | Copy from CarmaCars | Y | mig `0097` (first written as 0092) | Take as is; rename CarmaCars nouns. |
| Vehicle page tree, tiers and switches (13) | Copy from CarmaCars | Y | mig `0097`, `web/src/features/vehicles/` | Take as is; rename CarmaCars nouns. |
| Place pages mechanics (13) | Copy from CarmaCars | Y | mig `0095`, `web/src/features/places/` | Take as is; rename CarmaCars nouns. |
| Place request leads (13) | Copy from CarmaCars | Y | mig `0095` | Take as is; rename CarmaCars nouns. |
| Extra rental search terms (13) | Copy from CarmaCars | Y | mig `0098` | Take as is; rename CarmaCars nouns. |
| Arranged mechanical work on per-car pages (13) | Copy from CarmaCars | Y | mig `0123` | Take as is; rename CarmaCars nouns. |
| Every page in search and sitemap lastmod (13) | Copy from CarmaCars | Y | mig `1100`, `docs/runbooks/release.md`, `features/seo/lastmod.ts` | Take as is; rename CarmaCars nouns. |
| 01 Motors comparison pages (13) | Copy from CarmaCars | Y | mig `1102`, `app.vpage_terms` | Take as is; rename CarmaCars nouns. |
| Turo-search landing pages (13) | Copy from CarmaCars | Y | mig `2003` | Take as is; rename CarmaCars nouns. |
| SEO page families: events, airports, tracker, rent vs own, parking (13) | Copy from CarmaCars | Y | mig `2003`, `2004`, `2001` | Take as is; rename CarmaCars nouns. |
| Discount game settings (14) | Copy from CarmaCars | Y | mig `0069_discount_games` (`game_*`), `0081`, `0094`, `0172`, `0176`, `0353`, `f/games` | Take as is; rename CarmaCars nouns. |
| Phone-number box limits (14) | Copy from CarmaCars | A (enquiry form) | mig `0280_phone_gate`, `0490_phone_gate_four_photos` (`phone_gate_*`), `sa/phone-gate.ts`, `api/phone-gate` | Adapt: enquiry form; rename CarmaCars nouns. |
| Contact-capture follow-up (14) | Copy from CarmaCars | Y | mig `0090_contact_capture` (`capture_*`), `0320` (`capture_followup_days`), email `renter_continue_request` | Take as is; rename CarmaCars nouns. |
| Live chat settings (14) | Copy from CarmaCars | Y | mig `0060` (`chat_*`), `0100` (`chat_greeting_topic_text`), `0370` (`chat_auto_close_minutes`), `2751_r43_auto_reply_after_staff` (`auto_reply_after_staff_minutes`) | Take as is; rename CarmaCars nouns. |
| Game prizes, draw and code rules (14) | Copy from CarmaCars | A | mig `0069_discount_games` (`game_prizes`, `game_claims`, `game_plays`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| When the game shows and what it never does (14) | Copy from CarmaCars | A | mig `0069`, `web/src/features/games/rules.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Game claim lead, task, emails, retention (14) | Copy from CarmaCars | A | mig `0069`, `/admin/leads`, `/va/game-leads`, `/admin/settings/discount-games` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Game timing, re-show and booking-form offer rules (14) | Copy from CarmaCars | A | mig `0081_games_timing_booking` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Card pack game, rare prizes and the prize table (14) | Copy from CarmaCars | A | mig `0081` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Address lookup fills the parts in admin forms and abroad (14) | Copy from CarmaCars | A | `address-parts.ts`, `api/address`, `api/address/place`, `address-autofill.spec.ts` (17 fields) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Address lookup gives the parts (14) | Copy from CarmaCars | A | mig `0130`, `maps/google.test.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Saved game prize pops up once a visit (14) | Copy from CarmaCars | A | mig `0176_games_repop_play_again`, `f/games/{rules,GameGate,GamePopup}`, `games.css` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Play again keeps the better prize (14) | Copy from CarmaCars | A | mig `0176` (`app.game_start_core`, `app.game_prize_value`, `app.game_keep_better`, `app.server_game_claim` refuses a closed play `kept_other`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Discount game visit rules and Preview (14) | Copy from CarmaCars | A | mig `0353`/`0100` settings, `f/games/rules.ts`, e2e `games-0100.spec.ts`, `games-preview.spec.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Canadian address database (14) | Copy from CarmaCars | Y | mig `2120`, `integrations/maps/address-book.ts` | Take as is; rename CarmaCars nouns. |
| Marketing email schedule and volume (15) | Copy from CarmaCars | Y | mig `2520_r41_marketing_everyone` (`marketing_weekly_dow`, `_hour`, `_cars`, `marketing_new_vehicle_enabled`, `marketing_auto_volume`, `marketing_transactional_reserve`), `2560`, `2570`, emails `marketing_weekly`, `marketing_new_vehicle`, `api/unsubscribe`, `/admin/marketing/emails` | Take as is; rename CarmaCars nouns. |
| Social video and post settings (15) | Copy from CarmaCars | Y | mig `2210_r36b_social_video` (`social_video_*`), `2220`, `0167` (`ads_rate_change_bps`, `ads_social_drafts_enabled`), `f/social` | Take as is; rename CarmaCars nouns. |
| Review programme settings (15) | Copy from CarmaCars | Y | mig `0146_review_requests` (`review_*`), `0061` (`google_review_delay_days`), `1870_r35gaps4_review_preask`, emails `renter_review_ask`, `renter_review_reminder`, `renter_review_final`, `renter_review_preask`, `renter_trip_checkin`, `renter_google_review_request` | Take as is; rename CarmaCars nouns. |
| Google review request email (15) | Copy from CarmaCars | Y | mig `0061`, email `renter_google_review_request` | Take as is; rename CarmaCars nouns. |
| Promo code end dates and reminders (15) | Copy from CarmaCars | Y | mig `0161_promo_code_expiry` (`promo_reminders`, `app.promo_reminders_run`, `app.promo_code_problem`, `public.server_my_promo_codes`), suite `99_promo_expiry.sql` | Take as is; rename CarmaCars nouns. |
| Calendar link in the confirmation email and Apple Wallet pass (15) | Copy from CarmaCars | Y | mig `0215_booking_calendar_wallet`, `f/wallet/pkpass.ts`, `f/portal/booking-ics.ts`, `api/booking-ics/[token]` | Take as is; rename CarmaCars nouns. |
| Long rental settings (16) | Copy from CarmaCars | A (retainers) | mig `0139_long_rentals` (`long_rental_*`, `staff_may_edit_*`), `1066_r35k_same_rate_fixed_plan`, `0331`, `0148` | Adapt: retainers; rename CarmaCars nouns. |
| Payment plans (pay every) (16) | Copy from CarmaCars | A | mig `0330` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Replaced by / Replaces notes (16) | Copy from CarmaCars | A | mig `0810` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Referral partner commission rules (24) | Copy from CarmaCars | Y | mig `0164`, `2361_r38_partner_commission`, `2424_r40_partner_sourced_by_in_person`, `0547`, `f/partner-invoices`, `/p/<partner>` | Take as is; rename CarmaCars nouns. |
| Referral partner sign-up, link and attribution (24) | Copy from CarmaCars | A | mig `0164_referral_partners` (`referral_partners`, `app.resolve_referrer`, `public.server_referral_partner_signup`), `/admin/referral-partners/<id>/flyer` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Referral partner kickback ledger (24) | Copy from CarmaCars | A | mig `0164`, `referral_partner_payouts`, Admin tabs Partners / Kickbacks / Payments made | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |

### Rows in R4

| Inventory row (section) | Status | Mark | CarmaCars files to open | What to build or change here |
|---|---|---|---|---|
| Audits as records (2) | Copy from CarmaCars | Y | `docs/audit/`, mig `0034_audit_fixes`, `0035_launch_audit`, `0079_audit_fixes`, `0104_audit3_fixes` | Security and launch audit as a doc, fixes as a migration |
| Google Maps daily caps (3) | Copy from CarmaCars | Y | mig `0113_maps_daily_cap`, `i/maps/{budget,address-book}.ts` | Only if address autofill uses Google Places for global clients |
| CPU and storage trimming (3) | Copy from CarmaCars | Y | mig `0076_cpu_and_storage`, `docs/sql/2026-10-21-audit-compaction.sql` | Audit-log compaction once volume exists |
| Data retention purge (4) | Copy from CarmaCars | A (KYC if any) | `api/jobs/purge`, mig `0071_coverage_proof`, `0121_retention_auto_services` | KYC files only, if KYC is turned on |
| Security audit release (5) | Copy from CarmaCars | Y | mig `1600_r35sec_hardening`, `ch/11-11-r35-security-audit.md` | Run the `1600_r35sec_hardening` checklist against this repo |
| Investor portal (7) | Copy from CarmaCars | A (token-raise backers) | `web/src/app/investor/*`, `f/investor`, mig `0031_staff_investor_portals`, `0150_owner_investor_portal_design` | Token-raise backers; off by default (OPEN_QUESTIONS) |
| Address autofill (8) | Copy from CarmaCars | A (global clients) | `f/addresses`, `api/address`, `api/address/place`, `wf/addresses.yml`, `web/scripts/addresses/load.mjs`, mig `2120_r36x_ca_addresses` | Free-text international address; Canadian autofill only for Canadian clients |
| Guide/guides links in emails (9) | Copy from CarmaCars | A | mig `0681_licence_link_emails` | Port `0681` pattern |
| Staff assistant (floating) (11) | Copy from CarmaCars | A | `f/assistant`, `s/assistant.ts`, `api/staff/assistant`, mig `0080`, `0133`, `0810` | Port `f/assistant`, `s/assistant.ts`; change cards for this business's actions |
| Vision: document/permit/licence reading (11) | Copy from CarmaCars | A (KYC docs) | `i/vision/{gemini,workers-ai}.ts`, `s/licence-read.ts`, `api/permit/read`, `api/vin/read`, `api/staff/vision`, mig `0290`, `0602`, `0042` | KYC document read, only if KYC is turned on |
| AI guide rewrite (11) | Copy from CarmaCars | Y | `api/jobs/guide-rewrite` | With guides |
| Risk-style flags (existing) (12) | Copy from CarmaCars | A (KYC/AML) | `f/licence/LicenceChecks.tsx`, mig `2300`, `0230`, `0155`, `0040`, `0441` | One risk panel per person (new, inventory 30) |
| Sales work modes (12) | Copy from CarmaCars | A | mig `0174`, `1106`, `1107`, `/staff/sales-start` | Port `0174`, `1106`, `1107` |
| Sales leaderboard and KPI scorecards (what exists) (12) | Copy from CarmaCars | Y | see section 20 | Sales leaderboard from the sales dashboard only; no staff points, badges or challenges (not wanted). |
| Partner CRM sync (12) | Copy from CarmaCars | A | `f/partner-crm`, `i/crm`, `api/jobs/partner-crm`, mig `0147` | Only if a partner asks for it |
| Languages (18) (13) | Copy from CarmaCars | Y | `/[lang]/*`, `f/i18n`, `web/scripts/seo-i18n.mjs`, `wf/seo-i18n.yml`, mig `2004`, `2302` | English first; add languages only where client demand exists |
| Investor search traction (13) | Copy from CarmaCars | A | mig `1507` | With the investor portal |
| Marketing photo scenes (15) | Copy from CarmaCars | A | `f/marketing-photos`, `s/marketing-photos.ts`, `api/marketing-photos/[vehicle]`, mig `1053`, `2100` | Case-study cards with live figures |
| Advertising automation (15) | Copy from CarmaCars | A | `f/ads`, `s/ads.ts`, `api/jobs/ads`, `/admin/marketing/ads`, `/admin/marketing/recruit`, mig `0167`, email `owner_recruit_outreach` | Port `f/ads`, `s/ads.ts`, `0167` |
| Listing channels (15) | Copy from CarmaCars | A (directories) | `/admin/marketing/channels`, `api/feeds/[token]`, mig `0216` | Agency directories (Clutch-style) checklist |
| Marketplace/directory sign-ups (15) | Copy from CarmaCars | A | `/admin/marketing/listings` | Port `/admin/marketing/listings` |
| Rewards (loyalty) (15) | Copy from CarmaCars | A | `f/rewards`, `sa/rewards.ts`, `/admin/settings/rewards`, `app/account/rewards/follow/[platform]`, mig `0214`, `1305`, `2421`, email `renter_rewards_expiring` | Repeat-client perks; off by default |
| Investor video (15) | Copy from CarmaCars | A | `web/scripts/investor-video/`, `wf/investor-video.yml`, `docs/investor-video/` | With the investor portal |
| Unverified requests (16) | Copy from CarmaCars | A (KYC) | mig `2300` | "Not started until KYC is approved" only for regions or services that need it |
| Wallet + calendar link (16) | Copy from CarmaCars | Y | `f/wallet`, `s/wallet.ts`, `app/account/bookings/[number]/wallet`, mig `0215` | Calendar link for kickoff |
| ID/licence upload + read (19) | Copy from CarmaCars | A (KYC) | `f/licence`, `s/licence-read.ts`, `sa/driver-licence.ts`, `/account/bookings/[number]/verify`, mig `0602` | KYC upload and read, behind a setting |
| Identity review queue (19) | Copy from CarmaCars | A | `/staff/verify/[number]`, mig `0162`, `0169`, `0780`, emails `renter_identity_*`, `staff_identity_review` | KYC review queue |
| Renter details completion (19) | Copy from CarmaCars | A | mig `0195`, `1110` | Client company and signatory details |
| Daily checks (20) | Copy from CarmaCars | Y | `/staff/checks`, mig `0006` | Delivery team daily checklist |
| Drive photo import (21) | Copy from CarmaCars | Y | `s/drive-import.ts`, `api/jobs/drive-import`, `/admin/vehicles/import-photos`, mig `0760` | Port `s/drive-import.ts`, `0760` |
| Company monthly statement (22) | Copy from CarmaCars | Y | `/admin/reports`, `/admin/money`, mig `0037`, `docs/source/owner_billing_spec.md` | Monthly statement and reports |
| Expenses (22) | Copy from CarmaCars | Y | `/admin/expenses` | Expense log (ad spend, KOL fees) |
| Kickbacks and repair costs in profit (22) | Copy from CarmaCars | A | `/admin/money/kickbacks`, `api/staff/profit-extras`, mig `0581` | Partner commissions in profit per project |
| Finance model sheets (22) | Copy from CarmaCars | A | `f/finance-model`, `s/finance-model.ts`, `/admin/money/model`, `app/admin/money/model/excel`, mig `0420` | Company model |
| Investor register + contracts (23) | Copy from CarmaCars | A | `/admin/investors`, mig `0010`, `0210`, `docs/source/v2_investment.md`, emails `investor_*` | Off by default |
| Investor deck (23) | Copy from CarmaCars | A | `f/deck`, `/investor/deck`, `/admin/investors/deck`, mig `0083`, `0851` | Off by default |
| Live model sheets (23) | Copy from CarmaCars | A | `f/investor-model`, `s/investor-model.ts`, `/investor/model`, mig `0420`, `1850` | Off by default |
| Investor statements + docs + signing (23) | Copy from CarmaCars | Y | `/investor/statements`, `/investor/sign`, `app/investor/statements/year/[year]` | Off by default |
| Investor updates (23) | Copy from CarmaCars | Y | `/investor/updates`, mig `0580` | Off by default |
| Academy (25) | Copy from CarmaCars | Y | `f/academy`, `s/academy.ts`, `/admin/academy`, `/staff/academy`, `api/academy/video`, mig `0207`, `0208`, `0731`, `0802`, `0840`, `0842`, `2301`, `2151` | Core academy at the hub; this business writes its brand path content |
| Role KPIs + scorecards (25) | Copy from CarmaCars | A | `f/kpis`, `/admin/kpis`, `/staff/scorecard`, `/admin/staff/[id]/scorecard`, mig `1504` | Port `f/kpis`, `1504` with this business's KPIs |
| Commissions (25) | Copy from CarmaCars | A | `/admin/money/commissions`, `/staff/my-sales`, mig `0058`, `0059`, `0340`, `1109`, `2330`, emails `staff_commission_*` | Port `/admin/money/commissions`, `0058`, `0059`, `2330` |
| "Stuck?" help (26) | Copy from CarmaCars | Y | `f/help`, `api/help`, mig `0510` | Port `f/help`, `0510` |
| User guides that update themselves (26) | Copy from CarmaCars | Y | `f/guides`, `s/guides.ts`, `docs/guides/{content,src,pdf,portal-facts.md}`, `web/scripts/{guide-*,guides-pdf,seed-guides,portal-facts}.mjs`, `wf/guides.yml`, `guides-pdf.yml`, `api/jobs/guide-*`, `app/guide-pdf/[portal]`, `/admin/settings/guides`, mig `0044`, `0049`, `0050`, `0055`, `0059`, `0168` | Port `f/guides`, `s/guides.ts`, guide scripts; `kit/guides` renderer |
| Google Maps SKU caps as settings (3) | Copy from CarmaCars | Y | mig `0113_maps_daily_cap`, `2120_r36x_ca_addresses`, `l/forms/` | Take as is; rename CarmaCars nouns. |
| Email day limit wording from settings (3) | Copy from CarmaCars | Y | mig `0869`, `0900`, `f/usage` (`cfEmailSentence`) | Take as is; rename CarmaCars nouns. |
| Vision model for notices and plates (11) | Copy from CarmaCars | A | mig `0042` (`app.ai_vision_gate`, `app.ai_call_record`, `ai_vision_*`), `web/src/integrations/vision/`, `POST /api/staff/vision` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Staff commission rules (mechanics) (12) | Copy from CarmaCars | Y | mig `0058_staff_commissions` (`staff_commissions`, `app.commission_retier`, `staff_profiles.commission_bps`), `/admin/money/commissions` | Take as is; rename CarmaCars nouns. |
| Typed prices and price flags (12) | Copy from CarmaCars | Y | mig `0058` | Take as is; rename CarmaCars nouns. |
| Sales remote duties, touches and availability (12) | Copy from CarmaCars | A | mig `0174_sales_work_modes` (`sales_touches`, `sales_availability`, `app.swm_*`), `f/sales/{RemoteDuties,AvailabilityForm,SalesModesAdmin}.tsx` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Sales work mode rules and locked months (12) | Copy from CarmaCars | A | mig `0174` (`app.swm_rate`, `app.swm_snapshot`, `app.commission_retier`, `app.sales_month_progress`, `app.job_commission_month`), `/va/my-sales` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Owner recruitment pipeline follow-ups (15) | Copy from CarmaCars | A | mig `0217_owner_pipeline`, `f/owner-pipeline`, `/admin/marketing/owner-pipeline`, `/staff/owner-pipeline`, suite `99_owner_pipeline.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Renter rewards (CarmaCars Rewards) (15) | Copy from CarmaCars | A | mig `0214_rewards`, email `renter_rewards_expiring`, `/account/rewards`, `f/rewards`, `s/actions/rewards.ts`, suite `99_rewards.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Earlier requests attach on verified email (16) | Copy from CarmaCars | Y | mig `0040` (`app.account_email_verified`, `account_links`) | Take as is; rename CarmaCars nouns. |
| Renter profile changes after verification (19) | Copy from CarmaCars | Y | mig `1110_r35x_renter_dob`, `1302_r35a_secondary_contact`, `s/self-profile.ts` | Take as is; rename CarmaCars nouns. |
| Staff upload a renter's documents (19) | Copy from CarmaCars | Y | mig `0183` | Take as is; rename CarmaCars nouns. |
| Upload choices: camera or photo library (19) | Copy from CarmaCars | Y | `StaffDocUpload`, `r32-b` | Take as is; rename CarmaCars nouns. |
| Identity review count = what is approved (19) | Copy from CarmaCars | Y | mig `0780`, `99_r33l_admin_fixes.sql` | Take as is; rename CarmaCars nouns. |
| What we still need from you (renter checklist) (19) | Copy from CarmaCars | A | mig `1203`, `features/portal/StillNeeded.tsx` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Simple signing packages (21) | Copy from CarmaCars | Y | mig `0049_simple_signing_guide_upkeep` (`signing_packages`, `signing_package_documents`), `web/src/features/person-agreements/model.ts` | Take as is; rename CarmaCars nouns. |
| Why a car is not on the site yet (21) | Copy from CarmaCars | Y | mig `0065` | Take as is; rename CarmaCars nouns. |
| VIN-first entry and decode fallback (21) | Copy from CarmaCars | Y | mig `0082_vin_first_entry`, `web/src/features/vin/` | Take as is; rename CarmaCars nouns. |
| Class inference rules (21) | Copy from CarmaCars | Y | mig `0082`, `0165` | Take as is; rename CarmaCars nouns. |
| After a car is added (hook) and colour reading (21) | Copy from CarmaCars | Y | mig `0082` | Take as is; rename CarmaCars nouns. |
| VIN by barcode or photo (21) | Copy from CarmaCars | Y | mig `0560`, `f/vin/{VinScan.tsx,vin-read.ts}`, `/api/vin/read`, `public/vendor/zxing-wasm-3.1.6` | Take as is; rename CarmaCars nouns. |
| Make the missing angle (21) | Copy from CarmaCars | Y | mig `2200` | Take as is; rename CarmaCars nouns. |
| Listing's first photo: plain, model or flyer (21) | Copy from CarmaCars | Y | mig `2100` | Take as is; rename CarmaCars nouns. |
| Company statement draft job, expenses, chart of accounts, exports (22) | Copy from CarmaCars | Y | mig `0021` (`company_expenses`, `company_expense_categories`, `gl_accounts`, `gl_account_map`, `app.company_statement_csv`, `app.owner_statement_csv`, `app.company_ledger_csv`, `app.job_company_statement_draft`) | Take as is; rename CarmaCars nouns. |
| Test owners and test-notice routing (22) | Copy from CarmaCars | Y | mig `0037`, `0038` (`owners.is_test`) | Take as is; rename CarmaCars nouns. |
| Company statement sections and PDFs (22) | Copy from CarmaCars | Y | mig `0037` (`company_statements.sections`, `app.outbox_attachments`), `/admin/reports` | Take as is; rename CarmaCars nouns. |
| Commission base: what comes off on refunds (22) | Copy from CarmaCars | Y | mig `0079` audit fixes | Take as is; rename CarmaCars nouns. |
| Cancellation refund tiers as settings (22) | Copy from CarmaCars | Y | mig `0079` | Take as is; rename CarmaCars nouns. |
| Card forms opened log (22) | Copy from CarmaCars | Y | mig `0079` | Take as is; rename CarmaCars nouns. |
| Company model forecast engine and actuals job (22) | Copy from CarmaCars | A | mig `0420`, `0421`, `f/finance-model/engine.ts`, `l/xlsx.ts`, `l/zip.ts`, `/admin/money/model`, suite `99_investor_model.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Company statement cash tie for an owner invoice on a not-yet-enrolled car (22) | Copy from CarmaCars | A | mig `0281`, Admin company statements | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Owner debit preview, hold and setup link (22) | Copy from CarmaCars | Y | mig `0584`, ops_read `owner_debit_preview`, action `owner_debit_setup_link`, `tests/e2e/debit.spec.ts` | Take as is; rename CarmaCars nouns. |
| Owner-brought-in commission accrual (22) | Copy from CarmaCars | A | mig `0340`, `app.booking_staff_commission_cents`, `f/sales/Commissions.tsx`, `/admin/money/commissions` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Already paid outside the platform (22) | Copy from CarmaCars | Y | mig `0780`, `record_manual_payment` | Take as is; rename CarmaCars nouns. |
| Investor deck search traction and defaults (23) | Copy from CarmaCars | Y | mig `1507_r35c_investor_search` (`app.gsc_search_daily`, `deck_search_indexed`), `1850_r35g2_sheet_rate`, `web/scripts/gsc-search.mjs`, `f/deck/SearchTraction.tsx`, `f/investor` | Take as is; rename CarmaCars nouns. |
| Investor deck: access, settings and figures (23) | Copy from CarmaCars | A | mig `0083`, `web/src/features/deck/Deck.tsx`, `features.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Investor deck slides, return calculator, print (23) | Copy from CarmaCars | A | `web/src/features/deck/returns.ts`, `web/scripts/deck-shots.mjs` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Deck: how we make money slide (23) | Copy from CarmaCars | A | mig `0094`, `web/src/features/deck/features.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Investor Live sheets (23) | Copy from CarmaCars | A | mig `0420`, `0421_live_model_guides`, `/investor/model`, `f/investor-model/calc.ts`, suite `99_investor_model.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Add an investor (23) | Copy from CarmaCars | A | mig `0210_investor_create`, `f/admin/AddInvestor.tsx`, suite `99_investor_create.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Role KPI targets (25) | Copy from CarmaCars | Y | mig `1504_r35c_role_kpis` (`kpi_*`, `app.role_kpis`, `kpi_board`, `staff_scorecard`), `0057`, `f/kpis`, `f/va/Scorecard.tsx` | Take as is; rename CarmaCars nouns. |
| Academy quiz rules (25) | Copy from CarmaCars | Y | mig `1154_r35g_approval_academy_rebooking` (`academy_read_wpm`, `academy_fail_cooldown_minutes`, `academy_attempts_per_day`, `academy_rapid_seconds`), `0207_academy` (`academy_gate`, `academy_pass_bps`), `2251_no_academy_grace`, `f/academy` | Take as is; rename CarmaCars nouns. |
| Sales remote tiers and first-reply targets (25) | Copy from CarmaCars | A | mig `0058_staff_commissions` (`staff_commission_bps`, `sales_tier_*`), `0174` (`sales_remote_*`), `0177`, `f/sales` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| Academy gate: Welcome page, waivers, guide-driven review (25) | Copy from CarmaCars | Y | mig `0802`, `0840`, `0842`, `f/academy/{gate.ts,GateCard.tsx}`, `supabase/seed/academy/r34.mjs` | Take as is; rename CarmaCars nouns. |
| 'Stuck?' help thresholds (26) | Copy from CarmaCars | Y | mig `0510_marketing_team_and_stuck_help` (`stuck_help_on`, `stuck_idle_minutes`, `stuck_errors`), `f/help` | Take as is; rename CarmaCars nouns. |
| In-portal guides (data, access, PDF) (26) | Copy from CarmaCars | Y | mig `0044_guides_manual_records` (`guides`, `guide_sections`, `guide_reads`, `guide_pdfs`, `app.guide_publish`), `web/src/features/guides/markdown.ts`, `web/scripts/guides-pdf.mjs`, `/<portal>/guide`, `/guide-pdf/<portal>` | Take as is; rename CarmaCars nouns. |
| CI minutes policy (26) | Copy from CarmaCars | Y | `.github/workflows/ci.yml`, `verify.yml`, `docs/ci-minutes.md`, mig `0044` | Take as is; rename CarmaCars nouns. |
| Guide screenshot upkeep (0049) (26) | Copy from CarmaCars | Y | mig `0048`, `0049`, `0050`, `web/scripts/guide-upkeep.mjs` | Take as is; rename CarmaCars nouns. |
| Guide upkeep retry ladder and queue clearing (26) | Copy from CarmaCars | Y | mig `0059_guides_auto_sales_commission_only` (`app.guide_auto_update`), `web/scripts/guide-upkeep.mjs` | Take as is; rename CarmaCars nouns. |

### Existing-site rows (not in the inventory)

Features the current TokenRocket site has that no inventory row covers. All are in R1; none may be dropped. Source: `EXISTING.md`.

| Release | Row | Status | Existing source | What to build |
|---|---|---|---|---|
| R1 | Scroll-driven rocket and star field | Exists: keep | `components/rocket-svg.tsx`, `rocket-controller.tsx`, `star-field.tsx`, `app/page.tsx` | Client island on the home page; GSAP by dynamic import; static rocket with `prefers-reduced-motion`; no layout shift. |
| R1 | Six services content | Exists: upgrade (cards become pages) | `components/sections/services-section.tsx`, layout ItemList JSON-LD | Services table (title, description, outcome); `/services/<slug>` page each with Service JSON-LD; home cards link to them. |
| R1 | Process (Discovery, Strategy, Execution, Scale) and About copy | Exists: keep | `process-section.tsx`, `about-section.tsx` | Same copy, server-rendered. |
| R1 | Enquiry fields: project stage and budget band | Exists: upgrade | `contact-section.tsx` | Lead fields; budget bands and stages as settings; both feed the lead intent score. |
| R1 | Results stats with proof | Exists: upgrade (claims need a source) | `results-section.tsx` | Settings rows with value, label and source note; a stat without a source is hidden. |
| R1 | Telegram contact link | Exists: upgrade | `footer.tsx`, `contact-section.tsx`, JSON-LD `sameAs` | Handle from settings; "Telegram" as a contact channel on the lead. |
| R1 | Compliance copy (not financial advice, no token sales, refused regions) | New | none today | Footer and form notes from settings; copy-lint banned phrases (CLAUDE.md Security). |

### Provided by the Almash hub (this repo only wires the contract)

| Inventory row (section) | Status | Mark | CarmaCars files to open | What to build or change here |
|---|---|---|---|---|
| Self-heal that learns (3) | New: hub provides | Y | `wf/self-heal.yml`, `.github/self-heal/{heal.mjs,runbook.json}`, `l/self-heal/decide.ts`, `docs/runbook-outage.md` | One runbook at the hub; this business adds its signature names to `.github/self-heal/runbook.json` equivalent at the hub |
| Phone line check (3) | New: hub provides | Y | `wf/quo-check.yml` | The hub owns the Quo line |
| Two-step sign-in (TOTP) (6) | New: hub provides | Y | `/two-step`, `/two-step/setup`, `l/auth/totp.ts`, `ch/10-21-passwords-cookies-health.md` | Staff 2FA at the hub (aal2 in the SSO assertion); customer TOTP optional later |
| Phone without SMS (abroad) (6) | New: hub provides | Y | mig `0843_hotfix_contact_phone` | Staff phones live at the hub |
| Staff quiet hours + focus mode (9) | New: hub provides | Y | mig `0466_staff_alerts_features`, `1872_r35gaps4_staff_quiet_texts_emails` | Per-person quiet hours live with the staff record at the hub; business tags urgency |
| Quo webhook intake (10) | New: hub provides | A (shared line) | `api/webhooks/quo`, `f/phone/webhook.ts`, mig `0085_quo_phone`, `0270`, `0535` | Quo webhooks land at the hub (spec 9); this business receives forwarded events and exposes `/internal/v1/customers/lookup?phone=` |
| Caller pop-up (incoming call) (10) | New: hub provides | A (shared line) | `f/caller/{CallerPopup.tsx,model.ts,caller.css}`, `api/staff/phone`, mig `0800_r34n_caller_popup`, `0970_r35z_roles_alerts`, `ch/11-08-r34-caller-popup.md`, e2e `caller-popup.spec.ts` | Pop-up lives at the hub; this business supplies its record card (open items, balance) through `customers/lookup` |
| Pop-up behaviour (10) | New: hub provides | Y | `f/caller/CallerPopup.tsx`, `ch/11-12-r43-call-helper.md` | Hub `CallPopup.tsx` |
| After-call summary (10) | New: hub provides | A (shared line) | mig `0085_quo_phone`, `1880_r35_call_recordings`, `s/twilio-call.ts`, `i/transcribe`, `api/staff/phone/recording` | Quo summary at the hub; this business shows it on the person timeline |
| Texts inbox (Texts and calls) (10) | New: hub provides | A (shared line) | `f/phone/{PhoneInbox,InboxTabs,PhoneTimeline}.tsx`, `/admin/messages`, `/staff/messages`, mig `0085`, `0500_consolidation` | One thread per number at the hub; this business links to it |
| Quo contacts sync (10) | New: hub provides | A | `f/phone/quo-contacts.ts`, `api/jobs/phone`, mig `0190_quo_contacts_visitor_names` | Contacts sync runs at the hub |
| Caller's own mobile (10) | New: hub provides | Y | `f/phone/my-number.ts`, mig `2460_r40_caller_mobile`, `2461_r40_calls_guides` | Staff mobile at the hub |
| Call transcription + summaries (11) | New: hub provides | Y | `i/transcribe/workers-ai.ts`, mig `1880` | Quo transcripts at the hub |
| AI interview scoring (11) | New: hub provides | Y | `s/interviews.ts`, `api/careers/interview/[token]`, mig `0380`, `0585`, `2590`, `2672`, `2680`, `2695` | One hiring hub |
| Staff agreements auto (18) | New: hub provides | Y | `f/person-agreements`, `s/staff-agreement-auto.ts`, `web/scripts/gen-person-agreements.mjs`, mig `1060`, `2470`, `docs/source/va_agreement.md` | Staff agreements belong to the hub hiring flow |
| Field shifts and picker (20) | New: hub provides | Y | `f/staff-schedule`, `/staff/field/shifts`, mig `0931`, `1770`, `2250` | Schedules and shifts at the hub (group staff); business reads on-duty list |
| Clock in/out with location (20) | New: hub provides | Y | `f/staff-clock`, mig `0881`, `1061` | Clock at the hub Location is asked only of field staff; customer service, Fleet and Finance clock in without it (`1061`). |
| Field pay and spending (20) | New: hub provides | A | `f/field-pay`, `s/field-finance.ts`, `/admin/money/field-pay`, `/staff/field-spending`, mig `0151`, `0165` | Group payroll; contractor pay at the hub |
| Careers site + applications (25) | New: hub provides | Y | `/careers`, `/careers/[slug]/apply`, `f/careers`, `s/careers.ts`, mig `0173`, `0179`, `0180`, `0219`, `1067`, `docs/source/va_hiring_package.md` | One hiring hub (`hub/src/lib/hiring`); this site links to it |
| Scoring and stages (25) | New: hub provides | Y | `/admin/hiring`, `sa/hiring.ts`, mig `0173`, `0226`, emails `applicant_*` | Hub hiring |
| Interview booking (25) | New: hub provides | Y | `/careers/book/[token]`, `/careers/book/[token]/confirm`, mig `0179`, `0189`, `0199`, `0211`, `0229`, `1068`, `2590` | Hub hiring |
| Google Meet interviews (25) | New: hub provides | Y | `f/meet`, `s/meet/google.ts`, `api/google/calendar/*`, `api/jobs/meet`, mig `2303` | Hub hiring |
| AI interviews (25) | New: hub provides | Y | `/careers/interview/[token]`, `s/interviews.ts`, `api/jobs/interviews`, mig `0380`, `0585`, `2590`, `2672`, `2680`, `2695`, `ch/11-06-interview-microphone.md` | Hub hiring |
| One-step Hire (25) | New: hub provides | Y | `s/hire.ts`, `s/invite.ts`, mig `0730`, `0970` | Hub hire creates the membership; `POST /staff/sync` reaches this business |
| Staff onboarding gate (25) | New: hub provides | Y | `f/staff-onboarding`, `/staff/welcome`, `sa/welcome.ts`, mig `1060`, `1151`, `1154`, `2251`, `2373`, `2470`, email `staff_agreement_reminder` | Gate at the hub before any membership is active |
| Townhall (25) | New: hub provides | Y | `f/townhall`, `/admin/townhall`, `/staff/townhall`, `api/townhall-ics`, `api/townhall-join`, mig `1062`, `1068`, `1505`, `2590` | Group townhall with a slide per brand from `/internal/v1/changes` |
| Schedules (25) | New: hub provides | Y | `f/staff-schedule`, `/admin/schedules`, `/staff/schedule`, mig `1502`, `2250` | At the hub; `/internal/v1/staff` reports `on_shift` |
| Clock, breaks, inactivity (25) | New: hub provides | Y | `f/staff-clock`, `/admin/timesheet`, `/staff/timesheet`, `/staff/hours`, mig `1061`, `1800`, email `staff_inactivity_warning` | At the hub |
| Payroll (25) | New: hub provides | Y | `f/payroll`, `/staff/payroll`, `sa/staff-pay.ts`, mig `0931`, `1503`, email `staff_pay_statement` | Group payroll |
| Sales leaderboard and KPI scorecards (25) | New: hub provides | Y | `f/sales-leads/SalesDashboard.tsx`, `f/kpis` | Sales leaderboard from the sales dashboard only; no staff points, badges or challenges (not wanted). |
| Team group messages (25) | New: hub provides | Y | email `staff_team_group` | `staff_team_group` from the hub |
| Staff list and per-person pages (25) | New: hub provides | Y | `/admin/staff`, `/admin/staff/[id]/sales` | Hub Staff page; this business serves `/internal/v1/staff` |
| Who has not signed (25) | New: hub provides | Y | `f/manual` | Hub hiring |
| Self-heal runbook signatures (29) | New: hub provides | Y (hub watchdog, business signatures) | `.github/self-heal/{runbook.json,heal.mjs}`, `l/self-heal/decide.ts`, `wf/self-heal.yml` | Add this business's signatures to the hub runbook |
| Text quiet hours end on the Toronto clock (9) | New: hub provides | Y | mig `0282_text_quiet_end_clock` | Provided by the hub; this business only wires the contract. |
| Call recording via the Twilio bridge (10) | New: hub provides | A (shared line) | mig `1880_r35_call_recordings` (`phone_twilio_record`, `phone_twilio_delete_recording`), `s/twilio-call.ts`, `api/webhooks/twilio` | Provided by the hub; this business only wires the contract. |
| Quo webhook mechanics, STOP words, AI limits (10) | New: hub provides | Y | mig `0085_quo_phone`, `web/src/features/phone/`, `scripts/deploy/quo.mjs` | Provided by the hub; this business only wires the contract. |
| Quo webhook duration rounding (10) | New: hub provides | Y | `api/webhooks/quo`, `ch/2026-10-27-quo-whole-seconds` | Provided by the hub; this business only wires the contract. |
| Call from the site needs the caller's mobile (10) | New: hub provides | Y | mig `2460`, `2461`, `QuoButtons.tsx` | Provided by the hub; this business only wires the contract. |
| Public car code (20) | New: hub provides | Y | mig `0079`, `0087` | Provided by the hub; this business only wires the contract. |
| Standard settings on every car added (20) | New: hub provides | Y | mig `0087`, `0079` | Provided by the hub; this business only wires the contract. |
| Listing row made when a car is added (20) | New: hub provides | Y | mig `0079` | Provided by the hub; this business only wires the contract. |
| Returned in one tap (20) | New: hub provides | Y | `f/handover/{ReturnedButton.tsx,returned.ts}`, mig `0195`, `99_r32_booking_flows.sql` | Provided by the hub; this business only wires the contract. |
| Staff schedules and duty board (25) | New: hub provides | Y | mig `1502_r35c_staff_schedules` (`staff_schedules`, `app.staff_day_status`, `staff_late_grace_minutes`), `1061` (`va_clock_starts`, `va_clock_days`), `/admin/schedules`, `/staff/schedule`, alert `staff_clock_reminder` | Provided by the hub; this business only wires the contract. |
| Breaks and idle rules (25) | New: hub provides | Y | mig `1800_r35d_breaks_idle` (`va_breaks_paid`, `va_break_reminder_minutes`, `va_idle_alert_minutes`, `va_idle_followup_minutes`, `va_idle_nudge_minutes`, `va_idle_call_grace_minutes`, `va_idle_townhall_grace_minutes`, `kpi_idle_minutes_week`), `f/staff-clock/ActivityBeat.tsx` | Provided by the hub; this business only wires the contract. |
| Townhall details (25) | New: hub provides | Y | mig `1062_r35k_townhall` (`townhall_weekday`, `townhall_time`, `townhall_minutes`, `townhall_call_url`, `townhall_finance_to_staff`), `1068`, `1505_r35c_townhall_deck` (`townhall_stories`, `townhall_social`, `townhall_attendance`, `app.townhall_lockouts`), `2590`, `api/townhall-join`, `api/townhall-ics` | Provided by the hub; this business only wires the contract. |
| Staff onboarding approvals (25) | New: hub provides | Y | mig `1060_r35k_staff_onboarding`, `1151_r35g_staff_onboarding_gate`, `1154`, `2680`, `f/staff-onboarding/{Approvals,Pipeline}.tsx`, settings `whatsapp_sales_group_url`, `whatsapp_team_group_url`, `staff_onboarding_gate` | Provided by the hub; this business only wires the contract. |
| Hiring rules and AI interview settings (25) | New: hub provides | Y | mig `0380_ai_interviews` (`hiring_ai_*`), `0585` (`hiring_ai_answer_seconds`, `hiring_ai_retakes`, `hiring_ai_video_days`), `1060` (`hiring_refer_va_to_sales`, `hiring_auto_hire_sales`, `hiring_ai_all_roles`), `1067` (`in_person_area_km`), `2590` (`hiring_ai_auto_decide`, `hiring_ai_harder`), `2680`, `2695`, `0173` (`hiring_sms_reminders`, `hiring_apply_hourly_limit`) | Provided by the hub; this business only wires the contract. |
| Hiring roles, screening and booking (25) | New: hub provides | Y | mig `0173_careers_hiring` (`app.hiring_score`, `app.hiring_screen`, `public.server_hiring_apply`, `public.hiring_role_public`), `f/careers`, suite `99_careers_hiring.sql` | Provided by the hub; this business only wires the contract. |
| Interview days and slots (25) | New: hub provides | Y | mig `0173`, `0181_no_evening_reminder` | Provided by the hub; this business only wires the contract. |
| Interview rubric and ranking (25) | New: hub provides | Y | mig `0173`, `/admin/hiring`, `sa/hiring.ts` | Provided by the hub; this business only wires the contract. |
| Applicant privacy (25) | New: hub provides | Y | mig `0173` | Provided by the hub; this business only wires the contract. |
| Remote assistant screening and firm rate (25) | New: hub provides | Y | mig `0179_va_screening`, `0180_va_firm_rate`, `hiring_roles` | Provided by the hub; this business only wires the contract. |
| Interview reminder as a text only (25) | New: hub provides | Y | mig `0199_interview_reminder_text_only` | Provided by the hub; this business only wires the contract. |
| Interview slots follow the Toronto clock (25) | New: hub provides | Y | mig `0189_interview_slots_dst` | Provided by the hub; this business only wires the contract. |
| Application pay-mismatch note (25) | New: hub provides | Y | `f/careers` | Provided by the hub; this business only wires the contract. |
| Hiring calls table and Previous/Next call (25) | New: hub provides | Y | `/admin/hiring` | Provided by the hub; this business only wires the contract. |
| No interview invitation without an open call time (25) | New: hub provides | Y | mig `0211_hiring_waiting_for_day`, email `applicant_new_times`, suite `99_hiring_waiting_for_day.sql` | Provided by the hub; this business only wires the contract. |
| Interview mode follows the role; remote calls confirmed (25) | New: hub provides | Y | mig `0229_hiring_call_confirm`, `f/careers/ConfirmCall.tsx`, `/careers/book/[token]/confirm`, `s/actions/careers.ts` (`confirmCall`), emails `applicant_confirm`, `applicant_unconfirmed` | Provided by the hub; this business only wires the contract. |
| Hiring decisions and "Emails to send" (25) | New: hub provides | Y | mig `0226_hiring_decisions`, `f/careers/decisions.ts`, suite `99_release_23.sql` section 4 | Provided by the hub; this business only wires the contract. |
| Remote applicants go to the AI interview (25) | New: hub provides | Y | mig `0535`, `99_r27b_remote_to_ai.sql`, email `applicant_ai_interview_sorry` | Provided by the hub; this business only wires the contract. |
| AI interview for remote roles: flow, questions, follow-ups, privacy (25) | New: hub provides | Y | mig `0380`, `0381`, `s/interviews.ts`, `f/careers/{Interview.tsx,ai-interview.ts,admin/AiInterview.tsx}`, `api/jobs/interviews`, email `applicant_ai_interview` | Provided by the hub; this business only wires the contract. |
| Staff pay details (25) | New: hub provides | Y | mig `0730`, `f/staff/pay-details` | Provided by the hub; this business only wires the contract. |
| Staff agreement gate and team groups (25) | New: hub provides | Y | mig `1060`, `staff-agreement-auto.ts` | Provided by the hub; this business only wires the contract. |
| Staff onboarding gate: academy, agreement, WhatsApp, in order (25) | New: hub provides | Y | mig `1151`, `app.staff_fully_onboarded` | Provided by the hub; this business only wires the contract. |
| Applicant location checks (25) | New: hub provides | Y | mig `1067` | Provided by the hub; this business only wires the contract. |
| Field applicant live calls (25) | New: hub provides | Y | mig `1068` | Provided by the hub; this business only wires the contract. |
| Welcome says what the agreement waits for (25) | New: hub provides | Y | mig `2470` | Provided by the hub; this business only wires the contract. |
| Hiring pipeline and onboarding approval in sight (25) | New: hub provides | Y | `r43-ux`, `features/staff-onboarding/Pipeline.tsx` | Provided by the hub; this business only wires the contract. |

### Provided by almash `infra/` (copy the template, nothing to build)

| Inventory row (section) | Status | Mark | CarmaCars files to open | What to build or change here |
|---|---|---|---|---|
| Self-hosted Supabase on a VPS (1) | New: infra template | Y | `infra/vps/` (`bootstrap.sh`, `cloud-init.yaml`, `supabase/docker-compose.yml`, `bin/`), mig `0194_self_hosted_usage_safeupdate` | Slim set from `infra/compose/biz` (auth, rest, storage); no Kong, no Edge runtime (spec D2) |
| VPS provisioning, copy and cutover (1) | New: infra template | Y | `wf/vps-provision.yml`, `vps-copy.yml`, `vps-cutover.yml`, `infra/vps/CUTOVER.md`, `infra/vps/scripts/{copy,cutover,sequences.sql,filter-data.py}` | `almash db create <slug>` and spec 12 cutovers A and B replace these workflows; port only `filter-data.py` ideas if old data is filtered |
| VPS operations workflow (1) | New: infra template | Y | `wf/vps-ops.yml`, `infra/vps/scripts/{backend.sh,make-env.sh,jwt-keys.mjs,auth-env.mjs}` | `infra/bin/almash` named operations; no per-business ops workflow |
| Encrypted secrets in the repo (1) | New: infra template | Y | `scripts/secrets/sops-init.sh`, `docs/runbooks/sops-secrets.md`, `infra/vps/bin/secret` | Secrets live in `/opt/almash/env/<slug>.env` and GitHub environment `production` (spec 10.2) |
| Encrypted nightly backup + restore test (3) | New: infra template | Y | `wf/backup.yml`, `scripts/backup/{backup,restore-test,prune-reports,keep}.sh`, `docs/backups.md` | `infra/systemd/almash-backup.*` covers every database |
| WAL archiving + point-in-time restore test (3) | New: infra template | Y | `wf/vps-backup.yml`, `infra/vps/bin/{walg,walg-base,wal-push,wal-archive,walg-restore-test,backup-configure}`, `infra/vps/systemd/*`, `ch/10-30-backup-wal-size.md` | wal-g timers in `infra/systemd` |
| Storage (files) backup (3) | New: infra template | Y | `infra/vps/bin/storage-backup`, `systemd/carmacars-storage-backup.*`, `infra/vps/scripts/backup-retention.sh` | `almash-files-backup.*` covers `data/storage/<slug>` |
| VPS health probe (3) | New: infra template | Y | `wf/vps-health.yml`, `infra/vps/health/`, `infra/vps/bin/health-local` | `almash-health.timer` |
| Outage runbook (3) | New: infra template | Y | `docs/runbook-outage.md` | `docs/runbooks/` in the almash repo; add a business section |
| VPS health (5 min) (29) | New: infra template | Y (hub watchdog, business signatures) | `wf/vps-health.yml`, `infra/vps/health/` | Server timer |
| Backups restore-tested (29) | New: infra template | Y (hub watchdog, business signatures) | `wf/backup.yml`, `wf/vps-backup.yml` | Server timers |
| Worker failures report and report pruning (3) | New: infra template | Y | `web/scripts/cf-errors.mjs`, `scripts/backup/prune-reports.sh`, mig `0076` | Covered by the almash `infra/` template; nothing to build here. |
| Nightly backup retention (3) | New: infra template | Y | `wf/vps-backup.yml`, `infra/vps/scripts/backup-retention.sh apply`, `scripts/backup/keep.sh`, `scripts/deploy/email-templates-sql.mjs`, `app.seo_snapshot_refresh`, `ch/2026-11-06-owner-todo-usage-noise.md` | Covered by the almash `infra/` template; nothing to build here. |

### Not built (reason given)

| Inventory row (section) | Status | Mark | CarmaCars files to open | What to build or change here |
|---|---|---|---|---|
| Cloudflare Worker target (OpenNext) (1) | Copy from CarmaCars | Y | `web/custom-worker.ts`, `web/wrangler.jsonc`, `web/open-next.config.ts`, `scripts/deploy/{cloudflare.sh,wrangler-config.mjs,keep-assets.mjs,open-next/}` | Spec D1: OpenNext on Cloudflare Workers (owner rule 2026-11-13) |
| Dual hosting switch (1) | Copy from CarmaCars | Y | `l/platform/runtime.ts`, `docs/hosting/off-cloudflare.md` | Copy as is so the documented VPS fallback stays possible; production is the Worker |
| Worker rollback, tail and logs (1) | Copy from CarmaCars | Y | `wf/worker-rollback.yml`, `worker-tail.yml`, `cf-logs.yml`, `web/scripts/{cf-errors,cf-traffic,cf-analytics}.mjs` | Copy `worker-rollback.yml`: rollback to the previous Worker version |
| Missed debit recovery (29) | Not ported | Y (hub watchdog, business signatures) | mig `0871` | n/a: no debits |
| Expired holds fallback (29) | Not ported | Y (hub watchdog, business signatures) | mig `2650` | n/a: no deposit holds |
| Calendar feed recovery (29) | Not ported | Y (hub watchdog, business signatures) | mig `0062` | n/a: no calendar feeds |
| Edge copy of public pages (rules) (1) | Copy from CarmaCars | Y | mig `0076` (`public.server_jobs_due()`), `web/src/lib/edge/*`, `wrangler.jsonc` | Worker feature: kept (owner rule 2026-11-13) |
| Worker size guard (1) | Copy from CarmaCars | Y | `web/scripts/worker-size.mjs`, `.github/workflows/ci.yml` | Worker feature: kept (owner rule 2026-11-13) |
| Kept assets across deploys (1) | Copy from CarmaCars | Y | `scripts/deploy/keep-assets.mjs`, `l/chunk-guard.ts`, `tests/e2e/calendar-widths.spec.ts` | Worker feature: kept (owner rule 2026-11-13) |

## SEO pages (programmatic)

Owner request (2026-11-13): a very large number of search pages, built the way CarmaCars builds its place and vehicle pages. Full design in `SEO_PAGES.md` (this folder) and `docs/handoff/SEO_STRATEGY.md` in the Almash repo. Addressable URLs: 301,661,370 (301.7 million); launch sitemap: 745 URLs; the indexed set grows only through the quality gate. This section places the work in releases; it adds to the release sections above and wins where they disagree (for example a row above marked "not needed": the writing kit quality gates and the programmatic page counts are needed).

| Release | SEO pages work (families by ID from SEO_PAGES.md) |
|---|---|
| R2 | TR1 and TR4 for the served chains, live chain data feed (server job), sitemaps, IndexNow, cache, Search Console (the plan put programmatic SEO in R3; the first family moves up because it needs no place set) |
| R3 | TR2, TR5, TR6 (the plan's "Content and programmatic SEO") |
| R4 | TR3 for audiences with case studies; TR7 stays off unless reviewed facts exist |

Rows this brings into the first family's release (inventory section 13, if not already placed there): Search terms x places (programmatic) as service x chain pages, Region and scope switches, Place pages mechanics, Writing kit and Writing kit quality gates, Longer pages from real data, Sitemaps at scale, IndexNow + crawl speed, IndexNow and sitemap limits, Search Console API, Search growth loop settings, Index coverage tracking, Service synonyms: 'Also searched as', Programmatic page counts and sitemap limits, Search scope Full/Core and the crawler CPU guard, Edge page cache + last-good copy (as the Node + Cloudflare translation in SEO_PAGES.md section 2).

Acceptance added to that release: every item of SEO_PAGES.md section 5, starting with: `/services/token-launch/solana` answers 200 with the live median fee, block time, DEX volume (each with source and date), our price and timeline, at least 8 page-specific facts, Breadcrumb + Service + FAQPage JSON-LD; the copy check refuses a sentence promising returns or a listing.
