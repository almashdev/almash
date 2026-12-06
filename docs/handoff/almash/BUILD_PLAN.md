# Almash build plan

Ordered releases for Almash on the Almash platform. Each release is one combined CI run and one deploy. Every inventory row marked Y or A for this business in `docs/spec/carmacars-inventory.md` (the column `almash`) is placed in exactly one release below (791 rows; section 29 watchdogs included). Rows marked N are listed at the end so nobody ports them by mistake.

## How to use each row

1. Open the cited files in the attached CarmaCars repo (read only). Path short forms: `mig` = `supabase/migrations/`, `f/` = `web/src/features/`, `s/` = `web/src/server/`, `sa/` = `web/src/server/actions/`, `i/` = `web/src/integrations/`, `l/` = `web/src/lib/`, `api/` = `web/src/app/api/`, `wf/` = `.github/workflows/`, `ch/` = `docs/changes/`. A bare `/path` is a page under `web/src/app/`.
2. For a migration, port the final state of each function, not the history: find the newest CarmaCars migration that defines it (`grep -l "function app.<name>" supabase/migrations/* | tail -1`).
3. Use the @almash/kit module first where one exists (sso, auth, email, comms, payments, seo, storage, forms, ui, sql templates); port CarmaCars code only for what the kit does not cover.
4. Read the Status column first (from `EXISTING.md`): "Exists: keep" means port the existing code as is into the new layout and only adapt it; "Exists: upgrade (what)" means start from the existing code and make the named change, porting the CarmaCars rows around it; "Copy from CarmaCars" means nothing exists yet, copy it; "New" means neither the existing code nor CarmaCars has it. Never delete working existing code before its replacement passes the same checks.
5. Apply the "Change for" note, rename nouns (see CLAUDE.md), write the DB test, the change record and the guide chapter in the same release.

Emails: sources are `emails/src/emails/<code>.mjs` in CarmaCars, built by `emails/build.mjs`; trigger, timing and variables are in `emails/catalogue.json`. Rename when porting: renter_* becomes enquirer_* on the site; staff_* keep their names at the hub. Global variables (support phone and the like) come from settings, never from CarmaCars values.

## Releases at a glance

| Release | Title | Inventory rows | Emails | Size |
|---|---|---|---|---|
| R1 | Parent site MVP and the shared phone gateway | 334 | 7 | L: about 12 site migrations + 3 hub migrations, 3 sessions |
| R2 | Hub combined portal: leads, alerts, digests, health | 109 | 7 | L: about 10 hub migrations, 3 sessions |
| R2b | iOS and Android apps (owner rule) | 2 | 0 | M: 1 migration, 1 to 2 sessions plus store review |
| R3 | People: hiring, academy, time, pay | 91 | 17 | L: about 10 hub migrations, 3 sessions |
| R4 | Investors, documents, identity, finance | 155 | 11 | M: about 8 hub migrations, 2 sessions |
| R5 | AI, connector and group marketing | 69 | 8 | M: about 8 migrations, 2 sessions |
| R6 | Ops hardening and security audit | 31 | 1 | M: about 6 migrations, 2 sessions |

## Existing site: rows not in the inventory

Features the existing repo has (see `EXISTING.md`) that no inventory row covers. Each is built in the release named, from the existing code.

| Feature | Existing files | Status | Release | What to do |
|---|---|---|---|---|
| Parent site copy: hero, business grid, story, timeline, philosophy | `components/sections/*`, `data/businesses.ts` | Exists: keep | R1 | Brand list from the hub `app.brand` rows, not code. |
| Brand pages | `/[slug]`, `components/business-embed.tsx` | Exists: upgrade | R1 | Real content and a link out; no iframes, no proxy. |
| Email relay for brand sites (contact, notify, blogs) | `/api/contact`, `/api/notify`, `/api/blogs` | Exists: upgrade | R1 | Keep answering, rate limited and escaped, until the last brand has its own outbox; then retire. |
| Email-confirmed page for brand sign-ups | `/confirm` | Exists: upgrade | R1 | Each business gets its own on its domain; keep until they move. |
| CRM data export (contacts, email log, prospects, goals, money records, posts, tools) | Supabase tables | Exists: upgrade | R1 | Export once to the hub; contacts go to their business as leads; no consent carried over unless recorded. |
| Cross-brand enrollment and sign-up-to-marketing trigger | `supabase/functions/almash-scheduler` part D, `015_auth_signup_to_contacts.sql` | Exists: retire | R1 | Turn off at cutover; breaks per-business consent. |
| Goals with live values per brand | `/admin/goals` | Exists: upgrade | R2 | Hub goals read through each business's internal API. |
| Prospect list (outreach) | `/admin/leads`, `scrape_leads` | Exists: upgrade | R2 | Hub prospects per business. |
| Fulfilment list of won contacts | `/admin/fulfillment` | Exists: upgrade | R2 | Replaced by each business's orders through `/orders`. |
| Staff calendar of events | `/admin/calendar`, `calendar_events` | Exists: upgrade | R2 | Inventory marks the CarmaCars calendar N for Almash; keep this simple events list in the hub so nothing is lost. |
| Tools and monthly cost list | `/admin/tools` | Exists: keep | R4 | Hub finance page. |
| Blog editor for every brand | `/admin/blogs`, `blog_posts` | Exists: upgrade | R5 | Posts move to each business's own site. |
| Email template editor | `/admin/templates` | Exists: upgrade | R2 | Each business edits its own templates. |

## R1. Parent site MVP and the shared phone gateway

- **Central careers page live in R1** (see "Careers: one central hub" below): almash.ca/careers with the Executive Assistant / Customer Service / Operations and Sales roles open.

- **Branded email theme** (CLAUDE.md, "Email branding"): every email in this business's own brand from the first send.

**Goal.** almash.ca is live on the server and takes enquiries; the hub owns the one shared line so every business can call and text from R1.

**Size.** L: about 12 site migrations + 3 hub migrations, 3 sessions.

**First steps (in order, before any CarmaCars row).**

1. Import the existing code: bring the current almash.ca repo (Next 16 v0 app: parent site, central CRM admin, the email relay and blog feed the brand sites call) into `site/` with its history (the v0 code was published under the same GitHub name this repository takes over, so import it as a subtree under `site/` before the name moves) (`git subtree add` or a merge of the old default branch), keep every page, route, component, data file, image and copy listed in `EXISTING.md`, and get it building and passing a smoke test unchanged.
2. Fix the security items in `EXISTING.md` "Quality notes" first (they ship in R1 whatever else slips).
3. Then layer the hub and kit on top: kit SQL templates, door, SSO, outbox, tracking, SEO; move each existing feature onto them row by row, using the Status column below. Nothing the existing site does is dropped: the "Existing site: rows not in the inventory" table lists what the inventory does not cover.

**Build.**

- `site/`: Next.js standalone app for almash.ca (home, brands, about, careers landing, contact, legal) with an enquiry form; `site/db/migrations` from the kit SQL templates; RLS and grants; schema marker; `/api/health`; minute tick; CI jobs `site` beside `hub`.
- Site admin pages behind the hub SSO (no own staff passwords); enquiries are leads with consent recorded for Almash only.
- Email outbox through SES with the fallback; first-party beacon and live visitors; SEO via the kit (Organization, WebSite JSON-LD, sitemap, robots, OG, llms.txt), Search Console.
- Hub phone gateway to section 10b: Quo webhook intake at the hub, `POST /internal/v1/comms/text` for businesses, caller lookup across every business through `/customers/lookup?phone=` (kit `lookupAll`), pop-up with per-business record cards and script tabs, STOP across every business.
- Site internal API v1 (kind `enquiry`) passing `almash-contract-test`, so the hub shows site enquiries in Leads.

**What changes for Almash.**

- Already done in the hub (commit 65cc4b0): 0007 follows 10b (no menu, caller matched against each business's records, one thread per number, STOP across all) and `/api/webhooks/quo` takes Quo's events. Don't rebuild it; R1 only wires deploy, the `QUO_WEBHOOK_SECRET`, and each business's `/customers/lookup?phone=` endpoint (with its `items` list, 404 when unknown).
- CarmaCars code that assumes a dedicated number (inventory 10b list) is rewritten for the shared line as it is ported.

**Acceptance (each is a test or a command).**

- [ ] `curl -sI https://almash.ca/` shows `x-almash-schema`; `/api/health` shows `schema == db_schema`.
- [ ] E2E: an enquiry at 375 and 1440 lands in hub Leads within 30 seconds; the outbox holds the "enquiry received" email.
- [ ] A signed `comms/text` from CleanGuys naming a number not on the shared line gets 403; a valid one sends once (idempotency key).
- [ ] An incoming call from a number known to two businesses opens the pop-up with both records, defaulting to the one with the newest open item (hub DB test with fake lookups).
- [ ] A STOP from a number blocks marketing texts from every business and still lets a transactional text for an open job through.
- [ ] `almash-seo-audit` passes on the site; `/internal/v1/health` is 404 from the internet.
- [ ] One combined CI run is green (text, lint, types, migrations, schema marker, unit, DB, build, smoke, contract test, e2e 375/1440 with axe, audit); post-deploy live check green; release notes and change records written; knowledge base updated.

**Emails to copy.** `account_password_reset`, `account_security_notice`, `renter_request_received`, `staff_booking_request_new`, `staff_site_alert`, `staff_site_recovered`, `staff_job_failed`.

**Inventory rows.**

| § | Inventory row | Where | Copy from CarmaCars | Change | Status |
|---|---|---|---|---|---|
| 1 | One Next.js app for site + every portal | site + hub | `web/src/app`, `web/README.md`, `docs/architecture.md` | Take as is; rename CarmaCars nouns. | Exists: upgrade (Next 16 v0 site on Vercel; move into `site/`, keep pages and copy) |
| 1 | Self-hosted Supabase on a VPS | site + hub | `infra/vps/` (`bootstrap.sh`, `cloud-init.yaml`, `supabase/docker-compose.yml`, `bin/`), mig `0194_self_hosted_usage_safeupdate` | Take as is (hub server); rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | VPS provisioning, copy and cutover | site + hub | `wf/vps-provision.yml`, `vps-copy.yml`, `vps-cutover.yml`, `infra/vps/CUTOVER.md`, `infra/vps/scripts/{copy,cutover,sequences.sql,filter-data.py}` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | VPS operations workflow | site + hub | `wf/vps-ops.yml`, `infra/vps/scripts/{backend.sh,make-env.sh,jwt-keys.mjs,auth-env.mjs}` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Website as Node server in Docker behind Caddy | site + hub | `infra/vps/web/{Dockerfile,site.caddy,docker-compose.yml}`, `web/scripts/vps-server.mjs`, `l/platform/{runtime,node-edge,cron-plan}.ts`, `docs/hosting/off-cloudflare.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Deploy pipeline (VPS) | site + hub | `wf/deploy-vps.yml`, `scripts/deploy/{vps.sh,web-vps.sh,web-vps-remote.sh,supabase.sh,sb.sh,email-templates-sql.mjs,auth-templates.mjs,vapid.sh,quo.mjs,fee-audit.sh,owner-steps.sh,lib.sh}` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Owner-steps annotation | site + hub | mig `0321_owner_steps`, `scripts/deploy/owner-steps.sh` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Worker/Node smoke and bundle budget | site + hub | `web/scripts/{worker-smoke,node-smoke,worker-size}.mjs`, `ch/10-22-worker-size.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Cloudflare free tier in front | site + hub | `infra/cloudflare/email-forwarder/`, `i/turnstile`, `f/forms/Turnstile.tsx` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Integration adapters with fakes | site + hub | `i/README.md` and 17 adapters | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Edge page cache + last-good copy | site + hub | `l/edge/{page-cache,global-store,warm,tag-cache-gen}.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Public read cache in the database | site + hub | mig `0533_public_read_cache`, `0534_public_read_cache_safeupdate` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Usage-based degrade to saved copy | site + hub | mig `1860_r35g3_seo_loop`, `l/edge/page-cache.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Minute/5-minute cron plan + jobs-due gate | site + hub | `l/platform/cron-plan.ts`, `l/edge/cron-gate.ts`, mig `0076_cpu_and_storage` | Take as is; rename CarmaCars nouns. | Exists: upgrade (hourly Supabase Edge scheduler; move to the hub minute tick) |
| 1 | Token-gated job endpoints | site + hub | `api/jobs/*`, `s/job-auth.ts` | Take as is; rename CarmaCars nouns. | Exists: upgrade (`/api/notify` checks a bearer secret) |
| 1 | Edge Functions for outside calls | site + hub | `supabase/functions/*` | Take as is (send-outbox); rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Encrypted secrets in the repo | site + hub | `scripts/secrets/sops-init.sh`, `docs/runbooks/sops-secrets.md`, `infra/vps/bin/secret` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Setup and env documentation | site + hub | `docs/setup.md`, `docs/decisions/`, `infra/vps/web/web.env.example` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | GeoIP and visitor place | site + hub | `l/platform/node-edge.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | CI pipeline | site + hub | `wf/ci.yml`, `.github/ci-run.sh`, `scripts/test-merge.sh`, `docs/ci-minutes.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | CI minutes budget | site + hub | `docs/ci-minutes.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | Migration guard | site + hub | `scripts/check-migrations.mjs`, `docs/engineering-rules.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | Generated DB types | site + hub | `web/scripts/gen-types.mjs`, `l/db/types.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | Schema marker | site + hub | `l/schema-marker.ts`, `api/health` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | Release notes from change records | site + hub | `scripts/{gen-release-notes,check-release-notes,check-change-guides}.mjs`, `docs/runbooks/release.md`, `docs/releases/` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | Post-deploy live verification | site + hub | `web/scripts/verify-live.mjs`, `wf/verify.yml` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | Self-QA checks | site + hub | `web/scripts/selfqa-checks.mjs`, `l/selfqa-checks.test.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | Engineering rules with checks | site + hub | `docs/engineering-rules.md`, `web/eslint.config.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | Text/copy checks | site + hub | `scripts/check-text.sh`, `web/tests/lint/copylint.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | SEO copy check | site + hub | `scripts/check-seo-copy.mjs`, `web/tests/lint/seo-audit.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | Audits as records | site + hub | `docs/audit/`, mig `0034_audit_fixes`, `0035_launch_audit`, `0079_audit_fixes`, `0104_audit3_fixes` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | Blueprint + traceability | site + hub | `docs/blueprint/00..15, 99-traceability.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | Release checks migrations | site + hub | mig `0128_release_4_checks`, `2140_wave1_integration_fixes`, `2160_wave2_integration_fixes`, `2360_r38_release_fixes`, `2426_r40_policies_audit_grants` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | Engineering prototypes | site + hub | `prototype/`, `seo/` (DESIGN.md, PHOTOS.md, batches) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Encrypted nightly backup + restore test | site + hub | `wf/backup.yml`, `scripts/backup/{backup,restore-test,prune-reports,keep}.sh`, `docs/backups.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | WAL archiving + point-in-time restore test | site + hub | `wf/vps-backup.yml`, `infra/vps/bin/{walg,walg-base,wal-push,wal-archive,walg-restore-test,backup-configure}`, `infra/vps/systemd/*`, `ch/10-30-backup-wal-size.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Storage (files) backup | site + hub | `infra/vps/bin/storage-backup`, `systemd/carmacars-storage-backup.*`, `infra/vps/scripts/backup-retention.sh` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Scheduled jobs framework | site + hub | mig `0001_foundation`, `0015_scheduled_jobs`, `0024_gap_fixes` | Take as is; rename CarmaCars nouns. | Exists: upgrade (one Edge Function; add job runs) |
| 3 | Outbox stale guard | site + hub | mig `0601_outbox_stale`, `scripts/deploy/outbox-stale.sh` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Client error capture | site + hub | `l/client-error/`, `l/chunk-guard.ts`, `api/client-error`, mig `0433_client_errors` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Outage runbook | site + hub | `docs/runbook-outage.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Phone line check | site + hub | `wf/quo-check.yml` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | Database holds the rules | site + hub | `docs/architecture.md`, `docs/data-model.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | Foundation schema | site + hub | mig `0001_foundation` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | Program settings (no constants) | site + hub | mig `0001_foundation`, `0014_reference_data`, `/admin/settings/[section]` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | Reference data seed | site + hub | mig `0014_reference_data`, `supabase/seed/` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | Status flows table + history | site + hub | mig `0011_status_flows` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | Audit every change | site + hub | mig `0013_audit`, `/admin/audit` | Take as is; rename CarmaCars nouns. Hub has it (0001 audit chain): extend, do not rebuild. | Copy from CarmaCars |
| 4 | Events core (`emit_event`) | site + hub | mig `0017_events_core` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | The door (single DB access seam) | site + hub | `l/db/repo.ts`, `s/door.ts`, mig `0825_r34p_door`, `1309_r35a_door` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | Friendly refusals | site + hub | `l/db/{friendly,refusal}.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | Safe updates | site + hub | mig `0194_self_hosted_usage_safeupdate`, `2254_safeupdate_where` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | FK indexes everywhere | site + hub | mig `2252_r36b_fk_indexes`, `2160_wave2_integration_fixes`, `supabase/tests/99_r35sec_security.sql` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | DB test suite | site + hub | `scripts/test.sh`, `supabase/tests/`, `supabase/tests/shim` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | Local stack | site + hub | `web/scripts/local-db.sh`, `l/db/local.ts`, `l/auth/local.ts`, `api/rpc/[fn]`, `i/storage/local.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | Seed and fixtures | site + hub | `web/scripts/seed.mjs`, `web/tests/fixtures/` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | Test accounts fenced | site + hub | mig `0343_test_accounts_never_credited`, `0440_test_accounts_fenced`, `1831_r35g_test_bookings` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | Person roles | site + hub | mig `0470_person_roles` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | Account merge | site + hub | mig `0955_r35y_account_merge`, email `renter_accounts_merged` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | Newest-first ordering | site + hub | mig `2580_r41_newest_first`, `l/sort.ts`, `f/list-filters` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | Live version number | site + hub | mig `2522_r41_live_updates`, `f/live`, `l/poll/poll.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | RLS on every table | site + hub | mig `0012_security`, `1600_r35sec_hardening`, `supabase/tests/04_rls.sql`, `99_r35sec_security.sql`, `docs/permissions.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Function grants fixed in a test | site + hub | `99_r35sec_security.sql`, mig `2426_r40_policies_audit_grants` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Limited views | site + hub | mig `0012_security`, `docs/permissions.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Approval and money-limit guards | site + hub | mig `0012_security`, `0011_status_flows`, `0970_r35z_roles_alerts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | In-window access | site + hub | `docs/permissions.md` s2 | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Suspension kills access at once | site + hub | `docs/permissions.md` | Take as is (cross-business); rename CarmaCars nouns. Hub has it (0002 memberships): extend, do not rebuild. | Copy from CarmaCars |
| 5 | Admin access by allow-listed address | site + hub | mig `0054_admin_access_samples_applications`, `0882_r35t_admin_only` | Take as is; rename CarmaCars nouns. Hub has it (0002 staff): extend, do not rebuild. | Copy from CarmaCars |
| 5 | Cross-site write guard | site + hub | `l/security/request-guard.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Nonce CSP + security headers | site + hub | `l/security/csp.ts`, `web/custom-worker.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Webhook signature checks | site + hub | `s/stripe-events.ts`, `i/payments/signature.ts`, `l/ses-sns.ts`, `api/webhooks/*` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | SSRF guard on partner feeds/photos | site + hub | `ch/11-11-r35-security-audit.md`, `s/drive-import.ts` | Take as is; rename CarmaCars nouns. | Exists: upgrade (`/api/proxy` fetches any URL for anyone: remove it in R1) |
| 5 | Upload hardening | site + hub | `l/file-sniff.ts`, `f/uploads` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Signed file links | site + hub | `i/storage/sign.ts`, `app/d/[token]`, `app/files/[kind]/[key]`, `api/storage/[...key]` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Rate limits | site + hub | mig `0012_security`, `2670_r42_request_failures` | Take as is; rename CarmaCars nouns. Hub has it (0001 rate limits): extend, do not rebuild. | Copy from CarmaCars |
| 5 | Bot shield + scraper guard + crawl scope | site + hub | `l/edge/{bot-shield,scraper-guard,crawl-scope}.ts`, mig `0324_crawler_guard_greeting`, `ch/10-30-bot-traffic.md`, `ch/11-03-crawl-scope.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Turnstile on forms | site + hub | `f/forms/Turnstile.tsx`, `i/turnstile` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Secrets server-side + vault | site + hub | `l/env.ts`, `l/public-env.ts`, `s/crypto.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | No personal data in logs/URLs | site + hub | `docs/engineering-rules.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Cookie notice and consent record | site + hub | `web/src/components/CookieBanner.tsx`, test `52_cookie_notice_site_health.sql` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Consents ("saved as you type") | site + hub | mig `0004_renters`, `0094_release_3` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Legal texts managed in DB | site + hub | mig `0051_legal_texts_fixes`, `0053_legal_review`, `2560_r41_privacy_marketing`, `f/legal`, `docs/source/website_terms_policies.md`, `/terms`, `/privacy` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | CASL implied consent + one-click unsubscribe | site + hub | mig `2520_r41_marketing_everyone`, `2560_r41_privacy_marketing`, `api/unsubscribe`, `/unsubscribe`, `sa/unsubscribe.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Visit summaries retention | site + hub | mig `0118_visitor_history`, `0121_retention_auto_services` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Email + password sign-in and sign-up | site + hub | `/sign-in`, `/create-account`, `/choose-portal`, `l/auth/`, `sa/auth.ts`, mig `0036_sign_in` | Take as is (hub SSO); rename CarmaCars nouns. Hub has it (0003 sessions, 0003 SSO codes): extend, do not rebuild. | Copy from CarmaCars |
| 6 | Password links | site + hub | `/reset-password`, `/update-password`, `/link-expired`, `s/auth-links.ts`, email `account_password_reset` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Magic links | site + hub | email `account_sign_in_link`, `app/continue`, mig `0090_contact_capture` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | One confirmation email per sign-up | site + hub | mig `0045_one_confirmation_email`, `scripts/deploy/auth-templates.mjs`, `/verify` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Google OAuth sign-in | site + hub | `s/oauth-sign-in.ts`, `l/auth/oauth.ts`, `app/auth/{oauth,callback}` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Phone sign-in by SMS code | site + hub | mig `0091_phone_sign_in`, `s/auth-sms.ts`, `api/webhooks/auth-sms`, `sa/phone-auth.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Two-step sign-in (TOTP) | site + hub | `/two-step`, `/two-step/setup`, `l/auth/totp.ts`, `ch/10-21-passwords-cookies-health.md` | Take as is; rename CarmaCars nouns. Hub has it (0003 TOTP): extend, do not rebuild. | Copy from CarmaCars |
| 6 | Sessions and edge refresh | site + hub | `l/auth/{session-cookie,edge-refresh,jwt-verify}.ts` | Take as is; rename CarmaCars nouns. Hub has it (0003 sessions): extend, do not rebuild. | Copy from CarmaCars |
| 6 | Security notice emails | site + hub | emails `account_security_notice`, `owner_bank_details_changed` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Change own sign-in email | site + hub | mig `0742_r33h_change_own_email` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Self profile everywhere | site + hub | mig `0812_r34o_self_profile`, `s/self-profile.ts`, `/account/profile`, `/owner/profile`, `/staff/profile`, `/investor/profile`, `/admin/settings/profile` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Phone without SMS (abroad) | site + hub | mig `0843_hotfix_contact_phone` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | After-sign-in routing | site + hub | `s/after-sign-in.ts`, `s/portals.ts`, `app/app` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Sign-in settings | site + hub | `s/sign-in-settings.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Role matrix | hub | `docs/permissions.md`, mig `0012_security`, `0197_staff_portal`, `0970_r35z_roles_alerts` | Adapt: Almash Admin + per-business roles. Hub has it (0002 memberships): extend, do not rebuild. | Copy from CarmaCars |
| 7 | One staff portal, role-based pages | hub | `web/src/app/staff/*` (~110 pages), `f/staff`, `f/shared-pages`, mig `0197_staff_portal`, `0500_consolidation`, `0620_staff_listing_link` | Take as is; rename CarmaCars nouns. Hub has it (portal pages): extend, do not rebuild. | Copy from CarmaCars |
| 7 | Portal switcher | hub | `app/staff/switch`, `/choose-portal`, `f/access` | Take as is; rename CarmaCars nouns. Hub has it (portal): extend, do not rebuild. | Copy from CarmaCars |
| 7 | No-access and read-only pages | hub | `/admin/no-access`, `/staff/no-access`, `/investor/no-access`, `/owner/not-an-owner`, `/read-only` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Shared UI kit + tokens | site + hub | `web/src/styles/{ui-kit,tokens}.css`, `web/src/components/ui/`, `docs/style-guide.md`, `/admin/style-guide` | Take as is (source of shared kit); rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Portal UI parts | site + hub | `web/src/components/portal-ui/` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | App shell and nav | site + hub | `f/app-shell`, `f/portal-nav`, `s/app-shell.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Form guard | site + hub | `web/src/components/FormGuard.tsx`, `l/forms/`, `ch/11-12-r40-forms.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Address autofill | site + hub | `f/addresses`, `api/address`, `api/address/place`, `wf/addresses.yml`, `web/scripts/addresses/load.mjs`, mig `2120_r36x_ca_addresses` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Date/range pickers, quick ranges, clock | site + hub | `web/src/components/{DateInput,DateRangePicker,QuickRange}.tsx`, `l/{date-input,dates,clock}.ts`, mig `0189_interview_slots_dst`, `0282_text_quiet_end_clock` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Info tips | site + hub | `web/src/components/InfoTip.tsx`, `f/info`, `ch/11-01-info-tips.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Motion and toasts | site + hub | `l/motion.ts`, `f/motion`, `l/toast.ts`, `web/src/components/Skeleton.tsx`, `l/wait-words.ts`, mig `1055_r35s2_alert_pulse` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Accessibility | site + hub | `docs/style-guide.md`, `web/tests/e2e` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Phone-first rule + overflow tool | site + hub | `web/tests/tools/overflow.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Admin keeps scroll | site + hub | `ch/10-31-admin-keeps-scroll.md`, `l/nav/same-page.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Brand kit | site + hub | `f/brand`, `app/brand/email/[surface]`, `web/scripts/{gen-app-icons,og-image,og-pages}.mjs` | Take as is; rename CarmaCars nouns. | Exists: keep (Pacifico wordmark, red, black and cream, DM Sans) |
| 9 | Outbox pattern | site + hub | `supabase/functions/send-outbox`, mig `0018_notifications`, `0023_notification_wiring`, `0670_instant_notifications`, `0827_r34p_notify_speed`, `l/edge/notify-kick.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Notification catalogue | site + hub | `emails/catalogue.json`, mig `0018_notifications`, `0026_reply_to_alignment` | Adapt: same engine, Almash nouns and rules. | Exists: upgrade (`/api/notify`: about 60 types for five brands; each moves to its business) |
| 9 | Hand-built email templates | site + hub | `emails/{build,check,shots}.mjs`, `emails/src/*`, `web/tests/lint/emails-db.mjs` | Take as is; rename CarmaCars nouns. | Exists: upgrade (`lib/email-templates.ts` and `email_templates`; hand each brand its part) |
| 9 | Email providers + sender chain | site + hub | `l/{email-ses,email-mail,email-combine}.ts`, `s/email-send.ts`, `i/email`, `docs/email-providers.md`, mig `0222_cloudflare_email`, `0531_email_provider_budgets`, `1750_r35_email_cloudflare_first`, `2570_r41_ses`, `2600_r41_email_route` | Take as is (one SES account, per-brand sending domains); rename CarmaCars nouns. Order since `2600`: Amazon SES first, then Resend's free plan; Cloudflare sending is off by default; marketing uses Resend only. | Exists: upgrade (one Resend key per brand) |
| 9 | Daily email cap + capacity | site + hub | mig `0043_email_cap`, `0530_hotfix_load_email_alerts`, `0900_r35v_fewer_repeats`, `1501_r35c_email_capacity` | Take as is (shared budget split per brand); rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Bounces and complaints | site + hub | `api/ses/events`, `l/ses-sns.ts`, mig `2630_r42_ses_events` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Email status tracking | site + hub | `api/email-status`, `api/email/send` | Take as is; rename CarmaCars nouns. | Exists: upgrade (`email_log`) |
| 9 | Dedupe: one message per moment | site + hub | mig `0270_no_double_texts`, `0535_r27b_texts_emails`, `0900_r35v_fewer_repeats` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Quiet hours (customer texts) | site + hub | mig `0282_text_quiet_end_clock`, `1871_r35gaps4_renter_text_quiet` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Plain staff emails | site + hub | `ch/11-06-plain-staff-emails.md`, mig `0584_owner_debit_amounts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | In-app alerts bell | site + hub | `f/alerts`, `s/alerts.ts`, `api/alerts/{latest,snooze}`, mig `0460_lead_alerts`, `0462_staff_alert_rules`, `0464_r27_alert_wiring`, `0465_staff_alerts_wired`, `docs/alerts/matrix.md`, `/admin/alerts`, `/staff/alerts` | Take as is (cross-business bell); rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Customer push topics | site + hub | mig `0463_customer_push_topics` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 10 | Quo webhook intake | hub | `api/webhooks/quo`, `f/phone/webhook.ts`, mig `0085_quo_phone`, `0270`, `0535` | Take as is (owns the line); rename CarmaCars nouns. Built at the hub on the one shared number (10b). Hub has it (`/internal/v1/comms/events`): extend, do not rebuild. Replace 0007 menu-digit guess with the database match. | Copy from CarmaCars |
| 10 | Caller matching | hub | mig `0085_quo_phone` (`app.phone_match`), `0190_quo_contacts_visitor_names` | Take as is (cross-brand match); rename CarmaCars nouns. Built at the hub on the one shared number (10b). Replace 0007 menu-digit guess with the database match. | Copy from CarmaCars |
| 10 | Caller pop-up (incoming call) | hub | `f/caller/{CallerPopup.tsx,model.ts,caller.css}`, `api/staff/phone`, mig `0800_r34n_caller_popup`, `0970_r35z_roles_alerts`, `ch/11-08-r34-caller-popup.md`, e2e `caller-popup.spec.ts` | Take as is (build: pop-up names the brand); rename CarmaCars nouns. Built at the hub on the one shared number (10b). Hub has it (0007 + pop-up component): extend, do not rebuild. Replace 0007 menu-digit guess with the database match. | Copy from CarmaCars |
| 10 | Pop-up behaviour | hub | `f/caller/CallerPopup.tsx`, `ch/11-12-r43-call-helper.md` | Take as is; rename CarmaCars nouns. Built at the hub on the one shared number (10b). | Copy from CarmaCars |
| 10 | Notes box (renter notes) | hub | `f/caller/RenterNotes.tsx`, mig `0800_r34n_caller_popup`, `2320_r37_cs_lead_hold`, `0850_r35r_activity_log` | Take as is (notes tagged with brand); rename CarmaCars nouns. Built at the hub on the one shared number (10b). Hub has it (0007 comms_note): extend, do not rebuild. | Copy from CarmaCars |
| 10 | Call helper (scripts) | hub | `f/caller/CallHelper.tsx`, `/admin/settings/call-helper`, mig `2720_r43_call_helper`, `2721_r43_call_helper_guides` | Take as is (build: scripts per brand); rename CarmaCars nouns. Built at the hub on the one shared number (10b). Hub has it (0007 brand_script): extend, do not rebuild. | Copy from CarmaCars |
| 10 | After-call summary | hub | mig `0085_quo_phone`, `1880_r35_call_recordings`, `s/twilio-call.ts`, `i/transcribe`, `api/staff/phone/recording` | Take as is; rename CarmaCars nouns. Built at the hub on the one shared number (10b). | Copy from CarmaCars |
| 10 | Missed-call handling | hub | mig `0085_quo_phone`, `0950_r35y_sales_leads`, `2321_r37_calls_first`, `1061_r35k_clock_partners_unanswered`, `f/unanswered` | Take as is; rename CarmaCars nouns. Built at the hub on the one shared number (10b). | Copy from CarmaCars |
| 10 | Texts inbox (Texts and calls) | hub | `f/phone/{PhoneInbox,InboxTabs,PhoneTimeline}.tsx`, `/admin/messages`, `/staff/messages`, mig `0085`, `0500_consolidation` | Take as is (shared inbox); rename CarmaCars nouns. Built at the hub on the one shared number (10b). Hub has it (0007 comms_event + Phone page): extend, do not rebuild. | Copy from CarmaCars |
| 10 | Transactional texts | hub | mig `0085_quo_phone`, `0213_deposit_link_text`, `f/phone/templates.ts`, `scripts/deploy/quo.mjs` | Take as is; rename CarmaCars nouns. Built at the hub on the one shared number (10b). | Copy from CarmaCars |
| 10 | Quo contacts sync | hub | `f/phone/quo-contacts.ts`, `api/jobs/phone`, mig `0190_quo_contacts_visitor_names` | Take as is; rename CarmaCars nouns. Built at the hub on the one shared number (10b). | Copy from CarmaCars |
| 10 | Call and Text buttons via Quo | hub | `f/phone/{QuoButtons.tsx,quo-links.ts}`, mig `0500_consolidation` | Take as is; rename CarmaCars nouns. Built at the hub on the one shared number (10b). | Copy from CarmaCars |
| 10 | Site Call button (Twilio bridge) | hub | `s/twilio-call.ts`, `f/phone/twilio.ts`, `api/webhooks/twilio/[leg]`, mig `0970_r35z_roles_alerts`, `1880_r35_call_recordings`, `2790_r44_browser_calls` | Calls in the browser (release 44 way), never the staff member's own mobile; businesses call through hub call intents. | Done (hub 0011, kit 0.1.4 voice) |
| 10 | Caller's own mobile | hub | `f/phone/my-number.ts`, mig `2460_r40_caller_mobile`, `2461_r40_calls_guides` | Not ported: owner rule, never a staff member's own number; calls are placed in the browser (hub 0011). | Dropped (replaced by 0011) |
| 10 | Number masking for Sales | hub | mig `0970_r35z_roles_alerts` | Take as is; rename CarmaCars nouns. Built at the hub on the one shared number (10b). | Copy from CarmaCars |
| 10 | Call lanes (Fleet vs CS) | hub | mig `0970_r35z_roles_alerts`, `/staff/fleet/calls` | Adapt: same engine, Almash nouns and rules. Built at the hub on the one shared number (10b). | Copy from CarmaCars |
| 10 | Lead hold on a call | hub | mig `2320_r37_cs_lead_hold` | Take as is; rename CarmaCars nouns. Built at the hub on the one shared number (10b). | Copy from CarmaCars |
| 10 | Calls first rule | hub | mig `2321_r37_calls_first` | Take as is; rename CarmaCars nouns. Built at the hub on the one shared number (10b). | Copy from CarmaCars |
| 10 | Quiet hours on phone | hub | mig `1871`, `1872`, `0466`, `0282` | Take as is; rename CarmaCars nouns. Built at the hub on the one shared number (10b). | Copy from CarmaCars |
| 12 | First-party beacon | site + hub | `l/track/{emit,shared}.ts`, `api/t`, mig `0060`, `0086`, `0103_live_visitors_heartbeat` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Live visitors | hub | `f/visitors`, `/admin/visitors`, `/staff/visitors`, `/admin/live`, mig `0060`, `0103`, `0190` | Take as is (all sites); rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Lead capture from every form | site + hub | `f/capture`, `s/capture.ts`, `api/capture`, mig `0090`, `0344` | Take as is; rename CarmaCars nouns. | Exists: upgrade (`/api/contact` for five brands into `contacts`) |
| 12 | Auto leads | site + hub | mig `0741`, `0950`, `2670` | Take as is; rename CarmaCars nouns. | Exists: upgrade (sign-up trigger adds every account to marketing: drop that part) |
| 12 | One Sales lead list | hub | `f/sales-leads`, `/admin/sales-leads`, `/staff/sales-leads`, mig `0950` | Take as is; rename CarmaCars nouns. | Exists: upgrade (`/admin/contacts` and `/admin/leads`) |
| 12 | Unassigned lead alerts | hub | mig `1153` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Whole person on the lead | hub | mig `2411_r40_leads`, `0850_r35r_activity_log`, `f/activity` | Take as is (cross-brand person); rename CarmaCars nouns. | Exists: upgrade (`/admin/contacts/[id]` with email history) |
| 13 | SEO foundation | site | `f/seo`, `web/src/components/{JsonLd,Faq,AnswerBlock,Crumbs}.tsx`, mig `0061_seo`, `docs/blueprint/14-seo.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Search terms x places (programmatic) | site | `f/places`, `/car-rental/[slug]/[place]`, mig `0095`, `0098`, `0115`, `0522`, `1102`, `2402` | Take as is (group brand pages); rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Places gazetteer pipeline | site | `web/scripts/places/{build,load}.mjs`, `wf/places.yml`, `/place-data`, mig `0095`, `0108` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Region and scope switches | site | mig `2350_r37_seo_market`, `2402_r40_seo_scope`, `2403` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Sitemaps at scale | site | `app/sitemap*.xml`, `app/sitemap-*/*`, `app/sitemap-files/*`, mig `0107`, `0109`, `0110`, `0119`, `0124` | Take as is; rename CarmaCars nouns. | Exists: upgrade (home and 8 brand pages) |
| 13 | IndexNow + crawl speed | site | mig `0124`, `0220`, `1101` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Search Console API | site | `s/gsc/google.ts`, `api/google/search-console/*`, `api/jobs/gsc`, `web/scripts/gsc*.mjs`, `wf/gsc.yml`, `f/seo/{gsc-sync,actions-model,ActionsView}.ts*`, mig `1860`, `1103`, `2640`, email `staff_seo_digest` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Index coverage tracking | site | mig `0564`, `1103` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | SEO admin page | site | `/admin/marketing/seo`, `/staff/marketing/seo`, `sa/seo.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | OG images | site | `web/scripts/{og-image,og-pages}.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | llms.txt for AI search | site | `app/llms.txt`, `app/llms-full.txt`, `ch/10-23-ai-search.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Redirects | site | `/rent/[hub]`, `l/redirects.test.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | SEO audits | site | `web/tests/lint/{seo-audit,linkcheck}.mjs`, `scripts/check-seo-copy.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Writing kit | site | `f/kit`, `ch/10-24-writing-kit.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | SEO batches doc | site | `docs/seo-batches.md`, `seo/batches` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Public pages set | site | `web/src/app/{about,how-it-works,faq,contact,requirements,cancellation-policy,...}`, `f/home`, mig `0027_web_app`, `0563_hero_fleet` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Site facts | site | mig `0027` (`public.site_facts`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Exit intent | site | mig `0101` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Greeting by name | site | mig `0324`, `ch/11-06-greeting-name.md` | Admin To do greeting name only (Settings > My profile stores `users.greeting_name`, mig `0324`); it is not a returning-visitor greeting (that is `0100`/`0060`, see Live chat). | Copy from CarmaCars |
| 14 | PWA manifest + install | site | `app/manifest.webmanifest`, `app/app` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | To do (tasks) | hub | `/admin/tasks`, `/staff/tasks/[id]`, mig `0020`, `0235`, `0320`, `0325` | Take as is (combined To do); rename CarmaCars nouns. Hub has it (0006 jobs + To-dos page): extend, do not rebuild. | Copy from CarmaCars |
| 26 | Unanswered | hub | `f/unanswered`, `/admin/unanswered`, mig `1061`, `2321` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Activity log | hub | `f/activity`, `api/staff/activity`, mig `0850` | Take as is; rename CarmaCars nouns. Hub has it (Activity page): extend, do not rebuild. | Copy from CarmaCars |
| 26 | Admin logs | hub | `/admin/logs` | Take as is; rename CarmaCars nouns. | Exists: upgrade (`/admin/emails` log) |
| 26 | Bug reports | hub | `f/bug-report`, `api/bug-report`, `/admin/bug-reports`, `/staff/bug-reports`, mig `2340` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 28 | E2E (Playwright) | site + hub | `web/tests/e2e/`, `web/playwright.config.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 28 | Crawl as every role | site + hub | `web/tests/lint/{crawl,crawl-roles}.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 28 | Unit tests (Vitest) | site + hub | `**/*.test.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 28 | Lighthouse | site + hub | `web/tests/lint/lighthouse.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 28 | Link check, SEO audit, copy lint, email DB check | site + hub | `web/tests/lint/*` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 28 | Screenshot + overflow tools | site + hub | `web/tests/tools/{shots,overflow}.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 28 | Flaky = failure, no focused tests | site + hub | `docs/engineering-rules.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 28 | Test data rules | site + hub | `web/tests/fixtures/` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | Tasks close themselves | hub | mig `0235` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | Email provider fallback | hub | mig `2570`, `2600` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | SES suppression | hub | mig `2630` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Build without database timeouts, schema marker | site + hub | mig `0063`, `web/src/lib/db/postgrest.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Edge copy of public pages (rules) | site + hub | mig `0076` (`public.server_jobs_due()`), `web/src/lib/edge/*`, `wrangler.jsonc` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Listing row cache and post-deploy warming | site + hub | mig `0102` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Stale-on-error serving and fail-fast reads | site + hub | mig `0106`, `web/src/lib/import-pace.ts`, `web/src/lib/db/postgrest.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | Site self-check report | site + hub | mig `2400_r39_showroom_photos`, `web/scripts/verify-live.mjs`, `web/scripts/selfqa-checks.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | CI on a public repository | site + hub | `.github/workflows/ci.yml`, `docs/ci-minutes.md`, `web/scripts/verify-live.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | Guide-per-change CI rule | site + hub | `scripts/check-change-guides.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | Friendly database errors | site + hub | `web/src/server/door.ts`, `friendly.ts`, `friendly.test.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 2 | Deploy resolves owner steps and secrets | site + hub | mig `0321`, `0322`, `scripts/deploy/{supabase.sh,vapid.sh,email-binding.sh,owner-steps.sh}`, `l/deploy-scripts.test.ts`, suite `99_owner_todo_usage_noise.sql` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Uptime check settings | site + hub | mig `0062_calendar_sync_recovery_uptime` and `0063` (settings `uptime_enabled`, `uptime_interval_minutes`, `uptime_fail_threshold`, `uptime_page_alert_minutes`, `uptime_email_alert_minutes`, `uptime_stripe_alert_minutes`, `uptime_max_alert_emails`, `uptime_alert_cooldown_minutes`, `uptime_quiet_from_hour`, `uptime_quiet_until_hour`, `uptime_quiet_outage_minutes`, `uptime_backup_max_hours`, `uptime_keep_days`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Housekeeping jobs (0024) | site + hub | mig `0024_gap_fixes` (`app.job_slot`, `app.job_rate_limit_purge`, `app.job_form_drafts_purge`, `app.job_lapse_extensions`, `app.job_listing_sweep`, `app.job_publish_listings`, `app.schedule_listing_publish`), cron `carmacars-*` (20 jobs where pg_cron exists) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Worker failures report and report pruning | site + hub | `web/scripts/cf-errors.mjs`, `scripts/backup/prune-reports.sh`, mig `0076` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Nightly backup retention | site + hub | `wf/vps-backup.yml`, `infra/vps/scripts/backup-retention.sh apply`, `scripts/backup/keep.sh`, `scripts/deploy/email-templates-sql.mjs`, `app.seo_snapshot_refresh`, `ch/2026-11-06-owner-todo-usage-noise.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Emails card and Cloudflare binding check | site + hub | `app.cf_email_setup`, `scripts/deploy/email-binding.sh`, `f/usage`, mig `0322` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | Data health checks (17) | site + hub | mig `0441_data_health` (`app.data_health`, `data_health_fix`), `ch/11-07-data-health.md`, Admin Today card | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Encrypted pay identity (SIN, void cheque) | site + hub | mig `0931_r35x_field_shifts_pay` (`staff_pay_identity`), `0730`, `0022` (same pattern as payout accounts), `l/security/` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Public sign-in code limits | site + hub | mig `0091_phone_sign_in` (`signin_phone_*`, `signin_confirm_*`), `0154` (`esign_code_minutes`), `s/auth-sms.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Never-send-twice guard on staff and customer messages | site + hub | mig `0900_r35v_fewer_repeats` (`notify_repeat_window_minutes` 30, `notify_merge_window_minutes` 2, `notify_reminder_confirm_gap_hours` 12), `l/email-combine.ts`, `ch/11-08-r35-fewer-repeat-messages.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Company address on documents | site + hub | mig `0079` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Microphone allowed for the site's own pages | site + hub | `l/security/csp.ts`, `web/scripts/serve.mjs`, security blueprint | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Scraper guard on long-tail pages | site + hub | `web/custom-worker.ts`, `l/edge/{scraper-guard,bot-shield,crawlers}.ts`, `wf/cf-logs.yml`, `ch/2026-11-06-r27b-load-guard.md`, `ch/2026-11-06-r27b-load-texts-emails.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Database capacity for staff: public slots and cached-only mode | site + hub | mig `0535`, `web/custom-worker.ts`, `l/edge/scraper-guard.ts`, `wf/vps-health.yml` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Drive API key kept hidden | site + hub | mig `0781` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Image optimizer path closed | site + hub | mig `1600`, `l/file-sniff.ts`, `99_r35sec_security.sql` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Sign-in method settings | site + hub | mig `0091`, `0019` (`require_staff_two_step`), `s/sign-in-settings.ts`, `/admin/settings` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | One door for portals and second-factor rule | site + hub | mig `0030_admin_portal`, `0031_staff_investor_portals` (`app.door`, `app.admin_begin`, `app.admin_do`, `app.admin_save`, `app.admin_list`, `app.admin_read`, `request_response_target_minutes` 120) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Assistant portal limits | site + hub | mig `0031` (`app.va_list`, `app.va_read`, `app.va_do`, `app.va_guard_booking_edit`, `app.investor_do`, `staff_blocked_terms`, `task_rules approve_refund`/`investor_request`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Function switcher and portals a person has | site + hub | mig `0033_gap_close`, `0036_sign_in` (`app.view_as_start`, `app.person_portals`, `app.admin_invite_account`, `app.admin_account_link`, `app.verify_accounts`, `app.admin_rail_counts`), `ch/2026-10-14-sign-in.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Renter account registration | site + hub | mig `0027_web_app`, `0028_renter_portal`, `0034` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Session refresh, landing and link handling | site + hub | `web/src/lib/auth/edge-refresh.ts`, mig `0036_sign_in`, `ch/2026-10-14-sign-in.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Phone sign-in: hook, intent and linking rules | site + hub | mig `0091_phone_sign_in`, `web/src/features/auth/sms-hook.ts`, `web/src/server/actions/phone-auth.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Show/Hide password and region cookie notice | site + hub | mig `0075_site_health_quiet`, `CookieBanner.tsx`, `custom-worker.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Sign without confirming the account; fix a wrong phone while signing | site + hub | mig `0183`, `f/signing/EsignFlow.tsx` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Everyone's profile: display name and legal-name change | site + hub | mig `0812`, `f/portal/SelfProfile.tsx` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Finance works the Partners section | site + hub | mig `1061` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Portal cleanup: shared frame | hub | `web/src/features/portal/Chrome.tsx` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Staff portal menu | hub | `/va` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Field portal menu | hub | `/field` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Assistant portal To do (Next up and lanes) | hub | mig `0158_va_portal_design` (guides only), `f/va/{QueueHome,FleetDay,lanes,carboard}.ts(x)`, `components/portal-ui/WaitTimer.tsx`, `styles/va.css` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Which staff agreement a person signs | hub | mig `0197`, `f/person-agreements/model.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Booking page "Next step" and More actions menu | hub | `f/admin/{next-step.ts,NextStep.tsx}`, `next-step.test.ts`, e2e `offers-and-rentals.spec.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | View as matches the person's own portal | hub | mig `0325`, `tests/e2e/signin.spec.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Staff parity and Visitors tabs | hub | mig `0500`, `0501`, `99_consolidation.sql`, `f/admin/hubs.test.ts`, `f/staff/nav.test.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Choose a portal and no renter portal for Admins | hub | `f/access/PortalChooser.tsx`, `cc_last_portal` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | One shared page per object, one filter rule | hub | `f/booking-page`, `f/vehicle-page`, `f/listing-page`, `f/requests-page`, `f/list-filters`, mig `0600`, `0620`, `tests/e2e/shared-pages.spec.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Small pop-ups on a schedule: 'What's new' | site + hub | mig `2730_r43_whats_new`, `f/whats-new`, `s/whats-new.ts`, `l/whats-new.ts`, `sa/whats-new.ts`, `docs/releases/` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Sort control on every list | site + hub | mig `2580_r41_newest_first`, `l/sort.ts`, `f/list-filters` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Motion layer | site + hub | mig `0070`, `web/tests/e2e/motion.spec.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Photos shrunk in the browser before upload | site + hub | `l/image-shrink.ts` (unit tests) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Staff screen polling pace | site + hub | `l/poll/poll.ts`, `ch/2026-11-06-owner-todo-usage-noise.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Error page says whose problem it is | site + hub | `app/error.tsx`, `app/global-error.tsx`, `l/client-error/ErrorPanel.tsx`, `recover.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | No jump to the top on same-page clicks | site + hub | `components/{Link,GetForm,QuickRange,DateInput,DateRangePicker}.tsx`, `l/nav/same-page.ts`, `l/nav/nav.test.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | One primary action, the rest under More | site + hub | `f/admin/{MoreMenu.tsx,jumpPages.ts}`, `components/BrandMark.tsx`, classes `hd-act`/`hd-lbl` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Moments of motion | site + hub | mig `1055`, `src/features/motion` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Booking and checklist progress motion | site + hub | mig `2130`, `features/motion/Progress.tsx` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Notification timing settings | site + hub | mig `0018_notifications` (`notify_*`), `0430_booking_moments` (`notify_pickup_soon_hours` 2, `notify_return_soon_hours` 3, `notify_late_first_minutes` 15, `notify_pickup_unrecorded_minutes` 30, `notify_not_back_minutes` 15), `/admin/settings` Text alerts + Program > Email and notifications | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Email capacity wording | site + hub | mig `1501_r35c_email_capacity`, `0043_email_cap` (`notify_count_auth_emails`), `0531`, `1750_r35_email_cloudflare_first` (`notify_cf_daily_budget`, `cf_email_enabled`), `2570_r41_ses` (`email_ses_daily_max`, `email_ses_marketing`), `2600`, `f/usage` (`emailCapLabel`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Event to outbox engine | site + hub | mig `0018_notifications`, `0023_notification_wiring`, `0017` (`app.emit_event`), tables `notification_outbox`, `notification_catalogue`, `staff_digest_items`, `notifications`, `notification_preferences` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Notification exception thresholds | site + hub | mig `0018`, `0023_notification_wiring` (`app.notify_followups`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Email duplicate-avoidance wiring rules | site + hub | mig `0023`, `0018`, `ch/0018_notifications.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Hand-added charge line emails | site + hub | mig `0024_gap_fixes` (`app.manual_charge_after`, `app.ntf_payload_base`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Marketing waits for the mailing address | site + hub | mig `0034_audit_fixes`, `0035_launch_audit` (`app.outbox_claim`, `public.server_unsubscribe`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Staff reply and renter reply on a booking | site + hub | mig `0033_gap_close` (`app.staff_send_message`, `public.renter_send_message`, `public.my_booking_messages`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Text alert opt-out confirmations and quiet hours | site + hub | mig `0096` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Unstaffed-function emails go to Admins in their digest | site + hub | mig `0322`/`0583`, `app.staff_fallback_urgent`, `ch/2026-11-06-owner-todo-usage-noise.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Cloudflare-first email budget release | site + hub | mig `0535`, `send-outbox` Edge Function | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Notification speed: settings read once | site + hub | mig `0827` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 10 | Call recording via the Twilio bridge | hub | mig `1880_r35_call_recordings` (`phone_twilio_record`, `phone_twilio_delete_recording`), `s/twilio-call.ts`, `api/webhooks/twilio` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 10 | Text template and missed-call settings | hub | mig `0085_quo_phone` (`phone_sms_*`, `phone_missed_call_*`, `phone_ai_*`, `phone_link_visitors`), `0096` (`sms_*`, STOP/START confirm texts), `0190` (`phone_quo_contacts`), `0500` (`phone_quo_buttons`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 10 | Quo webhook mechanics, STOP words, AI limits | hub | mig `0085_quo_phone`, `web/src/features/phone/`, `scripts/deploy/quo.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 10 | Quo webhook duration rounding | hub | `api/webhooks/quo`, `ch/2026-10-27-quo-whole-seconds` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 10 | Text button sends once | hub | mig `0535` (`app.phone_compose`), `QuoButtons.tsx`, `/api/staff/phone`, `s/phone.ts`, `l/postgrest.ts`, `friendly.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 10 | Call from the site needs the caller's mobile | hub | mig `2460`, `2461`, `QuoButtons.tsx` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Beacon path and rate limits | site + hub | mig `0060` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Contact capture rules (what, when, limits) | site + hub | mig `0090_contact_capture`, `useCapture`, `api/capture` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Account opened by a captured form | site + hub | mig `0090` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Unverified session (cc-pending) threat model | site + hub | mig `0090` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | "Continue your request" email and retention | site + hub | mig `0090` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Live heartbeat and "on the site now" | site + hub | mig `0103_live_visitors_heartbeat` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Live signals: events kept until the beacon starts | site + hub | `web/src/lib/track/emit.ts`, /book | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Live chat counts, alerts and auto-close | hub | mig `0370`, `0371`, `app.job_chat_auto_close`, `chat_counts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Visitors page (Live now, History, map) and Show contact | hub | mig `0311`, `/admin/visitors`, `f/live/contact.ts`, `f/live-map/model.ts`, suites `live-map.spec.ts`, `visitor-history.spec.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Sales bring in car owners and earn a requested commission | hub | mig `0340`, `0341`, `f/sales/SalesOwners.tsx`, `s/actions/sales-owners.ts`, `va_read sales_owners`, `va_do sales_owner_invite`/`sales_owner_commission_request`, `admin_do owner_recruit_decide`, job `carmacars-owner-recruit` (hourly) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Sales see only their own owner leads | hub | mig `0342` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Owner leads from the application as it is filled in | site + hub | mig `0344`, `f/owner/apply-schema.ts`, `/list-your-car/apply`, `99_owner_unfinished_applications.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | People are tagged by what they are, not as renters | site + hub | mig `0470`, `99_person_roles.sql` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Missed calls and Hot visitors become leads | site + hub | mig `0950`, `0969`, `app.job_capture` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Leads open to every salesperson: pacing and cap | hub | mig `1152`, `app.sl_cap` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Search growth loop settings | site | mig `1860_r35g3_seo_loop` (`seo_click_goal`, `seo_low_ctr_pct`, `seo_low_ctr_min_impressions`, `seo_digest_on`), `2350` (`seo_striking_min_pos`, `_max_pos`), `2640` (`gsc_sync_on`, `gsc_rewrite_on`, `gsc_rewrite_daily_max`, `gsc_inspect_daily_max`), `1103`, `web/scripts/gsc-coverage.mjs`, `gsc-search.mjs`, email `staff_seo_digest` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | IndexNow and sitemap limits | site | mig `0097` (`indexnow_*`), `1101_r35m_indexnow_backoff`, `0095` (`place_sitemap_file_urls`, `place_hubs_index`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Editable site settings and content blocks | site | mig `0022` (`site_settings`, `site_content_blocks`, `app.public_site_settings`, `app.public_site_content`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Car copy written by itself: facts, structure, checks | site | mig `0061_seo`, `web/src/features/seo/copy.ts`, `CarCopyPanel` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Landing pages (places and uses) | site | mig `0061`, `0068_seo_speed`, `web/scripts/content/seo-content.json` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Guides (articles) and technical SEO details | site | mig `0061`, `0068`, `web/tests/lint/seo-audit.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Vehicle page tree, tiers and switches | site | mig `0097`, `web/src/features/vehicles/` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Vehicle page sitemaps, IndexNow sweep, cost guardrails | site | mig `0097`, `web/src/lib/edge/page-cache.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | IndexNow back-off and hub sitemap | site | mig `0104_audit3_fixes`, `0102`, `web/src/server/seo-job.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Partner car titles, gearbox/colour case, trim address | site | mig `0104` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Intent landing pages and matching rules | site | mig `0095`, `web/src/features/seo/` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Place pages mechanics | site | mig `0095`, `web/src/features/places/` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Place request leads | site | mig `0095` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Extra rental search terms | site | mig `0098` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | AI crawler robots, llms.txt facts, answer blocks | site | `web/src/features/seo/crawlers.ts`, `facts.ts`, `llms.ts`, `web/src/components/AnswerBlock.tsx` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Root-level sitemaps and Search Console submission plan | site | mig `0124`, `.github/workflows/gsc.yml`, `web/scripts/gsc.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Arranged mechanical work on per-car pages | site | mig `0123` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Stable public fleet order | site | mig `0126_fleet_order` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Auto service request task | site | mig `0121` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Sitemap shape follows Admin switches at once | site | mig `0119`, suite 55 | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Each address in one sitemap file | site | mig `0115`, `0124`, `0128` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Make pages of the fleet are linked and mapped | site | mig `0128` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Writing kit: how text is built | site | `web/src/features/kit/` (`engine.ts`, `facts.ts`, `pages.ts`, `plans.ts`, `KitText.tsx` with `data-testid="kit-text"`/`data-kit-source`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Writing kit: rules and word ranges | site | `HubPage.tsx`, `views.tsx`, `deep.tsx`, `twin.tsx` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Writing kit quality gates | site | `kit.test.ts`, `seo-audit.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Programmatic page counts and sitemap limits | site | sitemap routes, `app.vpage_terms`, mig 0095, 0097, 0115, 0121, 0123 | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Search scope Full/Core and the crawler CPU guard | site | mig none for the scope (`program_settings.search_scope`), `l/edge/crawl-scope.ts`, `l/edge/bot-shield.ts`, `/admin/settings` Vehicle pages | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Every page in search and sitemap lastmod | site | mig `1100`, `docs/runbooks/release.md`, `features/seo/lastmod.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Index coverage buckets and IndexNow sizes | site | mig `1101`, `1103`, `features/seo/coverage.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | 01 Motors comparison pages | site | mig `1102`, `app.vpage_terms` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Turo-search landing pages | site | mig `2003` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Positive SEO copy rule and car data | site | mig `2000`, `2001` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Discount game settings | site | mig `0069_discount_games` (`game_*`), `0081`, `0094`, `0172`, `0176`, `0353`, `f/games` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Live chat settings | site | mig `0060` (`chat_*`), `0100` (`chat_greeting_topic_text`), `0370` (`chat_auto_close_minutes`), `2751_r43_auto_reply_after_staff` (`auto_reply_after_staff_minutes`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Site facts from settings | site | mig `0027_web_app` (`public.site_facts`, `public.handover_places`, `public.delivery_origin`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Game prizes, draw and code rules | site | mig `0069_discount_games` (`game_prizes`, `game_claims`, `game_plays`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | When the game shows and what it never does | site | mig `0069`, `web/src/features/games/rules.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Game claim lead, task, emails, retention | site | mig `0069`, `/admin/leads`, `/va/game-leads`, `/admin/settings/discount-games` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Sample photos for cars without photos | site | mig `0054`, `0065` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Game timing, re-show and booking-form offer rules | site | mig `0081_games_timing_booking` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Real cars look like sample cars (page format) | site | mig `0073_real_car_listing_format`, `0074_car_seo_unique`, `web/src/app/cars/[slug]/page.tsx` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Studio stand-in images for real cars | site | mig `0073`, `web/src/features/listing/worker.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Address lookup fills the parts in admin forms and abroad | site | `address-parts.ts`, `api/address`, `api/address/place`, `address-autofill.spec.ts` (17 fields) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Address lookup gives the parts | site | mig `0130`, `maps/google.test.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Car card photo hover and swipe | site | `l/card-photos.ts`, `Effects`, `.car-card__deck`, `tests/e2e/card-photos.spec.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Logo watermark on public car photos | site | `pages.css`, `f/brand/draw-logo.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Customer reviews added from outside, with ratings on pages | site | mig `2002` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Unanswered queue | hub | mig `1061_r35k_clock_partners_unanswered` (`unanswered_sla_minutes`), `2321_r37_calls_first`, `/admin/unanswered`, `/staff/unanswered`, `f/unanswered` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Bug report | hub | mig `2340_r37_bug_reports`, `sa/bug-reports.ts`, `f/bug-report`, `api/bug-report` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Release 'What's new' feed for staff | hub | mig `2730_r43_whats_new`, `docs/releases/*.md`, `scripts/gen-release-notes.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Scheduled operations jobs | hub | mig `0020` (`app.job_ops_watch`, `app.job_deposits_due`, `app.job_expiry_watch`, `app.job_reconcile`), `0015` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Staff scorecard | hub | mig `0033` (`app.staff_scorecard`), `/va/scorecard`, `/admin/staff/[id]/scorecard` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Nobody real on staff yet and tasks close by rule | hub | mig `0078` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | To do grouping and stale duplicate flags | hub | mig `0104` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Staff To do without stale or duplicate tasks | hub | mig `0325`, `app.task_merge_new`, `l/portal-ui/time.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 28 | Address autofill and official-form coverage tests | site + hub | `f/forms/address-coverage.test.ts`, `f/official-forms/not-mapped.ts`, `f/blindspot/boxes.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 28 | Time-of-day-proof database tests | site + hub | `supabase/tests/99_now_board.sql`, `99_lead_time_partner_pricing.sql` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 28 | No sideways scroll crawl | site + hub | `web/src/styles/core.css`, `web/tests/lint/crawl-roles.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |

## R2. Hub combined portal: leads, alerts, digests, health

**Goal.** One place to see and act on every business.

**Size.** L: about 10 hub migrations, 3 sessions.

**Build.**

- Cross-business lead inbox with the whole person, person timeline across channels, one risk panel per person (new build), claims and outcomes as read from each business.
- Combined To-dos and alerts bell with a business filter, staff digests across businesses, approvals, unanswered, view-as, site search across businesses.
- One health board: each business's schema marker, uptime, job failures, backup status; self-heal ledger view.
- Portal switcher and role pages: every Admin page mirrored to the staff roles it is relevant to.

**What changes for Almash.**

- CarmaCars admin pages become hub pages reading the hub's 30-second copies (D6), never live business queries.

**Acceptance (each is a test or a command).**

- [ ] A To-do closed in a business disappears from hub Today within 30 seconds; a closed condition-bound To-do cannot be closed from the hub (409).
- [ ] Stopping one business app shows "not updating" on its column and leaves the others fast.
- [ ] The risk panel shows flags from two businesses for one person, each labelled by business.
- [ ] One combined CI run is green (text, lint, types, migrations, schema marker, unit, DB, build, smoke, contract test, e2e 375/1440 with axe, audit); post-deploy live check green; release notes and change records written; knowledge base updated.

**Emails to copy.** `staff_request_waiting`, `staff_approval_needed`, `staff_digest_hourly`, `staff_digest_morning_admin`, `staff_digest_eod_admin`, `staff_weekly_summary`, `renter_accounts_merged`.

**Inventory rows.**

| § | Inventory row | Where | Copy from CarmaCars | Change | Status |
|---|---|---|---|---|---|
| 3 | Self-heal that learns | site + hub | `wf/self-heal.yml`, `.github/self-heal/{heal.mjs,runbook.json}`, `l/self-heal/decide.ts`, `docs/runbook-outage.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | VPS health probe | site + hub | `wf/vps-health.yml`, `infra/vps/health/`, `infra/vps/bin/health-local` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | In-database site health + uptime | site + hub | mig `0062_calendar_sync_recovery_uptime`, `0075_site_health_quiet`, `0104_audit3_fixes`; emails `staff_site_alert`, `staff_site_recovered`, `staff_job_failed` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | View-as (read-only) | site + hub | `l/security/view-as-guard.ts`, `s/view-as.ts`, `api/view-as/{start,exit}`, mig `0036_sign_in`, `2425_r40_view_as_unonboarded_field`, `/read-only` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Forced acceptance of updated terms | site + hub | mig `0721_updated_terms_acceptance`, `f/terms`, `s/terms.ts`, `/admin/settings/terms` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Account deletion | site + hub | `sa/account-deletion.ts`, mig `0390_native_apps`, `0391_native_apps_guides` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Admin portal | hub | `web/src/app/admin/*` (~140 pages), `f/admin`, mig `0030_admin_portal`, `0157_admin_portal_design`, `0500_consolidation`, `ch/11-05-fewer-pages.md` | Take as is (combined portal); rename CarmaCars nouns. Hub has it (portal pages): extend, do not rebuild. | Copy from CarmaCars |
| 7 | Partner portal (no sign-in key link) | hub | `/partners/portal/[id]/[key]`, `app/partner-widget/[partner]`, `app/partner-feed/[partner]`, `s/referral/portal.ts` | Adapt: same engine, Almash nouns and rules. | Copy from CarmaCars |
| 7 | Portal design revamps | hub | `ch/11-06-portals-revamp.md`, `ch/11-07-simple-portals.md`, mig `0600_r31_simple_guides` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Site search (header) | site + hub | `f/search`, `api/search/{index,mine}`, mig `0561_site_search`, `/admin/search` | Take as is (cross-business); rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | XLSX/CSV/ZIP export | site + hub | `l/xlsx.ts`, `l/zip.ts`, `app/admin/reports/export`, `api/payments/export` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | PDF generation | site + hub | `s/pdf-jobs.ts`, `api/jobs/pdf`, mig `0032_pipeline_documents` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Email volume pacing | site + hub | mig `0583_email_volume`, `ch/11-06-email-volume.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Limit-reached falls back to text | site + hub | mig `0212_email_limit_texts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Inbound email | site + hub | `infra/cloudflare/email-forwarder/worker.js`, `l/platform/inbound-email.ts`, `api/inbound/{ask,turo}` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Email aliases and reply-to desks | site + hub | `docs/email-aliases.md`, mig `0026_reply_to_alignment` | Adapt: per-brand desks. | Copy from CarmaCars |
| 9 | Text alerts (customer choice) | site + hub | mig `0096_text_alerts`, `sa/notify-channel.ts`, `/account/notifications`, `/owner/notifications` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Staff quiet hours + focus mode | site + hub | mig `0466_staff_alerts_features`, `1872_r35gaps4_staff_quiet_texts_emails` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Staff digests | site + hub | emails `staff_digest_*`, `staff_weekly_summary`, `emails/src/emails/_digest.mjs`, `f/notifications`, mig `0583_email_volume` | Take as is (cross-business digest); rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Web push + native push | site + hub | `f/push`, `l/push/{webpush,fcm}.ts`, `s/push.ts`, `api/jobs/push`, mig `0300_push_notifications`, `0463_customer_push_topics`, `0523_alert_prompts_app_links`, `scripts/deploy/vapid.sh` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Reminders engine | site + hub | mig `0181_no_evening_reminder`, `0199_interview_reminder_text_only`, `2590_r41_reminders` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Calendar invites (ICS) | site + hub | `api/booking-ics/[token]`, `api/townhall-ics`, `api/ical/[token]` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Guide/guides links in emails | site + hub | mig `0681_licence_link_emails` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 10 | Email the customer from the portal | hub | `f/messages`, mig `0187_portal_emails_deposits`, emails `renter_staff_message`, `insurance_staff_message` | Take as is; rename CarmaCars nouns. Built at the hub on the one shared number (10b). | Copy from CarmaCars |
| 12 | Visitor signals (29 rules) | hub | mig `0086_live_visitor_signals`, `/admin/live/signals` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Booking likelihood score | hub | mig `0086`, `0460` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Signal alerts on their own | hub | mig `0814_r34o_signal_alerts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | One-click visitor actions | hub | mig `0086` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Visitor history | hub | `/admin/live/history`, mig `0118`, `0121` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Live map | hub | `f/live-map`, `/admin/live-map`, `api/staff/live-map`, `web/scripts/live-map/`, mig `0242`, `0311`, `1064`, `1080` | Take as is (all brands on one map); rename CarmaCars nouns. Admin only, always dark, two-step sign-in (`0242`, `0243`, `0311`); the early GTA-only description is superseded. | Copy from CarmaCars |
| 12 | Claims with timers | hub | mig `0950`, `0177` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Open pool (no auto-assign) | hub | mig `1152`, `2428` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Bulk assignment | hub | mig `2411_r40_leads` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Outcomes + attribution | hub | mig `0950`, `0057` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Person signals timeline | hub | mig `2411_r40_leads` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Lead intent score | hub | mig `1506`, `1703`, `f/intent` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Lead alerts | hub | mig `0460`, `0461` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Risk-style flags (existing) | hub | `f/licence/LicenceChecks.tsx`, mig `2300`, `0230`, `0155`, `0040`, `0441` | Take as is (build one risk panel); rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Sales dashboard + leaderboard | hub | `f/sales-leads/SalesDashboard.tsx`, `f/townhall/Townhall.tsx`, mig `0950`, `0970` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Sales work modes | hub | mig `0174`, `1106`, `1107`, `/staff/sales-start` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Sales tracking + first reply target | hub | mig `0057`, `0177`, `0184`, `api/staff/request-claim` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | No credit for support | hub | mig `2330` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Sales leaderboard and KPI scorecards (what exists) | hub | see section 20 | Sales leaderboard from the sales dashboard only; no staff points, badges or challenges (not wanted). | Copy from CarmaCars |
| 12 | Partner CRM sync | hub | `f/partner-crm`, `i/crm`, `api/jobs/partner-crm`, mig `0147` | Adapt: same engine, Almash nouns and rules. | Copy from CarmaCars |
| 12 | Request-failure follow-up | hub | mig `2670`, `2671` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Guided actions | hub | `sa/guided.ts`, mig `0078`, `ch/10-21-guided-actions.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Approvals | hub | email `staff_approval_needed`, mig `0012` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | "Stuck?" help | hub | `f/help`, `api/help`, mig `0510` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | User guides that update themselves | hub | `f/guides`, `s/guides.ts`, `docs/guides/{content,src,pdf,portal-facts.md}`, `web/scripts/{guide-*,guides-pdf,seed-guides,portal-facts}.mjs`, `wf/guides.yml`, `guides-pdf.yml`, `api/jobs/guide-*`, `app/guide-pdf/[portal]`, `/admin/settings/guides`, mig `0044`, `0049`, `0050`, `0055`, `0059`, `0168` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | View-as and portals list | hub | `/admin/portals` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Admin overview | hub | `/admin/overview` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | New-request pulse | hub | mig `1055` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | VPS health (5 min) | hub | `wf/vps-health.yml`, `infra/vps/health/` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | In-DB site check + job failure email | hub | mig `0062`, `0075`, `0104` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | Account merge | hub | mig `0955` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Site check mechanics and alert rules | site + hub | mig `0062`, `api/health` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Site-check hardening, Workers AI guard, import caps | site + hub | mig `0104`, `0097` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Guide upkeep trigger | site + hub | `.github/workflows/guides.yml`, `f/guides/upkeep.ts` (`rewriteTargets`), `web/scripts/guide-upkeep.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Staff inactivity lock | site + hub | mig `1060_r35k_staff_onboarding` (`staff_inactive_lock_days` 10, `staff_inactive_warn_days` 7, `app.job_staff_inactivity`, `staff_profiles.last_seen_at`, `lock_reason`), `1062`, email `staff_inactivity_warning`, alert `staff_inactive_locked` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Admin portal menu and To do | hub | mig `0053`/`0054`, `ch/2026-10-16-legal-review-admin-redesign.md` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Owner portal menu: six tabs | hub | `/owner` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Admin portal menu: six groups | hub | `/admin` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Renter trips page tidied | hub | `/account` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Renter trip hero | hub | mig `0152` (read only, `public.my_trip_photos()` security definer reading only the caller's `renter_bookings`, shows photos of unlisted cars too; suite 86), `features/portal/trip.tsx`, `trip-model.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Renter booking page layout | hub | `/account/bookings/<n>`, `loading.tsx` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Portal design system rules | hub | `web/src/components/portal-ui/`, `portal-ui.css`, `pt--lux`, `pt--renter`, mig `0150`, `0152` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Owner portal home redesign | hub | `web/src/features/owner/insights.ts`, `OwnerMonths.tsx`, `server/owner/data.ts` `ownerView()`, mig `0150` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Page groups, sections and the revamped look | hub | `f/admin/{hubs,revamp,settings-index/groups,ui}.ts(x)`, `f/staff/nav.ts`, mig `0450_row_car_photos`, `0451_fewer_pages_guides`, e2e `fewer-pages.spec.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Customer portal menus: at most five links, merged tabs | hub | `f/portal-nav/tabs.ts` (`movedTo`), `f/portal/menu.ts`, `f/owner/menu.ts`, `f/investor/menu.ts`, `tests/e2e/portals-revamp.spec.ts`, `ch/2026-11-06-portals-revamp.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Portal homes: next thing first | hub | `f/portal/now.ts` (`NowPanel`), `f/portal-nav/tabs.test.ts`, `ch/2026-11-06-portals-revamp.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 8 | Self-hosted fonts, no third-party requests | site + hub | `web/src/app/fonts.ts`, `web/src/fonts/` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Email footer contact values | site + hub | mig `2427_r40_outbox_contact_values`, `1851_r35g2_phone_number`, `emails/build.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Outbox decisions, consent and suppression | site + hub | mig `0018` (`app.has_marketing_consent`, `app.email_suppressed`, `app.unsubscribe`, `app.outbox_record_bounce`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Send priority classes and daily cap rules | site + hub | mig `0018` (`notify_daily_cap`, `notify_monthly_cap`, `notify_class_limits`, `notify_marketing_*`, `notify_backoff_minutes`, `notify_sending_lock_minutes`, `notify_max_attempts`), `0043_email_cap`; function `app.outbox_claim` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Notification jobs and run keys | site + hub | mig `0023_notification_wiring` (`app.job_notify_reminders`, `app.job_notify_scheduled`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Emails carry no numbered-company name | site + hub | `emails/src/brand.mjs`, `emails/src/layout.mjs`, `emails/check.mjs`, mig `0023` (`notify_photo_base_url`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Reply-to resolution order | site + hub | mig `0025`, `0026_reply_to_alignment` (`email_aliases`, `email_reply_to`, `app.email_reply_to_for`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Email cap protects sign-in emails | site + hub | mig `0043_email_cap` (`app.auth_emails_today`, `app.outbox_defer`, `app.email_usage`, `notify_class_limits`, `notify_cap_warn_bps`), `supabase/functions/send-outbox` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Statement and invoice emails with PDFs | site + hub | mig `0032_pipeline_documents`, `0033_gap_close` (`app.statement_mail_due`, `app.statement_mail_release`, `app.outbox_file_refs`, `app.send_insurer_invoice_email`), `web/src/server/statement-mail.ts`, `/api/jobs/statements` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | No typed days or amounts in emails | site + hub | mig `0051` (`app.ntf_setting_words`), `supabase/seed/0051_gen_catalogue.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Text alert routing rules | site + hub | mig `0096_text_alerts`, `web/src/features/phone/` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Text quiet hours end on the Toronto clock | site + hub | mig `0282_text_quiet_end_clock` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Alerts asked at the right moment | site + hub | mig `0523` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Quiet-hours summary | site + hub | mig `0970` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Visitor signal thresholds as settings | hub | mig `0060_live_visitors_chat` (`visitor_live_minutes`, `visitor_spree_cars`, `visitor_spree_minutes`, `visitor_returning_visits`, `visitor_offer_no_answer_hours`, `visitor_proposal_opens`, `visitor_pay_left_minutes`, `visitor_request_stopped_minutes`, `visitor_followup_tasks`), `0103` (`visitor_heartbeat_seconds`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Lead alert burst and money alert rules | hub | mig `0460_lead_alerts` (`notify_lead_new`, `notify_lead_burst_count`, `notify_lead_burst_minutes`), `0462` (`alert_money_threshold_cents`, `alert_escalate_minutes`, `alert_brief_enabled`), `0465` (`alert_complaint_words`), `0466` (`alert_burst_count`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Returning customer goes to their last salesperson | hub | mig `1152_r35g_leads_open_list`, `2750_r43_sales_chat_ownership` (`bookings.sales_staff_id`), `0177` (`request_claim_minutes` 20, `request_sales_after_minutes` 15) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Next lead order and old leads | hub | mig `1152`, `2428_r40_old_leads_in_pool`, `0950` (`app.sl_open_pool`), `2411_r40_leads` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Lead intent score settings | hub | mig `1506_r35c_lead_intent` (`app.intent_extract`, `intent_scores`, `app.job_intent`, `intent_hot_score`, `intent_warm_score`), `1703_r35fix_intent_channels`, `s/intent-ai.ts`, `f/intent` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Who a booking is credited to (sales credit) | hub | mig `0057_sales_tracking`, `0058_staff_commissions` (`app.sales_reassign`, `app.ops58`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | My sales figures and first-reply target | hub | mig `0057` (`app.sales_figures`, `app.sales_revenue_cents`, `request_response_target_minutes`), `/va/my-sales`, `/admin/staff/[id]/sales` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Staff commission rules (mechanics) | hub | mig `0058_staff_commissions` (`staff_commissions`, `app.commission_retier`, `staff_profiles.commission_bps`), `/admin/money/commissions` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Typed prices and price flags | hub | mig `0058` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | What is recorded, privacy of visitor signals | hub | mig `0060_live_visitors_chat`, `web/src/lib/track/shared.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Visitor follow-up tasks | hub | mig `0060` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Live visitor staff view and one-click actions | hub | mig `0086` (`app.ops86`, `/api/staff/live`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Extra tracking events for signals (analytics consent only) | hub | mig `0086`, `web/src/lib/track/shared.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Name a live visitor | hub | mig `0190_quo_contacts_visitor_names` (`app.visitor_who`, `app.visitor_chat_name`, `app.assert_live_staff`, `live_name`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Sales remote duties, touches and availability | hub | mig `0174_sales_work_modes` (`sales_touches`, `sales_availability`, `app.swm_*`), `f/sales/{RemoteDuties,AvailabilityForm,SalesModesAdmin}.tsx` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 12 | Sales work mode rules and locked months | hub | mig `0174` (`app.swm_rate`, `app.swm_snapshot`, `app.commission_retier`, `app.sales_month_progress`, `app.job_commission_month`), `/va/my-sales` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | 'Stuck?' help thresholds | hub | mig `0510_marketing_team_and_stuck_help` (`stuck_help_on`, `stuck_idle_minutes`, `stuck_errors`), `f/help` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Task rules and queues | hub | mig `0020` (`task_rules`, `quick_replies`, `app.raise_task`, `app.complete_task`, `app.snooze_task`, `app.wake_tasks`, `app.escalate_task`, views `work_queue`, `va_*_queue`, `admin_queue`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | In-portal guides (data, access, PDF) | hub | mig `0044_guides_manual_records` (`guides`, `guide_sections`, `guide_reads`, `guide_pdfs`, `app.guide_publish`), `web/src/features/guides/markdown.ts`, `web/scripts/guides-pdf.mjs`, `/<portal>/guide`, `/guide-pdf/<portal>` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | CI minutes policy | hub | `.github/workflows/ci.yml`, `verify.yml`, `docs/ci-minutes.md`, mig `0044` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Guide screenshot upkeep (0049) | hub | mig `0048`, `0049`, `0050`, `web/scripts/guide-upkeep.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Guide upkeep retry ladder and queue clearing | hub | mig `0059_guides_auto_sales_commission_only` (`app.guide_auto_update`), `web/scripts/guide-upkeep.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Guided To do prompts | hub | mig `0078` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Renter document review without a task | hub | mig `0078` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 26 | Staff assistant: model, tools and confirm flow | hub | mig `0080`, `web/src/features/assistant/tools.ts`, `api/staff/assistant` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |

## R2b. iOS and Android apps (owner rule 2026-11-13)

**Goal.** Almash is in the App Store and Google Play as its own app: the Almash app is the hub staff app for every brand (Admin, Sales, Service, Finance, Field), plus careers applicants.

**Size.** M: 1 migration (push device kinds), 1 to 2 sessions, plus store review time.

**Build.**

- Copy CarmaCars' store app: `apps/carmacars/` (Capacitor shell, `capacitor.config.ts`, `scripts/{gen-assets,native-setup,check-app}.mjs`, `ios-project.rb`, `store/ios`, `store/android`, `www` offline screen) to `apps/almash/`; `wf/apps.yml` to `.github/workflows/apps.yml` (manual builds only); `docs/apps/{publish,store-listing}.md` to `docs/apps/`; `web/src/lib/native/{bridge,shell,camera}.ts`, `web/src/features/app-shell/*`, `web/src/server/app-shell.ts`, `web/src/app/app/route.ts`, `web/src/lib/push/fcm.ts`, `api/app-links/{apple,android}`; mig `0390_native_apps`, `0391_native_apps_guides`.
- Almash branding: app name, bundle and package id `<reverse domain>.app` (setting), icon, splash, status bar and alert colours from the brand tokens, user-agent tag `AlmashApp/1`, alert channel "Almash alerts".
- What the app does: Staff: leads, alerts, caller pop-up, To-dos across brands; push for urgent alerts and new leads; deep links to hub pages; applicants: application status.
- Deep links: universal links and app links for the business domain (`apple-app-site-association`, `assetlinks.json` from repo variables, 404 until set); tapped alerts open site pages only.
- Push: Firebase Cloud Messaging (APNs on iPhone) through the existing push rows (`fcm` device kind), quiet hours and topics from the push settings.
- Store listing copy written in this brand's voice: name, subtitle, description, keywords, privacy labels, data safety, age rating, screenshots at 375 and tablet, review notes, demo reviewer account (`example.test`).
- Account deletion in the app (inventory "Account deletion", already shipped) and App lock with Face ID / fingerprint.
- App Store and Google Play accounts: Almash Corp's (one developer team for every Almash business, each app its own record); PiggyBank uses its own accounts. SETUP.md lists the owner clicks.

**Acceptance (each is a test or a command).**

- [ ] `node apps/almash/scripts/check-app.mjs` passes in CI (config, offline screen, plugins, icon sizes, listing limits, no keys in the folder).
- [ ] `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` answer once the repo variables are set; a deep link to a portal page opens it in the app.
- [ ] A test push to an `fcm` device arrives on Android and iPhone builds; an unregistered token removes the device.
- [ ] The apps workflow builds a signed Android bundle to Internal testing and an iPhone archive to TestFlight (skipped with a notice while a secret is missing).
- [ ] No CarmaCars name, icon or colour in `apps/almash/` (copy check).
- [ ] One combined CI run is green; release notes and change records written; knowledge base updated.

**Inventory rows.**

| § | Inventory row | Where | Copy from CarmaCars | Change | Status |
|---|---|---|---|---|---|
| 6 | Native app links | site + hub | `api/app-links/{apple,android}` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars (apps release) |
| 27 | Store app (Capacitor) | hub | `apps/carmacars/`, `wf/apps.yml`, `docs/apps/`, `l/native/`, mig `0390` | Adapt: one staff app for all brands. | Copy from CarmaCars (apps release) |

## R3. People: hiring, academy, time, pay

**Goal.** Every VA and staff member across businesses is hired, trained, timed and paid in one place.

**Size.** L: about 10 hub migrations, 3 sessions.

**Build.**

- One careers hub with brand tags, scoring, interviews (Meet, AI), one-step hire, onboarding gate with staff agreements.
- Academy with a shared core path plus brand paths, guides on the site, townhall with reminders, schedules, clock and breaks, KPIs, payroll, commissions, sales leaderboard (no staff points or badges), team messages.
- One staff app (Capacitor) for all brands.

**What changes for Almash.**

- Hiring exists in the hub (0002); extend it, do not rebuild it.

**Acceptance (each is a test or a command).**

- [ ] An applicant for a CleanGuys role is visible to CleanGuys Admin and the owner only.
- [ ] Payroll for a VA working two businesses splits hours by business and totals to the cent.
- [ ] One combined CI run is green (text, lint, types, migrations, schema marker, unit, DB, build, smoke, contract test, e2e 375/1440 with axe, audit); post-deploy live check green; release notes and change records written; knowledge base updated.

**Emails to copy.** `applicant_received`, `applicant_confirm`, `applicant_unconfirmed`, `applicant_invited`, `applicant_booked`, `applicant_reminder`, `applicant_new_times`, `applicant_no_show`, `applicant_cancelled`, `applicant_declined`, `applicant_hired`, `applicant_referred`, `applicant_ai_interview`, `applicant_ai_interview_sorry`, `staff_pay_statement`, `staff_team_group`, `staff_inactivity_warning`.

**Inventory rows.**

| § | Inventory row | Where | Copy from CarmaCars | Change | Status |
|---|---|---|---|---|---|
| 14 | Guides on the public site | site | `/guides`, `/guides/[slug]` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Daily checks | site + hub | `/staff/checks`, mig `0006` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Field shifts and picker | site + hub | `f/staff-schedule`, `/staff/field/shifts`, mig `0931`, `1770`, `2250` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Clock in/out with location | site + hub | `f/staff-clock`, mig `0881`, `1061` | Take as is; rename CarmaCars nouns. Location is asked only of field staff; customer service, Fleet and Finance clock in without it (`1061`). | Copy from CarmaCars |
| 20 | Field pay and spending | site + hub | `f/field-pay`, `s/field-finance.ts`, `/admin/money/field-pay`, `/staff/field-spending`, mig `0151`, `0165` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | Drive photo import | site + hub | `s/drive-import.ts`, `api/jobs/drive-import`, `/admin/vehicles/import-photos`, mig `0760` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Careers site + applications | hub | `/careers`, `/careers/[slug]/apply`, `f/careers`, `s/careers.ts`, mig `0173`, `0179`, `0180`, `0219`, `1067`, `docs/source/va_hiring_package.md` | Take as is (one hiring hub); rename CarmaCars nouns. Hub has it (0002 hiring + Hiring page): extend, do not rebuild. | Copy from CarmaCars |
| 25 | Scoring and stages | hub | `/admin/hiring`, `sa/hiring.ts`, mig `0173`, `0226`, emails `applicant_*` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Interview booking | hub | `/careers/book/[token]`, `/careers/book/[token]/confirm`, mig `0179`, `0189`, `0199`, `0211`, `0229`, `1068`, `2590` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Google Meet interviews | hub | `f/meet`, `s/meet/google.ts`, `api/google/calendar/*`, `api/jobs/meet`, mig `2303` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | AI interviews | hub | `/careers/interview/[token]`, `s/interviews.ts`, `api/jobs/interviews`, mig `0380`, `0585`, `2590`, `2672`, `2680`, `2695`, `ch/11-06-interview-microphone.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | One-step Hire | hub | `s/hire.ts`, `s/invite.ts`, mig `0730`, `0970` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Staff onboarding gate | hub | `f/staff-onboarding`, `/staff/welcome`, `sa/welcome.ts`, mig `1060`, `1151`, `1154`, `2251`, `2373`, `2470`, email `staff_agreement_reminder` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Academy | hub | `f/academy`, `s/academy.ts`, `/admin/academy`, `/staff/academy`, `api/academy/video`, mig `0207`, `0208`, `0731`, `0802`, `0840`, `0842`, `2301`, `2151` | Take as is (core + brand paths); rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Townhall | hub | `f/townhall`, `/admin/townhall`, `/staff/townhall`, `api/townhall-ics`, `api/townhall-join`, mig `1062`, `1068`, `1505`, `2590` | Take as is (group townhall, per-brand slides); rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Schedules | hub | `f/staff-schedule`, `/admin/schedules`, `/staff/schedule`, mig `1502`, `2250` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Clock, breaks, inactivity | hub | `f/staff-clock`, `/admin/timesheet`, `/staff/timesheet`, `/staff/hours`, mig `1061`, `1800`, email `staff_inactivity_warning` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Role KPIs + scorecards | hub | `f/kpis`, `/admin/kpis`, `/staff/scorecard`, `/admin/staff/[id]/scorecard`, mig `1504` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Payroll | hub | `f/payroll`, `/staff/payroll`, `sa/staff-pay.ts`, mig `0931`, `1503`, email `staff_pay_statement` | Take as is (group payroll); rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Commissions | hub | `/admin/money/commissions`, `/staff/my-sales`, mig `0058`, `0059`, `0340`, `1109`, `2330`, emails `staff_commission_*` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Sales leaderboard and KPI scorecards | hub | `f/sales-leads/SalesDashboard.tsx`, `f/kpis` | Sales leaderboard from the sales dashboard only; no staff points, badges or challenges (not wanted). | Copy from CarmaCars |
| 25 | Team group messages | hub | email `staff_team_group` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Staff list and per-person pages | hub | `/admin/staff`, `/admin/staff/[id]/sales` | Take as is; rename CarmaCars nouns. Hub has it (Staff and People pages): extend, do not rebuild. | Copy from CarmaCars |
| 25 | Who has not signed | hub | `f/manual` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Standing weekly shifts | site + hub | mig `1770_r35sp_shift_picker` (`field_standing_shifts`, `field_standing_ahead_days`, `field_shift_book`), `/staff/field/shifts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Field availability grid | site + hub | mig `1770_r35sp_shift_picker` (`staff_profiles.availability_grandfathered`), `f/staff-schedule` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Minimum shifts and unclaimed-slot alerts | site + hub | mig `1770_r35sp_shift_picker` (`field_min_shifts_week`, `field_claim_ahead_days`, `field_unclaimed_alert_hours`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Give up and swap a shift | site + hub | mig `0931_r35x_field_shifts_pay` (`field_offer_alert_hours` 12, `field_late_cancel_hours` 24), `1051` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Jobs belong to shifts, not people | site + hub | mig `1051_r35s2_shift_jobs` (`field_jobs_auto`, `field_jobs_auto_assign` = `least_busy`), `0880_r35t_field_assign_gate`, `2250_field_on_today` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Public car code | site + hub | mig `0079`, `0087` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Standard settings on every car added | site + hub | mig `0087`, `0079` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Listing row made when a car is added | site + hub | mig `0079` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Deposit at check-out on the field phone | site + hub | mig `0131` / release 5, `field/a-handover` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Sales may check cars out and in near the time | site + hub | mig `0130` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Photo report location allowed | site + hub | `csp.ts`, `serve.mjs`, `next.config.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Ready check fixed on the spot (field) | site + hub | mig `0151_field_finance_owner_mtd`, `ReadyResolve.tsx`, `Checklist.tsx`, suite 96 | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Field deposit at the counter | site + hub | mig `0151`, Program settings > Field jobs and handovers | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Release without the tracker | site + hub | mig `0151` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Field jobs made from bookings | site + hub | mig `0151` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Check-out and check-in by any staff | site + hub | mig `0130_handover_signing_licence`, `web/src/features/handover/`, suite 82 (handover), `handover-signing-licence.spec.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Photo report for the renter | site + hub | mig `0130`, `late.test.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 20 | Returned in one tap | site + hub | `f/handover/{ReturnedButton.tsx,returned.ts}`, mig `0195`, `99_r32_booking_flows.sql` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | Retire and delete a car | site + hub | mig `0046` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | Simple signing packages | site + hub | mig `0049_simple_signing_guide_upkeep` (`signing_packages`, `signing_package_documents`), `web/src/features/person-agreements/model.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | Staff home address (required) | site + hub | mig `0059` (`app.staff_home_address_save`, `home_address_save`), `/va/profile` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | Why a car is not on the site yet | site + hub | mig `0065` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | VIN-first entry and decode fallback | site + hub | mig `0082_vin_first_entry`, `web/src/features/vin/` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | Class inference rules | site + hub | mig `0082`, `0165` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | After a car is added (hook) and colour reading | site + hub | mig `0082` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | Trim lists, gearbox and seats confirmation | site + hub | mig `0094` release 3, `web/src/features/vin/vin.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | Owner billing email payee name | site + hub | mig `0128`, suites 07, 32, 33, `legal-review.test.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | Owner month to date | site + hub | mig `0151` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | Per-car owner terms editor | site + hub | mig `0135_owner_terms_per_car`, suite 85 (44 assertions), `owner-terms-per-car.spec.ts`, `terms-shared.test.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | Car terms change rules | site + hub | mig `0135`, `_pre0135` wrappers | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | Fee change notice email and PDF | site + hub | mig `0135`, `supabase/seed/0135_gen.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | Owner sees terms car by car | site + hub | mig `0135`, `/owner/vehicles` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | Owner agreements preview before approval | site + hub | mig `0192_owner_preview_form_fixes` (`public.server_owner_agreement_preview_facts`), `f/owner-agreement/preview`, `/owner/sign` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | VIN by barcode or photo | site + hub | mig `0560`, `f/vin/{VinScan.tsx,vin-read.ts}`, `/api/vin/read`, `public/vendor/zxing-wasm-3.1.6` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | Photos made in the Worker, not the image service | site + hub | mig `1050`, `f/listing/worker.ts`, `i/photos/local.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | Make the missing angle | site + hub | mig `2200` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 21 | Listing's first photo: plain, model or flyer | site + hub | mig `2100` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Staff schedules and duty board | hub | mig `1502_r35c_staff_schedules` (`staff_schedules`, `app.staff_day_status`, `staff_late_grace_minutes`), `1061` (`va_clock_starts`, `va_clock_days`), `/admin/schedules`, `/staff/schedule`, alert `staff_clock_reminder` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Breaks and idle rules | hub | mig `1800_r35d_breaks_idle` (`va_breaks_paid`, `va_break_reminder_minutes`, `va_idle_alert_minutes`, `va_idle_followup_minutes`, `va_idle_nudge_minutes`, `va_idle_call_grace_minutes`, `va_idle_townhall_grace_minutes`, `kpi_idle_minutes_week`), `f/staff-clock/ActivityBeat.tsx` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Role KPI targets | hub | mig `1504_r35c_role_kpis` (`kpi_*`, `app.role_kpis`, `kpi_board`, `staff_scorecard`), `0057`, `f/kpis`, `f/va/Scorecard.tsx` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Townhall details | hub | mig `1062_r35k_townhall` (`townhall_weekday`, `townhall_time`, `townhall_minutes`, `townhall_call_url`, `townhall_finance_to_staff`), `1068`, `1505_r35c_townhall_deck` (`townhall_stories`, `townhall_social`, `townhall_attendance`, `app.townhall_lockouts`), `2590`, `api/townhall-join`, `api/townhall-ics` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Academy quiz rules | hub | mig `1154_r35g_approval_academy_rebooking` (`academy_read_wpm`, `academy_fail_cooldown_minutes`, `academy_attempts_per_day`, `academy_rapid_seconds`), `0207_academy` (`academy_gate`, `academy_pass_bps`), `2251_no_academy_grace`, `f/academy` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Staff onboarding approvals | hub | mig `1060_r35k_staff_onboarding`, `1151_r35g_staff_onboarding_gate`, `1154`, `2680`, `f/staff-onboarding/{Approvals,Pipeline}.tsx`, settings `whatsapp_sales_group_url`, `whatsapp_team_group_url`, `staff_onboarding_gate` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Hiring rules and AI interview settings | hub | mig `0380_ai_interviews` (`hiring_ai_*`), `0585` (`hiring_ai_answer_seconds`, `hiring_ai_retakes`, `hiring_ai_video_days`), `1060` (`hiring_refer_va_to_sales`, `hiring_auto_hire_sales`, `hiring_ai_all_roles`), `1067` (`in_person_area_km`), `2590` (`hiring_ai_auto_decide`, `hiring_ai_harder`), `2680`, `2695`, `0173` (`hiring_sms_reminders`, `hiring_apply_hourly_limit`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Sales remote tiers and first-reply targets | hub | mig `0058_staff_commissions` (`staff_commission_bps`, `sales_tier_*`), `0174` (`sales_remote_*`), `0177`, `f/sales` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Hiring roles, screening and booking | hub | mig `0173_careers_hiring` (`app.hiring_score`, `app.hiring_screen`, `public.server_hiring_apply`, `public.hiring_role_public`), `f/careers`, suite `99_careers_hiring.sql` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Interview days and slots | hub | mig `0173`, `0181_no_evening_reminder` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Interview rubric and ranking | hub | mig `0173`, `/admin/hiring`, `sa/hiring.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Applicant privacy | hub | mig `0173` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Remote assistant screening and firm rate | hub | mig `0179_va_screening`, `0180_va_firm_rate`, `hiring_roles` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Interview reminder as a text only | hub | mig `0199_interview_reminder_text_only` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Interview slots follow the Toronto clock | hub | mig `0189_interview_slots_dst` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Application pay-mismatch note | hub | `f/careers` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Hiring calls table and Previous/Next call | hub | `/admin/hiring` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | No interview invitation without an open call time | hub | mig `0211_hiring_waiting_for_day`, email `applicant_new_times`, suite `99_hiring_waiting_for_day.sql` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Interview mode follows the role; remote calls confirmed | hub | mig `0229_hiring_call_confirm`, `f/careers/ConfirmCall.tsx`, `/careers/book/[token]/confirm`, `s/actions/careers.ts` (`confirmCall`), emails `applicant_confirm`, `applicant_unconfirmed` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Hiring decisions and "Emails to send" | hub | mig `0226_hiring_decisions`, `f/careers/decisions.ts`, suite `99_release_23.sql` section 4 | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Remote applicants go to the AI interview | hub | mig `0535`, `99_r27b_remote_to_ai.sql`, email `applicant_ai_interview_sorry` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | AI interview for remote roles: flow, questions, follow-ups, privacy | hub | mig `0380`, `0381`, `s/interviews.ts`, `f/careers/{Interview.tsx,ai-interview.ts,admin/AiInterview.tsx}`, `api/jobs/interviews`, email `applicant_ai_interview` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Staff pay details | hub | mig `0730`, `f/staff/pay-details` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Academy gate: Welcome page, waivers, guide-driven review | hub | mig `0802`, `0840`, `0842`, `f/academy/{gate.ts,GateCard.tsx}`, `supabase/seed/academy/r34.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Staff agreement gate and team groups | hub | mig `1060`, `staff-agreement-auto.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Staff onboarding gate: academy, agreement, WhatsApp, in order | hub | mig `1151`, `app.staff_fully_onboarded` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Applicant location checks | hub | mig `1067` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Field applicant live calls | hub | mig `1068` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Welcome says what the agreement waits for | hub | mig `2470` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 25 | Hiring pipeline and onboarding approval in sight | hub | `r43-ux`, `features/staff-onboarding/Pipeline.tsx` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |

## R4. Investors, documents, identity, finance

**Goal.** Group investors, company documents and identity checks live in the hub.

**Size.** M: about 8 hub migrations, 2 sessions.

**Build.**

- Investor register, deck, live model sheets, statements, updates, investor portal.
- Shared company document store (private), e-sign and sign links, government and corporate filings filler.
- Identity upload and review queue (hub KYC) for staff and partners.
- Partner invoices, finance model sheets, kickbacks and costs in profit at group level.

**What changes for Almash.**

- Nothing from CarmaCars investors or partners is copied as data; only the code.

**Acceptance (each is a test or a command).**

- [ ] An investor test account sees only its own statements; a DB test proves it.
- [ ] An ID image is purged on its retention date unless on hold.
- [ ] One combined CI run is green (text, lint, types, migrations, schema marker, unit, DB, build, smoke, contract test, e2e 375/1440 with axe, audit); post-deploy live check green; release notes and change records written; knowledge base updated.

**Emails to copy.** `investor_notice_received`, `investor_return_paid`, `investor_statement_ready`, `document_signing_code`, `owner_agreement_to_sign`, `owner_agreement_signed`, `renter_identity_needed`, `renter_identity_approved`, `renter_identity_rejected`, `staff_identity_review`, `partner_invoice`.

**Inventory rows.**

| § | Inventory row | Where | Copy from CarmaCars | Change | Status |
|---|---|---|---|---|---|
| 7 | Investor portal | hub | `web/src/app/investor/*`, `f/investor`, mig `0031_staff_investor_portals`, `0150_owner_investor_portal_design` | Take as is (group investors); rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Investor search traction | site | mig `1507` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Referral/partner links | site | `app/r/[code]`, `app/p/[code]/[slug]` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Drafts (finish later) | site + hub | mig `0148` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Tax rules | site + hub | mig `0112`, `0175`, `0873`, `1105` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Secondary contact | site + hub | mig `1302` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Wallet + calendar link | site + hub | `f/wallet`, `s/wallet.ts`, `app/account/bookings/[number]/wallet`, mig `0215` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 17 | Stripe payments | site + hub | `i/payments/stripe.ts`, `s/pay-card.ts`, `/account/bookings/[number]/pay`, `s/stripe-events.ts`, `api/webhooks/stripe` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 17 | Pay links | site + hub | `/pay/[token]`, `s/{paylink,pay-token}.ts`, mig `0260` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 17 | One card charge | site + hub | mig `0680` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 17 | Sign and pay on one page | site + hub | mig `0185`, `0750` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 17 | Card payments outside + Stripe link | site + hub | mig `0201`, `1081` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 17 | Manual payments (cash, e-Transfer) | site + hub | mig `0044`, `0970`, `sa/manual-records.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 17 | Payments view (Finance) | site + hub | `/admin/payments`, `/staff/payments`, `f/money`, `api/payments/export`, mig `0151` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 17 | Refunds and disputes | site + hub | mig `0005`, `0032`, `s/agreements/dispute-pack.ts`, email `renter_refund_issued`, `staff_dispute_opened` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 17 | Balance overdue chase | site + hub | email `renter_balance_overdue` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 17 | Dev fake payments | site + hub | `api/dev/fake-payments`, `i/payments/fake.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 18 | In-house e-signature everywhere | site + hub | `f/signing`, `s/signing/{certified,content,prepare}.ts`, `api/sign/prepare`, mig `0154`, `0186`, `0193`, `0720`, `0790` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 18 | Sign links and sign-now | site + hub | `/sign/agreement/[token]`, `/sign/driver/[token]`, `/sign/owner/[token]`, `/admin/bookings/[number]/sign-now`, `s/sign-requests.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 18 | Agreement generation, versions, wording per booking | site + hub | `s/agreements/{bundle,versions}.ts`, `s/agreement-auto.ts`, `api/jobs/agreements`, `api/agreement-version/[token]/[which]`, mig `0154`, `0178`, `0198`, `0542` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 18 | Staff agreements auto | site + hub | `f/person-agreements`, `s/staff-agreement-auto.ts`, `web/scripts/gen-person-agreements.mjs`, mig `1060`, `2470`, `docs/source/va_agreement.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 18 | Paper signature fallback (refused) | site + hub | mig `0044`, `0790`, mig `0720` | No paper signature for anyone since `0720` (`app.no_paper_guard` refuses it); every agreement goes through e-signature; old paper records stay readable and voidable. | Copy from CarmaCars |
| 18 | Document store | site + hub | `f/documents`, `s/files.ts`, `app/*/documents/[id]`, mig `0001`, `0032`, emails `owner_document_due`, `staff_expiry_watch` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 18 | Government forms filler | site + hub | `f/official-forms`, `s/government-forms.ts`, `web/scripts/forms-*.mjs`, `wf/forms-fetch.yml`, `docs/forms/official-forms.json`, mig `0047`, `0122`, `0822`, `0870`, `1000` | Adapt: corporate filings. | Copy from CarmaCars |
| 18 | Forms drafts | site + hub | mig `0022`, `0094` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 18 | Legal texts for lawyer | site + hub | mig `0051`, `0053` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 19 | ID/licence upload + read | site + hub | `f/licence`, `s/licence-read.ts`, `sa/driver-licence.ts`, `/account/bookings/[number]/verify`, mig `0602` | Adapt: hub KYC. | Copy from CarmaCars |
| 19 | Identity review queue | site + hub | `/staff/verify/[number]`, mig `0162`, `0169`, `0780`, emails `renter_identity_*`, `staff_identity_review` | Adapt: same engine, Almash nouns and rules. | Copy from CarmaCars |
| 22 | Company monthly statement | site + hub | `/admin/reports`, `/admin/money`, mig `0037`, `docs/source/owner_billing_spec.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Reconciliation | site + hub | `s/money-steps.ts`, `/admin/reconciliation`, `/staff/reconciliation` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Expenses | site + hub | `/admin/expenses` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Kickbacks and repair costs in profit | site + hub | `/admin/money/kickbacks`, `api/staff/profit-extras`, mig `0581` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Customer invoices | site + hub | `/admin/invoices/new`, mig `1108` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Partner invoices | site + hub | `f/partner-invoices`, `api/partner-invoice/[token]`, `api/staff/partner-invoice`, mig `0547`, email `partner_invoice` | Adapt: same engine, Almash nouns and rules. | Copy from CarmaCars |
| 22 | Finance model sheets | site + hub | `f/finance-model`, `s/finance-model.ts`, `/admin/money/model`, `app/admin/money/model/excel`, mig `0420` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 23 | Investor register + contracts | hub | `/admin/investors`, mig `0010`, `0210`, `docs/source/v2_investment.md`, emails `investor_*` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 23 | Investor deck | hub | `f/deck`, `/investor/deck`, `/admin/investors/deck`, mig `0083`, `0851` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 23 | Live model sheets | hub | `f/investor-model`, `s/investor-model.ts`, `/investor/model`, mig `0420`, `1850` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 23 | Investor statements + docs + signing | hub | `/investor/statements`, `/investor/sign`, `app/investor/statements/year/[year]` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 23 | Investor updates | hub | `/investor/updates`, mig `0580` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 24 | Referral partners | site + hub | `f/referral`, `f/referral-agreement`, `/admin/referral-partners`, `app/admin/referral-partners/[id]/flyer`, `/partners/body-shops`, `/partners/tow-trucks`, mig `0164`, `2361`, `2424` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Tables become cards on a phone | hub | shared `Table`, portal CSS | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Investor portal frame | hub | `/investor` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 7 | Investor portal home redesign | hub | `features/investor/plan.ts`, `web/src/app/investor/`, `owner-investor-portal-design.spec.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Why an address lookup failed is logged | site | `web/src/app/api/address` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Canadian address database | site | mig `2120`, `integrations/maps/address-book.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Offer lifetime and reminders | site + hub | mig `0016_request_to_book` (`offer_expiry_hours`), `0018` (`notify_offer_reminder_hours`, `notify_offer_halfway_below_hours`), `0064` (`stale_request_expire`, `stale_request_email_renter`), `0569`, `0741` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Recovery emails (abandoned steps) | site + hub | mig `0062` (`recovery_emails_enabled`, `recovery_request_hours`, `recovery_offer_hours`, `recovery_pay_minutes`, `recovery_change_hours`, `recovery_second_hours`, `recovery_max_emails`, `recovery_send_from_hour`, `recovery_send_until_hour`), emails `renter_recovery_request`, `_offer`, `_pay`, `_change` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Request that fails is kept | site + hub | mig `2670_r42_request_failures` (`app.request_refusal`, `booking_request_failures`, `server_booking_request_failed`, `server_request_failures`), `2672`, `ch/11-12-r42-request-failures.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Expired offer closes the request, staff can reopen | site + hub | mig `0016_request_to_book` (`offer_expiry_hours` 24, `app.job_offers_expire`), `0025_owner_answers` (`app.expire_offers`, `app.reopen_expired_request`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Promo codes (rules) | site + hub | mig `0016` (`promo_codes`, `promo_redemptions`, `app.promo_code_problem`, `app.apply_promo_code`, `app.remove_promo_code`, `app.promo_discount_cents`, charge types `promo_discount`, `staff_discount`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Reviews (submission rules) | site + hub | mig `0016` (`reviews`, `app.submit_review`, `app.public_reviews`, `app.guard_review`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Booking numbers and permission rules for the flow | site + hub | mig `0016` (`booking_number_seq`, RLS on the seven new tables, `renter_bookings`/`owner_bookings` views) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Request rate limits | site + hub | mig `0019` (`app.rate_limit`, `app.request_ip`, `app.public_rate_check`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Browser vs server action split | site + hub | mig `0019` section 1, `supabase/tests/04_rls.sql` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Confirmation under a vehicle lock | site + hub | mig `0019` (`app.record_booking_payment`, `app.confirm_unpaid_booking`, `app.booking_payment_capture_failed`, `webhook_events`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | One task per event (merged design) | site + hub | `ch/0019_0020_integration.md`, mig `0019`, `0020` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Review request hold on problem bookings | site + hub | mig `0025` (`review_request_decisions`, `app.booking_review_problems`, `app.decide_review_request`, trigger `marketing_sends_review_guard`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Earlier requests attach on verified email | site + hub | mig `0040` (`app.account_email_verified`, `account_links`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Pickup fee default | site + hub | mig `0079` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Listing gates relaxed (no roadblocks) | site + hub | mig `0070_listing_no_roadblocks` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Send an offer without a request | site + hub | mig `0129_offers_and_rentals`, suite 82, `offers/model.test.ts`, `offers-and-rentals.spec.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Offer edited in place | site + hub | mig `0129` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | One Protection Plan price | site + hub | mig `0129` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Add a rental, fast | site + hub | mig `0129`, `ManualRentalForm.tsx` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Offer paid another way is confirmed by staff | site + hub | mig `0129` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Draft autosave and Unfinished rentals | site + hub | mig `0148_long_rentals_2` (`rental_drafts`), door `ops_read drafts/draft_get`, `ops_do draft_save/draft_close` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Merge duplicate renters | site + hub | mig `0148`, door `ops_read renter_duplicates`, `ops_do renter_merge` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Offer sign-in link for unconfirmed renters | site + hub | mig `0148` (`app.offer_continue_link`, 0090 link) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 16 | Filter chips and Requests numbers | site + hub | `ListFilters`, `chipHref`, mig `0741` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 17 | Pay again and Apple Pay note | site + hub | `s/pay-token.ts`, `s/pay-card.ts`, `ch/10-31-pay-again-after-refusal.md`, `ch/10-31-apply-pay-note.md`, `ch/11-04-pay-link-confirms.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 17 | Link outside payment to a booking | site + hub | mig `1081_r35l_stripe_link`, `s/stripe-events.ts`, `ch/11-08-r35-live-map-speed-stripe-link.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 17 | Card payment guard settings | site + hub | mig `0129` (`stripe_moto_enabled`), `0230`, `0262_debit_deposit`, `0750`, `2650`, `s/pay-card.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 17 | Issue an approved refund | site + hub | mig `0032` (`app.refund_issue_begin`, `app.refund_issue_finish`, `app.deposit_preview`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 17 | Generated documents and who may download | site + hub | mig `0032` (`generated_documents`, `app.pdf_facts`, `app.file_access`, `app.file_record`), routes `/files/<kind>/<record>`, `/d/<token>` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 17 | Payments by part and method | site + hub | mig `0129`, `app.record_booking_payment` (manual), `booking_money` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 17 | Deposit taken in cash or e-Transfer | site + hub | mig `0129` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 17 | Collect a card through the site (Stripe, from the booking) | site + hub | mig `0129`, `/pay/[token]`, `pay-token.test.ts`, `payreq_create/send/cancel` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 17 | Charge the saved card, capture or release a hold | site + hub | mig `0129` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 17 | Payments by day (reconcile) | site + hub | mig `0151`, `PaymentsView.tsx`, `ledger.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 17 | Refunds waiting, decided in the row | site + hub | mig `0151` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 17 | Return settlement written at check-in | site + hub | mig `0130`, `app.return_auto_charges`, `app.assess_check_in` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 17 | Paid before signing (rules) | site + hub | mig `0185_paid_before_signing` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 17 | Card payment hotfix (extended authorization refusal) | site + hub | `ch/2026-10-30-card-hold-no-extended-authorization`, `s/pay-card.ts`, `i/payments/stripe` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 17 | Staff pay links take the booking's cards | site + hub | mig `0213`, `s/pay-card.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 17 | Text first by default | site + hub | mig `0213`, `0212`, `f/offers/model.ts`, `OfferComposer.tsx` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 17 | Pay link paid in full confirms the booking | site + hub | mig `0260` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 17 | Deposits stay holds, with re-authorize | site + hub | mig `0541`, `f/payments/stripe.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 17 | Charge the renter and deposit reasons | site + hub | mig `0750`, `f/booking-page/BookingPage.tsx`, `f/money/charge-reasons` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 17 | Expired deposit holds | site + hub | mig `0750` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 17 | Debit deposit processing fee | site + hub | mig `0750` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 17 | Finance countdowns | site + hub | mig `1010`, `app.drr_countdowns` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 18 | Booking-level agreement versions | site + hub | mig `0542`, `0900` (`app.agreement_changes`), `0154` (`agreement_claim_check`, `esign_strict`, `esign_typed_fallback`, `esign_code_required`, `esign_code_minutes`), `s/signature-lines.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 18 | Government form pre-fill data model | site + hub | mig `0022` (`app.registry_context`, `app.fill_government_form`, `app.fill_vehicle_government_forms`, `app.set_government_form_status`, `company_rin`, `signing_officer_*`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 18 | Official fillable PDFs: upload, map, use | site + hub | mig `0042` (`app.form_template_upload`, `app.form_template_map`, `app.form_template_preview`, `app.owner_form_official`, `app.owner_form_signed`, `pdf_templates.field_names`), `/admin/settings/forms`, `/owner/documents/forms/[id]/official` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 18 | Signatures on paper | site + hub | mig `0044` (`paper_signatures`, `app.record_paper_signature`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 18 | Signing without crashing: prepare per document, copies as jobs | site + hub | mig `0077`, `/api/sign/prepare`, `/api/jobs/pdf` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 18 | Official PDF filled without re-writing it | site + hub | `pdf-update.ts`, mig `0122_form_fillers` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 18 | Original publisher PDFs stored and preferred | site + hub | mig `0122`, forms-fetch workflow | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 18 | Official forms are signed in ink, not on screen | site + hub | mig `0122`, sign route | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 18 | Form field mapping rules | site + hub | form mapping, tests | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 18 | Corporation naming on agreements | site + hub | agreement templates, SR-LV-006 mapping | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 18 | Agreement rendering fixes | site + hub | agreement PDF render, mig `0122` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 18 | Second rental agreement on every booking | site + hub | mig `0127_second_rental_agreement`, `web/src/features/blindspot/` (layout, fill, RentalForms, sample), `web/src/server/portal/blindspot.ts`, suite 80 | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 18 | Second agreement: what is changed on the form | site + hub | `web/src/features/blindspot/fill.ts`, `script-glyphs.generated.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 18 | Second agreement: box values | site + hub | `layout.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 18 | Second agreement: issue, sign, countersign | site + hub | mig `0127`, signing page | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 18 | Second agreement setup tasks | site + hub | mig `0127` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 18 | Sign on the spot (in person) | site + hub | mig `0130`, `server/actions/sign-now.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 18 | E-sign steps for every signature | site + hub | mig `0193_esign_everywhere`, `f/signing/{terms,EsignFlow,PackageSignForm,certificate}.ts(x)`, `s/actions/esign.ts`, `s/signing/certified.ts`, email `document_signing_code`, suite `99_esign_everywhere.sql` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 18 | E-sign one-time code optional | site + hub | mig `0186`, `0154`, `f/signing/EsignFlow.tsx`, `certificate.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 18 | Edit the agreement (every printed field) | site + hub | mig `0183_staff_docs_insurer_agreement` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 18 | Agreement wording per booking (Edit the wording) | site + hub | mig `0198_agreement_wording`, `booking_clause_overrides`, `agreement_clauses`, `f/agreement/wording.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 18 | Legal name alone on invoices, receipts and statements | site + hub | mig `0321`, `0322`, `f/documents/pdf.ts`, `pdf-company.test.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 19 | Licence read checks | site + hub | mig `0602_licence_reader`, `0130`, `f/licence`, `s/licence-read.ts`, `sa/driver-licence.ts`, `ch/11-07-licence-reader.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 19 | Renter profile changes after verification | site + hub | mig `1110_r35x_renter_dob`, `1302_r35a_secondary_contact`, `s/self-profile.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 19 | Identity review on one screen | site + hub | mig `0151` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 19 | Licence with the request and before accepting an offer | site + hub | mig `0130`, `server/actions/driver-licence.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 19 | Staff upload a renter's documents | site + hub | mig `0183` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 19 | Upload choices: camera or photo library | site + hub | `StaffDocUpload`, `r32-b` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 19 | Identity review count = what is approved | site + hub | mig `0780`, `99_r33l_admin_fixes.sql` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Payment detail block on invoices | site + hub | mig `1108_r35x_invoices_unreturned` (`cc_pay_*`, `bs_pay_*`, `bs_billing_*`), `0547` (`partner_invoice_*`), `f/insurers`, `f/partner-invoices` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Payroll run | site + hub | mig `1503_r35c_payroll` (`va_salary_defaults`, `va_salary_currency`, `payroll_submit`, `payroll_adjust`, `payroll_pay_all`, `my_pay_stubs`), `0165`, `f/payroll`, `/admin/money/field-pay`, `/staff/payroll`, email `staff_pay_statement` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Field pay rules | site + hub | mig `0165_field_pay_class_rules_mode` (`field_default_hourly_cents`, `field_overtime_*`, `field_vacation_pay_bps`, `field_shift_max_hours`), `0881_r35t_clock_location` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Company statement draft job, expenses, chart of accounts, exports | site + hub | mig `0021` (`company_expenses`, `company_expense_categories`, `gl_accounts`, `gl_account_map`, `app.company_statement_csv`, `app.owner_statement_csv`, `app.company_ledger_csv`, `app.job_company_statement_draft`) | Take as is; rename CarmaCars nouns. | Exists: upgrade (`/admin/financial` income and expense records) |
| 22 | Test owners and test-notice routing | site + hub | mig `0037`, `0038` (`owners.is_test`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Company statement sections and PDFs | site + hub | mig `0037` (`company_statements.sections`, `app.outbox_attachments`), `/admin/reports` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Record a manual payment and void | site + hub | mig `0044` (`app.record_manual_payment`, `app.void_manual_payment`, `manual_payments`), emails `owner_payment_recorded`, `owner_payment_reversed` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Commission base: what comes off on refunds | site + hub | mig `0079` audit fixes | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Cancellation refund tiers as settings | site + hub | mig `0079` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Card forms opened log | site + hub | mig `0079` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Owner invoice billed per day at each rate | site + hub | mig `0135`, `generate_owner_invoice` (0029, 0046) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Company model forecast engine and actuals job | site + hub | mig `0420`, `0421`, `f/finance-model/engine.ts`, `l/xlsx.ts`, `l/zip.ts`, `/admin/money/model`, suite `99_investor_model.sql` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Company statement cash tie for an owner invoice on a not-yet-enrolled car | site + hub | mig `0281`, Admin company statements | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Owner debit preview, hold and setup link | site + hub | mig `0584`, ops_read `owner_debit_preview`, action `owner_debit_setup_link`, `tests/e2e/debit.spec.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Owner-brought-in commission accrual | site + hub | mig `0340`, `app.booking_staff_commission_cents`, `f/sales/Commissions.tsx`, `/admin/money/commissions` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | Already paid outside the platform | site + hub | mig `0780`, `record_manual_payment` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 22 | No HST on the owner Insurance Fee or Registration Fee | site + hub | mig `0873`, `0874`, `1105` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 23 | Investor deck search traction and defaults | hub | mig `1507_r35c_investor_search` (`app.gsc_search_daily`, `deck_search_indexed`), `1850_r35g2_sheet_rate`, `web/scripts/gsc-search.mjs`, `f/deck/SearchTraction.tsx`, `f/investor` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 23 | Investor deck: access, settings and figures | hub | mig `0083`, `web/src/features/deck/Deck.tsx`, `features.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 23 | Investor deck slides, return calculator, print | hub | `web/src/features/deck/returns.ts`, `web/scripts/deck-shots.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 23 | Deck: how we make money slide | hub | mig `0094`, `web/src/features/deck/features.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 23 | Investor video storage and build | hub | `investor-video.yml`, CSP header | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 23 | Investor Live sheets | hub | mig `0420`, `0421_live_model_guides`, `/investor/model`, `f/investor-model/calc.ts`, suite `99_investor_model.sql` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 23 | Add an investor | hub | mig `0210_investor_create`, `f/admin/AddInvestor.tsx`, suite `99_investor_create.sql` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 24 | Referral partner commission rules | site + hub | mig `0164`, `2361_r38_partner_commission`, `2424_r40_partner_sourced_by_in_person`, `0547`, `f/partner-invoices`, `/p/<partner>` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 24 | Partner CRM link: what is shared (rule) | site + hub | mig `0147_partner_crm_sync`, `web/src/features/partner-crm/mapping.ts`, suite 85 | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 24 | Partner CRM link: connect and credentials | site + hub | `/admin/settings/partners`, `/[id]`, `public.server_partner_crm_token` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 24 | Partner CRM link: what the partner sees and settings | site + hub | `partner_crm_connections`, `partner_crm_records`, `app.partner_crm_price`, `app.partner_crm_availability` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 24 | Partner CRM link: sync job | site + hub | `api/jobs/partner-crm`, `ghl.ts`, `sync.ts`, `fake-ghl.ts`, `custom-worker.ts`, `cron-gate.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 24 | Partner booking links and referrals | site + hub | `web/src/app/p/[code]/[slug]/route.ts`, `server/actions/booking.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 24 | Partner CRM: their cars coming in | site + hub | `partner_crm_inbound`, `partner_crm_blocks`, `partner_crm_photos`, `app.partner_crm_inbound_apply` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 24 | Partner CRM: leads both ways | site + hub | `partner_crm_leads`, `app.partner_crm_leads_due` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 24 | Referral partner sign-up, link and attribution | site + hub | mig `0164_referral_partners` (`referral_partners`, `app.resolve_referrer`, `public.server_referral_partner_signup`), `/admin/referral-partners/<id>/flyer` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 24 | Referral partner kickback ledger | site + hub | mig `0164`, `referral_partner_payouts`, Admin tabs Partners / Kickbacks / Payments made | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |

## R5. AI, connector and group marketing

**Goal.** Staff ask one assistant about every business; group-level marketing runs from the hub.

**Size.** M: about 8 migrations, 2 sessions.

**Build.**

- Floating staff assistant that answers from the internal APIs and proposes changes that run only on Confirm; Claude connector (OAuth + MCP) across businesses; API keys.
- Live chat and Meta messaging into one inbox, AI auto replies, call transcription and summaries.
- Cross-brand rewards points, group brand pages, languages, discount games on almash.ca, review sync.

**What changes for Almash.**

- The connector calls each business's `/internal/v1/actions`; no money actions (D7).

**Acceptance (each is a test or a command).**

- [ ] The assistant refuses an action the person's role does not allow in that business.
- [ ] A connector write without Confirm changes nothing.
- [ ] One combined CI run is green (text, lint, types, migrations, schema marker, unit, DB, build, smoke, contract test, e2e 375/1440 with axe, audit); post-deploy live check green; release notes and change records written; knowledge base updated.

**Emails to copy.** `marketing_weekly`, `staff_seo_digest`, `renter_rewards_expiring`, `renter_chat_transcript`, `staff_chat_waiting`, `renter_game_code`, `renter_game_code_reminder`, `renter_game_code_reminder_3d`.

**Inventory rows.**

| § | Inventory row | Where | Copy from CarmaCars | Change | Status |
|---|---|---|---|---|---|
| 6 | OAuth server + MCP connector | site + hub | `api/oauth/*`, `/oauth/authorize`, `api/mcp`, `f/api-access`, mig `0562_api_access`, `0732_connector_admin_actions`, `0810_r34o_book_now_connector`, `1156_r35g_connector_admin_ops`, `1873_r35gaps4_connector_claim_files` | Take as is (hub connector across businesses); rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | API keys (bearer) | site + hub | mig `0562_api_access`, `sa/api-access.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 9 | Comeback emails | site + hub | emails `renter_comeback_1w`, `renter_comeback_1m` | Take as is; rename CarmaCars nouns. | Exists: upgrade (12-hour and 3, 7, 14-day follow-ups) |
| 10 | Live chat | hub | `f/chat`, `s/chat.ts`, `api/chat`, mig `0060_live_visitors_chat`, `0100_games3_chat_greeting`, `0370_live_chat_ai_autoclose`, email `renter_chat_transcript`, `staff_chat_waiting` | Take as is; rename CarmaCars nouns. Built at the hub on the one shared number (10b). | Copy from CarmaCars |
| 10 | Meta messaging (Messenger, Instagram, WhatsApp) | hub | `i/meta-messaging.ts`, `api/webhooks/meta`, mig `2110_r36x_auto_replies` | Take as is; rename CarmaCars nouns. Built at the hub on the one shared number (10b). | Copy from CarmaCars |
| 10 | AI auto-replies on all channels | hub | `f/auto-reply/{faq.ts,AutoReplies.tsx}`, `s/auto-reply.ts`, `api/inbound/ask`, mig `2110_r36x_auto_replies`, `2515_r40_go_live_settings` | Take as is; rename CarmaCars nouns. Built at the hub on the one shared number (10b). | Copy from CarmaCars |
| 11 | LLM adapter (Workers AI) + fake | hub | `i/llm/{workers-ai,fake,index}.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 11 | AI budget by feature | hub | mig `0133_ai_budget_and_assistant_tools`, `i/ai/{guard,paused}.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 11 | Staff assistant (floating) | hub | `f/assistant`, `s/assistant.ts`, `api/staff/assistant`, mig `0080`, `0133`, `0810` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 11 | Claude connector (MCP) | hub | `api/mcp`, mig `0562`, `0732`, `0810`, `1156`, `1873` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 11 | AI chat answers | hub | `s/chat.ts`, mig `0370` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 11 | AI auto-replies | hub | `s/auto-reply.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 11 | AI lead intent reading | hub | `s/intent-ai.ts`, mig `1506_r35c_lead_intent`, `1703_r35fix_intent_channels` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 11 | Call transcription + summaries | hub | `i/transcribe/workers-ai.ts`, mig `1880` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 11 | AI interview scoring | hub | `s/interviews.ts`, `api/careers/interview/[token]`, mig `0380`, `0585`, `2590`, `2672`, `2680`, `2695` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 11 | Vision: document/permit/licence reading | hub | `i/vision/{gemini,workers-ai}.ts`, `s/licence-read.ts`, `api/permit/read`, `api/vin/read`, `api/staff/vision`, mig `0290`, `0602`, `0042` | Take as is (ID read for hub KYC); rename CarmaCars nouns. | Copy from CarmaCars |
| 11 | AI social video | hub | `f/social/video.ts`, `api/social/video`, mig `2210` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 11 | AI SEO writing queue | hub | `web/scripts/seo-queue.mjs`, `wf/seo-queue.yml`, `s/seo-job.ts`, mig `1860_r35g3_seo_loop` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 11 | AI guide rewrite | hub | `api/jobs/guide-rewrite` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Page families | site | `f/{events,airports,rent-vs-own}`, `/events`, `/airport-car-rental`, `/body-shop`, `/detailing`, mig `2003`, `0121`, `0123` | Adapt: same engine, Almash nouns and rules. | Copy from CarmaCars |
| 13 | Longer pages from real data | site | mig `1100_r35m_seo_depth`, `2000_r36s_positive_copy_demand_steer` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Languages (18) | site | `/[lang]/*`, `f/i18n`, `web/scripts/seo-i18n.mjs`, `wf/seo-i18n.yml`, mig `2004`, `2302` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Reviews on SEO pages | site | mig `2002_r36s_reviews_everywhere`, `web/src/components/Reviews.tsx` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Discount games (customer) | site | `f/games`, `api/games`, mig `0069`, `0081`, `0100`, `0101`, `0170`, `0171`, `0172`, `0176`, `0353`, emails `renter_game_code*`, `/staff/game-leads` | Adapt: same engine, Almash nouns and rules. Defaults per `0081`: first game after 1 car page or 15 seconds; the 14-day dismissed wait is gone (`game_dismiss_days` keeps the drawn prize 14 days). | Copy from CarmaCars |
| 15 | Email campaigns | site | `f/marketing-emails`, `/admin/marketing/emails`, `/staff/marketing/emails`, mig `2520`, `2521`, emails `marketing_weekly`, `marketing_new_vehicle` | Take as is; rename CarmaCars nouns. | Exists: upgrade (60-day marketing without consent or one-click unsubscribe; rebuild per business) |
| 15 | Social scheduler | site | `f/social/SocialQueue.tsx`, `/admin/marketing/social`, `/admin/settings/meta-publishing`, `i/meta.ts`, mig `2220` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | Short social video | site | `f/social/ShortVideo.tsx`, mig `2210` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | Advertising automation | site | `f/ads`, `s/ads.ts`, `api/jobs/ads`, `/admin/marketing/ads`, `/admin/marketing/recruit`, mig `0167`, email `owner_recruit_outreach` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | "How did you hear about us?" | site | mig `0410`, `/admin/marketing/report` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | Marketplace/directory sign-ups | site | `/admin/marketing/listings` | Adapt: same engine, Almash nouns and rules. | Copy from CarmaCars |
| 15 | Promo codes + expiry | site | mig `0161`, emails `renter_promo_expiry_*` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | My discounts | site | mig `2423`, `/account/rewards` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | Rewards (loyalty) | site | `f/rewards`, `sa/rewards.ts`, `/admin/settings/rewards`, `app/account/rewards/follow/[platform]`, mig `0214`, `1305`, `2421`, email `renter_rewards_expiring` | Adapt: cross-brand points. | Copy from CarmaCars |
| 15 | Reviews: requests | site | `f/reviews`, `api/jobs/reviews`, `/review/[token]`, mig `0146`, `1870`, emails `renter_review_*` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | Reviews: Google sync + outside reviews | site | `s/reviews/google.ts`, `api/google/reviews/*`, `sa/outside-reviews.ts`, `api/review-photo`, mig `2002`, `/admin/reviews`, `/staff/reviews` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | Review helper for staff | site | `sa/review-helper.ts`, `/staff/review-requests`, `/staff/review/[number]` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | Event pages for marketing | site | `/admin/marketing/events` | Adapt: same engine, Almash nouns and rules. | Copy from CarmaCars |
| 15 | Investor video | site | `web/scripts/investor-video/`, `wf/investor-video.yml`, `docs/investor-video/` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | API access limits | site + hub | mig `0562_api_access` (`api_access_enabled`, `api_calls_per_minute`), `0216` (`channel_feed_hourly_max`), `s/job-auth.ts`, `sa/api-access.ts`, `f/api-access` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 6 | Claude connector: previews then confirms | site + hub | mig `0732`, `f/api-access/tools.ts`, `tests/e2e/mcp-connector.spec.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 10 | AI auto-reply settings | hub | mig `2110_r36x_auto_replies` (`auto_reply_*`), `2515_r40_go_live_settings`, `2751_r43_auto_reply_after_staff`, `s/auto-reply.ts`, `f/auto-reply`, `api/webhooks/meta` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 10 | Live chat staff handling and settings | hub | mig `0060` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 11 | AI feature switches and daily limits | hub | mig `0133_ai_budget_and_assistant_tools` (`ai_assistant_reserve_bps`, `ai_background_bps`, `ai_release_hour`), `0370` (`ai_live_bps`), `0060`, `0061`, `0032`, `0042`, `0085`, `0290`, `0560`, `s/intent-ai.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 11 | AI model choice as a setting | hub | mig `0042` (`ai_vision_model`, `ai_vision_fallback_model`), `0060` (`chat_ai_model`), `0380` (`hiring_ai_transcribe_model`), `0990` (`listing_showroom_ai_model`), `2110` (`auto_reply_model`), `0080` (`assistant_claude_model`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 11 | Vision model for notices and plates | hub | mig `0042` (`app.ai_vision_gate`, `app.ai_call_record`, `ai_vision_*`), `web/src/integrations/vision/`, `POST /api/staff/vision` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 11 | Live chat assistant: model, tools, guardrails, budget | hub | mig `0060`, `web/src/features/chat/guardrails.ts`, `/api/chat` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 11 | Live chat assistant budget and cheaper replies | hub | mig `0370`, `0371`, `s/chat.ts`, `f/chat/{reply-path,guardrails}.ts`, suites `99_live_chat_autoclose.sql`, `85_ai_budget_assistant_tools.sql` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 11 | Short social video details and post scheduler | hub | mig `2210`, `2220` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Vehicle pages data sources and trims | site | mig `0097` (first written as 0092) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Mechanical work pages (services we arrange, not do) | site | mig `0121`, suites 77, 78, `place_terms_public` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | SEO page families: events, airports, tracker, rent vs own, parking | site | mig `2003`, `2004`, `2001` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 13 | Languages: how they are built | site | mig `2004` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Contact-capture follow-up | site | mig `0090_contact_capture` (`capture_*`), `0320` (`capture_followup_days`), email `renter_continue_request` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Card pack game, rare prizes and the prize table | site | mig `0081` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Saved game prize pops up once a visit | site | mig `0176_games_repop_play_again`, `f/games/{rules,GameGate,GamePopup}`, `games.css` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Play again keeps the better prize | site | mig `0176` (`app.game_start_core`, `app.game_prize_value`, `app.game_keep_better`, `app.server_game_claim` refuses a closed play `kept_other`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 14 | Discount game visit rules and Preview | site | mig `0353`/`0100` settings, `f/games/rules.ts`, e2e `games-0100.spec.ts`, `games-preview.spec.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | Marketing email schedule and volume | site | mig `2520_r41_marketing_everyone` (`marketing_weekly_dow`, `_hour`, `_cars`, `marketing_new_vehicle_enabled`, `marketing_auto_volume`, `marketing_transactional_reserve`), `2560`, `2570`, emails `marketing_weekly`, `marketing_new_vehicle`, `api/unsubscribe`, `/admin/marketing/emails` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | Social video and post settings | site | mig `2210_r36b_social_video` (`social_video_*`), `2220`, `0167` (`ads_rate_change_bps`, `ads_social_drafts_enabled`), `f/social` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | Review programme settings | site | mig `0146_review_requests` (`review_*`), `0061` (`google_review_delay_days`), `1870_r35gaps4_review_preask`, emails `renter_review_ask`, `renter_review_reminder`, `renter_review_final`, `renter_review_preask`, `renter_trip_checkin`, `renter_google_review_request` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | Google review request email | site | mig `0061`, email `renter_google_review_request` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | Review page for the renter | site | `/review/[token]`, `public.server_review_helper`, `server_review_helper_act`, `renter_review_token`, mig `0146` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | Review sequence rules | site | `review_requests`, `app.review_step`, `app.job_review_requests` (pg_cron every 10 minutes), `app.review_next_window`, `app.review_may_ask` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | Review hold and stop | site | `app.review_hold_items`, `review_hold_reasons`, `review_stop`, `review_ask_now`, `review_send_anyway`, `review_mark_reviewed`, `review_request_panel` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | Google review sync and matching | site | `google_reviews`, `review_google_link`, `app.review_google_match`, `public.server_review_google_sync_begin/finish`, `app.review_overview`, suite 91 | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | Promo code end dates and reminders | site | mig `0161_promo_code_expiry` (`promo_reminders`, `app.promo_reminders_run`, `app.promo_code_problem`, `public.server_my_promo_codes`), suite `99_promo_expiry.sql` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | Owner recruitment pipeline follow-ups | site | mig `0217_owner_pipeline`, `f/owner-pipeline`, `/admin/marketing/owner-pipeline`, `/staff/owner-pipeline`, suite `99_owner_pipeline.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | Renter rewards (CarmaCars Rewards) | site | mig `0214_rewards`, email `renter_rewards_expiring`, `/account/rewards`, `f/rewards`, `s/actions/rewards.ts`, suite `99_rewards.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. | Copy from CarmaCars |
| 15 | Calendar link in the confirmation email and Apple Wallet pass | site | mig `0215_booking_calendar_wallet`, `f/wallet/pkpass.ts`, `f/portal/booking-ics.ts`, `api/booking-ics/[token]` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |

## R6. Ops hardening and security audit

**Goal.** One watchdog set for every business and a clean audit.

**Size.** M: about 6 migrations, 2 sessions.

**Build.**

- Self-heal at the hub with per-business signatures, usage guard, data health, load guards, trimming, retention purge, every watchdog in section 29.
- Security audit release for hub and site with a written record.

**What changes for Almash.**

- Health runs on the server timer, not scheduled GitHub workflows (D9).

**Acceptance (each is a test or a command).**

- [ ] Stopping one business container opens one issue naming it and restarts it within the cooldown.
- [ ] The audit record lists zero open high findings.
- [ ] One combined CI run is green (text, lint, types, migrations, schema marker, unit, DB, build, smoke, contract test, e2e 375/1440 with axe, audit); post-deploy live check green; release notes and change records written; knowledge base updated.

**Emails to copy.** `staff_usage_alert`.

**Inventory rows.**

| § | Inventory row | Where | Copy from CarmaCars | Change | Status |
|---|---|---|---|---|---|
| 1 | Cloudflare Worker target (OpenNext) | site + hub | `web/custom-worker.ts`, `web/wrangler.jsonc`, `web/open-next.config.ts`, `scripts/deploy/{cloudflare.sh,wrangler-config.mjs,keep-assets.mjs,open-next/}` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Dual hosting switch | site + hub | `l/platform/runtime.ts`, `docs/hosting/off-cloudflare.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Worker rollback, tail and logs | site + hub | `wf/worker-rollback.yml`, `worker-tail.yml`, `cf-logs.yml`, `web/scripts/{cf-errors,cf-traffic,cf-analytics}.mjs` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Usage guard | site + hub | mig `0080_usage_guard_assistant`, `0221_usage_alert_texts`, `0320_owner_todo_usage_noise`, `0323_usage_alerts_in_app`, `f/usage`, `wf/usage.yml`, `web/scripts/cf-usage.mjs`, `api/jobs/usage`, `/admin/settings/usage` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Google Maps daily caps | site + hub | mig `0113_maps_daily_cap`, `i/maps/{budget,address-book}.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Data health nightly | site + hub | mig `0441_data_health`, `0442_data_health_guides`, `ch/11-07-data-health.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Load guards (busy DB) | site + hub | mig `0106_gentle_imports`, `0111_anon_timeout_5s`, `0099_wrappers_evaluate_once`, `l/import-pace.ts`, `ch/10-22-stay-up-when-busy.md`, `ch/11-06-r27b-load-guard.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | CPU and storage trimming | site + hub | mig `0076_cpu_and_storage`, `docs/sql/2026-10-21-audit-compaction.sql` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 4 | Data retention purge | site + hub | `api/jobs/purge`, mig `0071_coverage_proof`, `0121_retention_auto_services` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 5 | Security audit release | site + hub | mig `1600_r35sec_hardening`, `ch/11-11-r35-security-audit.md` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | Self-heal runbook signatures | hub | `.github/self-heal/{runbook.json,heal.mjs}`, `l/self-heal/decide.ts`, `wf/self-heal.yml` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | Data health nightly | hub | mig `0441` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | Outbox stale + backlog release | hub | mig `0601`, `0530`, `0583` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | Usage guard + degrade | hub | mig `0080`, `1860` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | Client errors | hub | mig `0433`, `l/chunk-guard.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | Request failure retry | hub | mig `2670` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | Photos stuck in processing | hub | mig `2372`, `2450` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | Missed debit recovery | hub | mig `0871` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | Expired holds fallback | hub | mig `2650` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | Calendar feed recovery | hub | mig `0062` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | Deploy self-check | hub | `web/scripts/verify-live.mjs`, `wf/worker-rollback.yml` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 29 | Backups restore-tested | hub | `wf/backup.yml`, `wf/vps-backup.yml` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Worker size guard | site + hub | `web/scripts/worker-size.mjs`, `.github/workflows/ci.yml` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 1 | Kept assets across deploys | site + hub | `scripts/deploy/keep-assets.mjs`, `l/chunk-guard.ts`, `tests/e2e/calendar-widths.spec.ts` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Retention windows as settings | site + hub | mig `0024_gap_fixes` (`housekeeping_hour`, `rate_limit_keep_hours`), `0060` (`visitor_events_keep_days`, `chat_keep_days`), `0118` (`visitor_sessions_keep_days`, `visitor_daily_keep_days`), `0085` (`phone_keep_months`), `0173` (`hiring_retention_months`), `0063` (`turo_email_keep_days`), `0585` (`hiring_ai_video_days`), `0022` (`form_submitted_keep_days`, `form_draft_days`), `api/jobs/purge` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Database size and usage thresholds | site + hub | mig `0104_audit3_fixes`, `0095_local_seo_places`, `0097`, `0320`, `0324`, `0080` (`usage_alert_max_emails`), `0043` (`notify_cap_warn_bps`), `1860` (`usage_cached_pct`), `f/usage` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Google Maps SKU caps as settings | site + hub | mig `0113_maps_daily_cap`, `2120_r36x_ca_addresses`, `l/forms/` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Usage guard ledger and per-service rules (0080 defaults) | site + hub | mig `0080_usage_guard_assistant`, `.github/workflows/usage.yml` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Usage figures for a self-hosted server | site + hub | mig `0194_self_hosted_usage_safeupdate` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Usage banners in money | site + hub | mig `0320`, `0322`, `0323` (`app.usage_money`, `app.usage_quiet`), `f/usage/cloudflare.ts` (workersInvocationsAdaptive `cpuTimeUs`), `supabase/tests/99_owner_todo_usage_noise.sql`, `60_usage_guard_assistant.sql` | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |
| 3 | Email day limit wording from settings | site + hub | mig `0869`, `0900`, `f/usage` (`cfEmailSentence`) | Take as is; rename CarmaCars nouns. | Copy from CarmaCars |

## Not ported (inventory says N)

| § | Inventory row | Why not |
|---|---|---|
| 1 | Fleet signature + public rebuild | no catalogue |
| 1 | Hardware telemetry relay | car-only |
| 5 | Owner fee privacy | not needed for Almash |
| 6 | Channel API for distribution partners | not needed for Almash |
| 7 | Customer (renter) portal | not needed for Almash |
| 7 | Supplier (owner) portal | not needed for Almash |
| 7 | Field (crew) portal | not needed for Almash |
| 8 | Bookings search | not needed for Almash |
| 9 | One alert per booking moment | not needed for Almash |
| 9 | Booking moments messages | not needed for Almash |
| 9 | Owner trip-complete email | not needed for Almash |
| 11 | AI image editing | not needed for Almash |
| 11 | AI car value estimate | car-only |
| 11 | AI Turo email matching | car-only |
| 12 | Per-item interest | not needed for Almash |
| 12 | Sales brings in suppliers | not needed for Almash |
| 13 | Per-item search copy | not needed for Almash |
| 13 | Vehicle catalogue pages | car-only |
| 13 | SEO data loads | not needed for Almash |
| 14 | Catalogue listing + filters | not needed for Almash |
| 14 | Item page | not needed for Almash |
| 14 | Phone number box (gate) | not needed for Almash |
| 14 | Earnings calculator | not needed for Almash |
| 14 | My request page | not needed for Almash |
| 14 | Affiliate coverage link | not needed for Almash |
| 15 | Marketing photo scenes | not needed for Almash |
| 15 | Facebook Marketplace kits | not needed for Almash |
| 15 | Listing channels | not needed for Almash |
| 15 | Supplier pipeline (recruitment) | not needed for Almash |
| 16 | Request to book | not needed for Almash |
| 16 | One offer per request | not needed for Almash |
| 16 | Choices drive charges | not needed for Almash |
| 16 | Offer expiry, reminders, reopen | not needed for Almash |
| 16 | Instant book / Book now choice | not needed for Almash |
| 16 | Book it now (staff override) | not needed for Almash |
| 16 | Booked when accepted | not needed for Almash |
| 16 | Unverified requests | not needed for Almash |
| 16 | Manual rentals + rentals in progress | not needed for Almash |
| 16 | Placeholders and conflicting dates | not needed for Almash |
| 16 | Calendar (Admin/staff) | not needed for Almash |
| 16 | Calendar sync (iCal) | not needed for Almash |
| 16 | Bookings > Now | not needed for Almash |
| 16 | Booking page (six sections) | not needed for Almash |
| 16 | Renter walkthrough + Do this next | not needed for Almash |
| 16 | Change requests and proposals | not needed for Almash |
| 16 | Edit dates, same rate | not needed for Almash |
| 16 | Extensions | not needed for Almash |
| 16 | Cancellation tiers + non-refundable | not needed for Almash |
| 16 | Change the item | not needed for Almash |
| 16 | Pricing: rate cards + overrides | not needed for Almash |
| 16 | Lead-time pricing | not needed for Almash |
| 16 | Price limits for dynamic pricing | not needed for Almash |
| 16 | Long rentals + monthly | not needed for Almash |
| 16 | Add-ons | not needed for Almash |
| 16 | Delivery priced by distance | not needed for Almash |
| 16 | Chauffeur service | car-only |
| 16 | Owner's own trip | not needed for Almash |
| 16 | Insurer-billed rentals | car-only |
| 16 | Rideshare docs | car-only |
| 17 | Card reader (Stripe Terminal) | not needed for Almash |
| 17 | Credit card required + overrides | not needed for Almash |
| 17 | Deposit holds | not needed for Almash |
| 17 | Deposit guard + review | not needed for Almash |
| 17 | Field cash deposit | car-only |
| 17 | Extra charges after the rental | not needed for Almash |
| 17 | Coverage choice + card coverage | car-only |
| 17 | RentalCover quotes | car-only |
| 18 | Second (partner) agreement | car-only |
| 18 | Supplier agreement set | not needed for Almash |
| 18 | Incident card (printable + digital) | car-only |
| 19 | Additional drivers | car-only |
| 19 | Renter details completion | not needed for Almash |
| 20 | Field jobs | not needed for Almash |
| 20 | Handover (check-in/check-out) | not needed for Almash Naming since `0740`: the pickup is the check-in and the return is the check-out. |
| 20 | Self check-in / checkout | not needed for Almash |
| 20 | Condition reports | not needed for Almash |
| 20 | Returns and overdue | not needed for Almash |
| 20 | Field help and referrals | not needed for Almash |
| 20 | Incidents and accidents | not needed for Almash |
| 20 | Damage and claims | not needed for Almash |
| 20 | Tolls, tickets, fines | car-only |
| 20 | Maintenance tracker | not needed for Almash |
| 20 | GPS tracker dashboard | car-only |
| 20 | Supplier handoffs | not needed for Almash |
| 20 | Vehicle disable | car-only |
| 20 | Fuel shortfall | car-only |
| 21 | Supplier application | not needed for Almash |
| 21 | Onboarding checklist | not needed for Almash |
| 21 | Supplier added alone, draft items | not needed for Almash |
| 21 | Add items (VIN first, VIN list, permit photo, Drive import) | car-only |
| 21 | Supplier terms per item | not needed for Almash |
| 21 | Fleet supplier route | not needed for Almash |
| 21 | Partner rental companies | not needed for Almash |
| 21 | Move item to another owner | not needed for Almash |
| 21 | Owner exit, buyout, mode change | not needed for Almash |
| 21 | Supplier visibility rules | car-only |
| 21 | Profit extras for supplier | not needed for Almash |
| 21 | Owner referral links | not needed for Almash |
| 21 | Registry visits / gov forms for supplier | car-only |
| 21 | Listing pipeline | not needed for Almash |
| 21 | Listing photo studio | not needed for Almash |
| 21 | Sample items + sample photos | not needed for Almash |
| 21 | Turo/marketplace import | car-only |
| 22 | Supplier fee invoices | not needed for Almash |
| 22 | Supplier statements | not needed for Almash |
| 22 | Automatic monthly debit (PAD) | not needed for Almash |
| 22 | Payouts | not needed for Almash |
| 22 | Booking split | not needed for Almash |
| 22 | Insurer billing | car-only |
| 22 | Franchisor monthly | car-only |
| 22 | Fee audit at deploy | not needed for Almash |
| 24 | Partner widget and feed | not needed for Almash |
| 24 | Channel partners (distribution) | not needed for Almash |
| 26 | Similar items check | not needed for Almash |
| 27 | Field staff manifest | not needed for Almash |
| 27 | Camera + barcode in browser | not needed for Almash |
| 4 | Test bookings marked and deleted with the car | not needed for Almash |
| 7 | Bookings area structure (Now / All bookings) | not needed for Almash |
| 8 | Class pickers read the real class list | car-only |
| 9 | Booking moments settings | not needed for Almash |
| 13 | Service synonyms: 'Also searched as' | not needed for Almash |
| 13 | Comparison and 'renting vs owning' pages | not needed for Almash |
| 13 | Vehicle page settings | not needed for Almash |
| 13 | Region and demand steering | not needed for Almash |
| 13 | Seat counts never guessed | car-only |
| 13 | Listing publish gate and redirects | not needed for Almash |
| 13 | Listing intake queue | not needed for Almash |
| 13 | Listing worker, budgets and fallbacks | not needed for Almash |
| 13 | Licence plate cover on listing photos | not needed for Almash |
| 13 | Alternative searches | car-only |
| 14 | Phone-number box limits | not needed for Almash |
| 14 | Booking request form limits | not needed for Almash |
| 14 | Sample cars kept out of search | not needed for Almash |
| 14 | Sample cars show/hide and enquiry | not needed for Almash |
| 14 | Hide sample cars confirmation | not needed for Almash |
| 14 | Renter quick links and licence link in emails | not needed for Almash |
| 15 | Marketplace posting settings | not needed for Almash |
| 15 | Photo scenes for marketing copies | not needed for Almash |
| 16 | Turnaround and cleaning blocks | not needed for Almash |
| 16 | Buffer between trips and extension discounts | not needed for Almash |
| 16 | Late return is a staff choice | not needed for Almash |
| 16 | Licence and selfie requirements | not needed for Almash |
| 16 | Booking change windows | not needed for Almash |
| 16 | Long rental settings | not needed for Almash |
| 16 | Price and policy defaults | not needed for Almash |
| 16 | Lead-time pricing tiers | not needed for Almash |
| 16 | Calendar sync settings | not needed for Almash |
| 16 | Booking status machine and database guards | not needed for Almash |
| 16 | Offer versions and booking history | not needed for Almash |
| 16 | Confirming one booking pushes competitors back | not needed for Almash |
| 16 | Calendar blocking switch | not needed for Almash |
| 16 | Availability, public calendar and master calendar | not needed for Almash |
| 16 | Who bears a discount (owner split) | car-only |
| 16 | Insurer share and provisional dates | car-only |
| 16 | Insurer invoice numbering and receipts | car-only |
| 16 | Public request submission (one transaction) | not needed for Almash |
| 16 | Quote and availability search | not needed for Almash |
| 16 | Agreement opening and signature records | not needed for Almash |
| 16 | Handover readiness roll-up and deposit waiver | not needed for Almash |
| 16 | Identity and coverage uploads and retention | not needed for Almash |
| 16 | Questions from staff on a request | not needed for Almash |
| 16 | Renter cancel, extend and change rules (as built) | not needed for Almash |
| 16 | Swap revenue follows the car (segments) | car-only |
| 16 | Move a confirmed booking to another owner's car | car-only |
| 16 | Timing answers as defaults | not needed for Almash |
| 16 | Vehicle classes, deposit tiers, km choices | not needed for Almash |
| 16 | Age rule and percentage-of-rate fees | not needed for Almash |
| 16 | Coverage sold through the company: pricing order | car-only |
| 16 | Delivery fee rules and airports | not needed for Almash |
| 16 | Staff-proposed booking change and amendment | not needed for Almash |
| 16 | Additional driver signing links (versions) | car-only |
| 16 | One turnaround between trips | not needed for Almash |
| 16 | Hand-added rentals await signature | not needed for Almash |
| 16 | Add a rental by hand (rules) | not needed for Almash |
| 16 | Toll matching around placeholders | car-only |
| 16 | Add-ons catalogue (rules) | not needed for Almash |
| 16 | Add-ons on a booking and money | not needed for Almash |
| 16 | iCal import rules (platform trips block the car) | not needed for Almash |
| 16 | Double-booking clash check and feed failure | not needed for Almash |
| 16 | iCal export per platform | not needed for Almash |
| 16 | Recovery email rules (consent, stops, quiet) | not needed for Almash |
| 16 | Proof of coverage by option | not needed for Almash |
| 16 | Rental already underway: case rules and tasks | not needed for Almash |
| 16 | Sample car request finds a real match | not needed for Almash |
| 16 | Hold the car while I finish | not needed for Almash |
| 16 | Quick start at pickup | car-only |
| 16 | Staff-made offer housekeeping | not needed for Almash |
| 16 | Request claim ("I'm answering this") | not needed for Almash |
| 16 | One answer enforced in the database | not needed for Almash |
| 16 | Sales wait before answering | not needed for Almash |
| 16 | Why the answer buttons are off | not needed for Almash |
| 16 | Sales opens a booking waiting for payment | not needed for Almash |
| 16 | Amounts typed before or after tax | not needed for Almash |
| 16 | Discounts apply to the rental charge only | not needed for Almash |
| 16 | Staff assistant tax-included arguments | not needed for Almash |
| 16 | Bookings list: waiting for payment first | not needed for Almash |
| 16 | Renters complete the agreement's missing details | not needed for Almash |
| 16 | Bookings search details | not needed for Almash |
| 16 | Cars filters make, model, colour | not needed for Almash |
| 16 | Review screen mode conversion fix | not needed for Almash |
| 16 | Send an offer as seven steps | not needed for Almash |
| 16 | Payment plans (pay every) | not needed for Almash |
| 16 | Requests and offers queue and All bookings rows | not needed for Almash |
| 16 | Short-notice and ahead-of-time price interplay with the weekend rule | not needed for Almash |
| 16 | Duplicate expired requests are archived | not needed for Almash |
| 16 | Replaced by / Replaces notes | not needed for Almash |
| 16 | Change the car before pickup | not needed for Almash |
| 16 | Sales gets a renter ready | not needed for Almash |
| 17 | Deposit timing settings | not needed for Almash |
| 17 | Card coverage list and check | car-only |
| 17 | OPCF 27 pages | car-only |
| 17 | Fuel shortfall at return | car-only |
| 17 | Delivery price by distance | not needed for Almash |
| 17 | RentalCover-style quote and value cap | car-only |
| 17 | Add-ons not returned | not needed for Almash |
| 17 | Deposit release reminders without a release date | not needed for Almash |
| 17 | Credit card coverage: the same card pays | car-only |
| 17 | Record a card payment taken outside the site | not needed for Almash |
| 17 | Deposit hold link by text before pickup | not needed for Almash |
| 17 | Deposit hold on the pickup morning | not needed for Almash |
| 17 | Higher deposit on a debit or prepaid card | not needed for Almash |
| 17 | Booking Money tab: Rental charges and Security deposit | not needed for Almash |
| 17 | Card picked from a searchable list, with a coverage check | not needed for Almash |
| 17 | Change protection (staff and renter) and the coverage order | car-only |
| 17 | Pay with the card that covers the rental | car-only |
| 18 | Forms A and B on screen; investor and staff agreements to sign | car-only |
| 18 | Legal review changes (0053) | car-only |
| 18 | Coverage details before a proof exists | not needed for Almash |
| 18 | Insurer picked from a list | car-only |
| 18 | Blind Spot agreement: every box filled | car-only |
| 18 | Blind Spot form arithmetic, signature and fuel | car-only |
| 18 | Cleaning fee and amendments | car-only |
| 18 | Form D on screen and second signing officer | car-only |
| 19 | Insurance claim and adjuster card at any status | car-only |
| 19 | What we still need from you (renter checklist) | not needed for Almash |
| 20 | Fuel shortfall (summary) | car-only |
| 20 | Prepare checklist per pickup and delivery | not needed for Almash |
| 20 | Close ended trips and past trips | not needed for Almash |
| 20 | Two-person deposit review | not needed for Almash |
| 20 | Maintenance settings | car-only |
| 20 | Late-return chase | not needed for Almash |
| 20 | Tracker settings | car-only |
| 20 | Operations timers | not needed for Almash |
| 20 | Verification timers | not needed for Almash |
| 20 | Condition report engine and photo list | not needed for Almash |
| 20 | Handover completion rules | not needed for Almash |
| 20 | Return completion, late damage and findings | not needed for Almash |
| 20 | Vehicle moves log | not needed for Almash |
| 20 | Incident first-response steps | not needed for Almash |
| 20 | Mid-rental vehicle swap | car-only |
| 20 | Tracker disable request and approval | car-only |
| 20 | Calendar functions (preview and apply change) | not needed for Almash |
| 20 | Toll intake, validation and duplicates | car-only |
| 20 | Toll and damage matching confidence | car-only |
| 20 | Toll charge, bill-to-owner and settle | car-only |
| 20 | Damage intake, match and bill | car-only |
| 20 | Field checklists by job kind | car-only |
| 20 | Field job window and report | not needed for Almash |
| 20 | Late-return panel, re-shoot and daily checks | not needed for Almash |
| 20 | Cleaning block after each trip | not needed for Almash |
| 20 | Owner witnessed Forms C and D | car-only |
| 20 | Toll notice reading and review | car-only |
| 20 | Toll reading profiles | car-only |
| 20 | Tracker integration interface | car-only |
| 20 | One rate card form and what each rate means | not needed for Almash |
| 20 | Deleting sample cars with requests, stale requests | not needed for Almash |
| 20 | Rentals before the listing is finished | not needed for Almash |
| 20 | Insurer confirmed (handover blocker) | car-only |
| 20 | Maintenance items, intervals and tires | not needed for Almash |
| 20 | Odometer readings and km a day | not needed for Almash |
| 20 | Recording a service and billing it | not needed for Almash |
| 20 | Maintenance reminders and blocks | not needed for Almash |
| 20 | Record the pickup or return now, photos later | not needed for Almash |
| 20 | Car registration card and plate/safety renewals | car-only |
| 20 | Handover essentials as hard gates and reminders | not needed for Almash |
| 20 | Insurer gate on handovers is a setting | not needed for Almash |
| 20 | One-screen handover and renter photos | not needed for Almash |
| 20 | Admin override of a pickup or return | not needed for Almash |
| 20 | Accident card per booking and Report an accident | car-only |
| 20 | Field portal: one Today list | not needed for Almash |
| 20 | Fleet collects payments | not needed for Almash |
| 21 | Listing publish settings | not needed for Almash |
| 21 | Plate check on every listing photo | car-only |
| 21 | Retry and process photos without the resize service | car-only |
| 21 | Real photographed showroom rooms | car-only |
| 21 | First photo is the exterior front | not needed for Almash |
| 21 | Car value and fuel card | car-only |
| 21 | Fleet supplier route details | not needed for Almash |
| 21 | Agreements checklist for owners | not needed for Almash |
| 21 | Owner statement rules | not needed for Almash |
| 21 | Owner dashboard live data | not needed for Almash |
| 21 | Marketplace-trip email import settings | car-only |
| 21 | Owner application and situations | car-only |
| 21 | Terms grid and upfront invoice | car-only |
| 21 | Owner portal data rules | not needed for Almash |
| 21 | Owner on-screen agreement signing | car-only |
| 21 | Tracker fees only once trackers exist | car-only |
| 21 | Owner invoice payment and offline payments | car-only |
| 21 | Applications inbox | car-only |
| 21 | Vehicle supply types | car-only |
| 21 | Sales role is commission only | car-only |
| 21 | Owner terms precedence and re-sign | car-only |
| 21 | Approve: "Terms and first invoice" step | car-only |
| 21 | Add a car for an owner (staff entry) | car-only |
| 21 | Turo email reader rules | car-only |
| 21 | Turo trips, block on Turo, review list | car-only |
| 21 | Owner account without a car | car-only |
| 21 | First and last month invoice only by Admin choice | car-only |
| 21 | Turo smart car matching and learning | car-only |
| 21 | Turo guest contact records (never marketing) | car-only |
| 21 | Government form address, name and method fixes | car-only |
| 21 | Flat monthly payment per car | not needed for Almash |
| 21 | Flat-rate owner agreement set | car-only |
| 21 | Owner fees taken from the revenue statement | not needed for Almash |
| 21 | Owner invoice "How it's paid" (deduct from payouts) | not needed for Almash |
| 21 | Tracker Fee only from installation | car-only |
| 21 | Cars on sample photos: use the handover photos | not needed for Almash |
| 21 | Ownership permit read from a photo | car-only |
| 21 | Published listings always have a slug | not needed for Almash |
| 21 | Raise a car's fees before signing needs a reason | not needed for Almash |
| 21 | One model per car family | car-only |
| 21 | Listing steps, photo removal, interior windows | car-only |
| 21 | Import listing photos from a Google Drive link | not needed for Almash |
| 21 | Reframed photos return to the site | car-only |
| 21 | Framing and plate-box fixes, reframe button | car-only |
| 21 | Government forms made by themselves | car-only |
| 21 | Car terms follow the current owner | not needed for Almash |
| 21 | Owners sign each government form on screen | car-only |
| 21 | Government forms editable by staff | car-only |
| 21 | Showroom photo scene, providers and limits | not needed for Almash |
| 21 | CARMA plate in place of the plate cover | car-only |
| 22 | Owner debit schedule | not needed for Almash |
| 22 | Insurer invoice due chase | not needed for Almash |
| 22 | Toll and ticket handling windows | not needed for Almash |
| 22 | Post-rental charge assessment | not needed for Almash |
| 22 | Check-out statement, deposit settlement and closing | not needed for Almash |
| 22 | Rates and fees admin functions | not needed for Almash |
| 22 | Later owner revenue and statement reissue | car-only |
| 22 | Owner debit mechanics | not needed for Almash |
| 22 | Late fee and debit-return rules in settings | not needed for Almash |
| 22 | PAD confirmation email | not needed for Almash |
| 22 | Staff commissions in the owner statement | car-only |
| 22 | Owner invoice lifecycle (draft, issue, void, credit note) | car-only |
| 22 | Pay for add-ons online (no card on file) | not needed for Almash |
| 22 | Shareholder's own car | car-only |
| 22 | Protection Plan default prices | not needed for Almash |
| 22 | Insurer rate sheet (append-only history) | car-only |
| 22 | Insurer rate on a booking (sheet vs typed) | car-only |
| 22 | Insurer share, caps and invoice rate line | car-only |
| 22 | Insurer billing history and CSV | car-only |
| 22 | Charges to the insurer (VLF, LDW, T&LDW, PAP/PEC, Waiver Saver) | car-only |
| 22 | Default VLF on insurer-billed bookings | car-only |
| 22 | Insurer adjusters and what was billed | car-only |
| 24 | Partner-rate basis: pricing, tiers and payout split | car-only |
| 24 | Partner fleet import and no-year cars | car-only |
| 24 | Insurance included and no credit card cars | not needed for Almash |
| 24 | RentalCoverage affiliate link | not needed for Almash |
| 24 | Partner fleet on our own pricing (listed rates, discount, kickback) | not needed for Almash |
| 24 | Referral links between owners | not needed for Almash |
| 26 | Find a renter, staff quotes, Turo trip import | not needed for Almash |

## Release 44 port (CarmaCars release 44, 2026-11-13)

What the reference platform's release 43 and 44 changed, placed for Almash. Status says where it landed.

| Piece | Where | From | Almash change | Status |
|---|---|---|---|---|
| Calls in the browser on the shared line (call bar, Twilio webhooks with signature checks, E.164 caller ID, incoming optional) | hub | `2790_r44_browser_calls`, `s/twilio-call.ts`, `f/phone/{twilio,voice}.ts`, `VoiceDock.tsx` | Kit 0.1.4 `voice`; hub owns it; rings everyone on the line; no own mobile, no recording | Done (R2 part 1, hub 0011) |
| Every business calls through the hub | hub + each business | new | `POST /internal/v1/comms/call` and kit `requestHubCall`; one-time `/phone/call/<id>` page | Done at the hub; each business wires its Call button (its own BUILD_PLAN) |
| Payment capture asks the processor before marking a payment failed | kit | `s/portal/payment.ts` (r44) | Kit `captureChecked`, used by `settlePayLink` and `captureHold` | Done (kit 0.1.4) |
| Sales reads only their own leads | each business | `2790` (two restrictive row policies) | Each business's internal `/leads` answers only the actor's own leads when the actor works Sales only; the hub shows what comes back | Each business's BUILD_PLAN |
| Hiring: the AI interview decides by itself by default (only Sales passes are hired, other roles book an interview) | hub | `2791_r44_calls_hiring_guides`, `2590`, r43 hiring rules | Default `hiring_ai_auto_decide` on when the AI interview is built | R3 (AI interviews row) |
| New-hire welcome: no start date, training and claiming shifts first, a hello in the team chat, member tag "Name - Position" | hub | `emails/src/emails/applicant_hired.mjs` (r44) | Hub `staff_welcome` email in Almash's brand, written that way from the start; first-day To-do | R3 (Scoring and stages row) |
| Staff location and agreement terms by country (staff in Canada get Canadian terms: Canada, CAD, Interac e-Transfer or direct deposit) | hub | `2820_r44_staff_in_canada` (`app.staff_in_canada`) | Hub staff location, and the agreement's country, currency and pay method from it; remote assistant defaults stay for everyone else | R3 (staff agreements) |
| AI auto-reply waits 30 minutes after a person replied (matched by address, person, account and item; the live chat hands over) | hub + each business | `2814`, r43 `phone_ai_*` | Wherever an AI answer is built (R5 here) | R5 |
| Portal phone menu stays closable when long (Esc closes it) | hub | `GroupNav.tsx`, `admin.css` (r44) | The hub nav scrolls sideways and has no drawer: nothing to fix | Not needed |
| Owner statements, rental history, availability view, check-in lists, insurer documents, listing photos | businesses with owners, bookings or listings | r44 | Not in the hub | Not needed here |

## Careers: one central hub (owner decision 2026-11-12)

- **almash.ca/careers is the central careers page.** It lists every open role across every Almash business, each tagged with its business, plus the roles Almash itself hires for. One application flow, one AI video interview, one hiring pipeline: all in the hub (hub `0002` hiring tables + Hiring page; copy CarmaCars' careers, screening, AI interview, booking and decisions code per the rows in section 25).
- **Each business's own /careers page syncs from the hub.** It shows only that business's roles (read from the hub's public role feed, cached), in that business's branding, and its Apply buttons open the central application with the role pre-selected. No business keeps its own applicant tables. A role added, paused or filled in the hub updates every page within minutes.
- **Roles Almash itself hires for (shared across the businesses):**
  1. **Executive Assistant / Customer Service / Operations** (remote): supports the owner directly (inbox, calendar, follow-ups, research, supplier and applicant messages), answers calls, texts and chats on the shared line for every business, handles bookings/orders/jobs, dispatches field work, keeps records complete.
  2. **Sales** (remote or in-person): commission only, sells for every business; tiered commission per business set in the hub.
  Pay: typed by the owner in hub Hiring, never in the repository (owner rule). Executive Assistant / Customer Service / Operations is full time, 6 days a week, 10 hours a day; Sales commission-only, no base. Minimum for every role: prior experience and good spoken English; no tests of any kind; process is apply, AI video interview, short interview, hire.
- Acceptance: a role created in the hub appears on almash.ca/careers and on its business's /careers within 5 minutes; applying from either lands in the same hub pipeline tagged with the business; a paused role disappears from both.

## SEO pages (programmatic)

Owner request (2026-11-13): a very large number of search pages, built the way CarmaCars builds its place and vehicle pages. Full design in `SEO_PAGES.md` (this folder) and `docs/handoff/SEO_STRATEGY.md` in the Almash repo. Addressable URLs: 435,012 (435,012); launch sitemap: 52 URLs; the indexed set grows only through the quality gate. This section places the work in releases; it adds to the release sections above and wins where they disagree (for example a row above marked "not needed": the writing kit quality gates and the programmatic page counts are needed).

| Release | SEO pages work (families by ID from SEO_PAGES.md) |
|---|---|
| R1 | AL1 role pages and AL1b real applicant countries with JobPosting markup; sitemaps, IndexNow, Search Console (already R1 SEO rows) |
| R2 | AL2 companies pages once two brands are live and expose per-place counts in the internal API |
| R5 | AL2 Ontario expansion by stage rule |

Rows this brings into the first family's release (inventory section 13, if not already placed there): Search terms x places (programmatic), Places gazetteer pipeline (world tier and Canada + US from `@almash/kit/places`), Region and scope switches, Place pages mechanics, Writing kit and Writing kit quality gates, Longer pages from real data, Sitemaps at scale, IndexNow + crawl speed, IndexNow and sitemap limits, Search Console API, Search growth loop settings, Index coverage tracking, Service synonyms: 'Also searched as', Programmatic page counts and sitemap limits, Search scope Full/Core and the crawler CPU guard, Edge page cache + last-good copy (as the Node + Cloudflare translation in SEO_PAGES.md section 2).

Acceptance added to that release: every item of SEO_PAGES.md section 5, starting with: `/careers/executive-assistant` answers 200 with JobPosting JSON-LD that passes Google's Rich Results test (valid `baseSalary`, `applicantLocationRequirements`, `jobLocationType`); a brand's `/careers` page lists it with no JobPosting markup.
