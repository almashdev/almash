# PiggyBank build plan

Standalone build, lowest priority, started after every other project. Own server, database, CI, backups, email account and staff sign-in; nothing shared at runtime. Code is copied from the CarmaCars repo and from `@almash/kit` source.

Five releases. R1 is a deployable MVP: the existing marketing site moved onto the platform base with SEO, first-party analytics, lead capture around the Telegram call to action, email and an Admin portal. R2 is the cardholder portal. R3 is the concierge discount service. R4 is white label and B2B licensing. R5 is the long tail.

| Release | Goal | Size |
|---|---|---|
| R1 | Own server and CI, marketing site port, Telegram-first leads, signals, email, SEO, Admin and staff portal with own TOTP sign-in | L |
| R2 | Cardholder portal on the issuer's API (account, card status, transactions, top-up instructions, support) | L (depends on the issuer API, OPEN_QUESTIONS 1) |
| R3 | Concierge discount service: offers, requests, crypto payment flow, iframe widget, business-admin portal | XL |
| R4 | White label and B2B licensing: per-licensee brand, white-label email, licensee API keys, licence invoices, super-admin | L |
| R5 | Long tail: games, rewards, languages, hiring pages if staff are hired, investor (off) | M |

## How to read this plan

- Every feature is named by its row in the Almash repo's `docs/spec/carmacars-inventory.md` as "Row name (section)". The full list at the end walks the whole inventory column for this business: every row not marked N is placed in a release, given to the hub or infra, or skipped with a reason.
- CarmaCars paths use the inventory's short forms, all inside the attached read-only CarmaCars repo: `mig` = `supabase/migrations/` (open the file whose name starts with the number), `f/` = `web/src/features/`, `s/` = `web/src/server/`, `sa/` = `web/src/server/actions/`, `i/` = `web/src/integrations/`, `l/` = `web/src/lib/`, `api/` = `web/src/app/api/`, `wf/` = `.github/workflows/`, `ch/` = `docs/changes/`. Email codes are rows of `emails/catalogue.json`.
- Port rule for every row: CLAUDE.md "Copy from CarmaCars first". Where the kit already has the piece (the note says so), use the kit and port only what is missing.
- Each release is one branch, one combined CI run, one deploy. A release is done when its acceptance list passes on the live site and `docs/KNOWLEDGE_BASE.md` and `docs/releases/` are updated.
- Sizes: S (under a day of agent work), M (1 to 2 days), L (3 to 5 days), XL (a week or more). Ported migrations are counted roughly.
- Kit code is vendored into `src/kit/` (see CLAUDE.md); when the kit lacks a piece, port it from CarmaCars into `src/lib/`.

## Inventory column

The inventory has no PiggyBank column (it is outside the Almash platform). The list at the end takes every generic (G) row and the adaptable (A) rows that fit a crypto card brand, and skips the shared-line, hub, card-processor and car rows with a reason. Hub and infra rows become standalone copies.

## Before R1: existing repo check and own infrastructure

1. List every page, form, bot link and integration of the existing Next.js marketing site (dark look with pink accents, Telegram bot as the main call to action) in `docs/KNOWLEDGE_BASE.md`. Keep the look by mapping it onto the kit's `tokens.css` variables; keep every URL (301 any that move).
2. Copy the Almash repo's `infra/` (bootstrap, compose `pg`, `biz`, `edge`, Caddy, systemd backup, WAL, files backup and health timers, `bin/almash` as `bin/pb`, `pg/create-db.sql.tmpl`) into this repo's `infra/`, cut to one app and one database (code `pb`). Copy the hub's sign-in (password, TOTP, sessions, recovery codes) for staff.
3. Vendor the kit modules listed in CLAUDE.md into `src/kit/`.

## R1: marketing site and Telegram-first leads (L)

Features (inventory rows): One Next.js app, Website as Node server, Deploy pipeline, Owner-steps annotation (1); CI pipeline, Migration guard, Schema marker, Post-deploy live verification, Text and SEO copy checks (2); own backups, WAL, files backup, health probe, outage runbook (3, standalone copies); Foundation schema, Program settings, Audit, Events core, The door, Test accounts fenced (4); RLS, grants, CSP, rate limits, Turnstile, bot shield, cookie notice, consents, CASL unsubscribe, legal texts (5); Two-step sign-in (6) for staff on this app; Role matrix, Admin portal, One staff portal (7); UI kit, form guard, brand kit (8); Outbox, catalogue, templates, SES sender chain, bounces (9); Notes box and Texts inbox (10) as a Telegram inbox; First-party beacon, Live visitors, Visitor signals, Lead capture from every form, One Sales lead list, Claims, Unassigned alerts, Lead intent score (12); SEO foundation, sitemaps, IndexNow, Search Console, llms.txt, OG, redirects, SEO audits (13); Public pages set, Site facts (14); To do, Unanswered, Activity log, Bug reports (26); E2E, crawl, Lighthouse (28).

Telegram (new, no CarmaCars equivalent): `src/integrations/telegram` (interface, real, fake). Every "Open the bot" click is a tracked event; the bot's `/start` payload carries the visitor key so a bot start links to the visit and creates a lead; bot messages land in the staff inbox; staff replies go back through the bot. The webhook checks Telegram's secret token header and fails closed.

CarmaCars files to copy: `f/capture`, `s/capture.ts`, `f/sales-leads`, `f/visitors`, `f/alerts`, `f/unanswered`, `f/activity`, `f/bug-report`, `f/legal`, `web/src/components/{CookieBanner,FormGuard,InfoTip,JsonLd,Faq,AnswerBlock,Crumbs}.tsx`, `emails/{build,check,shots}.mjs`, `emails/src/*`, `web/scripts/verify-live.mjs`, `web/tests/lint/*`; from the Almash repo: `infra/*`, `hub/src/app/sign-in`, `hub/src/lib/auth`, `packages/kit/src/*` (vendored). Migrations (renumbered): `0013`, `0017`, `0060` visitors part, `0086`, `0090`, `0118`, `0235`, `0433`, `0440`, `0460`, `0462`, `0601`, `0950`, `1153`, `1506` rules, `2520`, `2560`, `2580`.

Emails: `staff_site_alert`, `staff_site_recovered`, `staff_job_failed`, a `lead_welcome` email (shape of `renter_request_received`) for visitors who leave an email instead of opening the bot.

Acceptance: 1. The site runs on its own server; nothing resolves or connects to any Almash host (config grep and network test). 2. Clicking the Telegram button and sending `/start` creates one lead linked to the visit; a staff reply from the inbox reaches the bot chat. 3. Staff sign-in needs password and TOTP; a suspended staff member loses access within one request. 4. SEO audit, Lighthouse at 375 px, copy-lint pass; the look matches the old site (screenshots at 375 and 1440). 5. Nightly backup and restore test run on the own server.

## R2: cardholder portal (L)

Features: Customer portal (7) as cardholder portal; Email + password sign-in, Password links, Magic links, Sessions, Security notice emails, Change own email, Self profile, After-sign-in routing (6); Status flows (4); Signed file links, View-as, In-window access, Forced acceptance of updated terms, Account deletion (5); Whole person, Person timeline, Auto leads, Request-failure follow-up (12); Email the customer from the portal (10); Reminders, staff digests (9); Data health (3).

Files: `f/portal`, `web/src/app/account/*`, `l/auth/*`, `s/auth-links.ts`, `s/after-sign-in.ts`, `s/self-profile.ts`, `s/view-as.ts`, `f/terms`, `sa/account-deletion.ts`, `f/messages`. Migrations: `0036`, `0045`, `0721`, `0742`, `0812`, `2411`, `2670`.

What changes: the card itself lives at the issuer: the portal calls the issuer's API server-side (adapter with a fake), shows balance, card status and transactions masked, freeze and unfreeze if the API allows; no ID documents are ever requested (non-KYC); cardholder sign-in by email magic link or Telegram login (OPEN_QUESTIONS 1 decides what the issuer offers).

Acceptance: 1. A cardholder signs in and sees only their own card data (DB and API tests with two test cardholders). 2. No card number, CVV or PIN is stored, logged or sent to the browser in full (test over responses and logs). 3. With the issuer API down, the portal shows the last good copy with its time.

## R3: concierge discount service (XL)

Features: Catalogue listing and Item page (14) as concierge offers; Request to book, One offer per request, Offer expiry, Booking page (16) as concierge requests and orders; Tax rules (16); Pay links, Sign and pay on one page, Dev fake payments (17) as the crypto payment flow; Partner portal (7) as business-admin portal; Customer invoices (22); Referral partners (24); Live chat, Meta messaging (10) plus Telegram; AI auto-replies, LLM adapter, AI budget, AI chat answers (11); Reviews (15); Email campaigns, Promo codes, My discounts (15); Site search (8); Web push (9); Usage guard (3).

Crypto payment flow (new): an order shows a pay page with the amount in the chosen token and network, a unique amount or memo, and the receiving address from settings; a tick job watches confirmations through a block explorer API adapter (with a fake) and marks the order paid at the confirmations setting; under- and over-payments open a to-do; the payment ledger stores chain, token, transaction id and fiat value at receipt.

Iframe widget (new): `/widget/<licensee>` renders offers inside a partner page; `frame-ancestors` lists only that licensee's allowed origins (settings), so the site-wide `frame-ancestors none` stays for every other page; the widget never sets third-party cookies.

Files: `f/fleet`, `f/listing-page`, `f/booking`, `s/request.ts`, `f/offers`, `f/booking-page`, `/pay/[token]`, `s/paylink.ts`, `s/pay-token.ts`, `f/money`, `s/money-steps.ts`, `f/referral`, `s/referral/portal.ts`, `f/chat`, `s/chat.ts`, `f/auto-reply`, `i/llm/*`, `i/ai/*`, `f/reviews`, `f/marketing-emails`, `f/search`, `f/push`, `f/usage`. Migrations: `0016`, `0129`, `0164`, `0177`, `0260`, `0502`, `0741`, `1108`, `0370`, `2110`, `0080`, `0133`, `0146`, `2520`, `0161`, `0561`, `0300`.

Acceptance: 1. A cardholder requests a discounted service, a business admin answers with an offer, the cardholder pays in crypto on testnet (fake adapter in CI) and the order turns paid at the confirmations setting. 2. The widget renders inside an allowed origin and is refused (frame-ancestors) on any other. 3. A business admin sees only their own business's requests (DB test).

## R4: white label and B2B licensing (L)

Features: Channel partners (24) as licensees with API keys; API keys and OAuth server (6); Brand kit (8) per licensee; Email aliases and templates (9) per licensee (white-label sending domain per licensee in SES); Partner invoices, Kickbacks, Finance model, Company monthly statement, Expenses (22); super-admin over all licensees (Admin portal rows); Staff assistant (11); Risk-style flags (12) as abuse and fraud flags without KYC; Self-heal (3) own runbook; Audits, CPU trimming, Security audit (2, 3, 5); User guides (26).

Files: `f/channel`, `api/channel/v1/[...path]`, `f/api-access`, `sa/api-access.ts`, `api/oauth/*`, `f/brand`, `app/brand/email/[surface]`, `f/partner-invoices`, `f/finance-model`, `f/assistant`, `.github/self-heal/*`, `l/self-heal/decide.ts`, `f/guides`. Migrations: `0562`, `2304`, `0547`, `0420`, `1600` (checklist).

Acceptance: 1. Two test licensees each get their own logo, colours and sending domain; an email from licensee A can never be sent from licensee B's domain (SES policy test). 2. A licensee API key reads only its own offers and orders. 3. The monthly licence invoice is issued and payable by the crypto flow.

## R5: long tail (M)

Features: Discount games, Exit intent, Greeting by name, PWA (14); Rewards (15); Languages, Search terms x places, Page families (13); hiring rows (25) only if staff are hired for this brand; Investor rows (23) off by default; anything left in the list below.

Acceptance: each optional feature stays off (404, not in the sitemap) until its setting is on.

## Full row list by release

Generated from the inventory: every row for this business, its release, the CarmaCars files the row cites, and what changes here.

Rows covered: 364. R1 164, R2 54, R3 59, R4 34, R5 18, Skip 35.

### Rows in R1

| Inventory row (section) | Mark | CarmaCars files to open | What to build or change here |
|---|---|---|---|
| One Next.js app for site + every portal (1) | PiggyBank (no column): G | `web/src/app`, `web/README.md`, `docs/architecture.md` | One app, route groups `(site)`, `admin`, `staff`, `account`; keep the existing brand repo's pages and move them into the groups |
| Self-hosted Supabase on a VPS (1) | PiggyBank (no column): G | `infra/vps/` (`bootstrap.sh`, `cloud-init.yaml`, `supabase/docker-compose.yml`, `bin/`), mig `0194_self_hosted_usage_safeupdate` | Own server: copy `infra/compose/biz` and `infra/compose/pg` into this repo's `infra/` (not the Almash server) |
| VPS provisioning, copy and cutover (1) | PiggyBank (no column): G | `wf/vps-provision.yml`, `vps-copy.yml`, `vps-cutover.yml`, `infra/vps/CUTOVER.md`, `infra/vps/scripts/{copy,cutover,sequences.sql,filter-data.py}` | Own server bootstrap copied from almash `infra/bootstrap.sh` |
| VPS operations workflow (1) | PiggyBank (no column): G | `wf/vps-ops.yml`, `infra/vps/scripts/{backend.sh,make-env.sh,jwt-keys.mjs,auth-env.mjs}` | Copy `infra/bin/almash` as `infra/bin/pb` for one app |
| Website as Node server in Docker behind Caddy (1) | PiggyBank (no column): G | `infra/vps/web/{Dockerfile,site.caddy,docker-compose.yml}`, `web/scripts/vps-server.mjs`, `l/platform/{runtime,node-edge,cron-plan}.ts`, `docs/hosting/off-cloudflare.md` | `output: standalone`, `infra/docker/app.Dockerfile`, `infra/caddy/sites/biz.caddy.tmpl`; minute tick from `kit/platform` |
| Deploy pipeline (VPS) (1) | PiggyBank (no column): G | `wf/deploy-vps.yml`, `scripts/deploy/{vps.sh,web-vps.sh,web-vps-remote.sh,supabase.sh,sb.sh,email-templates-sql.mjs,auth-templates.mjs,vapid.sh,quo.mjs,fee-audit.sh,owner-steps.sh,lib.sh}` | Kit `ci/ci.yml` deploy job + copied `infra/ci/deploy-app.sh` pointed at the own server |
| Owner-steps annotation (1) | PiggyBank (no column): G | mig `0321_owner_steps`, `scripts/deploy/owner-steps.sh` | Port `owner-steps.sh` and the `owner_steps` table; lists SETUP.md steps still open |
| Worker/Node smoke and bundle budget (1) | PiggyBank (no column): G | `web/scripts/{worker-smoke,node-smoke,worker-size}.mjs`, `ch/10-22-worker-size.md` | Node smoke only (kit ci.yml step 7) |
| Cloudflare free tier in front (1) | PiggyBank (no column): G | `infra/cloudflare/email-forwarder/`, `i/turnstile`, `f/forms/Turnstile.tsx` | Proxied DNS, Turnstile widget; email forwarder Worker in a later release (inbound email row) |
| Integration adapters with fakes (1) | PiggyBank (no column): G | `i/README.md` and 17 adapters | Copy the `i/README.md` rule: interface, real, fake by dynamic import |
| Edge page cache + last-good copy (1) | PiggyBank (no column): G | `l/edge/{page-cache,global-store,warm,tag-cache-gen}.ts` | `kit/platform` `LastGood` + disk cache on Node only |
| Public read cache in the database (1) | PiggyBank (no column): G | mig `0533_public_read_cache`, `0534_public_read_cache_safeupdate` | Port `0533`/`0534` as one migration; drop on settings change |
| Minute/5-minute cron plan + jobs-due gate (1) | PiggyBank (no column): G | `l/platform/cron-plan.ts`, `l/edge/cron-gate.ts`, mig `0076_cpu_and_storage` | `kit/platform` `tick` and `due`; port `cron-plan.ts` job list idea |
| Token-gated job endpoints (1) | PiggyBank (no column): G | `api/jobs/*`, `s/job-auth.ts` | One `/api/tick` with shared secret calls jobs in-process; keep `s/job-auth.ts` for any manual job route |
| Encrypted secrets in the repo (1) | PiggyBank (no column): G | `scripts/secrets/sops-init.sh`, `docs/runbooks/sops-secrets.md`, `infra/vps/bin/secret` | Own `/opt/piggybank/env/web.env` and GitHub environment `production` |
| Setup and env documentation (1) | PiggyBank (no column): G | `docs/setup.md`, `docs/decisions/`, `infra/vps/web/web.env.example` | `docs/setup.md` + `.env.example` from SETUP.md |
| GeoIP and visitor place (1) | PiggyBank (no column): G | `l/platform/node-edge.ts` | Cloudflare visitor location headers (spec 9 Cloudflare row) |
| CI pipeline (2) | PiggyBank (no column): G | `wf/ci.yml`, `.github/ci-run.sh`, `scripts/test-merge.sh`, `docs/ci-minutes.md` | Copy kit `src/ci/ci.yml` and `seo-check.yml`; one combined run per release |
| CI minutes budget (2) | PiggyBank (no column): G | `docs/ci-minutes.md` | Copy `docs/ci-minutes.md` rules |
| Migration guard (2) | PiggyBank (no column): G | `scripts/check-migrations.mjs`, `docs/engineering-rules.md` | `npx almash-check-migrations` (kit), folder `db/migrations` |
| Generated DB types (2) | PiggyBank (no column): G | `web/scripts/gen-types.mjs`, `l/db/types.ts` | `npm run db:types` into `src/lib/db/types.ts` |
| Schema marker (2) | PiggyBank (no column): G | `l/schema-marker.ts`, `api/health` | `src/lib/schema-marker.ts` `SCHEMA_MARKER`; `x-almash-schema` header; `/api/health` via `kit/platform` |
| Release notes from change records (2) | PiggyBank (no column): G | `scripts/{gen-release-notes,check-release-notes,check-change-guides}.mjs`, `docs/runbooks/release.md`, `docs/releases/` | Copy the three scripts and `docs/runbooks/release.md` |
| Post-deploy live verification (2) | PiggyBank (no column): G | `web/scripts/verify-live.mjs`, `wf/verify.yml` | Port `verify-live.mjs` with this site's key pages |
| Engineering rules with checks (2) | PiggyBank (no column): G | `docs/engineering-rules.md`, `web/eslint.config.mjs` | Copy `docs/engineering-rules.md` and the eslint rules |
| Text/copy checks (2) | PiggyBank (no column): G | `scripts/check-text.sh`, `web/tests/lint/copylint.mjs` | `npx almash-check-text` + port `copylint.mjs` page list |
| SEO copy check (2) | PiggyBank (no column): G | `scripts/check-seo-copy.mjs`, `web/tests/lint/seo-audit.mjs` | `npx almash-seo-audit` + port `check-seo-copy.mjs` banned phrases |
| Blueprint + traceability (2) | PiggyBank (no column): G | `docs/blueprint/00..15, 99-traceability.md` | `docs/blueprint/` one file per area, kept short |
| Release checks migrations (2) | PiggyBank (no column): G | mig `0128_release_4_checks`, `2140_wave1_integration_fixes`, `2160_wave2_integration_fixes`, `2360_r38_release_fixes`, `2426_r40_policies_audit_grants` | Every release ends with a checks migration when the run found fixes |
| Engineering prototypes (2) | PiggyBank (no column): G | `prototype/`, `seo/` (DESIGN.md, PHOTOS.md, batches) | Static prototype of home and one item page before build |
| Encrypted nightly backup + restore test (3) | PiggyBank (no column): G | `wf/backup.yml`, `scripts/backup/{backup,restore-test,prune-reports,keep}.sh`, `docs/backups.md` | Copy `infra/systemd/almash-backup.*` and `infra/backup` for one database |
| WAL archiving + point-in-time restore test (3) | PiggyBank (no column): G | `wf/vps-backup.yml`, `infra/vps/bin/{walg,walg-base,wal-push,wal-archive,walg-restore-test,backup-configure}`, `infra/vps/systemd/*`, `ch/10-30-backup-wal-size.md` | Copy wal-g timers |
| Storage (files) backup (3) | PiggyBank (no column): G | `infra/vps/bin/storage-backup`, `systemd/carmacars-storage-backup.*`, `infra/vps/scripts/backup-retention.sh` | Copy `almash-files-backup.*` |
| VPS health probe (3) | PiggyBank (no column): G | `wf/vps-health.yml`, `infra/vps/health/`, `infra/vps/bin/health-local` | Copy `almash-health.timer` + free outside uptime monitor |
| In-database site health + uptime (3) | PiggyBank (no column): G | mig `0062_calendar_sync_recovery_uptime`, `0075_site_health_quiet`, `0104_audit3_fixes`; emails `staff_site_alert`, `staff_site_recovered`, `staff_job_failed` | Port job failure tracking and the `staff_job_failed`, `staff_site_alert`, `staff_site_recovered` emails |
| Scheduled jobs framework (3) | PiggyBank (no column): G | mig `0001_foundation`, `0015_scheduled_jobs`, `0024_gap_fixes` | `app.job_runs` + tick; pg_cron only for pure SQL jobs |
| Outbox stale guard (3) | PiggyBank (no column): G | mig `0601_outbox_stale`, `scripts/deploy/outbox-stale.sh` | Port `0601` rule into the outbox |
| Client error capture (3) | PiggyBank (no column): G | `l/client-error/`, `l/chunk-guard.ts`, `api/client-error`, mig `0433_client_errors` | Port `l/client-error/`, `l/chunk-guard.ts`, `api/client-error`, `0433` |
| Load guards (busy DB) (3) | PiggyBank (no column): G | mig `0106_gentle_imports`, `0111_anon_timeout_5s`, `0099_wrappers_evaluate_once`, `l/import-pace.ts`, `ch/10-22-stay-up-when-busy.md`, `ch/11-06-r27b-load-guard.md` | Port `0111_anon_timeout_5s` and `0099` wrapper rule; import pacing when imports exist |
| Outage runbook (3) | PiggyBank (no column): G | `docs/runbook-outage.md` | Copy almash `docs/runbooks/` adapted to one app |
| Database holds the rules (4) | PiggyBank (no column): G | `docs/architecture.md`, `docs/data-model.md` | Rules as SQL functions; UI mirrors |
| Foundation schema (4) | PiggyBank (no column): G | mig `0001_foundation` | Kit `platform.sql.tmpl` first, then port the users/settings/documents parts of `0001_foundation` that kit lacks |
| Program settings (no constants) (4) | PiggyBank (no column): G | mig `0001_foundation`, `0014_reference_data`, `/admin/settings/[section]` | `app.setting` table + Admin > Settings sections |
| Reference data seed (4) | PiggyBank (no column): A | mig `0014_reference_data`, `supabase/seed/` | Seed this business's settings and price list |
| Audit every change (4) | PiggyBank (no column): G | mig `0013_audit`, `/admin/audit` | Kit `app.audit_log` + port `0013_audit` triggers and `/admin/audit` |
| Events core (`emit_event`) (4) | PiggyBank (no column): G | mig `0017_events_core` | Port `0017_events_core` (`app.emit_event`) |
| The door (single DB access seam) (4) | PiggyBank (no column): G | `l/db/repo.ts`, `s/door.ts`, mig `0825_r34p_door`, `1309_r35a_door` | Kit `door.sql.tmpl` + `kit/db` `createDoor` |
| Friendly refusals (4) | PiggyBank (no column): G | `l/db/{friendly,refusal}.ts` | `kit/db` friendly + refusal |
| Safe updates (4) | PiggyBank (no column): G | mig `0194_self_hosted_usage_safeupdate`, `2254_safeupdate_where` | `pg_safeupdate` if the server allows it (spec extensions list); else a DB test bans unguarded UPDATE/DELETE in functions |
| FK indexes everywhere (4) | PiggyBank (no column): G | mig `2252_r36b_fk_indexes`, `2160_wave2_integration_fixes`, `supabase/tests/99_r35sec_security.sql` | Port the FK index test from `99_r35sec_security.sql` |
| DB test suite (4) | PiggyBank (no column): G | `scripts/test.sh`, `supabase/tests/`, `supabase/tests/shim` | `db/tests/*.sql` with kit `test-helpers.sql`; minimum `01_rls`, `02_security`, `03_internal_api` |
| Local stack (4) | PiggyBank (no column): G | `web/scripts/local-db.sh`, `l/db/local.ts`, `l/auth/local.ts`, `api/rpc/[fn]`, `i/storage/local.ts` | Throwaway Postgres via `scripts/test-db.sh` pattern (hub); fake hub for SSO |
| Seed and fixtures (4) | PiggyBank (no column): G | `web/scripts/seed.mjs`, `web/tests/fixtures/` | `example.test` people only |
| Test accounts fenced (4) | PiggyBank (no column): G | mig `0343_test_accounts_never_credited`, `0440_test_accounts_fenced`, `1831_r35g_test_bookings` | Port `0440_test_accounts_fenced` |
| Person roles (4) | PiggyBank (no column): A | mig `0470_person_roles` | Port `0470_person_roles` with this business's kinds |
| Newest-first ordering (4) | PiggyBank (no column): G | mig `2580_r41_newest_first`, `l/sort.ts`, `f/list-filters` | `kit/sort` |
| Live version number (4) | PiggyBank (no column): G | mig `2522_r41_live_updates`, `f/live`, `l/poll/poll.ts` | `kit/live` + `app.live_topic` |
| RLS on every table (5) | PiggyBank (no column): G | mig `0012_security`, `1600_r35sec_hardening`, `supabase/tests/04_rls.sql`, `99_r35sec_security.sql`, `docs/permissions.md` | Kit rule + port `04_rls.sql` and `99_r35sec_security.sql` |
| Function grants fixed in a test (5) | PiggyBank (no column): G | `99_r35sec_security.sql`, mig `2426_r40_policies_audit_grants` | SECURITY DEFINER, fixed search_path, execute granted to `service_role` only; callable list pinned by test |
| Suspension kills access at once (5) | PiggyBank (no column): G | `docs/permissions.md` | Own staff table; suspension ends sessions at once |
| Admin access by allow-listed address (5) | PiggyBank (no column): G | mig `0054_admin_access_samples_applications`, `0882_r35t_admin_only` | Own staff sign-in (copy hub `sign-in` + TOTP pattern), admin by allow-list |
| Cross-site write guard (5) | PiggyBank (no column): G | `l/security/request-guard.ts` | `kit/security` `requestGuard` |
| Nonce CSP + security headers (5) | PiggyBank (no column): G | `l/security/csp.ts`, `web/custom-worker.ts` | `kit/security` `securityHeaders` |
| Webhook signature checks (5) | PiggyBank (no column): G | `s/stripe-events.ts`, `i/payments/signature.ts`, `l/ses-sns.ts`, `api/webhooks/*` | `kit/security/webhook.ts`; SES SNS in R1, Stripe in R2 |
| Upload hardening (5) | PiggyBank (no column): G | `l/file-sniff.ts`, `f/uploads` | `kit/security` upload + file-sniff |
| Rate limits (5) | PiggyBank (no column): G | mig `0012_security`, `2670_r42_request_failures` | `kit/security` `rateCheck` over `app.rate_check` on every visitor write |
| Bot shield + scraper guard + crawl scope (5) | PiggyBank (no column): G | `l/edge/{bot-shield,scraper-guard,crawl-scope}.ts`, mig `0324_crawler_guard_greeting`, `ch/10-30-bot-traffic.md`, `ch/11-03-crawl-scope.md` | `kit/security` `botShield` + `crawlScope` |
| Turnstile on forms (5) | PiggyBank (no column): G | `f/forms/Turnstile.tsx`, `i/turnstile` | `kit/security/turnstile.ts` + port `f/forms/Turnstile.tsx` |
| Secrets server-side + vault (5) | PiggyBank (no column): G | `l/env.ts`, `l/public-env.ts`, `s/crypto.ts` | `server-only`; port `l/env.ts`, `l/public-env.ts` |
| No personal data in logs/URLs (5) | PiggyBank (no column): G | `docs/engineering-rules.md` | `maskPersonal`; console lint |
| Cookie notice and consent record (5) | PiggyBank (no column): G | `web/src/components/CookieBanner.tsx`, test `52_cookie_notice_site_health.sql` | Port `web/src/components/CookieBanner.tsx` + consent record |
| Consents ("saved as you type") (5) | PiggyBank (no column): G | mig `0004_renters`, `0094_release_3` | Port consent records from `0004_renters`/`0094_release_3`; per business only |
| Legal texts managed in DB (5) | PiggyBank (no column): A | mig `0051_legal_texts_fixes`, `0053_legal_review`, `2560_r41_privacy_marketing`, `f/legal`, `docs/source/website_terms_policies.md`, `/terms`, `/privacy` | Port `f/legal`, `/terms`, `/privacy`; this business's wording from `docs/source/website_terms_policies.md` as a starting draft for the lawyer |
| CASL implied consent + one-click unsubscribe (5) | PiggyBank (no column): G | mig `2520_r41_marketing_everyone`, `2560_r41_privacy_marketing`, `api/unsubscribe`, `/unsubscribe`, `sa/unsubscribe.ts` | Port `2520`, `2560`, `api/unsubscribe`, `/unsubscribe`, `sa/unsubscribe.ts`; consent for this business only |
| Visit summaries retention (5) | PiggyBank (no column): G | mig `0118_visitor_history`, `0121_retention_auto_services` | 13 months, port `0118`/`0121` rule |
| Magic links (6) | PiggyBank (no column): G | email `account_sign_in_link`, `app/continue`, mig `0090_contact_capture` | "Continue your request" link (`app/continue`, `0090`) so a visitor finishes a request without an account |
| Two-step sign-in (TOTP) (6) | PiggyBank (no column): G | `/two-step`, `/two-step/setup`, `l/auth/totp.ts`, `ch/10-21-passwords-cookies-health.md` | Own staff sign-in with TOTP (copy `hub/src/app/sign-in`, `kit/auth/totp.ts`); no hub SSO |
| Role matrix (7) | PiggyBank (no column): A | `docs/permissions.md`, mig `0012_security`, `0197_staff_portal`, `0970_r35z_roles_alerts` | Hub roles mapped to this business's roles in `/meta` |
| Admin portal (7) | PiggyBank (no column): A | `web/src/app/admin/*` (~140 pages), `f/admin`, mig `0030_admin_portal`, `0157_admin_portal_design`, `0500_consolidation`, `ch/11-05-fewer-pages.md` | Today, Leads, Requests, Settings first; other areas arrive with their release |
| One staff portal, role-based pages (7) | PiggyBank (no column): G | `web/src/app/staff/*` (~110 pages), `f/staff`, `f/shared-pages`, mig `0197_staff_portal`, `0500_consolidation`, `0620_staff_listing_link` | `/staff` with menu by function; every Admin upgrade mirrored to each relevant staff role |
| Portal switcher (7) | PiggyBank (no column): G | `app/staff/switch`, `/choose-portal`, `f/access` | Staff switch functions; customers with two roles choose a portal |
| No-access and read-only pages (7) | PiggyBank (no column): G | `/admin/no-access`, `/staff/no-access`, `/investor/no-access`, `/owner/not-an-owner`, `/read-only` | Port the refusal pages |
| Portal design revamps (7) | PiggyBank (no column): G | `ch/11-06-portals-revamp.md`, `ch/11-07-simple-portals.md`, mig `0600_r31_simple_guides` | Card language and simple filter bar from the start |
| Shared UI kit + tokens (8) | PiggyBank (no column): G | `web/src/styles/{ui-kit,tokens}.css`, `web/src/components/ui/`, `docs/style-guide.md`, `/admin/style-guide` | `@almash/kit/ui` tokens.css + ui-kit.css; brand only by CSS variables |
| Portal UI parts (8) | PiggyBank (no column): G | `web/src/components/portal-ui/` | Port `web/src/components/portal-ui/` parts not in the kit |
| App shell and nav (8) | PiggyBank (no column): G | `f/app-shell`, `f/portal-nav`, `s/app-shell.ts` | `kit/ui` shell + port `f/portal-nav` |
| Form guard (8) | PiggyBank (no column): G | `web/src/components/FormGuard.tsx`, `l/forms/`, `ch/11-12-r40-forms.md` | `kit/forms` + port `web/src/components/FormGuard.tsx` |
| Date/range pickers, quick ranges, clock (8) | PiggyBank (no column): G | `web/src/components/{DateInput,DateRangePicker,QuickRange}.tsx`, `l/{date-input,dates,clock}.ts`, mig `0189_interview_slots_dst`, `0282_text_quiet_end_clock` | Port `DateInput`, `DateRangePicker`, `QuickRange`; `kit/time` |
| Info tips (8) | PiggyBank (no column): G | `web/src/components/InfoTip.tsx`, `f/info`, `ch/11-01-info-tips.md` | Port `InfoTip.tsx`, `f/info` |
| Motion and toasts (8) | PiggyBank (no column): G | `l/motion.ts`, `f/motion`, `l/toast.ts`, `web/src/components/Skeleton.tsx`, `l/wait-words.ts`, mig `1055_r35s2_alert_pulse` | `kit/ui` toast + wait words; port `l/motion.ts`, `Skeleton.tsx` |
| Accessibility (8) | PiggyBank (no column): G | `docs/style-guide.md`, `web/tests/e2e` | axe at 375 and 1440 in e2e |
| Phone-first rule + overflow tool (8) | PiggyBank (no column): G | `web/tests/tools/overflow.mjs` | Port `web/tests/tools/overflow.mjs` |
| Admin keeps scroll (8) | PiggyBank (no column): G | `ch/10-31-admin-keeps-scroll.md`, `l/nav/same-page.ts` | Port `l/nav/same-page.ts` |
| Brand kit (8) | PiggyBank (no column): A | `f/brand`, `app/brand/email/[surface]`, `web/scripts/{gen-app-icons,og-image,og-pages}.mjs` | Port `f/brand`, `og-image.mjs`, `gen-app-icons.mjs` with this brand's logo |
| Outbox pattern (9) | PiggyBank (no column): G | `supabase/functions/send-outbox`, mig `0018_notifications`, `0023_notification_wiring`, `0670_instant_notifications`, `0827_r34p_notify_speed`, `l/edge/notify-kick.ts` | `kit/email` outbox; instant kick for urgent rows |
| Notification catalogue (9) | PiggyBank (no column): A | `emails/catalogue.json`, mig `0018_notifications`, `0026_reply_to_alignment` | New `emails/catalogue.json` for this business, rows ported from CarmaCars keys listed per release |
| Hand-built email templates (9) | PiggyBank (no column): A | `emails/{build,check,shots}.mjs`, `emails/src/*`, `web/tests/lint/emails-db.mjs` | Port `emails/build.mjs`, `check.mjs`, `shots.mjs`, `emails/src/*` components and layout |
| Email providers + sender chain (9) | PiggyBank (no column): G | `l/{email-ses,email-mail,email-combine}.ts`, `s/email-send.ts`, `i/email`, `docs/email-providers.md`, mig `0222_cloudflare_email`, `0531_email_provider_budgets`, `1750_r35_email_cloudflare_first`, `2570_r41_ses`, `2600_r41_email_route` | `kit/email` SES first, Resend fallback for transactional |
| Daily email cap + capacity (9) | PiggyBank (no column): G | mig `0043_email_cap`, `0530_hotfix_load_email_alerts`, `0900_r35v_fewer_repeats`, `1501_r35c_email_capacity` | Per-business cap setting (`0043`, `1501`) |
| Bounces and complaints (9) | PiggyBank (no column): G | `api/ses/events`, `l/ses-sns.ts`, mig `2630_r42_ses_events` | `/api/webhooks/ses` with `kit/email` `verifySns` |
| Email status tracking (9) | PiggyBank (no column): G | `api/email-status`, `api/email/send` | Status per outbox row on the record |
| Email aliases and reply-to desks (9) | PiggyBank (no column): A | `docs/email-aliases.md`, mig `0026_reply_to_alignment` | Per-brand desks (hello@, bookings@, billing@, privacy@) on this domain |
| Dedupe: one message per moment (9) | PiggyBank (no column): G | mig `0270_no_double_texts`, `0535_r27b_texts_emails`, `0900_r35v_fewer_repeats` | Port `0270`, `0900` rules |
| Plain staff emails (9) | PiggyBank (no column): G | `ch/11-06-plain-staff-emails.md`, mig `0584_owner_debit_amounts` | Staff copies in plain text |
| In-app alerts bell (9) | PiggyBank (no column): G | `f/alerts`, `s/alerts.ts`, `api/alerts/{latest,snooze}`, mig `0460_lead_alerts`, `0462_staff_alert_rules`, `0464_r27_alert_wiring`, `0465_staff_alerts_wired`, `docs/alerts/matrix.md`, `/admin/alerts`, `/staff/alerts` | Kit `alerts.sql.tmpl` + port `f/alerts` UI, `0460`, `0462` |
| Notes box (renter notes) (10) | PiggyBank (no column): G | `f/caller/RenterNotes.tsx`, mig `0800_r34n_caller_popup`, `2320_r37_cs_lead_hold`, `0850_r35r_activity_log` | Customer notes on the person page (from Telegram, email, chat), append-only |
| Texts inbox (Texts and calls) (10) | PiggyBank (no column): G | `f/phone/{PhoneInbox,InboxTabs,PhoneTimeline}.tsx`, `/admin/messages`, `/staff/messages`, mig `0085`, `0500_consolidation` | Telegram inbox instead: bot messages land in one staff inbox (new Telegram adapter) |
| Number masking for Sales (10) | PiggyBank (no column): G | mig `0970_r35z_roles_alerts` | Mask emails and handles on Sales reads |
| First-party beacon (12) | PiggyBank (no column): G | `l/track/{emit,shared}.ts`, `api/t`, mig `0060`, `0086`, `0103_live_visitors_heartbeat` | `kit/track` emit + `/api/track`; port `l/track/{emit,shared}.ts` events list |
| Live visitors (12) | PiggyBank (no column): G | `f/visitors`, `/admin/visitors`, `/staff/visitors`, `/admin/live`, mig `0060`, `0103`, `0190` | Port `f/visitors`, `/admin/visitors`, `/staff/visitors` |
| Visitor signals (29 rules) (12) | PiggyBank (no column): A | mig `0086_live_visitor_signals`, `/admin/live/signals` | Kit `signals.sql.tmpl` + port `0086` rule table with this business's rules |
| Booking likelihood score (12) | PiggyBank (no column): A | mig `0086`, `0460` | Port `0086` score with this business's weights |
| Signal alerts on their own (12) | PiggyBank (no column): G | mig `0814_r34o_signal_alerts` | Port `0814` |
| Visitor history (12) | PiggyBank (no column): G | `/admin/live/history`, mig `0118`, `0121` | Port `/admin/live/history`, `0118` |
| Lead capture from every form (12) | PiggyBank (no column): G | `f/capture`, `s/capture.ts`, `api/capture`, mig `0090`, `0344` | Port `f/capture`, `s/capture.ts`, `api/capture`, `0090`, `0344`; kit `cleanLead` |
| One Sales lead list (12) | PiggyBank (no column): G | `f/sales-leads`, `/admin/sales-leads`, `/staff/sales-leads`, mig `0950` | Port `f/sales-leads`, `/admin/sales-leads`, `/staff/sales-leads`, `0950` |
| Claims with timers (12) | PiggyBank (no column): G | mig `0950`, `0177` | Port `0950`, `0177` |
| Open pool (no auto-assign) (12) | PiggyBank (no column): G | mig `1152`, `2428` | Port `1152`, `2428` |
| Unassigned lead alerts (12) | PiggyBank (no column): G | mig `1153` | Port `1153_r35g_unassigned_lead_alerts` |
| Outcomes + attribution (12) | PiggyBank (no column): G | mig `0950`, `0057` | Port `0950` outcomes; won when an order follows within 60 days |
| Lead intent score (12) | PiggyBank (no column): A | mig `1506`, `1703`, `f/intent` | Rules only in R1 (`1506`), AI reading in R3 |
| Lead alerts (12) | PiggyBank (no column): G | mig `0460`, `0461` | Port `0460`, `0461` |
| Sales tracking + first reply target (12) | PiggyBank (no column): G | mig `0057`, `0177`, `0184`, `api/staff/request-claim` | 5-minute first reply target, port `0057`, `0177` |
| SEO foundation (13) | PiggyBank (no column): G | `f/seo`, `web/src/components/{JsonLd,Faq,AnswerBlock,Crumbs}.tsx`, mig `0061_seo`, `docs/blueprint/14-seo.md` | `kit/seo` (`pageMeta`, JSON-LD, robots, sitemap, og, llms); port `Faq`, `AnswerBlock`, `Crumbs` components |
| Per-item search copy (13) | PiggyBank (no column): A | mig `0061`, `0073`, `0074`, `0082` | Port `0061` per-item title/description builder |
| Sitemaps at scale (13) | PiggyBank (no column): G | `app/sitemap*.xml`, `app/sitemap-*/*`, `app/sitemap-files/*`, mig `0107`, `0109`, `0110`, `0119`, `0124` | `kit/seo` sitemap; port precomputed files when page count passes 5,000 |
| IndexNow + crawl speed (13) | PiggyBank (no column): G | mig `0124`, `0220`, `1101` | Port `0124`, `0220`, `1101` |
| Search Console API (13) | PiggyBank (no column): G | `s/gsc/google.ts`, `api/google/search-console/*`, `api/jobs/gsc`, `web/scripts/gsc*.mjs`, `wf/gsc.yml`, `f/seo/{gsc-sync,actions-model,ActionsView}.ts*`, mig `1860`, `1103`, `2640`, email `staff_seo_digest` | Kit `gsc.sql.tmpl` + `seo/gsc-sync.ts` in the tick; port `ActionsView` for Admin |
| Index coverage tracking (13) | PiggyBank (no column): G | mig `0564`, `1103` | Port `0564`, `1103` |
| SEO admin page (13) | PiggyBank (no column): G | `/admin/marketing/seo`, `/staff/marketing/seo`, `sa/seo.ts` | Port `/admin/marketing/seo`, `/staff/marketing/seo`, `sa/seo.ts` |
| OG images (13) | PiggyBank (no column): G | `web/scripts/{og-image,og-pages}.mjs` | `kit/seo` `ogHandler` |
| llms.txt for AI search (13) | PiggyBank (no column): G | `app/llms.txt`, `app/llms-full.txt`, `ch/10-23-ai-search.md` | `kit/seo` `llmsTxt`, `llmsFull` |
| Redirects (13) | PiggyBank (no column): G | `/rent/[hub]`, `l/redirects.test.ts` | Map the old site's URLs to the new ones with 301s; port `l/redirects.test.ts` |
| SEO audits (13) | PiggyBank (no column): G | `web/tests/lint/{seo-audit,linkcheck}.mjs`, `scripts/check-seo-copy.mjs` | `almash-seo-audit` + port `linkcheck.mjs` |
| Public pages set (14) | PiggyBank (no column): A | `web/src/app/{about,how-it-works,faq,contact,requirements,cancellation-policy,...}`, `f/home`, mig `0027_web_app`, `0563_hero_fleet` | Home, about, how it works, FAQ, contact, terms, privacy, careers link to the hub careers site |
| Site facts (14) | PiggyBank (no column): G | mig `0027` (`public.site_facts`) | Port `public.site_facts` from `0027` |
| My request page (14) | PiggyBank (no column): A | `/my-request`, `/book/sent/[number]` | Port `/my-request`, `/book/sent/[number]` |
| "How did you hear about us?" (15) | PiggyBank (no column): G | mig `0410`, `/admin/marketing/report` | Source captured on every request (`0410`) |
| Legal texts for lawyer (18) | PiggyBank (no column): G | mig `0051`, `0053` | Port `0051`, `0053` collection page |
| Staff list and per-person pages (25) | PiggyBank (no column): G | `/admin/staff`, `/admin/staff/[id]/sales` | Own staff page |
| To do (tasks) (26) | PiggyBank (no column): G | `/admin/tasks`, `/staff/tasks/[id]`, mig `0020`, `0235`, `0320`, `0325` | Kit `alerts.sql.tmpl` `app.todo` + port `0020`, `0235` (close themselves), `0320`, `0325` |
| Unanswered (26) | PiggyBank (no column): G | `f/unanswered`, `/admin/unanswered`, mig `1061`, `2321` | Port `f/unanswered`, `1061`, `2321` |
| Activity log (26) | PiggyBank (no column): G | `f/activity`, `api/staff/activity`, mig `0850` | Kit `app.activity` + port `f/activity`, `0850` |
| Admin logs (26) | PiggyBank (no column): G | `/admin/logs` | Port `/admin/logs` |
| Bug reports (26) | PiggyBank (no column): G | `f/bug-report`, `api/bug-report`, `/admin/bug-reports`, `/staff/bug-reports`, mig `2340` | Port `f/bug-report`, `api/bug-report`, `2340` |
| Admin overview (26) | PiggyBank (no column): A | `/admin/overview` | Port `/admin/overview` with this business's figures |
| New-request pulse (26) | PiggyBank (no column): G | mig `1055` | Port `1055` |
| E2E (Playwright) (28) | PiggyBank (no column): G | `web/tests/e2e/`, `web/playwright.config.ts` | Playwright at 375 and 1440 with axe; staff SSO against the kit fake hub |
| Crawl as every role (28) | PiggyBank (no column): G | `web/tests/lint/{crawl,crawl-roles}.mjs` | Port `crawl-roles.mjs` (kit `lint/crawl.mjs`) |
| Unit tests (Vitest) (28) | PiggyBank (no column): G | `**/*.test.ts` | `node --test` or Vitest next to code |
| Lighthouse (28) | PiggyBank (no column): G | `web/tests/lint/lighthouse.mjs` | Port `lighthouse.mjs` |
| Link check, SEO audit, copy lint, email DB check (28) | PiggyBank (no column): G | `web/tests/lint/*` | Kit lint + port `emails-db.mjs` |
| Screenshot + overflow tools (28) | PiggyBank (no column): G | `web/tests/tools/{shots,overflow}.mjs` | Port `web/tests/tools/{shots,overflow}.mjs` |
| Flaky = failure, no focused tests (28) | PiggyBank (no column): G | `docs/engineering-rules.md` | Policy |
| Test data rules (28) | PiggyBank (no column): G | `web/tests/fixtures/` | `example.test` only |
| VPS health (5 min) (29) | PiggyBank (no column): G | `wf/vps-health.yml`, `infra/vps/health/` | Own server timer |
| In-DB site check + job failure email (29) | PiggyBank (no column): G | mig `0062`, `0075`, `0104` | With in-database site health |
| Tasks close themselves (29) | PiggyBank (no column): G | mig `0235` | With To do |
| Outbox stale + backlog release (29) | PiggyBank (no column): G | mig `0601`, `0530`, `0583` | With the outbox |
| Client errors (29) | PiggyBank (no column): G | mig `0433`, `l/chunk-guard.ts` | With client error capture |
| Email provider fallback (29) | PiggyBank (no column): G | mig `2570`, `2600` | `kit/email` chain |
| SES suppression (29) | PiggyBank (no column): G | mig `2630` | `kit/email` suppression |
| Deploy self-check (29) | PiggyBank (no column): G | `web/scripts/verify-live.mjs`, `wf/worker-rollback.yml` | `verify-live.mjs` + rollback |
| Backups restore-tested (29) | PiggyBank (no column): G | `wf/backup.yml`, `wf/vps-backup.yml` | Own timers |

### Rows in R2

| Inventory row (section) | Mark | CarmaCars files to open | What to build or change here |
|---|---|---|---|
| Self-QA checks (2) | PiggyBank (no column): A | `web/scripts/selfqa-checks.mjs`, `l/selfqa-checks.test.ts` | Money totals and data shapes once payments exist |
| Data health nightly (3) | PiggyBank (no column): G | mig `0441_data_health`, `0442_data_health_guides`, `ch/11-07-data-health.md` | Port `0441`/`0442` checks for this business's tables |
| Status flows table + history (4) | PiggyBank (no column): G | mig `0011_status_flows` | Card application and concierge order flows |
| Limited views (5) | PiggyBank (no column): G | mig `0012_security`, `docs/permissions.md` | security_barrier views for staff who see rows but not money columns |
| Approval and money-limit guards (5) | PiggyBank (no column): G | mig `0012_security`, `0011_status_flows`, `0970_r35z_roles_alerts` | Refund limits by role, no self-approval |
| In-window access (5) | PiggyBank (no column): A | `docs/permissions.md` s2 | Staff see a customer only while their item is open |
| Signed file links (5) | PiggyBank (no column): G | `i/storage/sign.ts`, `app/d/[token]`, `app/files/[kind]/[key]`, `api/storage/[...key]` | Port `i/storage/sign.ts`, `app/d/[token]` |
| View-as (read-only) (5) | PiggyBank (no column): G | `l/security/view-as-guard.ts`, `s/view-as.ts`, `api/view-as/{start,exit}`, mig `0036_sign_in`, `2425_r40_view_as_unonboarded_field`, `/read-only` | Port `l/security/view-as-guard.ts`, `s/view-as.ts`, `/read-only` |
| Forced acceptance of updated terms (5) | PiggyBank (no column): G | mig `0721_updated_terms_acceptance`, `f/terms`, `s/terms.ts`, `/admin/settings/terms` | Port `0721`, `f/terms`, `s/terms.ts` |
| Account deletion (5) | PiggyBank (no column): G | `sa/account-deletion.ts`, mig `0390_native_apps`, `0391_native_apps_guides` | Port `sa/account-deletion.ts` with customer accounts |
| Email + password sign-in and sign-up (6) | PiggyBank (no column): G | `/sign-in`, `/create-account`, `/choose-portal`, `l/auth/`, `sa/auth.ts`, mig `0036_sign_in` | Customer accounts on this business's own Auth (spec D5); staff never sign in here |
| Password links (6) | PiggyBank (no column): G | `/reset-password`, `/update-password`, `/link-expired`, `s/auth-links.ts`, email `account_password_reset` | Port `/reset-password`, `/update-password`, `/link-expired`, `s/auth-links.ts` |
| One confirmation email per sign-up (6) | PiggyBank (no column): G | mig `0045_one_confirmation_email`, `scripts/deploy/auth-templates.mjs`, `/verify` | Port `0045` and `auth-templates.mjs` |
| Sessions and edge refresh (6) | PiggyBank (no column): G | `l/auth/{session-cookie,edge-refresh,jwt-verify}.ts` | `kit/auth` `supabase-cookie.ts`, `supabase-jwt.ts` |
| Security notice emails (6) | PiggyBank (no column): G | emails `account_security_notice`, `owner_bank_details_changed` | Port `account_security_notice` |
| Change own sign-in email (6) | PiggyBank (no column): G | mig `0742_r33h_change_own_email` | Port `0742` |
| Self profile everywhere (6) | PiggyBank (no column): G | mig `0812_r34o_self_profile`, `s/self-profile.ts`, `/account/profile`, `/owner/profile`, `/staff/profile`, `/investor/profile`, `/admin/settings/profile` | Port `0812`, `s/self-profile.ts` for customer portal; staff profile lives at the hub |
| After-sign-in routing (6) | PiggyBank (no column): G | `s/after-sign-in.ts`, `s/portals.ts`, `app/app` | Port `s/after-sign-in.ts`, `s/portals.ts` |
| Customer (renter) portal (7) | PiggyBank (no column): A | `web/src/app/account/*`, `f/portal`, mig `0028_renter_portal`, `0152_renter_portal_design`, `0452_portals_guides`, `1203_r35h_still_needed`, `2422_r40_guides` | Cardholder portal (issuer agreed it can be fully modified; integration method in OPEN_QUESTIONS) |
| Address autofill (8) | PiggyBank (no column): A | `f/addresses`, `api/address`, `api/address/place`, `wf/addresses.yml`, `web/scripts/addresses/load.mjs`, mig `2120_r36x_ca_addresses` | Port `f/addresses`, `api/address` (Canadian address DB, `2120`) |
| Bookings search (8) | PiggyBank (no column): A | mig `0200_bookings_search` | Search by number, name, phone, email |
| XLSX/CSV/ZIP export (8) | PiggyBank (no column): G | `l/xlsx.ts`, `l/zip.ts`, `app/admin/reports/export`, `api/payments/export` | Port `l/xlsx.ts`, `l/zip.ts` |
| PDF generation (8) | PiggyBank (no column): G | `s/pdf-jobs.ts`, `api/jobs/pdf`, mig `0032_pipeline_documents` | Port `s/pdf-jobs.ts`, `api/jobs/pdf`, pdf-lib |
| Text alerts (customer choice) (9) | PiggyBank (no column): G | mig `0096_text_alerts`, `sa/notify-channel.ts`, `/account/notifications`, `/owner/notifications` | Port `0096`, `sa/notify-channel.ts` |
| Staff digests (9) | PiggyBank (no column): A | emails `staff_digest_*`, `staff_weekly_summary`, `emails/src/emails/_digest.mjs`, `f/notifications`, mig `0583_email_volume` | Port `_digest.mjs` and `staff_digest_*` for this business's roles |
| Reminders engine (9) | PiggyBank (no column): G | mig `0181_no_evening_reminder`, `0199_interview_reminder_text_only`, `2590_r41_reminders` | Port `2590_r41_reminders` |
| Calendar invites (ICS) (9) | PiggyBank (no column): G | `api/booking-ics/[token]`, `api/townhall-ics`, `api/ical/[token]` | Port `api/booking-ics/[token]` |
| Email the customer from the portal (10) | PiggyBank (no column): A | `f/messages`, mig `0187_portal_emails_deposits`, emails `renter_staff_message`, `insurance_staff_message` | Port `f/messages`, `0187`, `renter_staff_message` |
| Auto leads (12) | PiggyBank (no column): A | mig `0741`, `0950`, `2670` | Port `0741`, `0950`, `2670` sources |
| Bulk assignment (12) | PiggyBank (no column): G | mig `2411_r40_leads` | Port `2411_r40_leads` bulk part |
| Whole person on the lead (12) | PiggyBank (no column): G | mig `2411_r40_leads`, `0850_r35r_activity_log`, `f/activity` | Port `2411`, `0850`, `f/activity` |
| Person signals timeline (12) | PiggyBank (no column): G | mig `2411_r40_leads` | Port `2411` timeline |
| Sales dashboard + leaderboard (12) | PiggyBank (no column): G | `f/sales-leads/SalesDashboard.tsx`, `f/townhall/Townhall.tsx`, mig `0950`, `0970` | Port `f/sales-leads/SalesDashboard.tsx` |
| No credit for support (12) | PiggyBank (no column): G | mig `2330` | Port `2330` |
| Request-failure follow-up (12) | PiggyBank (no column): G | mig `2670`, `2671` | Port `2670`, `2671` |
| Drafts (finish later) (16) | PiggyBank (no column): G | mig `0148` | Port `0148` |
| Secondary contact (16) | PiggyBank (no column): G | mig `1302` | Port `1302` |
| Manual payments (cash, e-Transfer) (17) | PiggyBank (no column): G | mig `0044`, `0970`, `sa/manual-records.ts` | Port `0044`, `sa/manual-records.ts` |
| Payments view (Finance) (17) | PiggyBank (no column): G | `/admin/payments`, `/staff/payments`, `f/money`, `api/payments/export`, mig `0151` | Port `/admin/payments`, `f/money`, `0151` |
| Refunds and disputes (17) | PiggyBank (no column): G | mig `0005`, `0032`, `s/agreements/dispute-pack.ts`, email `renter_refund_issued`, `staff_dispute_opened` | Port `0005`, `s/agreements/dispute-pack.ts`, `renter_refund_issued`, `staff_dispute_opened` |
| Balance overdue chase (17) | PiggyBank (no column): G | email `renter_balance_overdue` | Port `renter_balance_overdue` |
| In-house e-signature everywhere (18) | PiggyBank (no column): G | `f/signing`, `s/signing/{certified,content,prepare}.ts`, `api/sign/prepare`, mig `0154`, `0186`, `0193`, `0720`, `0790` | Port `f/signing`, `s/signing/*`, `api/sign/prepare`, `0154`, `0186`, `0193`, `0720`, `0790` (SHARED_TODO: move to kit) |
| Sign links and sign-now (18) | PiggyBank (no column): G | `/sign/agreement/[token]`, `/sign/driver/[token]`, `/sign/owner/[token]`, `/admin/bookings/[number]/sign-now`, `s/sign-requests.ts` | Port `/sign/agreement/[token]`, `s/sign-requests.ts` |
| Agreement generation, versions, wording per booking (18) | PiggyBank (no column): A | `s/agreements/{bundle,versions}.ts`, `s/agreement-auto.ts`, `api/jobs/agreements`, `api/agreement-version/[token]/[which]`, mig `0154`, `0178`, `0198`, `0542` | Port `s/agreements/{bundle,versions}.ts`, `s/agreement-auto.ts`, `0154`, `0178`, `0198`, `0542` |
| Paper signature fallback (refused) (18) | PiggyBank (no column): G | mig `0044`, `0790` | Port `0044`, `0790` |
| Document store (18) | PiggyBank (no column): G | `f/documents`, `s/files.ts`, `app/*/documents/[id]`, mig `0001`, `0032`, emails `owner_document_due`, `staff_expiry_watch` | Port `f/documents`, `s/files.ts` |
| Forms drafts (18) | PiggyBank (no column): G | mig `0022`, `0094` | Port `0022`, `0094` |
| Reconciliation (22) | PiggyBank (no column): G | `s/money-steps.ts`, `/admin/reconciliation`, `/staff/reconciliation` | Port `s/money-steps.ts`, `/admin/reconciliation` |
| Fee audit at deploy (22) | PiggyBank (no column): A | `scripts/deploy/fee-audit.sh` | Port `fee-audit.sh` against this business's fee table |
| Guided actions (26) | PiggyBank (no column): G | `sa/guided.ts`, mig `0078`, `ch/10-21-guided-actions.md` | Port `sa/guided.ts`, `0078` |
| Approvals (26) | PiggyBank (no column): G | email `staff_approval_needed`, mig `0012` | Port `staff_approval_needed` |
| View-as and portals list (26) | PiggyBank (no column): G | `/admin/portals` | Port `/admin/portals` |
| Data health nightly (29) | PiggyBank (no column): G | mig `0441` | With data health |
| Request failure retry (29) | PiggyBank (no column): G | mig `2670` | With request-failure follow-up |

### Rows in R3

| Inventory row (section) | Mark | CarmaCars files to open | What to build or change here |
|---|---|---|---|
| Usage-based degrade to saved copy (1) | PiggyBank (no column): G | mig `1860_r35g3_seo_loop`, `l/edge/page-cache.ts` | Server-side counters only (no Cloudflare usage API) |
| Usage guard (3) | PiggyBank (no column): G | mig `0080_usage_guard_assistant`, `0221_usage_alert_texts`, `0320_owner_todo_usage_noise`, `0323_usage_alerts_in_app`, `f/usage`, `wf/usage.yml`, `web/scripts/cf-usage.mjs`, `api/jobs/usage`, `/admin/settings/usage` | Ledger for AI, email, maps; arrives with AI features |
| Google Maps daily caps (3) | PiggyBank (no column): G | mig `0113_maps_daily_cap`, `i/maps/{budget,address-book}.ts` | Only if Google Places is used for address autofill |
| Account merge (4) | PiggyBank (no column): G | mig `0955_r35y_account_merge`, email `renter_accounts_merged` | Port `0955` and email `renter_accounts_merged` |
| SSRF guard on partner feeds/photos (5) | PiggyBank (no column): G | `ch/11-11-r35-security-audit.md`, `s/drive-import.ts` | When any outside URL is fetched (photo import, feeds) |
| Google OAuth sign-in (6) | PiggyBank (no column): G | `s/oauth-sign-in.ts`, `l/auth/oauth.ts`, `app/auth/{oauth,callback}` | Port `s/oauth-sign-in.ts`, `l/auth/oauth.ts` |
| Sign-in settings (6) | PiggyBank (no column): G | `s/sign-in-settings.ts` | Port `s/sign-in-settings.ts` |
| OAuth server + MCP connector (6) | PiggyBank (no column): G | `api/oauth/*`, `/oauth/authorize`, `api/mcp`, `f/api-access`, mig `0562_api_access`, `0732_connector_admin_actions`, `0810_r34o_book_now_connector`, `1156_r35g_connector_admin_ops`, `1873_r35gaps4_connector_claim_files` | Port `api/oauth/*`, `api/mcp`, `0562`, `0732`; tools named for this business |
| API keys (bearer) (6) | PiggyBank (no column): G | mig `0562_api_access`, `sa/api-access.ts` | Port `0562`, `sa/api-access.ts` |
| Partner portal (no sign-in key link) (7) | PiggyBank (no column): A | `/partners/portal/[id]/[key]`, `app/partner-widget/[partner]`, `app/partner-feed/[partner]`, `s/referral/portal.ts` | Business-admin portal for concierge partners |
| Site search (header) (8) | PiggyBank (no column): G | `f/search`, `api/search/{index,mine}`, mig `0561_site_search`, `/admin/search` | Port `f/search`, `api/search/{index,mine}`, `0561` |
| Email volume pacing (9) | PiggyBank (no column): G | mig `0583_email_volume`, `ch/11-06-email-volume.md` | Port `0583` with campaigns |
| Inbound email (9) | PiggyBank (no column): G | `infra/cloudflare/email-forwarder/worker.js`, `l/platform/inbound-email.ts`, `api/inbound/{ask,turo}` | Port `infra/cloudflare/email-forwarder/`, `l/platform/inbound-email.ts`, `api/inbound/ask` |
| Staff quiet hours + focus mode (9) | PiggyBank (no column): G | mig `0466_staff_alerts_features`, `1872_r35gaps4_staff_quiet_texts_emails` | Own per-person quiet hours |
| Web push + native push (9) | PiggyBank (no column): G | `f/push`, `l/push/{webpush,fcm}.ts`, `s/push.ts`, `api/jobs/push`, mig `0300_push_notifications`, `0463_customer_push_topics`, `0523_alert_prompts_app_links`, `scripts/deploy/vapid.sh` | Port `f/push`, `l/push/webpush.ts`, `0300`, `vapid.sh` |
| Customer push topics (9) | PiggyBank (no column): G | mig `0463_customer_push_topics` | Port `0463` |
| Comeback emails (9) | PiggyBank (no column): G | emails `renter_comeback_1w`, `renter_comeback_1m` | Port `renter_comeback_1w`, `renter_comeback_1m` |
| Live chat (10) | PiggyBank (no column): G | `f/chat`, `s/chat.ts`, `api/chat`, mig `0060_live_visitors_chat`, `0100_games3_chat_greeting`, `0370_live_chat_ai_autoclose`, email `renter_chat_transcript`, `staff_chat_waiting` | Port `f/chat`, `s/chat.ts`, `api/chat`, `0060`, `0370`, emails `renter_chat_transcript`, `staff_chat_waiting` |
| Meta messaging (Messenger, Instagram, WhatsApp) (10) | PiggyBank (no column): G | `i/meta-messaging.ts`, `api/webhooks/meta`, mig `2110_r36x_auto_replies` | Plus Telegram (primary) through the same inbox |
| AI auto-replies on all channels (10) | PiggyBank (no column): A | `f/auto-reply/{faq.ts,AutoReplies.tsx}`, `s/auto-reply.ts`, `api/inbound/ask`, mig `2110_r36x_auto_replies`, `2515_r40_go_live_settings` | Port `f/auto-reply`, `s/auto-reply.ts`, `2110`; answers from this business's FAQ |
| LLM adapter (Workers AI) + fake (11) | PiggyBank (no column): G | `i/llm/{workers-ai,fake,index}.ts` | Port `i/llm/*` |
| AI budget by feature (11) | PiggyBank (no column): G | mig `0133_ai_budget_and_assistant_tools`, `i/ai/{guard,paused}.ts` | Port `0133`, `i/ai/{guard,paused}.ts` |
| Claude connector (MCP) (11) | PiggyBank (no column): G | `api/mcp`, mig `0562`, `0732`, `0810`, `1156`, `1873` | With the OAuth server row |
| AI chat answers (11) | PiggyBank (no column): G | `s/chat.ts`, mig `0370` | With live chat |
| AI auto-replies (11) | PiggyBank (no column): A | `s/auto-reply.ts` | With live chat |
| AI lead intent reading (11) | PiggyBank (no column): A | `s/intent-ai.ts`, mig `1506_r35c_lead_intent`, `1703_r35fix_intent_channels` | Port `s/intent-ai.ts`, `1506`, `1703` |
| AI SEO writing queue (11) | PiggyBank (no column): G | `web/scripts/seo-queue.mjs`, `wf/seo-queue.yml`, `s/seo-job.ts`, mig `1860_r35g3_seo_loop` | Port `seo-queue.mjs`, `s/seo-job.ts`, `1860` (run in the tick, not a scheduled workflow, spec D9) |
| One-click visitor actions (12) | PiggyBank (no column): A | mig `0086` | Port `0086` actions (invite to chat needs live chat) |
| Live map (12) | PiggyBank (no column): A | `f/live-map`, `/admin/live-map`, `api/staff/live-map`, `web/scripts/live-map/`, mig `0242`, `0311`, `1064`, `1080` | Port `f/live-map`, `api/staff/live-map` |
| Region and scope switches (13) | PiggyBank (no column): G | mig `2350_r37_seo_market`, `2402_r40_seo_scope`, `2403` | Port `2350`, `2402`, `2403` |
| Page families (13) | PiggyBank (no column): A | `f/{events,airports,rent-vs-own}`, `/events`, `/airport-car-rental`, `/body-shop`, `/detailing`, mig `2003`, `0121`, `0123` | Port `f/events` and `0121`/`2003` page family pattern |
| Longer pages from real data (13) | PiggyBank (no column): G | mig `1100_r35m_seo_depth`, `2000_r36s_positive_copy_demand_steer` | Port `1100`, `2000` rules |
| Reviews on SEO pages (13) | PiggyBank (no column): G | mig `2002_r36s_reviews_everywhere`, `web/src/components/Reviews.tsx` | Port `2002`, `Reviews.tsx`; `kit/seo` `reviews-ld.ts` only with real reviews |
| Writing kit (13) | PiggyBank (no column): G | `f/kit`, `ch/10-24-writing-kit.md` | Port `f/kit` |
| SEO batches doc (13) | PiggyBank (no column): G | `docs/seo-batches.md`, `seo/batches` | Port `docs/seo-batches.md` |
| Catalogue listing + filters (14) | PiggyBank (no column): A | `/cars`, `f/fleet`, mig `0102`, `0126`, `0352`, `0520`, `0035`, `0065` | Concierge offers list (discounts by category) |
| Item page (14) | PiggyBank (no column): A | `/cars/[slug]`, `f/car`, `f/vehicle-page`, `f/listing-page` | Offer page with the request button |
| Exit intent (14) | PiggyBank (no column): G | mig `0101` | Port `0101` |
| Greeting by name (14) | PiggyBank (no column): G | mig `0324`, `ch/11-06-greeting-name.md` | Port `0324` |
| PWA manifest + install (14) | PiggyBank (no column): G | `app/manifest.webmanifest`, `app/app` | Port `app/manifest.webmanifest` |
| Email campaigns (15) | PiggyBank (no column): G | `f/marketing-emails`, `/admin/marketing/emails`, `/staff/marketing/emails`, mig `2520`, `2521`, emails `marketing_weekly`, `marketing_new_vehicle` | Port `f/marketing-emails`, `2520`, `2521`, `marketing_weekly`, `marketing_new_vehicle` |
| Promo codes + expiry (15) | PiggyBank (no column): G | mig `0161`, emails `renter_promo_expiry_*` | Port `0161`, `renter_promo_expiry_*` |
| My discounts (15) | PiggyBank (no column): G | mig `2423`, `/account/rewards` | Port `2423`, `/account/rewards` |
| Reviews: requests (15) | PiggyBank (no column): G | `f/reviews`, `api/jobs/reviews`, `/review/[token]`, mig `0146`, `1870`, emails `renter_review_*` | Port `f/reviews`, `api/jobs/reviews`, `/review/[token]`, `0146`, `1870`, `renter_review_*` |
| Reviews: Google sync + outside reviews (15) | PiggyBank (no column): G | `s/reviews/google.ts`, `api/google/reviews/*`, `sa/outside-reviews.ts`, `api/review-photo`, mig `2002`, `/admin/reviews`, `/staff/reviews` | Port `s/reviews/google.ts`, `api/google/reviews/*`, `sa/outside-reviews.ts` |
| Review helper for staff (15) | PiggyBank (no column): G | `sa/review-helper.ts`, `/staff/review-requests`, `/staff/review/[number]` | Port `sa/review-helper.ts`, `/staff/review-requests` |
| Event pages for marketing (15) | PiggyBank (no column): A | `/admin/marketing/events` | Port `/admin/marketing/events` |
| Request to book (16) | PiggyBank (no column): A | `/book`, `/book/[slug]`, `f/booking`, `s/request.ts`, mig `0016`, `0019`, `0130` | Concierge request: cardholder asks for a discounted service; business answers |
| Booking page (six sections) (16) | PiggyBank (no column): A | `/admin/bookings/[number]`, `f/booking-page`, `f/booking-sections` | Concierge order page in sections |
| Tax rules (16) | PiggyBank (no column): A | mig `0112`, `0175`, `0873`, `1105` | Concierge order tax rules (OPEN_QUESTIONS) |
| Wallet + calendar link (16) | PiggyBank (no column): G | `f/wallet`, `s/wallet.ts`, `app/account/bookings/[number]/wallet`, mig `0215` | Port `f/wallet`, `s/wallet.ts`, `0215` |
| Pay links (17) | PiggyBank (no column): G | `/pay/[token]`, `s/{paylink,pay-token}.ts`, mig `0260` | Crypto pay link pattern (tokenised page, confirms on chain) |
| Sign and pay on one page (17) | PiggyBank (no column): G | mig `0185`, `0750` | Accept terms and pay in one flow |
| Dev fake payments (17) | PiggyBank (no column): G | `api/dev/fake-payments`, `i/payments/fake.ts` | Fake crypto adapter for tests |
| Daily checks (20) | PiggyBank (no column): G | `/staff/checks`, mig `0006` | Port `/staff/checks` |
| Customer invoices (22) | PiggyBank (no column): G | `/admin/invoices/new`, mig `1108` | B2B licence invoices |
| Referral partners (24) | PiggyBank (no column): A | `f/referral`, `f/referral-agreement`, `/admin/referral-partners`, `app/admin/referral-partners/[id]/flyer`, `/partners/body-shops`, `/partners/tow-trucks`, mig `0164`, `2361`, `2424` | Affiliates and resellers with commission |
| Usage guard + degrade (29) | PiggyBank (no column): G | mig `0080`, `1860` | With usage guard |
| Account merge (29) | PiggyBank (no column): G | mig `0955` | With account merge |

### Rows in R4

| Inventory row (section) | Mark | CarmaCars files to open | What to build or change here |
|---|---|---|---|
| Audits as records (2) | PiggyBank (no column): G | `docs/audit/`, mig `0034_audit_fixes`, `0035_launch_audit`, `0079_audit_fixes`, `0104_audit3_fixes` | Security and launch audit as a doc, fixes as a migration |
| Self-heal that learns (3) | PiggyBank (no column): G | `wf/self-heal.yml`, `.github/self-heal/{heal.mjs,runbook.json}`, `l/self-heal/decide.ts`, `docs/runbook-outage.md` | Own copy of the runbook and `heal.mjs` (no hub) |
| CPU and storage trimming (3) | PiggyBank (no column): G | mig `0076_cpu_and_storage`, `docs/sql/2026-10-21-audit-compaction.sql` | Audit-log compaction once volume exists |
| Data retention purge (4) | PiggyBank (no column): A | `api/jobs/purge`, mig `0071_coverage_proof`, `0121_retention_auto_services` | Purge job in the tick with this business's retention rules |
| Security audit release (5) | PiggyBank (no column): G | mig `1600_r35sec_hardening`, `ch/11-11-r35-security-audit.md` | Run the `1600_r35sec_hardening` checklist against this repo |
| Native app links (6) | PiggyBank (no column): G | `api/app-links/{apple,android}` | Only when a store app ships |
| Guide/guides links in emails (9) | PiggyBank (no column): A | mig `0681_licence_link_emails` | Port `0681` pattern |
| Staff assistant (floating) (11) | PiggyBank (no column): A | `f/assistant`, `s/assistant.ts`, `api/staff/assistant`, mig `0080`, `0133`, `0810` | Port `f/assistant`, `s/assistant.ts`; change cards for this business's actions |
| AI interview scoring (11) | PiggyBank (no column): G | `s/interviews.ts`, `api/careers/interview/[token]`, mig `0380`, `0585`, `2590`, `2672`, `2680`, `2695` | Own hiring only if staff are hired for this brand |
| AI social video (11) | PiggyBank (no column): G | `f/social/video.ts`, `api/social/video`, mig `2210` | Port `f/social/video.ts`, `2210` |
| AI guide rewrite (11) | PiggyBank (no column): G | `api/jobs/guide-rewrite` | With guides |
| Risk-style flags (existing) (12) | PiggyBank (no column): A | `f/licence/LicenceChecks.tsx`, mig `2300`, `0230`, `0155`, `0040`, `0441` | One risk panel per person (new, inventory 30) |
| Staff gamification (what exists) (12) | PiggyBank (no column): G | see section 20 | Leaderboard from the sales dashboard; points and challenges are hub work |
| Search terms x places (programmatic) (13) | PiggyBank (no column): A | `f/places`, `/car-rental/[slug]/[place]`, mig `0095`, `0098`, `0115`, `0522`, `1102`, `2402` | Pages by use case and country (where the card is offered) |
| Languages (18) (13) | PiggyBank (no column): A | `/[lang]/*`, `f/i18n`, `web/scripts/seo-i18n.mjs`, `wf/seo-i18n.yml`, mig `2004`, `2302` | Port `/[lang]/*`, `f/i18n`, `seo-i18n.mjs`, `2004`, `2302` |
| Discount games (customer) (14) | PiggyBank (no column): A | `f/games`, `api/games`, mig `0069`, `0081`, `0100`, `0101`, `0170`, `0171`, `0172`, `0176`, `0353`, emails `renter_game_code*`, `/staff/game-leads` | Prize game for email capture |
| Referral/partner links (14) | PiggyBank (no column): G | `app/r/[code]`, `app/p/[code]/[slug]` | Port `app/r/[code]`, `app/p/[code]/[slug]` |
| Guides on the public site (14) | PiggyBank (no column): G | `/guides`, `/guides/[slug]` | Port `/guides`, `/guides/[slug]` with `kit/guides` |
| Social scheduler (15) | PiggyBank (no column): G | `f/social/SocialQueue.tsx`, `/admin/marketing/social`, `/admin/settings/meta-publishing`, `i/meta.ts`, mig `2220` | Port `f/social/SocialQueue.tsx`, `2220`, `i/meta.ts` |
| Short social video (15) | PiggyBank (no column): G | `f/social/ShortVideo.tsx`, mig `2210` | Port `f/social/ShortVideo.tsx` |
| Advertising automation (15) | PiggyBank (no column): A | `f/ads`, `s/ads.ts`, `api/jobs/ads`, `/admin/marketing/ads`, `/admin/marketing/recruit`, mig `0167`, email `owner_recruit_outreach` | Port `f/ads`, `s/ads.ts`, `0167` |
| Marketplace/directory sign-ups (15) | PiggyBank (no column): A | `/admin/marketing/listings` | Port `/admin/marketing/listings` |
| Rewards (loyalty) (15) | PiggyBank (no column): A | `f/rewards`, `sa/rewards.ts`, `/admin/settings/rewards`, `app/account/rewards/follow/[platform]`, mig `0214`, `1305`, `2421`, email `renter_rewards_expiring` | Port `f/rewards`, `sa/rewards.ts`, `0214`, `1305`, `2421` |
| Staff agreements auto (18) | PiggyBank (no column): G | `f/person-agreements`, `s/staff-agreement-auto.ts`, `web/scripts/gen-person-agreements.mjs`, mig `1060`, `2470`, `docs/source/va_agreement.md` | Own copy only if staff are hired |
| Drive photo import (21) | PiggyBank (no column): G | `s/drive-import.ts`, `api/jobs/drive-import`, `/admin/vehicles/import-photos`, mig `0760` | Port `s/drive-import.ts`, `0760` |
| Company monthly statement (22) | PiggyBank (no column): G | `/admin/reports`, `/admin/money`, mig `0037`, `docs/source/owner_billing_spec.md` | Port `/admin/reports`, `/admin/money` |
| Expenses (22) | PiggyBank (no column): G | `/admin/expenses` | Port `/admin/expenses` |
| Partner invoices (22) | PiggyBank (no column): A | `f/partner-invoices`, `api/partner-invoice/[token]`, `api/staff/partner-invoice`, mig `0547`, email `partner_invoice` | Port `f/partner-invoices`, `0547`, `partner_invoice` |
| Channel partners (distribution) (24) | PiggyBank (no column): A | `f/channel`, `/admin/settings/partners` | B2B licensees with API keys (white-label) |
| Role KPIs + scorecards (25) | PiggyBank (no column): A | `f/kpis`, `/admin/kpis`, `/staff/scorecard`, `/admin/staff/[id]/scorecard`, mig `1504` | Port `f/kpis`, `1504` with this business's KPIs |
| Commissions (25) | PiggyBank (no column): A | `/admin/money/commissions`, `/staff/my-sales`, mig `0058`, `0059`, `0340`, `1109`, `2330`, emails `staff_commission_*` | Port `/admin/money/commissions`, `0058`, `0059`, `2330` |
| "Stuck?" help (26) | PiggyBank (no column): G | `f/help`, `api/help`, mig `0510` | Port `f/help`, `0510` |
| User guides that update themselves (26) | PiggyBank (no column): G | `f/guides`, `s/guides.ts`, `docs/guides/{content,src,pdf,portal-facts.md}`, `web/scripts/{guide-*,guides-pdf,seed-guides,portal-facts}.mjs`, `wf/guides.yml`, `guides-pdf.yml`, `api/jobs/guide-*`, `app/guide-pdf/[portal]`, `/admin/settings/guides`, mig `0044`, `0049`, `0050`, `0055`, `0059`, `0168` | Port `f/guides`, `s/guides.ts`, guide scripts; `kit/guides` renderer |
| Self-heal runbook signatures (29) | PiggyBank (no column): G | `.github/self-heal/{runbook.json,heal.mjs}`, `l/self-heal/decide.ts`, `wf/self-heal.yml` | Own runbook |

### Rows in R5

| Inventory row (section) | Mark | CarmaCars files to open | What to build or change here |
|---|---|---|---|
| Partner CRM sync (12) | PiggyBank (no column): A | `f/partner-crm`, `i/crm`, `api/jobs/partner-crm`, mig `0147` | Only if a partner asks for it |
| Investor search traction (13) | PiggyBank (no column): G | mig `1507` | With investor portal |
| Kickbacks and repair costs in profit (22) | PiggyBank (no column): A | `/admin/money/kickbacks`, `api/staff/profit-extras`, mig `0581` | Port `/admin/money/kickbacks`, `0581` |
| Finance model sheets (22) | PiggyBank (no column): A | `f/finance-model`, `s/finance-model.ts`, `/admin/money/model`, `app/admin/money/model/excel`, mig `0420` | Port `f/finance-model`, `0420` |
| Investor statements + docs + signing (23) | PiggyBank (no column): G | `/investor/statements`, `/investor/sign`, `app/investor/statements/year/[year]` | Off by default |
| Investor updates (23) | PiggyBank (no column): G | `/investor/updates`, mig `0580` | Off by default |
| Careers site + applications (25) | PiggyBank (no column): G | `/careers`, `/careers/[slug]/apply`, `f/careers`, `s/careers.ts`, mig `0173`, `0179`, `0180`, `0219`, `1067`, `docs/source/va_hiring_package.md` | Own careers page only if hiring |
| Scoring and stages (25) | PiggyBank (no column): G | `/admin/hiring`, `sa/hiring.ts`, mig `0173`, `0226`, emails `applicant_*` | Only if hiring |
| Interview booking (25) | PiggyBank (no column): G | `/careers/book/[token]`, `/careers/book/[token]/confirm`, mig `0179`, `0189`, `0199`, `0211`, `0229`, `1068`, `2590` | Only if hiring |
| Google Meet interviews (25) | PiggyBank (no column): G | `f/meet`, `s/meet/google.ts`, `api/google/calendar/*`, `api/jobs/meet`, mig `2303` | Only if hiring |
| AI interviews (25) | PiggyBank (no column): G | `/careers/interview/[token]`, `s/interviews.ts`, `api/jobs/interviews`, mig `0380`, `0585`, `2590`, `2672`, `2680`, `2695`, `ch/11-06-interview-microphone.md` | Only if hiring |
| One-step Hire (25) | PiggyBank (no column): G | `s/hire.ts`, `s/invite.ts`, mig `0730`, `0970` | Only if hiring |
| Staff onboarding gate (25) | PiggyBank (no column): G | `f/staff-onboarding`, `/staff/welcome`, `sa/welcome.ts`, mig `1060`, `1151`, `1154`, `2251`, `2373`, `2470`, email `staff_agreement_reminder` | Only if hiring |
| Academy (25) | PiggyBank (no column): G | `f/academy`, `s/academy.ts`, `/admin/academy`, `/staff/academy`, `api/academy/video`, mig `0207`, `0208`, `0731`, `0802`, `0840`, `0842`, `2301`, `2151` | Only if hiring |
| Schedules (25) | PiggyBank (no column): G | `f/staff-schedule`, `/admin/schedules`, `/staff/schedule`, mig `1502`, `2250` | Only if hiring |
| Clock, breaks, inactivity (25) | PiggyBank (no column): G | `f/staff-clock`, `/admin/timesheet`, `/staff/timesheet`, `/staff/hours`, mig `1061`, `1800`, email `staff_inactivity_warning` | Only if hiring |
| Team group messages (25) | PiggyBank (no column): G | email `staff_team_group` | Only if hiring |
| Who has not signed (25) | PiggyBank (no column): G | `f/manual` | Only if hiring |

### Not built (reason given)

| Inventory row (section) | Mark | CarmaCars files to open | What to build or change here |
|---|---|---|---|
| Cloudflare Worker target (OpenNext) (1) | PiggyBank (no column): G | `web/custom-worker.ts`, `web/wrangler.jsonc`, `web/open-next.config.ts`, `scripts/deploy/{cloudflare.sh,wrangler-config.mjs,keep-assets.mjs,open-next/}` | Spec D1: Node standalone in Docker only |
| Dual hosting switch (1) | PiggyBank (no column): G | `l/platform/runtime.ts`, `docs/hosting/off-cloudflare.md` | Spec D1: one hosting target, no `HOSTING_TARGET` |
| Worker rollback, tail and logs (1) | PiggyBank (no column): G | `wf/worker-rollback.yml`, `worker-tail.yml`, `cf-logs.yml`, `web/scripts/{cf-errors,cf-traffic,cf-analytics}.mjs` | Rollback is `ci.yml` workflow_dispatch `rollback` (previous image) |
| Phone line check (3) | PiggyBank (no column): G | `wf/quo-check.yml` | No shared line; Telegram is the main channel |
| Phone sign-in by SMS code (6) | PiggyBank (no column): G | mig `0091_phone_sign_in`, `s/auth-sms.ts`, `api/webhooks/auth-sms`, `sa/phone-auth.ts` | Telegram-first brand; no SMS provider by default |
| Phone without SMS (abroad) (6) | PiggyBank (no column): G | mig `0843_hotfix_contact_phone` | No SMS sign-in by default |
| Limit-reached falls back to text (9) | PiggyBank (no column): G | mig `0212_email_limit_texts` | No texts by default |
| Quiet hours (customer texts) (9) | PiggyBank (no column): G | mig `0282_text_quiet_end_clock`, `1871_r35gaps4_renter_text_quiet` | No texts by default |
| Quo webhook intake (10) | PiggyBank (no column): G | `api/webhooks/quo`, `f/phone/webhook.ts`, mig `0085_quo_phone`, `0270`, `0535` | Not on the shared line |
| Caller matching (10) | PiggyBank (no column): G | mig `0085_quo_phone` (`app.phone_match`), `0190_quo_contacts_visitor_names` | Not on the shared line |
| Caller pop-up (incoming call) (10) | PiggyBank (no column): G | `f/caller/{CallerPopup.tsx,model.ts,caller.css}`, `api/staff/phone`, mig `0800_r34n_caller_popup`, `0970_r35z_roles_alerts`, `ch/11-08-r34-caller-popup.md`, e2e `caller-popup.spec.ts` | Not on the shared line |
| Pop-up behaviour (10) | PiggyBank (no column): G | `f/caller/CallerPopup.tsx`, `ch/11-12-r43-call-helper.md` | Not on the shared line |
| After-call summary (10) | PiggyBank (no column): G | mig `0085_quo_phone`, `1880_r35_call_recordings`, `s/twilio-call.ts`, `i/transcribe`, `api/staff/phone/recording` | No calls |
| Missed-call handling (10) | PiggyBank (no column): G | mig `0085_quo_phone`, `0950_r35y_sales_leads`, `2321_r37_calls_first`, `1061_r35k_clock_partners_unanswered`, `f/unanswered` | No calls |
| Quo contacts sync (10) | PiggyBank (no column): G | `f/phone/quo-contacts.ts`, `api/jobs/phone`, mig `0190_quo_contacts_visitor_names` | No Quo |
| Call and Text buttons via Quo (10) | PiggyBank (no column): G | `f/phone/{QuoButtons.tsx,quo-links.ts}`, mig `0500_consolidation` | Telegram button instead (main call to action) |
| Site Call button (Twilio bridge) (10) | PiggyBank (no column): G | `s/twilio-call.ts`, `f/phone/twilio.ts`, `api/webhooks/twilio/[leg]`, mig `0970_r35z_roles_alerts`, `1880_r35_call_recordings` | No calls |
| Caller's own mobile (10) | PiggyBank (no column): G | `f/phone/my-number.ts`, mig `2460_r40_caller_mobile`, `2461_r40_calls_guides` | No calls |
| Lead hold on a call (10) | PiggyBank (no column): G | mig `2320_r37_cs_lead_hold` | No calls |
| Calls first rule (10) | PiggyBank (no column): G | mig `2321_r37_calls_first` | Telegram-first |
| Quiet hours on phone (10) | PiggyBank (no column): G | mig `1871`, `1872`, `0466`, `0282` | No calls |
| Call transcription + summaries (11) | PiggyBank (no column): G | `i/transcribe/workers-ai.ts`, mig `1880` | No calls |
| Places gazetteer pipeline (13) | PiggyBank (no column): G | `web/scripts/places/{build,load}.mjs`, `wf/places.yml`, `/place-data`, mig `0095`, `0108` | Not a local business |
| Stripe payments (17) | PiggyBank (no column): G | `i/payments/stripe.ts`, `s/pay-card.ts`, `/account/bookings/[number]/pay`, `s/stripe-events.ts`, `api/webhooks/stripe` | Crypto payment flow instead (new, R3); card processor only if one accepts the brand |
| One card charge (17) | PiggyBank (no column): G | mig `0680` | No card charges |
| Card payments outside + Stripe link (17) | PiggyBank (no column): G | mig `0201`, `1081` | No card processor |
| Field shifts and picker (20) | PiggyBank (no column): G | `f/staff-schedule`, `/staff/field/shifts`, mig `0931`, `1770`, `2250` | No field staff |
| Clock in/out with location (20) | PiggyBank (no column): G | `f/staff-clock`, mig `0881`, `1061` | No field staff |
| Townhall (25) | PiggyBank (no column): G | `f/townhall`, `/admin/townhall`, `/staff/townhall`, `api/townhall-ics`, `api/townhall-join`, mig `1062`, `1068`, `1505`, `2590` | Not needed for a standalone brand |
| Payroll (25) | PiggyBank (no column): G | `f/payroll`, `/staff/payroll`, `sa/staff-pay.ts`, mig `0931`, `1503`, email `staff_pay_statement` | Outside this repo |
| Staff gamification (25) | PiggyBank (no column): G | `f/sales-leads/SalesDashboard.tsx`, `f/kpis` | n/a |
| Photos stuck in processing (29) | PiggyBank (no column): G | mig `2372`, `2450` | n/a |
| Missed debit recovery (29) | PiggyBank (no column): G | mig `0871` | n/a |
| Expired holds fallback (29) | PiggyBank (no column): G | mig `2650` | n/a |
| Calendar feed recovery (29) | PiggyBank (no column): G | mig `0062` | n/a |
