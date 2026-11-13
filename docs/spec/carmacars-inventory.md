# CarmaCars platform inventory, mapped to every Almash business

Source: the CarmaCars repo (branch r43, 615 migration files from `0001_foundation` to `2740_r43_owner_km`, 347 change records in `docs/changes/`, 48 release notes in `docs/releases/`), walked file by file: every migration header, every route under `web/src/app` (about 330 pages, 120 API routes, 70 file/feed routes), every folder of `web/src/features` (128), `web/src/server` (75 modules + 74 server-action files), `web/src/integrations` (17 adapters), `web/src/lib`, 27 GitHub workflows, 221 catalogued emails (`emails/catalogue.json`), `infra/`, `scripts/`, `web/scripts/`, `apps/carmacars`, `docs/guides`, `docs/blueprint`, `docs/source`, `supabase/tests` (330+ SQL test files), `web/tests` (141 e2e specs + 7 lint crawlers).

This document supersedes `platform-catalog.md` as the reuse map. It describes processes, not code; no secrets, no personal data, no real customer or staff names.

## How to read the tables

- **Type**: **G** generic (any business, as is), **A** adaptable (same engine, the business's own nouns and rules), **S** CarmaCars-specific (car rental only; listed so nobody ports it by mistake, or so its pattern is reused knowingly).
- **Business columns**: **Y** take it as is, **A** adapt it (the reason names what changes), **N** not needed (reason given).
- Business nature (from `almash-kits/*.md`): **almash** parent site + hub (SSO, combined staff portal, cross-business inbox); **zillions** custom merch: customers order designed products, suppliers fulfil, white-label brand sites; **cleanguys** exterior property maintenance: quotes, crews, jobs; **adrunners** flyer/door-hanger ad slots: advertisers, areas, runs, distributors; **tokenrocket** web3 launch/growth services: enquiries, proposals, client projects, possible crypto payments; **ejar** P2P rent-anything marketplace: listers, renters, trust and safety; **boook** property rentals: guests, properties, property owners, stays.
- Paths: `mig` = `supabase/migrations/`, `f/` = `web/src/features/`, `s/` = `web/src/server/`, `sa/` = `web/src/server/actions/`, `i/` = `web/src/integrations/`, `l/` = `web/src/lib/`, `api/` = `web/src/app/api/`, `wf/` = `.github/workflows/`, `ch/` = `docs/changes/`.

---

## 1. Hosting, runtime and deploy

| Process | What it does | Key files | Type | almash | zillions | cleanguys | adrunners | tokenrocket | ejar | boook |
|---|---|---|---|---|---|---|---|---|---|---|
| One Next.js app for site + every portal | Public site and all portals (renter, owner, investor, partner, staff, admin) as route groups of one phone-first app | `web/src/app`, `web/README.md`, `docs/architecture.md` | G | Y | Y | Y | Y | Y | Y | Y |
| Self-hosted Supabase on a VPS | Postgres, Auth, Storage, Edge Functions, pg_cron in Docker on the company server; cloud-init bootstrap, systemd units, helper CLIs (`stack-up`, `sql-load`, `fn-deploy`, `fn-secrets`, `auth-config`, `db-reset`, `dc`, `secret`) | `infra/vps/` (`bootstrap.sh`, `cloud-init.yaml`, `supabase/docker-compose.yml`, `bin/`), mig `0194_self_hosted_usage_safeupdate` | G | Y (hub server) | Y | Y | Y | Y | Y | Y |
| VPS provisioning, copy and cutover | Workflows that build a server, copy the live database and files across (sequence fix-up, data filter), and switch DNS/traffic with a written cutover plan | `wf/vps-provision.yml`, `vps-copy.yml`, `vps-cutover.yml`, `infra/vps/CUTOVER.md`, `infra/vps/scripts/{copy,cutover,sequences.sql,filter-data.py}` | G | Y | Y (Shopify to own DB) | Y | Y | Y | Y | Y |
| VPS operations workflow | Run named ops (restart, logs, env refresh, key rotation) on the server from GitHub without SSH by hand | `wf/vps-ops.yml`, `infra/vps/scripts/{backend.sh,make-env.sh,jwt-keys.mjs,auth-env.mjs}` | G | Y | Y | Y | Y | Y | Y | Y |
| Website as Node server in Docker behind Caddy | `output: standalone` build, Caddy TLS + compression, in-process minute cron tick, GeoIP from a free file, self-fetch instead of service bindings | `infra/vps/web/{Dockerfile,site.caddy,docker-compose.yml}`, `web/scripts/vps-server.mjs`, `l/platform/{runtime,node-edge,cron-plan}.ts`, `docs/hosting/off-cloudflare.md` | G | Y | Y | Y | Y | Y | Y | Y |
| Cloudflare Worker target (OpenNext) | Same app as a Worker with custom entry (headers, nonce CSP, guards, edge session refresh), cron trigger, R2/KV assets, keep-old-assets on deploy | `web/custom-worker.ts`, `web/wrangler.jsonc`, `web/open-next.config.ts`, `scripts/deploy/{cloudflare.sh,wrangler-config.mjs,keep-assets.mjs,open-next/}` | G | Y | Y | Y | Y | Y | Y | Y |
| Dual hosting switch | One codebase builds for Worker or Node; adapters pick storage, AI, cache, cron by env (`HOSTING_TARGET`) | `l/platform/runtime.ts`, `docs/hosting/off-cloudflare.md` | G | Y | Y | Y | Y | Y | Y | Y |
| Deploy pipeline (VPS) | Node smoke test, image build, remote deploy, migrations applied, Edge Functions + email templates + auth templates pushed, VAPID and Quo webhooks set, fee audit, owner-steps annotation | `wf/deploy-vps.yml`, `scripts/deploy/{vps.sh,web-vps.sh,web-vps-remote.sh,supabase.sh,sb.sh,email-templates-sql.mjs,auth-templates.mjs,vapid.sh,quo.mjs,fee-audit.sh,owner-steps.sh,lib.sh}` | G | Y | Y | Y | Y | Y | Y | Y |
| Owner-steps annotation | Every deploy lists features waiting on a step only the owner can take (connect an account, paste a key), with the exact step | mig `0321_owner_steps`, `scripts/deploy/owner-steps.sh` | G | Y | Y | Y | Y | Y | Y | Y |
| Worker rollback, tail and logs | One-click rollback to the previous Worker version, live tail, Cloudflare log pulls (errors, traffic, analytics) | `wf/worker-rollback.yml`, `worker-tail.yml`, `cf-logs.yml`, `web/scripts/{cf-errors,cf-traffic,cf-analytics}.mjs` | G | Y | Y | Y | Y | Y | Y | Y |
| Worker/Node smoke and bundle budget | Smoke test of the built server before release; Worker size gate | `web/scripts/{worker-smoke,node-smoke,worker-size}.mjs`, `ch/10-22-worker-size.md` | G | Y | Y | Y | Y | Y | Y | Y |
| Cloudflare free tier in front | Proxied DNS, Turnstile, Email Routing into the app through a forwarder Worker | `infra/cloudflare/email-forwarder/`, `i/turnstile`, `f/forms/Turnstile.tsx` | G | Y | Y | Y | Y | Y | Y | Y |
| Integration adapters with fakes | One folder per outside service (interface, real adapter, fake, env selector; fakes by dynamic import only) | `i/README.md` and 17 adapters | G | Y | Y | Y | Y | Y | Y | Y |
| Edge page cache + last-good copy | Public pages served from cache; stale-while-error copy when the app fails; disk on Node, KV/global store on Worker | `l/edge/{page-cache,global-store,warm,tag-cache-gen}.ts` | G | Y | Y | Y | Y | Y | Y | Y |
| Public read cache in the database | The three reads every public page makes kept in a table, dropped on any settings change | mig `0533_public_read_cache`, `0534_public_read_cache_safeupdate` | G | Y | Y | Y | Y | Y | Y | Y |
| Fleet signature + public rebuild | When the catalogue changes in the database alone, a signature change triggers a rebuild of listing pages, home, sitemaps | `l/edge/fleet-sig.ts`, `api/jobs/public-rebuild` | A | N (no catalogue) | A (products) | A (services) | A (areas/slots) | N | A (listings) | A (properties) |
| Usage-based degrade to saved copy | From 70% of monthly requests/CPU, SEO pages served from the saved copy only, no DB read, until the 1st | mig `1860_r35g3_seo_loop`, `l/edge/page-cache.ts` | G | Y | Y | Y | Y | Y | Y | Y |
| Minute/5-minute cron plan + jobs-due gate | One plan of protected job routes per tick; cheap `server_jobs_due` call first so idle ticks cost nothing | `l/platform/cron-plan.ts`, `l/edge/cron-gate.ts`, mig `0076_cpu_and_storage` | G | Y | Y | Y | Y | Y | Y | Y |
| Token-gated job endpoints | ~30 `/api/jobs/*` routes (ads, agreements, car-values, deposits, drive-import, gsc, guide-*, interviews, listing, meet, partner-crm, pdf, phone, public-rebuild, purge, push, reviews, seo, statements, turo-rematch, usage) behind a bearer token | `api/jobs/*`, `s/job-auth.ts` | G | Y | Y | Y | Y | Y | Y | Y |
| Edge Functions for outside calls | `send-outbox` (email/SMS/push sender), `owner-debit` (monthly debit run), `calendar-sync` (iCal) | `supabase/functions/*` | A | Y (send-outbox) | A (+ supplier payouts) | Y (send-outbox) | Y (send-outbox) | Y (send-outbox) | A (+ lister payouts, iCal) | A (+ iCal, owner payouts) |
| Encrypted secrets in the repo | Deploy secrets kept encrypted (sops), opened with one key | `scripts/secrets/sops-init.sh`, `docs/runbooks/sops-secrets.md`, `infra/vps/bin/secret` | G | Y | Y | Y | Y | Y | Y | Y |
| Setup and env documentation | Accounts, env vars, secrets list, `.env.example`, decision records (zero fixed-fee stack, native apps plan) | `docs/setup.md`, `docs/decisions/`, `infra/vps/web/web.env.example` | G | Y | Y | Y | Y | Y | Y | Y |
| GeoIP and visitor place | Free GeoIP file on Node / CF headers on Worker give visitor city for live map and signals | `l/platform/node-edge.ts` | G | Y | Y | Y | Y | Y | Y | Y |
| Hardware telemetry relay | TCP relay on the VPS for GT06 GPS trackers into the ingest API | `infra/vps/tracker-relay/`, `i/tracker/gt06.ts`, `docs/tracker-ingest.md` | S | N | N | N | A (distributor GPS proof of delivery) | N | N | N |

## 2. CI/CD, release process and quality gates

| Process | What it does | Key files | Type | almash | zillions | cleanguys | adrunners | tokenrocket | ejar | boook |
|---|---|---|---|---|---|---|---|---|---|---|
| CI pipeline | Jobs: fast (text check, lint, types, unit), db (sliced SQL suites merged by gate), e2e (parallel shards + report), lighthouse, full, deploy only after gates | `wf/ci.yml`, `.github/ci-run.sh`, `scripts/test-merge.sh`, `docs/ci-minutes.md` | G | Y | Y | Y | Y | Y | Y | Y |
| CI minutes budget | Rules and measurements to keep Actions minutes inside the free tier (one combined run per release) | `docs/ci-minutes.md` | G | Y | Y | Y | Y | Y | Y | Y |
| Migration guard | Numbered, immutable once on main, names/numbers checked, schema marker per migration | `scripts/check-migrations.mjs`, `docs/engineering-rules.md` | G | Y | Y | Y | Y | Y | Y | Y |
| Generated DB types | Types generated from the schema; CI fails on diff | `web/scripts/gen-types.mjs`, `l/db/types.ts` | G | Y | Y | Y | Y | Y | Y | Y |
| Schema marker | Every response carries the migration the site was built for; `/api/health` returns it | `l/schema-marker.ts`, `api/health` | G | Y | Y | Y | Y | Y | Y | Y |
| Release notes from change records | One change record per migration; release files list them in plain words; checkers for notes and guide chapters per change | `scripts/{gen-release-notes,check-release-notes,check-change-guides}.mjs`, `docs/runbooks/release.md`, `docs/releases/` | G | Y | Y | Y | Y | Y | Y | Y |
| Post-deploy live verification | Browser check of live site after deploy: 5xx on key pages or sign-in fails the deploy; flags stand-in photos, overflow lettering, empty sitemaps, noindex mistakes | `web/scripts/verify-live.mjs`, `wf/verify.yml` | G | Y | Y | Y | Y | Y | Y | Y |
| Self-QA checks | Scripted product checks run after deploy (data shapes, money totals) | `web/scripts/selfqa-checks.mjs`, `l/selfqa-checks.test.ts` | A | Y | A | A | A | A | A | A |
| Engineering rules with checks | Written rules (no edit of applied migration, no debug output, no eval, no focused tests, no N+1, server-only secrets) each with a lint/test | `docs/engineering-rules.md`, `web/eslint.config.mjs` | G | Y | Y | Y | Y | Y | Y | Y |
| Text/copy checks | No em dashes, plain words, positive copy; repo-wide text check and per-page copy lint | `scripts/check-text.sh`, `web/tests/lint/copylint.mjs` | G | Y | Y | Y | Y | Y | Y | Y |
| SEO copy check | Search titles/descriptions checked for length, duplicates, banned phrases | `scripts/check-seo-copy.mjs`, `web/tests/lint/seo-audit.mjs` | G | Y | Y | Y | Y | Y | Y | Y |
| Audits as records | Independent handover/launch/retest audits kept as docs, with fixes as migrations | `docs/audit/`, mig `0034_audit_fixes`, `0035_launch_audit`, `0079_audit_fixes`, `0104_audit3_fixes` | G | Y | Y | Y | Y | Y | Y | Y |
| Blueprint + traceability | Numbered spec per area with a traceability matrix to tests | `docs/blueprint/00..15, 99-traceability.md` | G | Y | Y | Y | Y | Y | Y | Y |
| Release checks migrations | Per-release check migrations that fix what the release run found | mig `0128_release_4_checks`, `2140_wave1_integration_fixes`, `2160_wave2_integration_fixes`, `2360_r38_release_fixes`, `2426_r40_policies_audit_grants` | G | Y | Y | Y | Y | Y | Y | Y |
| Engineering prototypes | Static HTML prototypes of public pages and SEO designs before build | `prototype/`, `seo/` (DESIGN.md, PHOTOS.md, batches) | G | Y | Y | Y | Y | Y | Y | Y |

## 3. Backups, self-heal, health and usage

| Process | What it does | Key files | Type | almash | zillions | cleanguys | adrunners | tokenrocket | ejar | boook |
|---|---|---|---|---|---|---|---|---|---|---|
| Encrypted nightly backup + restore test | Encrypted dump to object storage nightly, restored into a throwaway DB as proof; weekly check; report pruning | `wf/backup.yml`, `scripts/backup/{backup,restore-test,prune-reports,keep}.sh`, `docs/backups.md` | G | Y | Y | Y | Y | Y | Y | Y |
| WAL archiving + point-in-time restore test | wal-g base backups and WAL push on timers; weekly PITR restore test on the server; retention | `wf/vps-backup.yml`, `infra/vps/bin/{walg,walg-base,wal-push,wal-archive,walg-restore-test,backup-configure}`, `infra/vps/systemd/*`, `ch/10-30-backup-wal-size.md` | G | Y | Y | Y | Y | Y | Y | Y |
| Storage (files) backup | Timer-driven copy of uploaded files off the server | `infra/vps/bin/storage-backup`, `systemd/carmacars-storage-backup.*`, `infra/vps/scripts/backup-retention.sh` | G | Y | Y | Y | Y | Y | Y | Y |
| Self-heal that learns | Every 15 min: failure signatures mapped to safe actions with cooldowns, a ledger, a GitHub issue for unknown failures; never runs SQL | `wf/self-heal.yml`, `.github/self-heal/{heal.mjs,runbook.json}`, `l/self-heal/decide.ts`, `docs/runbook-outage.md` | G | Y | Y | Y | Y | Y | Y | Y |
| VPS health probe | 5-minute probe of site, DB, auth, storage, functions; local health script | `wf/vps-health.yml`, `infra/vps/health/`, `infra/vps/bin/health-local` | G | Y | Y | Y | Y | Y | Y | Y |
| In-database site health + uptime | pg_net page checks, job failure tracking (ignores startup timeouts), "site down/recovered" staff emails naming the failing job | mig `0062_calendar_sync_recovery_uptime`, `0075_site_health_quiet`, `0104_audit3_fixes`; emails `staff_site_alert`, `staff_site_recovered`, `staff_job_failed` | G | Y | Y | Y | Y | Y | Y | Y |
| Scheduled jobs framework | pg_cron SQL jobs with run log, Edge jobs for outside calls, job-runs table | mig `0001_foundation`, `0015_scheduled_jobs`, `0024_gap_fixes` | G | Y | Y | Y | Y | Y | Y | Y |
| Usage guard | Hourly ledger of included server/AI/email/maps usage; alerts before paid usage; tools degrade to "temporarily unavailable"; in-app banner in money terms | mig `0080_usage_guard_assistant`, `0221_usage_alert_texts`, `0320_owner_todo_usage_noise`, `0323_usage_alerts_in_app`, `f/usage`, `wf/usage.yml`, `web/scripts/cf-usage.mjs`, `api/jobs/usage`, `/admin/settings/usage` | G | Y | Y | Y | Y | Y | Y | Y |
| Google Maps daily caps | Hard daily cap per Maps SKU to stay inside the free allowance; address book cache | mig `0113_maps_daily_cap`, `i/maps/{budget,address-book}.ts` | G | Y | Y | Y | Y | Y | Y | Y |
| Data health nightly | DB checks its own records nightly (stuck, duplicates, orphans, test leakage), fixes what is safe, reports the rest | mig `0441_data_health`, `0442_data_health_guides`, `ch/11-07-data-health.md` | G | Y | Y | Y | Y | Y | Y | Y |
| Outbox stale guard | An email still queued after its useful time is expired, not sent late | mig `0601_outbox_stale`, `scripts/deploy/outbox-stale.sh` | G | Y | Y | Y | Y | Y | Y | Y |
| Client error capture | Every browser crash kept 30 days; first of each kind per day opens an Admin item; stale-chunk auto-reload | `l/client-error/`, `l/chunk-guard.ts`, `api/client-error`, mig `0433_client_errors` | G | Y | Y | Y | Y | Y | Y | Y |
| Load guards (busy DB) | Gentle imports, anon 5 s timeout, wrappers evaluated once, crawl pacing so site stays up during imports | mig `0106_gentle_imports`, `0111_anon_timeout_5s`, `0099_wrappers_evaluate_once`, `l/import-pace.ts`, `ch/10-22-stay-up-when-busy.md`, `ch/11-06-r27b-load-guard.md` | G | Y | Y | Y | Y | Y | Y | Y |
| CPU and storage trimming | Audit-log compaction, idle cron ticks removed, storage growth controls | mig `0076_cpu_and_storage`, `docs/sql/2026-10-21-audit-compaction.sql` | G | Y | Y | Y | Y | Y | Y | Y |
| Outage runbook | Step-by-step outage handling, contacts, rollback order | `docs/runbook-outage.md` | G | Y | Y | Y | Y | Y | Y | Y |
| Phone line check | Workflow that checks the Quo line, webhooks and numbers are wired | `wf/quo-check.yml` | G | Y | Y | Y | Y | Y | Y | Y |

## 4. Database foundation

| Process | What it does | Key files | Type | almash | zillions | cleanguys | adrunners | tokenrocket | ejar | boook |
|---|---|---|---|---|---|---|---|---|---|---|
| Database holds the rules | Business rules, status flows, money math and role checks as SQL functions/triggers; UI only mirrors them | `docs/architecture.md`, `docs/data-model.md` | G | Y | Y | Y | Y | Y | Y | Y |
| Foundation schema | Users and roles, program settings, documents, e-signature records, audit log, job runs | mig `0001_foundation` | G | Y | Y | Y | Y | Y | Y | Y |
| Program settings (no constants) | Every price, fee, limit, wording, switch an Admin may change is a setting with Admin > Settings sections | mig `0001_foundation`, `0014_reference_data`, `/admin/settings/[section]` | G | Y | Y | Y | Y | Y | Y | Y |
| Reference data seed | Settings, charge catalogue, fee grid, estimates the platform cannot run without | mig `0014_reference_data`, `supabase/seed/` | A | Y | A | A | A | A | A | A |
| Status flows table + history | Allowed status changes for every lifecycle (booking, vehicle, onboarding, claim, invoice) enforced by one trigger reading `status_transitions`, with history | mig `0011_status_flows` | G | Y | Y (orders) | Y (jobs) | Y (runs) | Y (projects) | Y (rentals) | Y (stays) |
| Audit every change | Every table audited except logs/high-volume; money, pricing, status changes diffed | mig `0013_audit`, `/admin/audit` | G | Y | Y | Y | Y | Y | Y | Y |
| Events core (`emit_event`) | One place to record "something happened people may need to hear about"; notifications, alerts and logs subscribe | mig `0017_events_core` | G | Y | Y | Y | Y | Y | Y | Y |
| The door (single DB access seam) | Web app reaches the DB only through allow-listed `public` functions as service role; `door()` per-request cached reads; ops reads by role | `l/db/repo.ts`, `s/door.ts`, mig `0825_r34p_door`, `1309_r35a_door` | G | Y | Y | Y | Y | Y | Y | Y |
| Friendly refusals | DB errors translated to plain messages naming what to change | `l/db/{friendly,refusal}.ts` | G | Y | Y | Y | Y | Y | Y | Y |
| Safe updates | `pg_safeupdate`: no UPDATE/DELETE without WHERE anywhere | mig `0194_self_hosted_usage_safeupdate`, `2254_safeupdate_where` | G | Y | Y | Y | Y | Y | Y | Y |
| FK indexes everywhere | Index on every join-path foreign key, enforced by test | mig `2252_r36b_fk_indexes`, `2160_wave2_integration_fixes`, `supabase/tests/99_r35sec_security.sql` | G | Y | Y | Y | Y | Y | Y | Y |
| DB test suite | Throwaway Postgres, every migration applied, 330+ SQL test files, auth schema shim, sliced in CI | `scripts/test.sh`, `supabase/tests/`, `supabase/tests/shim` | G | Y | Y | Y | Y | Y | Y | Y |
| Local stack | Local DB + PostgREST stand-in, local auth, local storage, local RPC route | `web/scripts/local-db.sh`, `l/db/local.ts`, `l/auth/local.ts`, `api/rpc/[fn]`, `i/storage/local.ts` | G | Y | Y | Y | Y | Y | Y | Y |
| Seed and fixtures | Seed script, sample data, e2e fixtures with `example.test` people only | `web/scripts/seed.mjs`, `web/tests/fixtures/` | G | Y | Y | Y | Y | Y | Y | Y |
| Test accounts fenced | Test/verification accounts never get real leads, credit, tasks; bookings markable as test and deletable | mig `0343_test_accounts_never_credited`, `0440_test_accounts_fenced`, `1831_r35g_test_bookings` | G | Y | Y | Y | Y | Y | Y | Y |
| Person roles | One answer to "what is this person to us" (owner, partner, investor, staff, customer) everywhere | mig `0470_person_roles` | A | Y | A (supplier, brand owner, customer) | A (crew, client) | A (distributor, advertiser) | A (client) | A (lister, renter) | A (property owner, guest) |
| Account merge | Two records of one person merged by themselves (email/phone match), with history | mig `0955_r35y_account_merge`, email `renter_accounts_merged` | G | Y | Y | Y | Y | Y | Y | Y |
| Newest-first ordering | Lists default chronological with sort options; urgency queues stay urgency-ordered | mig `2580_r41_newest_first`, `l/sort.ts`, `f/list-filters` | G | Y | Y | Y | Y | Y | Y | Y |
| Live version number | Tiny version counter per screen read while a tab is visible, for 2-second live updates | mig `2522_r41_live_updates`, `f/live`, `l/poll/poll.ts` | G | Y | Y | Y | Y | Y | Y | Y |
| Data retention purge | Hourly purge of private files whose time has come (ID images 90 days after rental, records after 7 years), never under legal hold/open claim | `api/jobs/purge`, mig `0071_coverage_proof`, `0121_retention_auto_services` | A | Y | A (artwork files) | A (job photos) | A (artwork) | A (KYC if any) | A (ID images) | A (guest ID) |

## 5. Security and privacy

| Process | What it does | Key files | Type | almash | zillions | cleanguys | adrunners | tokenrocket | ejar | boook |
|---|---|---|---|---|---|---|---|---|---|---|
| RLS on every table | Every table (internal too) has RLS; new table gets admin-only policy; nothing for anon/PUBLIC; tested | mig `0012_security`, `1600_r35sec_hardening`, `supabase/tests/04_rls.sql`, `99_r35sec_security.sql`, `docs/permissions.md` | G | Y | Y | Y | Y | Y | Y | Y |
| Function grants fixed in a test | SECURITY DEFINER with fixed search_path; revoked from public/anon/authenticated; the callable list is pinned by test | `99_r35sec_security.sql`, mig `2426_r40_policies_audit_grants` | G | Y | Y | Y | Y | Y | Y | Y |
| Limited views | Roles that may see a row but not every column read a security_barrier view | mig `0012_security`, `docs/permissions.md` | G | Y | Y | Y | Y | Y | Y | Y |
| Approval and money-limit guards | Refund/release limits by role, admin-only approvals, no self-approval, admin-only columns | mig `0012_security`, `0011_status_flows`, `0970_r35z_roles_alerts` | G | Y | Y | Y | Y | Y | Y | Y |
| In-window access | Staff see a customer's data only while a booking/job is active | `docs/permissions.md` s2 | A | Y | A (open order) | A (open job) | A (live campaign) | A (live project) | A (active rental) | A (active stay) |
| Suspension kills access at once | Every check reads user status and staff active flag | `docs/permissions.md` | G | Y (cross-business) | Y | Y | Y | Y | Y | Y |
| Admin access by allow-listed address | Admin rights only for addresses in site settings; an Admin is only an Admin (no implicit staff role) | mig `0054_admin_access_samples_applications`, `0882_r35t_admin_only` | G | Y | Y | Y | Y | Y | Y | Y |
| Cross-site write guard | Any POST/PUT/PATCH/DELETE from another origin refused before the app runs; signed senders allow-listed | `l/security/request-guard.ts` | G | Y | Y | Y | Y | Y | Y | Y |
| Nonce CSP + security headers | Per-response nonce CSP, HSTS preload, frame-ancestors none, nosniff, referrer and permissions policy | `l/security/csp.ts`, `web/custom-worker.ts` | G | Y | Y | Y | Y | Y | Y | Y |
| Webhook signature checks | Raw-body HMAC, time tolerance, constant-time compare, fail closed (Stripe, Quo, Twilio, Meta, SES/SNS, SMS hook, tracker) | `s/stripe-events.ts`, `i/payments/signature.ts`, `l/ses-sns.ts`, `api/webhooks/*` | G | Y | Y | Y | Y | Y | Y | Y |
| SSRF guard on partner feeds/photos | A partner feed or photo address cannot redirect the server to an internal address | `ch/11-11-r35-security-audit.md`, `s/drive-import.ts` | G | Y | Y | Y | Y | Y | Y | Y |
| Upload hardening | Size caps, type read from bytes in one place, server-built storage keys | `l/file-sniff.ts`, `f/uploads` | G | Y | Y | Y | Y | Y | Y | Y |
| Signed file links | Private files only through short-lived signed links; email doc links signed 7 days by purpose | `i/storage/sign.ts`, `app/d/[token]`, `app/files/[kind]/[key]`, `api/storage/[...key]` | G | Y | Y | Y | Y | Y | Y | Y |
| Rate limits | DB `public_rate_check` on every visitor-callable writing function; per-IP hourly limit (requests 30/h from one connection) | mig `0012_security`, `2670_r42_request_failures` | G | Y | Y | Y | Y | Y | Y | Y |
| Bot shield + scraper guard + crawl scope | Worker answers crawlers before the app; unverified scrapers paced or refused; scanner paths 404; crawl scope shared by robots, sitemaps, IndexNow | `l/edge/{bot-shield,scraper-guard,crawl-scope}.ts`, mig `0324_crawler_guard_greeting`, `ch/10-30-bot-traffic.md`, `ch/11-03-crawl-scope.md` | G | Y | Y | Y | Y | Y | Y | Y |
| Turnstile on forms | Invisible bot check on every public form | `f/forms/Turnstile.tsx`, `i/turnstile` | G | Y | Y | Y | Y | Y | Y | Y |
| Secrets server-side + vault | `server-only` imports, only `NEXT_PUBLIC_*` to browser, partner tokens encrypted in DB | `l/env.ts`, `l/public-env.ts`, `s/crypto.ts` | G | Y | Y | Y | Y | Y | Y | Y |
| No personal data in logs/URLs | `maskPersonal`, console lint, photo-import key never logged in full | `docs/engineering-rules.md` | G | Y | Y | Y | Y | Y | Y | Y |
| View-as (read-only) | Admin opens anyone's portal read-only with a banner and Exit; writes blocked by guard | `l/security/view-as-guard.ts`, `s/view-as.ts`, `api/view-as/{start,exit}`, mig `0036_sign_in`, `2425_r40_view_as_unonboarded_field`, `/read-only` | G | Y | Y | Y | Y | Y | Y | Y |
| Cookie notice and consent record | Cookie banner with recorded choice | `web/src/components/CookieBanner.tsx`, test `52_cookie_notice_site_health.sql` | G | Y | Y | Y | Y | Y | Y | Y |
| Consents ("saved as you type") | Explicit consent records per purpose (marketing, texts, terms) with version and time | mig `0004_renters`, `0094_release_3` | G | Y | Y | Y | Y | Y | Y | Y |
| Forced acceptance of updated terms | When terms/privacy/rental terms change, every signed-in person must accept the new version before continuing | mig `0721_updated_terms_acceptance`, `f/terms`, `s/terms.ts`, `/admin/settings/terms` | G | Y | Y | Y | Y | Y | Y | Y |
| Legal texts managed in DB | Terms, privacy, policies with versions; lawyer-review fixes as migrations; marketing/CASL language | mig `0051_legal_texts_fixes`, `0053_legal_review`, `2560_r41_privacy_marketing`, `f/legal`, `docs/source/website_terms_policies.md`, `/terms`, `/privacy` | A | Y | A | A | A | A | A | A |
| CASL implied consent + one-click unsubscribe | Marketing to anyone who gave an email unless they opt out; List-Unsubscribe header; transactional always goes | mig `2520_r41_marketing_everyone`, `2560_r41_privacy_marketing`, `api/unsubscribe`, `/unsubscribe`, `sa/unsubscribe.ts` | G | Y | Y | Y | Y | Y | Y | Y |
| Visit summaries retention | Visitor history kept 13 months (lawyer-approved), then purged | mig `0118_visitor_history`, `0121_retention_auto_services` | G | Y | Y | Y | Y | Y | Y | Y |
| Account deletion | Self-serve "Delete my account" in every customer portal (store-app requirement), with retention exceptions | `sa/account-deletion.ts`, mig `0390_native_apps`, `0391_native_apps_guides` | G | Y | Y | Y | Y | Y | Y | Y |
| Owner fee privacy | Supplier never sees what the company charges customers for certain products (enforced in DB) | mig `1830_r35g_owner_fee_privacy`, `0156_owner_hide_revenue` | A | N | A (supplier never sees retail margin) | N | A (distributor) | N | A (platform fees) | A (owner vs guest fees) |
| Security audit release | Full audit: request guard everywhere, RLS everywhere, grants pinned, resizer closed, SSRF, uploads, 538 FK indexes | mig `1600_r35sec_hardening`, `ch/11-11-r35-security-audit.md` | G | Y | Y | Y | Y | Y | Y | Y |

## 6. Identity, sign-in and API access

| Process | What it does | Key files | Type | almash | zillions | cleanguys | adrunners | tokenrocket | ejar | boook |
|---|---|---|---|---|---|---|---|---|---|---|
| Email + password sign-in and sign-up | Sign-in for every portal, create-account, choose-portal for multi-role people | `/sign-in`, `/create-account`, `/choose-portal`, `l/auth/`, `sa/auth.ts`, mig `0036_sign_in` | G | Y (hub SSO) | Y | Y | Y | Y | Y | Y |
| Password links | Reset and update password pages, link-expired page with a fresh-link button | `/reset-password`, `/update-password`, `/link-expired`, `s/auth-links.ts`, email `account_password_reset` | G | Y | Y | Y | Y | Y | Y | Y |
| Magic links | One-time sign-in link email; "Continue your request" link that signs in with a hashed token | email `account_sign_in_link`, `app/continue`, mig `0090_contact_capture` | G | Y | Y | Y | Y | Y | Y | Y |
| One confirmation email per sign-up | Single confirm link, no duplicate sends, own templates for auth emails | mig `0045_one_confirmation_email`, `scripts/deploy/auth-templates.mjs`, `/verify` | G | Y | Y | Y | Y | Y | Y | Y |
| Google OAuth sign-in | Google button; callback; fake provider for tests | `s/oauth-sign-in.ts`, `l/auth/oauth.ts`, `app/auth/{oauth,callback}` | G | Y | Y | Y | Y | Y | Y | Y |
| Phone sign-in by SMS code | One-time code via Quo through an auth SMS hook | mig `0091_phone_sign_in`, `s/auth-sms.ts`, `api/webhooks/auth-sms`, `sa/phone-auth.ts` | G | Y | Y | Y | Y | Y | Y | Y |
| Two-step sign-in (TOTP) | Authenticator codes; mandatory for staff | `/two-step`, `/two-step/setup`, `l/auth/totp.ts`, `ch/10-21-passwords-cookies-health.md` | G | Y | Y | Y | Y | Y | Y | Y |
| Sessions and edge refresh | Supabase session cookie compatible with @supabase/ssr, refreshed at the edge, JWT verified locally | `l/auth/{session-cookie,edge-refresh,jwt-verify}.ts` | G | Y | Y | Y | Y | Y | Y | Y |
| Security notice emails | Email on sign-in from a new device, email/bank changes | emails `account_security_notice`, `owner_bank_details_changed` | G | Y | Y | Y | Y | Y | Y | Y |
| Change own sign-in email | Everyone changes their own email from profile; auth confirms | mig `0742_r33h_change_own_email` | G | Y | Y | Y | Y | Y | Y | Y |
| Self profile everywhere | Profile page per portal (display name, phone, contact preferences, push) | mig `0812_r34o_self_profile`, `s/self-profile.ts`, `/account/profile`, `/owner/profile`, `/staff/profile`, `/investor/profile`, `/admin/settings/profile` | G | Y | Y | Y | Y | Y | Y | Y |
| Phone without SMS (abroad) | Staff abroad save a phone without a texted code | mig `0843_hotfix_contact_phone` | G | Y | Y | Y | Y | Y | Y | Y |
| After-sign-in routing | Sends each person to the right portal and pending step (sign terms, finish profile) | `s/after-sign-in.ts`, `s/portals.ts`, `app/app` | G | Y | Y | Y | Y | Y | Y | Y |
| Sign-in settings | Admin toggles for sign-in methods | `s/sign-in-settings.ts` | G | Y | Y | Y | Y | Y | Y | Y |
| OAuth server + MCP connector | Own OAuth (metadata, dynamic registration, authorize, token, protected resource) and `/api/mcp` so Claude runs the platform with the person's rights | `api/oauth/*`, `/oauth/authorize`, `api/mcp`, `f/api-access`, mig `0562_api_access`, `0732_connector_admin_actions`, `0810_r34o_book_now_connector`, `1156_r35g_connector_admin_ops`, `1873_r35gaps4_connector_claim_files` | G | Y (hub connector across businesses) | Y | Y | Y | Y | Y | Y |
| API keys (bearer) | Personal API tokens with scopes (admin:read/write), preview-then-confirm writes, audit | mig `0562_api_access`, `sa/api-access.ts` | G | Y | Y | Y | Y | Y | Y | Y |
| Channel API for distribution partners | Separate partner API (JSON/XML) with keys, rate limits, what a partner never sees | `api/channel/v1/[...path]`, `f/channel`, `docs/channel-api.md`, mig `2304_r37_channel_api` | A | N | A (reseller/marketplace feeds) | N | N | N | A (aggregators) | A (OTAs: Airbnb/Booking feeds) |
| Native app links | Apple/Android app-link association files | `api/app-links/{apple,android}` | G | Y | Y | Y | Y | Y | Y | Y |
## 7. Portals and roles

| Process | What it does | Key files | Type | almash | zillions | cleanguys | adrunners | tokenrocket | ejar | boook |
|---|---|---|---|---|---|---|---|---|---|---|
| Role matrix | Admin; staff functions Sales (in person / remote modes), Customer service, Fleet, Finance, Marketing, Field; Owner; Renter; Investor; Partner | `docs/permissions.md`, mig `0012_security`, `0197_staff_portal`, `0970_r35z_roles_alerts` | A | A (Almash Admin + per-business roles) | A (Sales, Support, Production, Finance, Supplier, Brand owner, Customer) | A (Sales, Dispatch, Finance, Crew, Client) | A (Sales, Ops, Finance, Distributor, Advertiser) | A (Sales, Delivery, Finance, Client) | A (Support, T&S, Finance, Lister, Renter) | A (Sales, Guest support, Ops, Finance, Property owner, Guest) |
| Admin portal | Today (To do, alerts, usage banner, owner steps), Overview, Bookings, Requests, Leads, Vehicles, Owners, Money, Marketing, Hiring, Team, Settings (sections), Style guide; five pages an area | `web/src/app/admin/*` (~140 pages), `f/admin`, mig `0030_admin_portal`, `0157_admin_portal_design`, `0500_consolidation`, `ch/11-05-fewer-pages.md` | A | Y (combined portal) | A | A | A | A | A | A |
| One staff portal, role-based pages | `/staff` for every function; menu and pages by function; Admin upgrades mirrored to each relevant staff role; shared Admin/staff page loaders | `web/src/app/staff/*` (~110 pages), `f/staff`, `f/shared-pages`, mig `0197_staff_portal`, `0500_consolidation`, `0620_staff_listing_link` | G | Y | Y | Y | Y | Y | Y | Y |
| Portal switcher | A person with several roles switches portals; staff switch between functions | `app/staff/switch`, `/choose-portal`, `f/access` | G | Y | Y | Y | Y | Y | Y | Y |
| Customer (renter) portal | Bookings with six sections, documents, rewards, notifications, profile, guide, incident, live checklist, "Do this next" card | `web/src/app/account/*`, `f/portal`, mig `0028_renter_portal`, `0152_renter_portal_design`, `0452_portals_guides`, `1203_r35h_still_needed`, `2422_r40_guides` | A | N | A (orders, proofs, reorder) | A (jobs, quotes, invoices) | A (campaigns, proofs, run reports) | A (projects, deliverables) | A (rentals both sides) | A (stays) |
| Supplier (owner) portal | Vehicles, bookings, money (MTD), statements, invoices, payouts, banking, documents, forms to sign, notifications, review, referral agreement, partner agreement | `web/src/app/owner/*`, `f/owner`, mig `0029_owner_portal`, `0150_owner_investor_portal_design` | A | N | A (supplier portal: orders, payouts) | A (subcontractor crews) | A (distributor portal) | N | A (lister portal) | A (property owner portal) |
| Field (crew) portal | Today (shift, one job list), jobs with photos and checklists, map, now, hours, pay, shifts, sales, referrals, training, help, sign | `web/src/app/staff/field/*`, `f/field`, `f/field-portal`, mig `0159_field_portal_design`, `0930_r35x_field_work` | A | N | A (production/fulfilment staff) | Y (crews) | A (distributors) | N | A (inspectors/couriers) | A (cleaners, turnover crews) |
| Investor portal | Home, deck, model (live sheets, Excel/PDF export), statements (yearly), documents, sign, updates, guide | `web/src/app/investor/*`, `f/investor`, mig `0031_staff_investor_portals`, `0150_owner_investor_portal_design` | A | Y (group investors) | A | N | N | A (token-raise backers) | A | A |
| Partner portal (no sign-in key link) | Referral partner sees their referrals, invoices, kickbacks via a keyed link; widget and feed | `/partners/portal/[id]/[key]`, `app/partner-widget/[partner]`, `app/partner-feed/[partner]`, `s/referral/portal.ts` | A | A | A (resellers) | A (realtors/property managers) | A (print partners) | A (KOL/affiliates) | A | A (cleaners, local agents) |
| No-access and read-only pages | Plain refusal pages per portal; read-only page during view-as | `/admin/no-access`, `/staff/no-access`, `/investor/no-access`, `/owner/not-an-owner`, `/read-only` | G | Y | Y | Y | Y | Y | Y | Y |
| Portal design revamps | Card language, page groups, simple filter bar, booking page in six sections | `ch/11-06-portals-revamp.md`, `ch/11-07-simple-portals.md`, mig `0600_r31_simple_guides` | G | Y | Y | Y | Y | Y | Y | Y |

## 8. Design system and UX infrastructure

| Process | What it does | Key files | Type | almash | zillions | cleanguys | adrunners | tokenrocket | ejar | boook |
|---|---|---|---|---|---|---|---|---|---|---|
| Shared UI kit + tokens | Pill buttons, tabs, page head, cards, tables-as-cards on phone, badges, chips, empty states; CSS guard test; live style guide page | `web/src/styles/{ui-kit,tokens}.css`, `web/src/components/ui/`, `docs/style-guide.md`, `/admin/style-guide` | G | Y (source of shared kit) | Y | Y | Y | Y | Y | Y |
| Portal UI parts | Stat cards, money cards, progress ring, timeline, document rows, hero, action tiles, animated numbers, charts | `web/src/components/portal-ui/` | G | Y | Y | Y | Y | Y | Y | Y |
| App shell and nav | Per-role frame, menus, page groups | `f/app-shell`, `f/portal-nav`, `s/app-shell.ts` | G | Y | Y | Y | Y | Y | Y | Y |
| Form guard | A form that cannot send lists what is missing, outlines fields, focuses the first, keeps input | `web/src/components/FormGuard.tsx`, `l/forms/`, `ch/11-12-r40-forms.md` | G | Y | Y | Y | Y | Y | Y | Y |
| Address autofill | Google Places or own Canadian address DB (StatCan ODA, province by province) on every address field | `f/addresses`, `api/address`, `api/address/place`, `wf/addresses.yml`, `web/scripts/addresses/load.mjs`, mig `2120_r36x_ca_addresses` | A | Y | Y | Y | Y | A (global clients) | Y | Y |
| Date/range pickers, quick ranges, clock | Date input, range picker, quick ranges, Toronto clock and DST-safe times | `web/src/components/{DateInput,DateRangePicker,QuickRange}.tsx`, `l/{date-input,dates,clock}.ts`, mig `0189_interview_slots_dst`, `0282_text_quiet_end_clock` | G | Y | Y | Y | Y | Y | Y | Y |
| Info tips | "i" next to fields with words from guides and settings | `web/src/components/InfoTip.tsx`, `f/info`, `ch/11-01-info-tips.md` | G | Y | Y | Y | Y | Y | Y | Y |
| Motion and toasts | Reduced-motion aware animation, new-request pulse toast, busy buttons, skeletons, wait words | `l/motion.ts`, `f/motion`, `l/toast.ts`, `web/src/components/Skeleton.tsx`, `l/wait-words.ts`, mig `1055_r35s2_alert_pulse` | G | Y | Y | Y | Y | Y | Y | Y |
| Accessibility | WCAG AA pairs, axe in e2e at 375/1440, never colour only | `docs/style-guide.md`, `web/tests/e2e` | G | Y | Y | Y | Y | Y | Y | Y |
| Phone-first rule + overflow tool | 375 px first; overflow scanner | `web/tests/tools/overflow.mjs` | G | Y | Y | Y | Y | Y | Y | Y |
| Admin keeps scroll | Lists keep position on return | `ch/10-31-admin-keeps-scroll.md`, `l/nav/same-page.ts` | G | Y | Y | Y | Y | Y | Y | Y |
| Site search (header) | One search box across site and every portal: public pages and portal records by role | `f/search`, `api/search/{index,mine}`, mig `0561_site_search`, `/admin/search` | G | Y (cross-business) | Y | Y | Y | Y | Y | Y |
| Bookings search | Search by number (any format), name, phone, email, plate | mig `0200_bookings_search` | A | N | A (order no.) | A (job no.) | A (campaign no.) | A (project no.) | A | A (stay no.) |
| Brand kit | Logo as vectors for PDFs, email brand surfaces, app icons, OG images | `f/brand`, `app/brand/email/[surface]`, `web/scripts/{gen-app-icons,og-image,og-pages}.mjs` | A | Y | Y | Y | Y | Y | Y | Y |
| XLSX/CSV/ZIP export | Export any table to Excel/CSV/ZIP without libraries | `l/xlsx.ts`, `l/zip.ts`, `app/admin/reports/export`, `api/payments/export` | G | Y | Y | Y | Y | Y | Y | Y |
| PDF generation | pdf-lib documents (agreements, statements, invoices, forms, guides), PDF jobs queue | `s/pdf-jobs.ts`, `api/jobs/pdf`, mig `0032_pipeline_documents` | G | Y | Y | Y | Y | Y | Y | Y |

## 9. Notifications: email, SMS, push, in-app

| Process | What it does | Key files | Type | almash | zillions | cleanguys | adrunners | tokenrocket | ejar | boook |
|---|---|---|---|---|---|---|---|---|---|---|
| Outbox pattern | App only writes `notification_outbox`; `send-outbox` sends; instant kick for urgent items; render once per send | `supabase/functions/send-outbox`, mig `0018_notifications`, `0023_notification_wiring`, `0670_instant_notifications`, `0827_r34p_notify_speed`, `l/edge/notify-kick.ts` | G | Y | Y | Y | Y | Y | Y | Y |
| Notification catalogue | 221 messages, each a row (event key, audience, channel, reply-to desk, template), generated from `emails/catalogue.json` | `emails/catalogue.json`, mig `0018_notifications`, `0026_reply_to_alignment` | A | A | A | A | A | A | A | A |
| Hand-built email templates | Table-based inline-CSS components, layout, brand, link whitelist, variables with samples, plain-text twin, 14 build checks, screenshots 640/375 + dark | `emails/{build,check,shots}.mjs`, `emails/src/*`, `web/tests/lint/emails-db.mjs` | A | Y | A | A | A | A | A | A |
| Email providers + sender chain | Amazon SES (main), Cloudflare Email, Resend as fallbacks; per-provider daily budgets; transactional before marketing; never a paid send | `l/{email-ses,email-mail,email-combine}.ts`, `s/email-send.ts`, `i/email`, `docs/email-providers.md`, mig `0222_cloudflare_email`, `0531_email_provider_budgets`, `1750_r35_email_cloudflare_first`, `2570_r41_ses`, `2600_r41_email_route` | G | Y (one SES account, per-brand sending domains) | Y | Y | Y | Y | Y | Y |
| Daily email cap + capacity | One day cap across providers, shown on Settings > Usage; hold/expire low classes | mig `0043_email_cap`, `0530_hotfix_load_email_alerts`, `0900_r35v_fewer_repeats`, `1501_r35c_email_capacity` | G | Y (shared budget split per brand) | Y | Y | Y | Y | Y | Y |
| Email volume pacing | Steady pace within the day; backlog released gradually; marketing fills free capacity | mig `0583_email_volume`, `ch/11-06-email-volume.md` | G | Y | Y | Y | Y | Y | Y | Y |
| Limit-reached falls back to text | When email limit hits, booking and pickup messages go by SMS | mig `0212_email_limit_texts` | G | Y | Y | Y | Y | Y | Y | Y |
| Bounces and complaints | SES via SNS to `/api/ses/events`; hard bounce/complaint suppresses the address | `api/ses/events`, `l/ses-sns.ts`, mig `2630_r42_ses_events` | G | Y | Y | Y | Y | Y | Y | Y |
| Email status tracking | Delivery status per email visible on records | `api/email-status`, `api/email/send` | G | Y | Y | Y | Y | Y | Y | Y |
| Inbound email | Email Routing to forwarder Worker to app: AI auto-answer, partner/marketplace emails to importers | `infra/cloudflare/email-forwarder/worker.js`, `l/platform/inbound-email.ts`, `api/inbound/{ask,turo}` | G | Y | Y | Y | Y | Y | Y | Y |
| Email aliases and reply-to desks | contact@, bookings@, owners@, billing@, privacy@ desks per email | `docs/email-aliases.md`, mig `0026_reply_to_alignment` | A | A (per-brand desks) | A | A | A | A | A | A |
| Dedupe: one message per moment | Same message not sent twice to one person for one record within 30 min; one text per Send press; combined emails+texts | mig `0270_no_double_texts`, `0535_r27b_texts_emails`, `0900_r35v_fewer_repeats` | G | Y | Y | Y | Y | Y | Y | Y |
| Text alerts (customer choice) | Each person chooses Email, Text or Both | mig `0096_text_alerts`, `sa/notify-channel.ts`, `/account/notifications`, `/owner/notifications` | G | Y | Y | Y | Y | Y | Y | Y |
| Quiet hours (customer texts) | Texts to customers held 1-5 am local, urgent ones (today's pickup, codes) go at once | mig `0282_text_quiet_end_clock`, `1871_r35gaps4_renter_text_quiet` | G | Y | Y | Y | Y | Y | Y | Y |
| Staff quiet hours + focus mode | Per-person quiet hours hold non-urgent push, email and texts; one summary when they end | mig `0466_staff_alerts_features`, `1872_r35gaps4_staff_quiet_texts_emails` | G | Y | Y | Y | Y | Y | Y | Y |
| Staff digests | Hourly digest, morning and end-of-day digests per role (admin, CS, finance, fleet, sales), weekly summary; per-person frequency (hourly/daily/none) | emails `staff_digest_*`, `staff_weekly_summary`, `emails/src/emails/_digest.mjs`, `f/notifications`, mig `0583_email_volume` | A | Y (cross-business digest) | A | A | A | A | A | A |
| Plain staff emails | Staff copies of customer emails in plain text, amounts explained | `ch/11-06-plain-staff-emails.md`, mig `0584_owner_debit_amounts` | G | Y | Y | Y | Y | Y | Y | Y |
| Web push + native push | VAPID Web Push and FCM; installable site; topics per notice; ask for alerts at the right moment | `f/push`, `l/push/{webpush,fcm}.ts`, `s/push.ts`, `api/jobs/push`, mig `0300_push_notifications`, `0463_customer_push_topics`, `0523_alert_prompts_app_links`, `scripts/deploy/vapid.sh` | G | Y | Y | Y | Y | Y | Y | Y |
| In-app alerts bell | One staff alert system: rule table, one emitter, one feed, snooze, latest; every alert with a data source wired; alert matrix doc | `f/alerts`, `s/alerts.ts`, `api/alerts/{latest,snooze}`, mig `0460_lead_alerts`, `0462_staff_alert_rules`, `0464_r27_alert_wiring`, `0465_staff_alerts_wired`, `docs/alerts/matrix.md`, `/admin/alerts`, `/staff/alerts` | G | Y (cross-business bell) | Y | Y | Y | Y | Y | Y |
| One alert per booking moment | Collapsed alerts per record and moment ("not back: due 5 pm, reminded, check-in not started") | mig `0970_r35z_roles_alerts` | A | N | A (order late) | A (crew late) | A (run late) | A (milestone late) | A | A (guest not checked out) |
| Customer push topics | Every time-sensitive customer notice has a push topic | mig `0463_customer_push_topics` | G | Y | Y | Y | Y | Y | Y | Y |
| Reminders engine | Day-before/morning/1h/15m reminders (townhall, interviews), text-only reminders when possible, no evening email | mig `0181_no_evening_reminder`, `0199_interview_reminder_text_only`, `2590_r41_reminders` | G | Y | Y | Y | Y | Y | Y | Y |
| Calendar invites (ICS) | Booking ICS feed, townhall ICS, interview calendar events | `api/booking-ics/[token]`, `api/townhall-ics`, `api/ical/[token]` | G | Y | Y | Y | Y | Y | Y | Y |
| Booking moments messages | Messages when a booking starts/ends, even if pickup never recorded; mid-trip check-in | mig `0430_booking_moments`, emails `renter_trip_started`, `renter_trip_checkin` | A | N | A (order shipped/delivered) | A (crew on way/done) | A (run started/done) | A (milestone) | A | A (check-in/out) |
| Owner trip-complete email | Supplier emailed when the trip completes, not when booked; weekly summary | mig `2620_r41_owner_trip_email`, emails `owner_trip_completed`, `owner_weekly_summary` | A | N | A (supplier order complete) | N | A (distributor) | N | A | A |
| Comeback emails | Lapsed customers get 1-week and 1-month comeback emails | emails `renter_comeback_1w`, `renter_comeback_1m` | G | Y | Y | Y | Y | Y | Y | Y |
| Guide/guides links in emails | Emails link straight to the missing step (e.g. licence upload) | mig `0681_licence_link_emails` | A | Y | A | A | A | A | A | A |
## 10. Phone, calls, texts and messaging (Quo + Twilio + chat)

**Build for Almash: every row here.** In this table "A (shared line)" means: build it once at the Almash hub on the one shared Quo number, with the brand resolved per call/text as described in section 10b. CarmaCars runs one dedicated Quo number per business (`site_settings.phone`), so every row below assumes a dedicated number unless 10b says otherwise.

| Process | What it does (end to end) | Key files | Type | almash | zillions | cleanguys | adrunners | tokenrocket | ejar | boook |
|---|---|---|---|---|---|---|---|---|---|---|
| Quo webhook intake | Every call and text on the company number arrives by signed webhook; kept as `phone_threads` (one per outside number) and `phone_activity` (one row per call/text, direction, duration, Quo user who handled it) | `api/webhooks/quo`, `f/phone/webhook.ts`, mig `0085_quo_phone`, `0270`, `0535` | G | Y (owns the line) | A (shared line) | A (shared line) | A (shared line) | A (shared line) | A (shared line) | A (shared line) |
| Caller matching | Each number normalised to E.164 and matched: staff first, then customer (or one of their drivers, with active/next booking), supplier/partner, then lead (lead, game claim, chat that gave the phone); newest wins; manual link overrides; unknown = "Unknown caller" with Create lead / Link to a renter | mig `0085_quo_phone` (`app.phone_match`), `0190_quo_contacts_visitor_names` | G | Y (cross-brand match) | A (shared line) | A (shared line) | A (shared line) | A (shared line) | A (shared line) | A (shared line) |
| Caller pop-up (incoming call) | Trigger: Quo webhook marks a call ringing/in progress; `caller_live` read polled every 10 s while the portal is in use (1 min idle, never in a hidden tab). Shows for Admin, customer service and Fleet: calls ringing or live plus ended/missed in the last 3 min (newest first, max 3; a call Quo never closed drops after 30 min). Card: caller kind pill, name, timer, the booking the call is most likely about (on rent, else next, else latest), balance owed (rental + post-rental charges), deposit state (held/how, waived, not taken, released, none), what they wait on (requests, offers, change requests, questions, open tasks), last notes. Unknown number: Create lead. Open the renter from the pop-up = logged opening in `data_access_log` for 24 h ("Incoming call") even outside the staff member's window | `f/caller/{CallerPopup.tsx,model.ts,caller.css}`, `api/staff/phone`, mig `0800_r34n_caller_popup`, `0970_r35z_roles_alerts`, `ch/11-08-r34-caller-popup.md`, e2e `caller-popup.spec.ts` | G | Y (build: pop-up names the brand) | A (shared line: brand pill + brand's booking/order) | A (shared line) | A (shared line) | A (shared line) | A (shared line) | A (shared line) |
| Pop-up behaviour | Minimize button, outside click and Esc minimize to a chip (caller name + timer) at page bottom, never close; cross closes in this browser; new call always opens itself; minimized/closed state remembered across pages 2 h; phone = bottom sheet max half screen; dark mode; keyboard focus moves to/from chip; one quiet status line for screen readers | `f/caller/CallerPopup.tsx`, `ch/11-12-r43-call-helper.md` | G | Y | Y | Y | Y | Y | Y | Y |
| Notes box (renter notes) | Notes typed in the pop-up (or the customer page): timestamped, author name and role, optional booking and the call it is about; never edited; only an Admin removes one with a reason (kept, hidden); audited. Saved in `renter_notes`; shown on the pop-up, customer page, lead context and activity log; a CS/Fleet note takes the lead hold | `f/caller/RenterNotes.tsx`, mig `0800_r34n_caller_popup`, `2320_r37_cs_lead_hold`, `0850_r35r_activity_log` | G | Y (notes tagged with brand) | A (shared line) | A (shared line) | A (shared line) | A (shared line) | A (shared line) | A (shared line) |
| Call helper (scripts) | Inside the pop-up for new hires: "Say" greeting picked by caller kind (unknown, customer with booking, customer, lead, owner, staff) with `{staff}` `{caller}` `{booking}` `{car}` filled; "What is the call about?" one button per situation (10 seeded: new booking/price, change/extend, running late, pickup/delivery, deposit/payments, insurance, accident/damage, complaint, etc.), each line a step with portal links; searchable quick answers FAQ (16 seeded: age, deposit, km, late return, extending, cancelling, delivery, debit cards, extra driver, insurance, fuel, smoking/pets, tolls, rideshare) acting as the objection answers; Hide remembered per browser. Policy numbers are never typed: `{late_grace}`, `{deposit_tiers}` etc. read live from settings; Admin edits in Settings > Call helper (no release, audited, link/token validator) | `f/caller/CallHelper.tsx`, `/admin/settings/call-helper`, mig `2720_r43_call_helper`, `2721_r43_call_helper_guides` | A | Y (build: scripts per brand) | A (shared line: brand's greeting, situations, FAQ) | A (shared line) | A (shared line) | A (shared line) | A (shared line) | A (shared line) |
| After-call summary | Quo's own summary, transcript, recording and voicemail attached to the call; one-line AI summary when Quo has none; for Twilio calls: recording copied to private storage, deleted at Twilio, transcribed (Workers AI, background share) and summarised; all land on customer, lead and booking logs; feed lead intent | mig `0085_quo_phone`, `1880_r35_call_recordings`, `s/twilio-call.ts`, `i/transcribe`, `api/staff/phone/recording` | G | Y | A (shared line) | A (shared line) | A (shared line) | A (shared line) | A (shared line) | A (shared line) |
| Missed-call handling | A missed call creates one open "Missed call: call back" task (high, 15 min) for the person on duty in the chosen function (Admins if none); in quiet hours it is due when they end; optional auto text-back once per number per 12 h (off: Quo's own auto-reply used); missed call from a number with no live booking becomes a lead (source missed_call); Unanswered lists call-backs above texts, longest wait first | mig `0085_quo_phone`, `0950_r35y_sales_leads`, `2321_r37_calls_first`, `1061_r35k_clock_partners_unanswered`, `f/unanswered` | G | Y | A (shared line: task tagged by brand guess) | A (shared line) | A (shared line) | A (shared line) | A (shared line) | A (shared line) |
| Texts inbox (Texts and calls) | Threads by number inside Visitors/Live chat; staff reply through Quo from the company number; AI drafts within a daily allowance; nothing AI-written sent by itself (except the configured auto-replies) | `f/phone/{PhoneInbox,InboxTabs,PhoneTimeline}.tsx`, `/admin/messages`, `/staff/messages`, mig `0085`, `0500_consolidation` | G | Y (shared inbox) | A (shared line: brand tag on thread) | A (shared line) | A (shared line) | A (shared line) | A (shared line) | A (shared line) |
| Transactional texts | One text per booking email (offer, payment, pickup tomorrow, return reminder, pay link, deposit link before pickup); templates with tokens; STOP/START honoured (and carrier opt-out) | mig `0085_quo_phone`, `0213_deposit_link_text`, `f/phone/templates.ts`, `scripts/deploy/quo.mjs` | A | Y | A (shared line: brand signature + per-brand opt-out) | A (shared line) | A (shared line) | A (shared line) | A (shared line) | A (shared line) |
| Quo contacts sync | Site people pushed to Quo contacts with their names (5-minute phone job, paced, 429-safe); visitor who gave a phone named on Live visitors | `f/phone/quo-contacts.ts`, `api/jobs/phone`, mig `0190_quo_contacts_visitor_names` | G | Y | A (shared line: contact name carries brand) | A | A | A | A | A |
| Call and Text buttons via Quo | Deep links (`openphone://dial`, `message`) with `from=` company number on phones; desktop via tel: or Quo web | `f/phone/{QuoButtons.tsx,quo-links.ts}`, mig `0500_consolidation` | G | Y | A (shared line) | A | A | A | A | A |
| Site Call button (Twilio bridge) | Outbound: server rings the staff member's own mobile first, then bridges the customer with the company number as caller ID; per-call token and signature on each leg; logged on the person's history with length and outcome; rep outbound minutes on the Sales home | `s/twilio-call.ts`, `f/phone/twilio.ts`, `api/webhooks/twilio/[leg]`, mig `0970_r35z_roles_alerts`, `1880_r35_call_recordings` | G | Y | A (shared line: caller ID is the shared number; whisper names brand to the rep) | A | A | A | A | A |
| Caller's own mobile | Staff with no mobile on file get a pop-up to enter it (no texted code; the call itself rings it; never replaces a verified number; audited) | `f/phone/my-number.ts`, mig `2460_r40_caller_mobile`, `2461_r40_calls_guides` | G | Y | Y | Y | Y | Y | Y | Y |
| Number masking for Sales | Every read a Sales rep makes masks customer phones; calls/texts go through platform buttons that look the number up server-side; Admin reveal audited; phone search still matches | mig `0970_r35z_roles_alerts` | G | Y | Y | Y | Y | Y | Y | Y |
| Call lanes (Fleet vs CS) | Calls/texts about pickups, returns, deliveries, cars on rent go to Fleet first with the pop-up; CS keeps offers, cancellations, extras | mig `0970_r35z_roles_alerts`, `/staff/fleet/calls` | A | A | A (production vs sales lanes) | A (dispatch vs sales) | A (ops vs sales) | A (delivery vs sales) | A (T&S vs support) | A (ops vs guest support) |
| Lead hold on a call | A CS/Fleet person answering/placing a call with a lead, adding a pop-up note, or creating the lead from a call holds it for `lead_cs_hold_minutes` (each call extends); Sales cannot claim/contact meanwhile ("Being handled by X until T"); returns to the previous claimer/bringer/pool after | mig `2320_r37_cs_lead_hold` | G | Y | Y | Y | Y | Y | Y | Y |
| Calls first rule | Academy section and guides: answer/return calls before texting; Unanswered orders call-backs first | mig `2321_r37_calls_first` | G | Y | Y | Y | Y | Y | Y | Y |
| Quiet hours on phone | Customer texts held 1-5 am; staff quiet hours hold texts/emails/push; site-check quiet hours delay missed-call tasks | mig `1871`, `1872`, `0466`, `0282` | G | Y | Y | Y | Y | Y | Y | Y |
| Live chat | Site chat widget with greeting by name, AI answers with guardrails, staff takeover, transcript emailed, auto-close when visitor leaves, counts and per-message alerts | `f/chat`, `s/chat.ts`, `api/chat`, mig `0060_live_visitors_chat`, `0100_games3_chat_greeting`, `0370_live_chat_ai_autoclose`, email `renter_chat_transcript`, `staff_chat_waiting` | G | Y | Y | Y | Y | Y | Y | Y |
| Meta messaging (Messenger, Instagram, WhatsApp) | Inbound messages by webhook into the same inbox and auto-replies | `i/meta-messaging.ts`, `api/webhooks/meta`, mig `2110_r36x_auto_replies` | G | Y | Y | Y | Y | Y | Y | Y |
| AI auto-replies on all channels | FAQ answers across Quo SMS, email, chat, WhatsApp, Messenger, Instagram: labelled as AI, basic questions only, 1/day per sender, confidence floor, quiet hours, free AI allowance; log of last answers | `f/auto-reply/{faq.ts,AutoReplies.tsx}`, `s/auto-reply.ts`, `api/inbound/ask`, mig `2110_r36x_auto_replies`, `2515_r40_go_live_settings` | A | Y | A (shared line: answer from the brand's FAQ) | A | A | A | A | A |
| Email the customer from the portal | Booking conversation (both ways, adjuster mails marked), Email the renter form, insurance emails under the partner brand | `f/messages`, mig `0187_portal_emails_deposits`, emails `renter_staff_message`, `insurance_staff_message` | A | Y | A | A | A | A | A | A |

### 10b. One shared phone number for all Almash brands (design notes and dedicated-number flags)

Almash brands share ONE Quo number. Everything above that CarmaCars ties to `site_settings.phone` must resolve a **brand** per call and per text. Build order and rules:

1. **Brand resolution per inbound call/text** (new `phone_activity.brand` + `phone_threads.brands[]`), in this order: (a) Quo phone menu (IVR) choice "press 1 CleanGuys, 2 Boook…" captured from Quo's call-flow/phone-menu event or by giving each brand its own Quo extension / sub-number that forwards into the one shared inbox, (b) tracked click-to-call: each brand site shows the shared number with a per-brand tracking label or a dynamic extension (`tel:+1XXX;ext=2`), and the site-call beacon records which site the tap came from within the last 30 min for that visitor phone, (c) caller history: the brand of the caller's open booking/order/job/lead, then the most recent brand they dealt with, (d) unknown: "Which business are you calling about?" chip in the pop-up, staff picks, saved.
2. **Caller pop-up**: shows a brand pill and loads that brand's record card (CarmaCars booking, CleanGuys job, Boook stay, Zillions order…); a multi-brand caller shows one tab per brand with open items. The Call helper loads **that brand's** greetings, situations and FAQ (`call_helper_items.brand`), and `{facts}` read that brand's settings. Notes are saved with brand + record.
3. **Greetings and signatures**: neutral greeting on the shared line until the brand is known ("Thanks for calling, which business can I help with?"); per-brand SMS signature appended by the template engine ("- CleanGuys"); transactional texts always name the brand in the first words (carrier requirement on shared numbers).
4. **Shared inbox tagging**: every thread carries brand tags; filters per brand; staff only see brands they hold a role in (hub SSO claims); Unanswered and missed-call tasks route to the on-duty person of that brand, Almash Admin queue when unknown.
5. **Per-brand opt-outs**: STOP on a shared number is carrier-wide (blocks all brands): record it as global, and offer "Reply STOP-<BRAND>" or a web preference page per brand for granular marketing opt-outs; transactional texts follow the carrier STOP. Consent rows keyed by (person, brand, channel).
6. **Outbound Twilio bridge**: caller ID is the shared number; play a whisper to the rep ("CleanGuys customer") before bridging; log the brand on `outbound_calls`.
7. **Auto-replies**: an inbound text with no resolved brand gets a brand-neutral answer or a "Which business?" quick reply; once known, answers from that brand's FAQ.
8. **Quo contacts**: one contact per person; name suffix with brands ("Jane D (Boook, CleanGuys)").

**CarmaCars code that assumes a dedicated number (must change):** `site_settings.phone` as the single "our number" in `app.phone_match` and templates (mig `0085`); missed-call auto-text template naming CarmaCars (mig `0085`); `f/phone/quo-links.ts` `from=<our number>`; Twilio caller ID = company number (mig `0970`); call-helper greetings seeded with the CarmaCars name (mig `2720`); STOP/START treated as CarmaCars-only consent (mig `0085`, `0096`); phone number hard-replaced across guides/academy (mig `1851_r35g2_phone_number`); Quo contacts sync naming (mig `0190`); renter-only matching order (staff, renter, owner, lead) with no brand dimension; caller pop-up's single booking card (mig `0800`). Also: CarmaCars records Twilio calls with **no caller notice** (mig `1880`): for Almash play a short recording notice on the shared line.

## 11. AI usage

**Build for Almash: every row.**

| Process | What it does | Key files | Type | almash | zillions | cleanguys | adrunners | tokenrocket | ejar | boook |
|---|---|---|---|---|---|---|---|---|---|---|
| LLM adapter (Workers AI) + fake | Text generation through Workers AI free allowance; fake for tests | `i/llm/{workers-ai,fake,index}.ts` | G | Y | Y | Y | Y | Y | Y | Y |
| AI budget by feature | Daily free neuron allowance split by feature (foreground vs background share); hard stop; "paused" state shown | mig `0133_ai_budget_and_assistant_tools`, `i/ai/{guard,paused}.ts` | G | Y | Y | Y | Y | Y | Y | Y |
| Staff assistant (floating) | Answers from live data, proposes change cards (add rental, send offer, book now) that run only on Confirm under the user's permissions | `f/assistant`, `s/assistant.ts`, `api/staff/assistant`, mig `0080`, `0133`, `0810` | A | Y | A | A | A | A | A | A |
| Claude connector (MCP) | Claude runs the platform as the signed-in Admin: reads (bookings, photos, leads), previewed writes (offers, book now, claim files) | `api/mcp`, mig `0562`, `0732`, `0810`, `1156`, `1873` | G | Y | Y | Y | Y | Y | Y | Y |
| AI chat answers | Live chat replies with guardrails and handoff | `s/chat.ts`, mig `0370` | G | Y | Y | Y | Y | Y | Y | Y |
| AI auto-replies | See section 10 | `s/auto-reply.ts` | A | Y | A | A | A | A | A | A |
| AI lead intent reading | Fills budget, class, duration, dates, urgency, delivery, coverage signals the rules missed | `s/intent-ai.ts`, mig `1506_r35c_lead_intent`, `1703_r35fix_intent_channels` | A | Y | A (product, qty, deadline) | A (service, property size) | A (area, run date, qty) | A (chain, budget, launch date) | A (item, dates) | A (guests, nights, area) |
| Call transcription + summaries | Workers AI speech-to-text, one-line summaries | `i/transcribe/workers-ai.ts`, mig `1880` | G | Y | Y | Y | Y | Y | Y | Y |
| AI interview scoring | Video answers transcribed and scored per answer out of 10 against role rubric; pass rules; auto-decide; hire only Sales automatically | `s/interviews.ts`, `api/careers/interview/[token]`, mig `0380`, `0585`, `2590`, `2672`, `2680`, `2695` | G | Y | Y | Y | Y | Y | Y | Y |
| Vision: document/permit/licence reading | Read licence (Workers AI / Gemini), ownership permit photo, toll notices, VIN photo fallback | `i/vision/{gemini,workers-ai}.ts`, `s/licence-read.ts`, `api/permit/read`, `api/vin/read`, `api/staff/vision`, mig `0290`, `0602`, `0042` | A | Y (ID read for hub KYC) | A (artwork/spec read) | A (property photos) | A (artwork proof) | A (KYC docs) | A (ID read) | A (ID read) |
| AI image editing | Gemini image edit (showroom, missing angle, model on cover, redo photos), Cloudflare Images segment (BiRefNet cut-out), local sharp fallback | `i/photos/{gemini,cloudflare,local}.ts`, mig `0990`, `2100`, `2200`, `2400`, `2690` | A | N | Y (product mockups) | A (before/after) | A (ad mockups) | A (promo art) | Y (listing photos) | Y (property photos) |
| AI social video | Short video from photos for social | `f/social/video.ts`, `api/social/video`, mig `2210` | G | Y | Y | Y | Y | Y | Y | Y |
| AI SEO writing queue | Per-page copy written by AI from data in a nightly queue, unique-content checks, rewrites of low-CTR pages | `web/scripts/seo-queue.mjs`, `wf/seo-queue.yml`, `s/seo-job.ts`, mig `1860_r35g3_seo_loop` | G | Y | Y | Y | Y | Y | Y | Y |
| AI car value estimate | Value when no Black Book value | `f/car-value`, `api/jobs/car-values`, mig `1202` | S | N | N | N | N | N | A (item value for deposit) | A (property value N/A) |
| AI Turo email matching | Reads marketplace emails, matches names to cars | `s/turo-ai.ts`, mig `0088` | S | N | N | N | N | N | N | A (Airbnb emails) |
| AI guide rewrite | Guide chapters rewritten after UI changes | `api/jobs/guide-rewrite` | G | Y | Y | Y | Y | Y | Y | Y |

## 12. Visitors, signals, leads, CRM and sales

**Build for Almash: every row** (signals and leads are brand-tagged; the hub shows one cross-brand lead inbox and one person timeline).

| Process | What it does | Key files | Type | almash | zillions | cleanguys | adrunners | tokenrocket | ejar | boook |
|---|---|---|---|---|---|---|---|---|---|---|
| First-party beacon | No third-party analytics; page views, heartbeat, price shown, form step, question opened, tap to call/message, photos looked, sort/filter, form errors/rage taps, ad click flag; analytics consent only; no keystrokes/IP | `l/track/{emit,shared}.ts`, `api/t`, mig `0060`, `0086`, `0103_live_visitors_heartbeat` | G | Y | Y | Y | Y | Y | Y | Y |
| Live visitors | Who is on the site now, pages, cars, source, place; names when known | `f/visitors`, `/admin/visitors`, `/staff/visitors`, `/admin/live`, mig `0060`, `0103`, `0190` | G | Y (all sites) | Y | Y | Y | Y | Y | Y |
| Visitor signals (29 rules) | Five groups: intent, urgency, value, hesitation, context; each with label, "why", strength, suggested action + message; all thresholds/weights/messages in settings | mig `0086_live_visitor_signals`, `/admin/live/signals` | A | Y | A (product rules) | A (service rules) | A | A | A | A |
| Booking likelihood score | 0-100 per visit, top three reasons, hot band highlighted and counted, alert to staff with Live open | mig `0086`, `0460` | A | Y | A | A | A | A | A | A |
| Signal alerts on their own | A chosen signal (e.g. came back for the same item) alerts Admin + on-duty CS/Sales once per visitor per signal per day | mig `0814_r34o_signal_alerts` | G | Y | Y | Y | Y | Y | Y | Y |
| One-click visitor actions | Invite to chat with the suggested message, send single-use code (daily limit), assign to Sales, suggest a similar free item; logged on visit | mig `0086` | A | Y | A | A | A | A | A | A |
| Per-item interest | People looking now, prices shown, most-compared alternatives per day | mig `0086` | A | N | A (products) | A (services) | A (areas) | N | A (listings) | A (properties) |
| Visitor history | Past visits, 13 months, person detail | `/admin/live/history`, mig `0118`, `0121` | G | Y | Y | Y | Y | Y | Y | Y |
| Live map | TV/office dashboard: GTA map, pin per live visitor, clusters, regions, team layer (staff on duty), cars, "car not assigned", fast load | `f/live-map`, `/admin/live-map`, `api/staff/live-map`, `web/scripts/live-map/`, mig `0242`, `0311`, `1064`, `1080` | A | Y (all brands on one map) | A | A (crews on map) | A (distributors) | A | A | A |
| Lead capture from every form | Started requests, contact forms, phone box, games, chat, owner applications saved as leads as typed | `f/capture`, `s/capture.ts`, `api/capture`, mig `0090`, `0344` | G | Y | Y | Y | Y | Y | Y | Y |
| Auto leads | Expired offers (7 days), abandoned requests, missed calls with no booking, hot visitors who left an email, failed requests | mig `0741`, `0950`, `2670` | A | Y | A | A | A | A | A | A |
| One Sales lead list | All leads (customer, supplier, partner) with source in plain words, phone fallback, filters, Next lead | `f/sales-leads`, `/admin/sales-leads`, `/staff/sales-leads`, mig `0950` | G | Y | Y | Y | Y | Y | Y | Y |
| Claims with timers | Claim holds for the type's minutes, each contact extends (max 60), Unclaim, expiry returns to pool, max 25 live, Admin reassign | mig `0950`, `0177` | G | Y | Y | Y | Y | Y | Y | Y |
| Open pool (no auto-assign) | No lead given to anyone by itself; open list; old leads in pool for anyone to claim | mig `1152`, `2428` | G | Y | Y | Y | Y | Y | Y | Y |
| Unassigned lead alerts | Alerts for leads nobody holds | mig `1153` | G | Y | Y | Y | Y | Y | Y | Y |
| Bulk assignment | Admin assigns up to 500 leads by filter; preview; no expiry | mig `2411_r40_leads` | G | Y | Y | Y | Y | Y | Y | Y |
| Outcomes + attribution | Contacted, call booked, applied, won, lost (reason), handled; booking within 60 days marks won and credits Sales | mig `0950`, `0057` | G | Y | Y | Y | Y | Y | Y | Y |
| Whole person on the lead | Person keys across leads/renter/emails/phones; context: account, bookings, balance, deposit, offers, earlier leads, notes, roles, reviews, claims, helped by, intent, timeline; full context only while lead is theirs (logged) | mig `2411_r40_leads`, `0850_r35r_activity_log`, `f/activity` | G | Y (cross-brand person) | Y | Y | Y | Y | Y | Y |
| Person signals timeline | Calls, texts, WhatsApp/Messenger/IG, chat, emails, email link opens, visits, views, offers, payment/change pages, bookings, spend, cancellations, reviews | mig `2411_r40_leads` | G | Y | Y | Y | Y | Y | Y | Y |
| Lead intent score | Rules + optional AI over every channel; hot/warm/cold; refreshed every 15 min and on open; on lead, renter, map pins | mig `1506`, `1703`, `f/intent` | A | Y | A | A | A | A | A | A |
| Lead alerts | New lead, unfinished request, owner lead, hot visitor: in app and push | mig `0460`, `0461` | G | Y | Y | Y | Y | Y | Y | Y |
| Risk-style flags (existing) | No single risk score exists; flags are spread: licence checks, unverified-request banner, card network refusal, debit-card override, deposit guard, duplicate listing similarity, data health, test fence | `f/licence/LicenceChecks.tsx`, mig `2300`, `0230`, `0155`, `0040`, `0441` | A | Y (build one risk panel) | A (fraud orders) | A (bad payers) | A | A (KYC/AML) | A (T&S risk) | A (guest risk) |
| Sales dashboard + leaderboard | Rep's leads, claims, outcomes, outbound call minutes; leaderboard on the dashboard, Live page ("Working now and the leaderboard") and in the weekly townhall deck | `f/sales-leads/SalesDashboard.tsx`, `f/townhall/Townhall.tsx`, mig `0950`, `0970` | G | Y | Y | Y | Y | Y | Y | Y |
| Sales work modes | In-person vs remote Sales on one dashboard; Sales "get ready" (request prep), prepare progress | mig `0174`, `1106`, `1107`, `/staff/sales-start` | A | Y | A | A | A | A | A | A |
| Sales tracking + first reply target | 5-minute first-reply target, request claims, Sales sees pending payment | mig `0057`, `0177`, `0184`, `api/staff/request-claim` | G | Y | Y | Y | Y | Y | Y | Y |
| Sales brings in suppliers | Sales add owner leads and ask for a commission; see only their own | mig `0340`, `0342`, `/staff/owner-leads` | A | N | A (suppliers) | A (subcontractors) | A (distributors) | N | A (listers) | A (property owners) |
| No credit for support | CS/Fleet/Finance never get sales credit; "Helped by" acknowledgement | mig `2330` | G | Y | Y | Y | Y | Y | Y | Y |
| Staff gamification (what exists) | Sales leaderboard, role KPI scorecards, commissions, academy scores; no points, badges or challenges for staff exist | see section 20 | G | Y (build points/challenges new) | Y | Y | Y | Y | Y | Y |
| Partner CRM sync | Partner referral leads pushed to the partner's GoHighLevel | `f/partner-crm`, `i/crm`, `api/jobs/partner-crm`, mig `0147` | A | A | A | A | A | A | A | A |
| Request-failure follow-up | Refused/failed request kept, customer told, retried once, becomes a To-do | mig `2670`, `2671` | G | Y | Y | Y | Y | Y | Y | Y |
## 13. SEO end to end

| Process | What it does | Key files | Type | almash | zillions | cleanguys | adrunners | tokenrocket | ejar | boook |
|---|---|---|---|---|---|---|---|---|---|---|
| SEO foundation | Titles, descriptions, canonicals, robots, crumbs, JSON-LD (LocalBusiness, Product/Vehicle, FAQ, Breadcrumb, Review), answer blocks, FAQ blocks | `f/seo`, `web/src/components/{JsonLd,Faq,AnswerBlock,Crumbs}.tsx`, mig `0061_seo`, `docs/blueprint/14-seo.md` | G | Y | Y | Y | Y | Y | Y | Y |
| Per-item search copy | One unique title/description per item built from its data; no person types listing copy | mig `0061`, `0073`, `0074`, `0082` | A | N | A (products) | A (services) | A (areas) | A (services) | A (listings) | A (properties) |
| Search terms x places (programmatic) | `place_terms` x `places` hubs: `/car-rental/<term>/<place>`, service groups with synonyms 301-ing to the group page, alternatives ("Turo alternative") | `f/places`, `/car-rental/[slug]/[place]`, mig `0095`, `0098`, `0115`, `0522`, `1102`, `2402` | A | Y (group brand pages) | A (custom <product> <city>) | A (<service> <city>) | A (flyer delivery <area>) | A (<chain> token launch) | A (rent <item> <city>) | A (<type> rental <city>) |
| Places gazetteer pipeline | GeoNames + OpenStreetMap + Census merged into places with kinds, parents, slugs, landmarks, distances; ODbL page | `web/scripts/places/{build,load}.mjs`, `wf/places.yml`, `/place-data`, mig `0095`, `0108` | G | Y | Y | Y | Y | N (not local) | Y | Y |
| Region and scope switches | Turn regions/countries/old model years on or off without deleting; market limits | mig `2350_r37_seo_market`, `2402_r40_seo_scope`, `2403` | G | Y | Y | Y | Y | Y | Y | Y |
| Vehicle catalogue pages | Make/model/year/trim (+place, colour) pages from the vPIC + Canadian trims catalogue, term twins `/t/...`, buy twins `/buy/...`, rent-vs-own, model families | `/cars/[slug]/[...rest]`, `/t/[...seg]`, `/buy/[[...seg]]`, `/rent-vs-own/*`, `/makes`, `web/scripts/catalog/`, `wf/catalog.yml`, mig `0097`, `0123`, `0520` | S | N | A (pattern: product catalogue pages) | N | N | N | A (category x item pages) | A (property-type pages) |
| SEO data loads | Car data from free sources with attribution (weekly), stock photos per page (licensed, offline-checked), imports | `web/scripts/{seo-data,seo-import}.mjs`, `web/scripts/seo-photos/`, `wf/seo-data.yml`, `seo-import.yml`, `seo-photos.yml`, mig `0149`, `2001` | A | N | A (product specs) | A (service facts) | A (area demographics) | A (chain data) | A | A (neighbourhood data) |
| Page families | Events (/events), airports (/airport-car-rental), body shop, detailing, chauffeur, delivery, GPS tracker product page, credit-card coverage, requirements | `f/{events,airports,rent-vs-own}`, `/events`, `/airport-car-rental`, `/body-shop`, `/detailing`, mig `2003`, `0121`, `0123` | A | A | A (occasions pages) | A (seasonal services) | A (local events advertising) | A (events/conferences) | A (events rentals) | A (events stays) |
| Longer pages from real data | Programmatic pages filled from real data; never prune or noindex; positive copy, demand steer | mig `1100_r35m_seo_depth`, `2000_r36s_positive_copy_demand_steer` | G | Y | Y | Y | Y | Y | Y | Y |
| Languages (18) | Search pages in the region's most spoken languages, hreflang, language sitemaps, only where real items back them | `/[lang]/*`, `f/i18n`, `web/scripts/seo-i18n.mjs`, `wf/seo-i18n.yml`, mig `2004`, `2302` | A | Y | Y | Y | Y | Y | Y | Y |
| Sitemaps at scale | Index + files (pages, cars, landing, hubs, families, guides, languages, places, priority, vehicles) precomputed and stored; shape switches | `app/sitemap*.xml`, `app/sitemap-*/*`, `app/sitemap-files/*`, mig `0107`, `0109`, `0110`, `0119`, `0124` | G | Y | Y | Y | Y | Y | Y | Y |
| IndexNow + crawl speed | Changed pages first with own back-off, sweep within crawl scope, 429/502 back-off | mig `0124`, `0220`, `1101` | G | Y | Y | Y | Y | Y | Y | Y |
| Search Console API | Admin connects GSC (OAuth); 3-hourly sync of figures per page, coverage sample, sitemap submit, unindexed re-ping; SEO action loop (rewrite near-first-page/low-CTR); digest email | `s/gsc/google.ts`, `api/google/search-console/*`, `api/jobs/gsc`, `web/scripts/gsc*.mjs`, `wf/gsc.yml`, `f/seo/{gsc-sync,actions-model,ActionsView}.ts*`, mig `1860`, `1103`, `2640`, email `staff_seo_digest` | G | Y | Y | Y | Y | Y | Y | Y |
| Index coverage tracking | Indexed vs submitted counts the way GSC does; "index everything" rule | mig `0564`, `1103` | G | Y | Y | Y | Y | Y | Y | Y |
| SEO admin page | Marketing > SEO: queue, actions, coverage, switches (Admin + staff copy) | `/admin/marketing/seo`, `/staff/marketing/seo`, `sa/seo.ts` | G | Y | Y | Y | Y | Y | Y | Y |
| OG images | Share images per page | `web/scripts/{og-image,og-pages}.mjs` | G | Y | Y | Y | Y | Y | Y | Y |
| llms.txt for AI search | `/llms.txt` and `/llms-full.txt` from the DB | `app/llms.txt`, `app/llms-full.txt`, `ch/10-23-ai-search.md` | G | Y | Y | Y | Y | Y | Y | Y |
| Redirects | Old hubs 301 to new paths; synonym groups; redirect tests | `/rent/[hub]`, `l/redirects.test.ts` | G | Y | Y | Y | Y | Y | Y | Y |
| Reviews on SEO pages | Real reviews (site + outside, with source) on every item and search page | mig `2002_r36s_reviews_everywhere`, `web/src/components/Reviews.tsx` | G | Y | Y | Y | Y | Y | Y | Y |
| Investor search traction | GSC clicks/impressions/indexed growth on the investor deck | mig `1507` | G | Y | A | N | N | A | A | A |
| SEO audits | seo-audit, linkcheck crawler, SEO copy check, crawl checks | `web/tests/lint/{seo-audit,linkcheck}.mjs`, `scripts/check-seo-copy.mjs` | G | Y | Y | Y | Y | Y | Y | Y |
| Writing kit | Template copy sections from records for hub/vehicle pages | `f/kit`, `ch/10-24-writing-kit.md` | G | Y | Y | Y | Y | Y | Y | Y |
| SEO batches doc | How batches of pages are planned and rolled out | `docs/seo-batches.md`, `seo/batches` | G | Y | Y | Y | Y | Y | Y | Y |

## 14. Public site and conversion

| Process | What it does | Key files | Type | almash | zillions | cleanguys | adrunners | tokenrocket | ejar | boook |
|---|---|---|---|---|---|---|---|---|---|---|
| Public pages set | Home (hero from real items), about, how it works, FAQ, contact, requirements, cancellation policy, terms, privacy, careers, investors, list-your-car, guides | `web/src/app/{about,how-it-works,faq,contact,requirements,cancellation-policy,...}`, `f/home`, mig `0027_web_app`, `0563_hero_fleet` | A | Y | A | A | A | A | A | A |
| Site facts | Policy numbers and public fee catalogue printed by the site from the DB | mig `0027` (`public.site_facts`) | G | Y | Y | Y | Y | Y | Y | Y |
| Catalogue listing + filters | Fleet list with trending order, filters, model families, sample items until real ones exist | `/cars`, `f/fleet`, mig `0102`, `0126`, `0352`, `0520`, `0035`, `0065` | A | N | A (products) | A (services) | A (slots) | A (packages) | A (listings) | A (properties) |
| Item page | Car page: photos, price, availability calendar, similar items, reviews | `/cars/[slug]`, `f/car`, `f/vehicle-page`, `f/listing-page` | A | N | A | A | A | A | A | A |
| Discount games (customer) | Five prize mini-games for contact capture; timing (dwell, scroll, exit intent), every visit, saved claim, play again prize, repeat after claim, code expiry reminders | `f/games`, `api/games`, mig `0069`, `0081`, `0100`, `0101`, `0170`, `0171`, `0172`, `0176`, `0353`, emails `renter_game_code*`, `/staff/game-leads` | A | A | A | A | A | A | A | A |
| Phone number box (gate) | Visitor asked for a phone after N photos viewed; light so it does not cost bookings | `f/phone-gate`, `api/phone-gate`, mig `0280`, `0490` | A | N | A | A | A | A | A | A |
| Earnings calculator | What an item can earn a month, for suppliers listing theirs | mig `0354`, `/list-your-car` | A | N | N | N | A (distributor earnings) | N | Y | Y |
| Exit intent | About-to-leave trigger for the game | mig `0101` | G | Y | Y | Y | Y | Y | Y | Y |
| Greeting by name | Returning visitor greeted by name | mig `0324`, `ch/11-06-greeting-name.md` | G | Y | Y | Y | Y | Y | Y | Y |
| My request page | Visitor checks their sent request without account | `/my-request`, `/book/sent/[number]` | A | N | A | A | A | A | A | A |
| Referral/partner links | `/r/<code>` 30-day cookie, `/p/<partner>/<item>` partner booking link | `app/r/[code]`, `app/p/[code]/[slug]` | G | Y | Y | Y | Y | Y | Y | Y |
| Affiliate coverage link | `/go/coverage` click counted and sent to the affiliate | `app/go/coverage`, `/admin/settings/coverage-affiliate` | A | N | N | N | N | N | A (protection affiliate) | A (travel insurance) |
| PWA manifest + install | Installable site, app start route | `app/manifest.webmanifest`, `app/app` | G | Y | Y | Y | Y | Y | Y | Y |
| Guides on the public site | Public guide pages | `/guides`, `/guides/[slug]` | G | Y | Y | Y | Y | Y | Y | Y |

## 15. Marketing

| Process | What it does | Key files | Type | almash | zillions | cleanguys | adrunners | tokenrocket | ejar | boook |
|---|---|---|---|---|---|---|---|---|---|---|
| Email campaigns | Weekly deals email, new-item email; audience, waiting/queued/sent, per-campaign switch and timing, volume rises to free capacity; Admin + Sales Marketing tab | `f/marketing-emails`, `/admin/marketing/emails`, `/staff/marketing/emails`, mig `2520`, `2521`, emails `marketing_weekly`, `marketing_new_vehicle` | G | Y | Y | Y | Y | Y | Y | Y |
| Social scheduler | Queue of posts to Instagram, Facebook, TikTok, Reels; Meta publishing connection | `f/social/SocialQueue.tsx`, `/admin/marketing/social`, `/admin/settings/meta-publishing`, `i/meta.ts`, mig `2220` | G | Y | Y | Y | Y | Y | Y | Y |
| Short social video | Video from item photos made in the browser | `f/social/ShortVideo.tsx`, mig `2210` | G | Y | Y | Y | Y | Y | Y | Y |
| Marketing photo scenes | Scenes and covers for marketing copies of photos (plain, with model, flyer with live price) | `f/marketing-photos`, `s/marketing-photos.ts`, `api/marketing-photos/[vehicle]`, mig `1053`, `2100` | A | N | Y | A | Y | A | Y | Y |
| Advertising automation | Per-channel ad text from the record, ads job, owner recruitment outreach (CASL-safe) | `f/ads`, `s/ads.ts`, `api/jobs/ads`, `/admin/marketing/ads`, `/admin/marketing/recruit`, mig `0167`, email `owner_recruit_outreach` | A | Y | A | A | A | A | A | A |
| Facebook Marketplace kits | Ready-to-post text/photo ZIP per item, posting schedule, Marketplace log, no ad twice, reply playbook, per-salesperson profiles | `f/marketplace`, `s/marketplace-zip.ts`, `/admin/marketing/marketplace`, `/staff/marketplace`, mig `0410`, `0510`, `docs/runbooks/marketplace.md` | A | N | A | A (local services) | A | N | A | A |
| "How did you hear about us?" | Source captured on requests and reports | mig `0410`, `/admin/marketing/report` | G | Y | Y | Y | Y | Y | Y | Y |
| Listing channels | Checklist of outside sites listing the items; inventory feeds JSON/CSV/XML per channel key | `/admin/marketing/channels`, `api/feeds/[token]`, mig `0216` | A | N | A (Google Shopping, Etsy) | A (directories) | A | A (directories) | A (aggregators) | A (OTAs) |
| Marketplace/directory sign-ups | Listings marketing page for rental marketplaces | `/admin/marketing/listings` | A | A | A | A | A | A | A | A |
| Supplier pipeline (recruitment) | Every prospective supplier one lead; follow-ups by themselves; unfinished applications farmed | `f/owner-pipeline`, `/admin/marketing/owner-pipeline`, mig `0217`, `0344` | A | N | A (suppliers, brands) | A (subcontractors) | A (distributors) | N | A (listers) | A (property owners) |
| Promo codes + expiry | Codes from games and other ways; expiry; reminders 3 days and 1 day before | mig `0161`, emails `renter_promo_expiry_*` | G | Y | Y | Y | Y | Y | Y | Y |
| My discounts | Customer sees every code they hold | mig `2423`, `/account/rewards` | G | Y | Y | Y | Y | Y | Y | Y |
| Rewards (loyalty) | Points per dollar, review photo and rebook points, follow-on-social points, expiry email; three tiers by points in 12 months with perks (instant book, any item any time) | `f/rewards`, `sa/rewards.ts`, `/admin/settings/rewards`, `app/account/rewards/follow/[platform]`, mig `0214`, `1305`, `2421`, email `renter_rewards_expiring` | A | A (cross-brand points) | A | A | A | A | A | A |
| Reviews: requests | Ask at the right moment by email and text, soft pre-ask on last full day, reminders, final; never to unhappy cases | `f/reviews`, `api/jobs/reviews`, `/review/[token]`, mig `0146`, `1870`, emails `renter_review_*` | G | Y | Y | Y | Y | Y | Y | Y |
| Reviews: Google sync + outside reviews | Google Business Profile reviews synced (OAuth); reviews from other platforms added with screenshot; review photos | `s/reviews/google.ts`, `api/google/reviews/*`, `sa/outside-reviews.ts`, `api/review-photo`, mig `2002`, `/admin/reviews`, `/staff/reviews` | G | Y | Y | Y | Y | Y | Y | Y |
| Review helper for staff | Staff page to ask/track reviews | `sa/review-helper.ts`, `/staff/review-requests`, `/staff/review/[number]` | G | Y | Y | Y | Y | Y | Y | Y |
| Event pages for marketing | Admin manages event rows behind /events | `/admin/marketing/events` | A | A | A | A | A | A | A | A |
| Investor video | Narrated deck video built monthly (TTS, figures, forbidden-numbers check) | `web/scripts/investor-video/`, `wf/investor-video.yml`, `docs/investor-video/` | A | Y | A | N | N | A | A | A |
## 16. Customer flow: requests, offers, bookings

| Process | What it does | Key files | Type | almash | zillions | cleanguys | adrunners | tokenrocket | ejar | boook |
|---|---|---|---|---|---|---|---|---|---|---|
| Request to book | Visitor sends a request (quote, dates, extras, licence at the request); staff answer with an offer; renter accepts, signs, pays | `/book`, `/book/[slug]`, `f/booking`, `s/request.ts`, mig `0016`, `0019`, `0130` | A | N | A (quote request) | A (quote request) | A (slot request) | A (proposal request) | A (rent request) | A (stay request) |
| One offer per request | Only one staff answer per request (claims), offer history with revert, offers in three steps | `f/offers`, `/admin/offers/new`, `/staff/offers/new`, `/staff/quotes/new`, mig `0129`, `0177`, `1300` | A | N | A | A | A | A | A | A |
| Choices drive charges | One send-an-offer flow where choices (coverage, delivery, add-ons) set the charges | mig `0250`, `ch/11-04-send-an-offer-one-flow.md` | A | N | A | A | A | A | A | A |
| Offer expiry, reminders, reopen | Offer reminder, expiry, withdrawn; reopen sends a new one; offers open past pickup handled; expired 7 days become leads | mig `0502`, `0569`, `0741`, emails `renter_offer_*` | A | N | A | A | A | A | A | A |
| Instant book / Book now choice | Verified repeat or Gold customers book at once or choose to send a request | mig `1304`, `2430`, `s/book-now.ts` | A | N | Y (checkout) | A | A | N | Y | Y |
| Book it now (staff override) | Staff/Admin create a booking directly, also from the connector | mig `0770`, `0810`, `/admin/bookings/new` | A | N | A | A | A | A | A | A |
| Booked when accepted | An accepted booking shows as booked everywhere even before payment | mig `0540`, `0184` | A | N | A | A | A | A | A | A |
| Unverified requests | "Not bookable until your ID is verified" wherever shown | mig `2300` | A | N | N | N | N | A (KYC) | Y | Y |
| Drafts (finish later) | Staff partially input a rental and finish later | mig `0148` | G | Y | Y | Y | Y | Y | Y | Y |
| Manual rentals + rentals in progress | Staff add a rental by hand, also one already underway; record pickup/return now, photos later | mig `0046`, `0072`, `0195`, `/staff/field/rentals/new` | A | N | A (phone orders) | A (walk-in jobs) | A | A | A | A |
| Placeholders and conflicting dates | Placeholder bookings never mixed with real; overlapping dates said plainly on calendar and booking | mig `0283`, `0284` | A | N | N | A (crew calendar) | A (run calendar) | N | Y | Y |
| Calendar (Admin/staff) | Calendar of bookings per item; date conflicts | `/admin/calendar`, `/staff/calendar`, `f/calendar` | A | N | A (production schedule) | Y | Y | A | Y | Y |
| Calendar sync (iCal) | Two-way iCal with other platforms; failing feed alerts; recovery | `supabase/functions/calendar-sync`, `/admin/calendar-sync`, `api/ical/[token]`, mig `0062`, email `staff_calendar_feed_failing`, `staff_calendar_conflict` | A | N | N | A (Google Calendar) | N | N | Y | Y (Airbnb/VRBO) |
| Bookings > Now | One screen: out, coming back, going out, owed; booking cards everywhere | `f/bookings-now`, `s/bookings-now.ts`, `api/staff/bookings-now`, mig `0330`, `0332` | A | N | A (orders in production/shipping) | A (jobs today) | A (runs this week) | A | Y | Y |
| Booking page (six sections) | Booking detail in six sections with money tab, documents, messages, history | `/admin/bookings/[number]`, `f/booking-page`, `f/booking-sections` | A | N | A | A | A | A | A | A |
| Renter walkthrough + Do this next | Customer guided step by step on one page; step tracker; "still needed" list | `/account/bookings/[number]/walkthrough`, `f/walkthrough`, mig `0291`, `1203`, `2422` | A | N | A (order steps) | A (job prep) | A (artwork, proof) | A (onboarding steps) | Y | Y |
| Change requests and proposals | Renter asks for a change; staff propose a change (email + page), reminders, expiry; change while out | `/account/bookings/[number]/change`, `s/portal/change.ts`, mig `0040`, `0502`, emails `renter_change_*` | A | N | A | A | A | A | A | A |
| Edit dates, same rate | Longer never cheaper; same rate plan when dates change; short-notice upcharge waiver with reason | mig `1066`, `1200`, `2370` | A | N | N | A | A | N | Y | Y |
| Extensions | Self-serve extend offers at the all-in daily price, approval, pay link if no card | `/account/bookings/[number]/extend`, mig `0480`, `0482`, `1201`, emails `renter_extension_*` | S/A | N | N | A (add hours) | A (extra run) | A (scope add) | Y | Y (extra nights) |
| Cancellation tiers + non-refundable | Tiers by notice; non-refundable discount only a week ahead | `/account/bookings/[number]/cancel`, mig `0003`, `0241` | A | N | A | A | A | A | A | A |
| Change the item | Swap the car on a booking | mig `0910`, `1500` | A | N | A (substitute product) | A (reassign crew) | N | N | A | A (move property) |
| Pricing: rate cards + overrides | Charge catalogue, admin defaults, per-item rate cards, per-booking terms, weekend above daily, bulk rates | mig `0003`, `0271`, `/admin/vehicles/bulk-rates`, `f/rates` | A | N | A (product pricing) | A (service price list) | A (slot prices) | A (packages) | A | A (nightly) |
| Lead-time pricing | Booked ahead cheaper, last minute higher; per-item settings | mig `0360` | A | N | A (rush fees) | A (rush) | A (late booking) | N | Y | Y |
| Price limits for dynamic pricing | Supplier min/max per item that promos and dynamic pricing respect | mig `1205` | A | N | A | N | N | N | Y | Y |
| Long rentals + monthly | Monthly agreements, monthly rate, split payments, payment plans | mig `0139`, `0148`, `0331` | A | N | N | A (maintenance contracts) | A (multi-month runs) | A (retainers) | Y | Y (monthly stays) |
| Add-ons | Extras with photos and prices, add-on pay page, add-on commission | `f/addons`, `/staff/addons`, `/account/bookings/[number]/addons/pay`, mig `0066`, `1109` | A | N | Y | Y | Y | Y | Y | Y |
| Tax rules | Tax-included vs plus-tax typed prices, no tax on insurance, tax toggle | mig `0112`, `0175`, `0873`, `1105` | A | Y | A | A | A | A (crypto tax) | A | A (accommodation tax) |
| Delivery priced by distance | Base + per km from a set origin, delivery addresses | `f/delivery`, `l/delivery.ts`, mig `1403`, `1701` | A | N | A (shipping/local delivery) | A (travel fee) | A (distance) | N | Y | N |
| Chauffeur service | Request form priced by hours | `/chauffeur`, `f/chauffeur`, mig `0093` | S | N | N | N | N | N | N | A (concierge) |
| Secondary contact | Optional emergency/secondary contact | mig `1302` | G | Y | Y | Y | Y | Y | Y | Y |
| Owner's own trip | Owner books their own item at $0 with badge | mig `1301` | A | N | N | N | N | N | Y | Y |
| Insurer-billed rentals | Insurance replacement rentals, adjusters, no customer contact needed, no DOB | mig `0163`, `0183`, `0191`, `0234`, `2310`, `2510`, `/admin/insurers` | S | N | N | A (insurance claim work) | N | N | N | N |
| Rideshare docs | Rideshare documents request in renter portal; rideshare welcome | `/account/bookings/[number]/rideshare`, mig `1303`, `1700` | S | N | N | N | N | N | N | N |
| Wallet + calendar link | Apple Wallet pass and calendar link per confirmed booking | `f/wallet`, `s/wallet.ts`, `app/account/bookings/[number]/wallet`, mig `0215` | G | Y | Y (order pass) | Y | Y | Y | Y | Y |

## 17. Payments and deposits

| Process | What it does | Key files | Type | almash | zillions | cleanguys | adrunners | tokenrocket | ejar | boook |
|---|---|---|---|---|---|---|---|---|---|---|
| Stripe payments | Pay page, card on file, receipts, payment failed, pay again after refusal | `i/payments/stripe.ts`, `s/pay-card.ts`, `/account/bookings/[number]/pay`, `s/stripe-events.ts`, `api/webhooks/stripe` | G | Y | Y | Y | Y | Y (+crypto option new) | Y | Y |
| Pay links | Tokenised pay link that confirms like the pay page; saved-card charge | `/pay/[token]`, `s/{paylink,pay-token}.ts`, mig `0260` | G | Y | Y | Y | Y | Y | Y | Y |
| One card charge | Rental and fees charged once on the saved card | mig `0680` | G | Y | Y | Y | Y | Y | Y | Y |
| Sign and pay on one page | Signing then paying in one flow; paid before signing allowed | mig `0185`, `0750` | G | Y | Y | Y | Y | Y | Y | Y |
| Card reader (Stripe Terminal) | Pair S700, take in-person payments | `f/terminal`, `i/payments/terminal.ts`, mig `0202` | A | N | A (pop-up shops) | Y (on site) | N | N | N | N |
| Card payments outside + Stripe link | Record a card taken in the Stripe dashboard; nightly list of unlinked Stripe payments | mig `0201`, `1081` | G | Y | Y | Y | Y | Y | Y | Y |
| Manual payments (cash, e-Transfer) | Recorded by role within limit, Finance checks | mig `0044`, `0970`, `sa/manual-records.ts` | G | Y | Y | Y | Y | Y | Y | Y |
| Payments view (Finance) | One Payments view; export | `/admin/payments`, `/staff/payments`, `f/money`, `api/payments/export`, mig `0151` | G | Y | Y | Y | Y | Y | Y | Y |
| Credit card required + overrides | Credit card required; per-booking override for debit/prepaid; card type kept | mig `0230` | A | N | N | N | N | N | Y | Y |
| Deposit holds | Hold on the card on file on the pickup morning; stays a hold (never captured to payout); extended authorization ~30 days; fallback hold; debit deposit higher; deposit link texted before pickup | `s/deposit-auto.ts`, `api/jobs/deposits`, mig `0261`, `0262`, `0541`, `0582`, `2650`, `0213` | A | N | N | A (large job deposit) | A | N | Y | Y (damage deposit) |
| Deposit guard + review | Hold kept until tolls/damages window; Fleet checks before/after photos then Finance releases; release reminders | `s/deposit-guard.ts`, `f/deposit-review`, `/admin/deposit-reviews`, mig `0155`, `1010`, `0187` | A | N | N | N | N | N | Y | Y |
| Field cash deposit | Field staff may take a cash deposit (clause) | mig `0153` | S | N | N | A | N | N | N | N |
| Refunds and disputes | Guarded refund issuing, chargeback/dispute packs | mig `0005`, `0032`, `s/agreements/dispute-pack.ts`, email `renter_refund_issued`, `staff_dispute_opened` | G | Y | Y | Y | Y | Y | Y | Y |
| Extra charges after the rental | Charge renter after return (tolls, damage, fuel shortfall, cleaning) | mig `0542`, `0750`, `1402`, emails `renter_extra_charge`, `renter_final_statement` | A | N | N | A | N | N | Y | Y |
| Balance overdue chase | Overdue balance emails | email `renter_balance_overdue` | G | Y | Y | Y | Y | Y | Y | Y |
| Coverage choice + card coverage | Credit card coverage (which cards cover, same card rule, network refused), own insurance (policy upload), Protection Plan, switch any time | `f/coverage`, `f/protection`, `/credit-card-rental-coverage`, mig `0071`, `0131`, `0203`, `0890`, `1400`, `1401`, `2540`, `2541`, `2673` | S | N | N | N | N | N | A (protection plan) | A (damage protection) |
| RentalCover quotes | Third-party protection quotes | `s/rentalcover.ts`, `i/rentalcover`, mig `1202` | S | N | N | N | N | N | A | A |
| Dev fake payments | Test-mode fake payment route | `api/dev/fake-payments`, `i/payments/fake.ts` | G | Y | Y | Y | Y | Y | Y | Y |

## 18. Agreements, e-sign, documents and forms

| Process | What it does | Key files | Type | almash | zillions | cleanguys | adrunners | tokenrocket | ejar | boook |
|---|---|---|---|---|---|---|---|---|---|---|
| In-house e-signature everywhere | Signing session (typed/drawn, initials clearable), code optional, certified copy, signature lines; no paper for anyone | `f/signing`, `s/signing/{certified,content,prepare}.ts`, `api/sign/prepare`, mig `0154`, `0186`, `0193`, `0720`, `0790` | G | Y | Y | Y | Y | Y | Y | Y |
| Sign links and sign-now | Token sign pages for agreement, driver, owner; staff "sign now" on the spot | `/sign/agreement/[token]`, `/sign/driver/[token]`, `/sign/owner/[token]`, `/admin/bookings/[number]/sign-now`, `s/sign-requests.ts` | G | Y | Y | Y | Y | Y | Y | Y |
| Agreement generation, versions, wording per booking | Agreements generated from data, every box filled, editable clause wording per booking, amended without re-sign, version links | `s/agreements/{bundle,versions}.ts`, `s/agreement-auto.ts`, `api/jobs/agreements`, `api/agreement-version/[token]/[which]`, mig `0154`, `0178`, `0198`, `0542` | A | Y | A (supplier/brand terms) | A (service terms) | A (ad terms) | A (SOW) | A | A |
| Second (partner) agreement | Agreement of the insurer-of-record partner filled and signed per booking | `f/blindspot`, `api/staff/blindspot/[booking]`, mig `0127`, `0544` | S | N | N | N | N | N | N | N |
| Supplier agreement set | Enrollment, flat-rate, fleet lease, title holding, referral override, co-signer; per item schedules | `f/owner-agreement(s)`, `docs/source/v2_*.md`, `web/scripts/gen-owner-agreements.mjs`, mig `0205`, `0640`, emails `owner_agreement_*`, `owner_cosigner_sign` | A | N | A (supplier agreement) | A (subcontractor) | A (distributor) | N | A (lister terms) | A (management agreement) |
| Staff agreements auto | Per-person staff agreement generated, sent when profile complete, retry | `f/person-agreements`, `s/staff-agreement-auto.ts`, `web/scripts/gen-person-agreements.mjs`, mig `1060`, `2470`, `docs/source/va_agreement.md` | G | Y | Y | Y | Y | Y | Y | Y |
| Paper signature fallback (refused) | Paper signatures recorded only with reason; refused first | mig `0044`, `0790` | G | Y | Y | Y | Y | Y | Y | Y |
| Document store | Documents per person/booking/item, review queue, signed links, expiries, document due emails | `f/documents`, `s/files.ts`, `app/*/documents/[id]`, mig `0001`, `0032`, emails `owner_document_due`, `staff_expiry_watch` | G | Y | Y | Y | Y | Y | Y | Y |
| Government forms filler | Official PDFs fetched, XFA/AcroForm mapped, filled, editable per box, signed on screen (signature kept beside the form) | `f/official-forms`, `s/government-forms.ts`, `web/scripts/forms-*.mjs`, `wf/forms-fetch.yml`, `docs/forms/official-forms.json`, mig `0047`, `0122`, `0822`, `0870`, `1000` | A | A (corporate filings) | N | N | N | N | N | A (STR licence forms) |
| Forms drafts | Any form saved as draft as typed | mig `0022`, `0094` | G | Y | Y | Y | Y | Y | Y | Y |
| Legal texts for lawyer | Collect legal texts for review | mig `0051`, `0053` | G | Y | Y | Y | Y | Y | Y | Y |
| Incident card (printable + digital) | Printed card with QR in every car, digital card in the portal | `f/incident-cards`, `app/incident`, `/admin/vehicles/incident-cards`, mig `0813`, `1150` | S | N | N | N | N | N | A (item care card) | A (house manual QR) |

## 19. Identity verification

| Process | What it does | Key files | Type | almash | zillions | cleanguys | adrunners | tokenrocket | ejar | boook |
|---|---|---|---|---|---|---|---|---|---|---|
| ID/licence upload + read | Licence photo read on upload (any format incl. HEIC/PDF), checks, main driver | `f/licence`, `s/licence-read.ts`, `sa/driver-licence.ts`, `/account/bookings/[number]/verify`, mig `0602` | A | A (hub KYC) | N | N | N | A (KYC) | Y | Y |
| Identity review queue | Approve/reject with counts, by Admin, Sales, field staff | `/staff/verify/[number]`, mig `0162`, `0169`, `0780`, emails `renter_identity_*`, `staff_identity_review` | A | A | N | N | N | A | Y | Y |
| Additional drivers | Driver links, each driver verified and signs | `s/portal/driver-links.ts`, email `renter_driver_link` | S | N | N | N | N | N | A (co-renter) | A (additional guests) |
| Renter details completion | Renter completes missing agreement details, DOB | mig `0195`, `1110` | A | N | N | N | N | A | Y | Y |
## 20. Field operations and service delivery

| Process | What it does | Key files | Type | almash | zillions | cleanguys | adrunners | tokenrocket | ejar | boook |
|---|---|---|---|---|---|---|---|---|---|---|
| Field jobs | Jobs (delivery, pickup, return, cleaning, inspection) created from bookings, belong to shifts not people, auto-assign only to academy-passed staff on a planned shift | `f/field`, `/admin/field-jobs`, `/staff/field/jobs/[id]`, mig `0006`, `0020`, `0880`, `1051`, emails `staff_field_job_*` | A | N | A (production/shipping jobs) | Y (crew jobs) | Y (distribution runs) | N | A (inspections) | Y (turnovers) |
| Handover (check-out/check-in) | One-screen pickup/return: licence approved, agreement signed, photos (many at once, angle tags, who took them), odometer + fuel from dashboard photo; handover essentials as hard gate; Admin override | `f/handover`, `/admin/bookings/[number]/handover/[job]`, `api/handover-photo`, `api/handover/dash-read`, mig `0130`, `0263`, `0545`, `0549`, `0740`, `0770`, `0910` | A | N | N | A (before/after job photos) | A (proof of delivery photos) | N | Y | Y (check-in/out inspection) |
| Self check-in / checkout | Renter does own check-in/checkout with photos, no time window | `/account/bookings/[number]/{pickup,checkout,condition-report}`, `sa/self-handover.ts`, mig `0545`, `0844` | A | N | N | N | N | N | Y | Y (self check-in) |
| Condition reports | Check-out/check-in report with photos, findings, damage found email | `/admin/bookings/[number]/report`, emails `staff_return_findings`, `renter_damage_found` | A | N | A (QC report) | Y | A | N | Y | Y |
| Returns and overdue | "I've returned the car" form, overdue escalation, late return notices (first, final), grace, late fee, "returning now", tracker at return place stops chase; close ended trips | `f/returns`, `f/past-trips`, `/returned/[token]`, mig `0532`, `0480`, `0970`, `1063`, emails `renter_late_return_*`, `staff_late_return_alert` | A | N | A (late payments/returns of samples) | N | N | N | Y | Y (late checkout) |
| Daily checks | Daily operational checklist for staff | `/staff/checks`, mig `0006` | G | Y | Y | Y | Y | Y | Y | Y |
| Field shifts and picker | Published slots, claim/give up/swap shifts, field today list for office | `f/staff-schedule`, `/staff/field/shifts`, mig `0931`, `1770`, `2250` | G | Y | Y | Y | Y | Y | Y | Y |
| Clock in/out with location | Phone location asked at clock-in/out | `f/staff-clock`, mig `0881`, `1061` | G | Y | Y | Y | Y | Y | Y | Y |
| Field pay and spending | Pay class rules, field hours, field pay CSV, field spending (expenses), cash handling | `f/field-pay`, `s/field-finance.ts`, `/admin/money/field-pay`, `/staff/field-spending`, mig `0151`, `0165` | A | Y | A | Y | Y | A | A | Y |
| Field help and referrals | Field help with booking, sign; field staff refer customers and sell | `/staff/field/{help,referrals,sales}` | A | N | A | Y | Y | N | A | A |
| Incidents and accidents | Incident types (late, accident, theft, damage, breakdown), report an accident from the portal with media, breakdown help, incident updates to supplier | `/account/incident`, `/account/bookings/[number]/accident-card`, `f/accident-card`, `api/accident-media`, `/admin/incidents`, mig `0008`, `0912`, emails `renter_accident_instructions`, `renter_breakdown_help`, `owner_incident_*`, `staff_incident_reported` | A | N | A (order issues) | A (job incidents) | A | N | Y | Y |
| Damage and claims | Damage costing, per-claim ledger, claim files from the connector, total loss, shareholder split | `/admin/damages`, mig `0008`, `1873` | A | N | A (reprint claims) | A (damage claims) | N | N | Y | Y |
| Tolls, tickets, fines | Logged one by one or by statement import, read from file, matched to who had the item, charged/billed/forwarded; toll profiles; named to authority | `f/tolls`, `/admin/tolls/*`, `api/staff/toll-read/[id]/file`, mig `0009`, `0021`, `0042`, emails `owner_toll_ticket`, `staff_toll_ticket_*`, `renter_named_to_authority` | S | N | N | N | N | N | A (fines on items) | A (noise/parking fines) |
| Maintenance tracker | Per-item service history, next service by km/date, owner sees km and next service | `f/maintenance`, `/admin/maintenance`, mig `0089`, `2740` | A | N | A (equipment maintenance) | A (equipment) | N | N | A | Y (property maintenance) |
| GPS tracker dashboard | Fleet tracking map, pairing, ingest, tracker fee from install, simulator | `f/tracking`, `f/tracker-product`, `s/tracker.ts`, `api/tracker/ingest`, `/admin/vehicles/tracking`, `web/scripts/tracker-sim.mjs`, mig `0400`, `0239` | S | N | N | A (crew vehicles) | A (distributor tracking) | N | A | N |
| Supplier handoffs | Item picked up from / returned to its owner, documented with photos | mig `0546` | A | N | A | N | N | N | Y | Y |
| Vehicle disable | Disable a car (with approval) and notify renter | emails `renter_vehicle_disabled`, `staff_disable_approval_needed` | S | N | N | N | N | N | A | A |
| Fuel shortfall | Auto-charged at checkout | mig `1402` | S | N | N | N | N | N | N | N |

## 21. Supply side: owners, suppliers, onboarding

| Process | What it does | Key files | Type | almash | zillions | cleanguys | adrunners | tokenrocket | ejar | boook |
|---|---|---|---|---|---|---|---|---|---|---|
| Supplier application | Apply form saved as typed, resume link, approval/decline/info requested emails | `/list-your-car/apply`, `app/list-your-car/apply/resume`, `/admin/applications`, `sa/apply.ts`, mig `0022`, `0344`, emails `owner_application_*` | A | N | A (supplier/brand apply) | A (subcontractor apply) | A (distributor apply) | N | Y (lister) | Y (property owner) |
| Onboarding checklist | One checklist for supplier, staff and Admin; photos changeable; onboarding estimates | `f/onboarding`, `s/onboarding.ts`, mig `0022`, `0821`, `0823`, email `owner_onboarding_steps` | A | N | A | A | A | N | Y | Y |
| Supplier added alone, draft items | Owner added without application; item before its ID is known | mig `0264` | A | N | A | N | N | N | Y | Y |
| Add items (VIN first, VIN list, permit photo, Drive import) | VIN decoded into everything, VIN by camera/barcode, list of VINs, permit read, car defaults, seats, registration | `f/supply`, `f/vin`, `i/vin.ts`, `/admin/vehicles/new`, `/admin/owners/add-car`, mig `0082`, `0087`, `0237`, `0290`, `0350`, `0560`, `0824` | S | N | A (product SKU import) | N | N | N | A (item quick add) | A (address-first property add) |
| Supplier terms per item | Negotiated terms per owner and per item with effective dates, terms follow current owner, reason | `f/terms`, mig `0067`, `0135`, `0820` | A | N | A | A | A | N | Y | Y |
| Fleet supplier route | Partner fleets apply as fleet suppliers | mig `0710` | A | N | A (wholesale suppliers) | N | N | N | A (rental shops) | A (property managers) |
| Partner rental companies | A partner's whole fleet, partner rates, partner agreement, discount kickback | `f/partner`, `/admin/partners`, mig `0093`, `0105`, `0361` | A | N | A (white-label brands) | N | N | N | A | A |
| Move item to another owner | Transfer item ownership with history | mig `0240` (guides), `0820` | A | N | N | N | N | N | Y | Y |
| Owner exit, buyout, mode change | Exit notice, completion, mode change notice | mig `0002`, emails `owner_exit_*`, `owner_mode_change_notice`, `staff_exit_notice_received` | A | N | A | N | A | N | Y | Y |
| Supplier visibility rules | Hide revenue until revealed; only insurance replacements hidden; owner revenue switch; hidden off calendar | mig `0156`, `0791`, `2371`, `2480`, `2610` | S | N | N | N | N | N | A | A |
| Profit extras for supplier | Repair costs and kickbacks shown to owner when switched on | `f/profit-extras`, mig `0581` | A | N | A | N | N | N | A | Y |
| Owner referral links | Owners refer owners for a share of management fee + read-only view | mig `0543`, `/owner/referral-agreement/[id]` | A | N | A | N | A | N | Y | Y |
| Registry visits / gov forms for supplier | ServiceOntario forms for owners; registry visit email | emails `owner_registry_visit`, `owner_form_*`, `/owner/documents/*` | S | N | N | N | N | N | N | A (STR registration) |
| Listing pipeline | Listing submitted, reviewed, similarity check, published by itself, photos needed, primary photo exterior | `f/listing`, `s/listing-worker.ts`, `api/jobs/listing`, `/admin/listings`, mig `0032`, `0040`, `0070`, `0236`, `0432`, `0521`, `2690`, emails `staff_listing_*`, `owner_vehicle_listed` | A | N | A (product listing) | A (service listing) | A (slot listing) | N | Y | Y |
| Listing photo studio | Upload any order, cut-out, studio framing, showroom (real photographed rooms), model name lettering on cover only, enhance, plates covered automatically, plate editor, missing angle generation, redo with Gemini | `f/listing/{worker,showroom,flyer,Cover,plate-auto-view,photo-sort}.ts*`, `s/{listing-photos,car-photos}.ts`, `api/listing/{cutout,plate,upload}`, mig `0566`, `0567`, `0568`, `0660`, `0700`, `0990`, `1050`, `1054`, `1056`, `2200`, `2372`, `2400`, `2440`, `2450`, `2530` | A | N | Y (product mockup studio) | A (before/after) | A | N | Y | Y |
| Drive photo import | Import photos from a public Google Drive link in bulk | `s/drive-import.ts`, `api/jobs/drive-import`, `/admin/vehicles/import-photos`, mig `0760` | G | Y | Y | Y | Y | Y | Y | Y |
| Sample items + sample photos | Placeholder items/photos until real ones; generators | `/admin/vehicles/samples`, `web/scripts/gen-sample-*.mjs`, `app/sample-photos/studio/*`, mig `0035`, `0065` | A | N | A | A | A | A | A | A |
| Turo/marketplace import | Marketplace booking emails matched to items (Gmail script, inbound), quiet alerts | `f/turo`, `/staff/turo`, `scripts/turo-gmail.gs`, `api/inbound/turo`, `api/jobs/turo-rematch`, mig `0063`, `0088` | S | N | A (Etsy/Shopify order mails) | N | N | N | A | A (Airbnb mails) |

## 22. Finance and accounting

| Process | What it does | Key files | Type | almash | zillions | cleanguys | adrunners | tokenrocket | ejar | boook |
|---|---|---|---|---|---|---|---|---|---|---|
| Supplier fee invoices | One invoice per item, first/last month (1.5 months option), late fees, arrears, voids, upfront invoice, registration fees | `f/owner-billing`, `/owner/invoices`, `/admin/invoices`, mig `0007`, `0067`, `0077`, `0874`, emails `owner_invoice_*`, `owner_fee_invoice`, `owner_in_arrears` | A | N | A | A | A | N | A | Y |
| Supplier statements | Monthly statement per supplier, PDF by email, periods, ties to invoices, not-yet-collected line, approval | `s/statement-mail.ts`, `/owner/statements`, `/admin/statements`, `api/jobs/statements`, mig `0007`, `0039`, `0281`, `1155`, `1702`, emails `owner_statement_ready`, `staff_statements_ready_for_approval` | A | N | Y | A (subcontractor) | Y (distributor) | N | Y | Y |
| Automatic monthly debit (PAD) | Pre-authorized debit run, return checks, missed debit recovered from next statement, fees from statement instead, debit amounts explained | `supabase/functions/owner-debit`, `/admin/debits`, mig `0037`, `0038`, `0056`, `0204`, `0584`, `0871`, emails `owner_debit_*`, `owner_pad_confirmed`, `staff_owner_debit_*` | A | N | A | N | A | N | A | Y |
| Payouts | Payouts to suppliers; flat monthly per item; charges deducted from payouts; payouts due | `/admin/payouts`, `/owner/payouts`, mig `0196`, `0238`, emails `owner_payout_sent`, `staff_payouts_due` | A | N | Y | A | Y | N | Y | Y |
| Booking split | Revenue split per booking between company and supplier | mig `0007` | A | N | Y | N | A | N | Y | Y |
| Company monthly statement | Company's own monthly statement and reports | `/admin/reports`, `/admin/money`, mig `0037`, `docs/source/owner_billing_spec.md` | G | Y | Y | Y | Y | Y | Y | Y |
| Reconciliation | Payment-step ledger, reconciliation view | `s/money-steps.ts`, `/admin/reconciliation`, `/staff/reconciliation` | G | Y | Y | Y | Y | Y | Y | Y |
| Expenses | Company expenses log | `/admin/expenses` | G | Y | Y | Y | Y | Y | Y | Y |
| Kickbacks and repair costs in profit | Profit numbers per item, per supplier, company | `/admin/money/kickbacks`, `api/staff/profit-extras`, mig `0581` | A | Y | A | A | A | A | A | A |
| Customer invoices | Invoices for customers, new invoice, invoices for unreturned | `/admin/invoices/new`, mig `1108` | G | Y | Y | Y | Y | Y | Y | Y |
| Insurer billing | Rate sheets per insurer and class, extra fees, adjusters, invoices, export | `f/insurers`, `/admin/insurers`, `/admin/insurer-invoices`, mig `0163`, `0191`, `0234`, emails `insurer_invoice`, `staff_insurer_invoice_due` | S | N | N | A (insurance claim billing) | N | N | N | N |
| Partner invoices | Invoices to partners for kickback on claim/towing/storage money and funds they send | `f/partner-invoices`, `api/partner-invoice/[token]`, `api/staff/partner-invoice`, mig `0547`, email `partner_invoice` | A | A | A | A | A | A | A | A |
| Franchisor monthly | Monthly franchisor report | mig `0006` | S | N | N | N | N | N | N | N |
| Finance model sheets | Live company model spreadsheet, Excel/PDF export | `f/finance-model`, `s/finance-model.ts`, `/admin/money/model`, `app/admin/money/model/excel`, mig `0420` | A | Y | A | A | A | A | A | A |
| Fee audit at deploy | Fee table consistency checked on deploy | `scripts/deploy/fee-audit.sh` | A | N | A | A | A | A | A | A |

## 23. Investors

| Process | What it does | Key files | Type | almash | zillions | cleanguys | adrunners | tokenrocket | ejar | boook |
|---|---|---|---|---|---|---|---|---|---|---|
| Investor register + contracts | Investors, contracts, Schedule A tranches, lockup, monthly returns (paid or reinvested), elections, redemptions; Admin adds an investor | `/admin/investors`, mig `0010`, `0210`, `docs/source/v2_investment.md`, emails `investor_*` | A | Y | A | N | N | A | A | A |
| Investor deck | Web deck with live figures, calculator, pitch terms, Admin preview, forbidden-number rule | `f/deck`, `/investor/deck`, `/admin/investors/deck`, mig `0083`, `0851` | A | Y | A | N | N | A | A | A |
| Live model sheets | Fund-a-car sheet etc., defaults in settings, Excel/PDF | `f/investor-model`, `s/investor-model.ts`, `/investor/model`, mig `0420`, `1850` | A | Y | A | N | N | A | A | A |
| Investor statements + docs + signing | Statements per year, documents, sign | `/investor/statements`, `/investor/sign`, `app/investor/statements/year/[year]` | G | Y | Y | N | N | Y | Y | Y |
| Investor updates | Updates feed built from release notes | `/investor/updates`, mig `0580` | G | Y | Y | N | N | Y | Y | Y |

## 24. Partners and referral

| Process | What it does | Key files | Type | almash | zillions | cleanguys | adrunners | tokenrocket | ejar | boook |
|---|---|---|---|---|---|---|---|---|---|---|
| Referral partners | Body shops, tow trucks, brokers refer customers; commission % or flat, sourced-by staff credit, partner flyer, portal link, partner pages | `f/referral`, `f/referral-agreement`, `/admin/referral-partners`, `app/admin/referral-partners/[id]/flyer`, `/partners/body-shops`, `/partners/tow-trucks`, mig `0164`, `2361`, `2424` | A | Y | A (resellers, agencies) | A (realtors, property managers) | A (print shops) | A (KOLs, launchpads) | A (influencers) | A (local agents) |
| Partner widget and feed | Embeddable widget, partner inventory feed | `app/partner-widget/[partner]`, `app/partner-feed/[partner]`, `s/partner-feed.ts` | A | N | Y | A | A | N | Y | Y |
| Channel partners (distribution) | Settings > Channel partners with keys | `f/channel`, `/admin/settings/partners` | A | N | A | N | N | N | A | A |
## 25. Hiring and HR

**Build for Almash: every row** (one careers site per brand or one Almash careers hub; one academy with a shared core path plus brand paths).

| Process | What it does | Key files | Type | almash | zillions | cleanguys | adrunners | tokenrocket | ejar | boook |
|---|---|---|---|---|---|---|---|---|---|---|
| Careers site + applications | Roles, apply form, location rules (abroad vs in-person), screening questions per role, knockouts (spoken English, experience), firm rate confirmation | `/careers`, `/careers/[slug]/apply`, `f/careers`, `s/careers.ts`, mig `0173`, `0179`, `0180`, `0219`, `1067`, `docs/source/va_hiring_package.md` | G | Y (one hiring hub) | Y | Y | Y | Y | Y | Y |
| Scoring and stages | Score against a rubric, stages, decisions, decision emails sent together, referred candidates | `/admin/hiring`, `sa/hiring.ts`, mig `0173`, `0226`, emails `applicant_*` | G | Y | Y | Y | Y | Y | Y | Y |
| Interview booking | Slot booking (DST-safe), no invite without open call time, phone for in-person roles / video for remote, one-click confirm, reminders (text only where possible), no-show, new times | `/careers/book/[token]`, `/careers/book/[token]/confirm`, mig `0179`, `0189`, `0199`, `0211`, `0229`, `1068`, `2590` | G | Y | Y | Y | Y | Y | Y | Y |
| Google Meet interviews | Admin connects Google Calendar; each booked call gets a Calendar event with a Meet link | `f/meet`, `s/meet/google.ts`, `api/google/calendar/*`, `api/jobs/meet`, mig `2303` | G | Y | Y | Y | Y | Y | Y | Y |
| AI interviews | Recorded video answers per question, microphone check, scored per answer /10, pass = avg 7+ none under 5 + good English, decides by itself, instant hire for Sales only, others invited to book a call | `/careers/interview/[token]`, `s/interviews.ts`, `api/jobs/interviews`, mig `0380`, `0585`, `2590`, `2672`, `2680`, `2695`, `ch/11-06-interview-microphone.md` | G | Y | Y | Y | Y | Y | Y | Y |
| One-step Hire | Hire does invitation, agreement, access, academy and alert in one step from any stage | `s/hire.ts`, `s/invite.ts`, mig `0730`, `0970` | G | Y | Y | Y | Y | Y | Y | Y |
| Staff onboarding gate | In order, no grace: academy passed, agreement signed, WhatsApp groups joined (checkbox per group), approved; no working access until done; profile complete triggers agreement | `f/staff-onboarding`, `/staff/welcome`, `sa/welcome.ts`, mig `1060`, `1151`, `1154`, `2251`, `2373`, `2470`, email `staff_agreement_reminder` | G | Y | Y | Y | Y | Y | Y | Y |
| Academy | Path per function, sections, lessons as browser-made videos (now MP4/WebM files), quizzes (80-90%), gate for all staff, Admin editor, progress, welcome and waivers | `f/academy`, `s/academy.ts`, `/admin/academy`, `/staff/academy`, `api/academy/video`, mig `0207`, `0208`, `0731`, `0802`, `0840`, `0842`, `2301`, `2151` | G | Y (core + brand paths) | Y | Y | Y | Y | Y | Y |
| Townhall | Weekly deck built from the week's live data (performance, releases, fleet, staff, sales leaderboard, finances), notes per slide, 30-minute run, ICS, reminders (day before, morning, 1 h, 15 min), join link, countdown card, missed warning | `f/townhall`, `/admin/townhall`, `/staff/townhall`, `api/townhall-ics`, `api/townhall-join`, mig `1062`, `1068`, `1505`, `2590` | G | Y (group townhall, per-brand slides) | Y | Y | Y | Y | Y | Y |
| Schedules | Default schedule per role and per person; on duty, lateness; field today for office | `f/staff-schedule`, `/admin/schedules`, `/staff/schedule`, mig `1502`, `2250` | G | Y | Y | Y | Y | Y | Y | Y |
| Clock, breaks, inactivity | Office staff clock in/out, start/end break with timer, break reminder, idle tracking and warning; timesheets | `f/staff-clock`, `/admin/timesheet`, `/staff/timesheet`, `/staff/hours`, mig `1061`, `1800`, email `staff_inactivity_warning` | G | Y | Y | Y | Y | Y | Y | Y |
| Role KPIs + scorecards | Weekly KPIs per role from settings; scorecard per person; Admin sees all | `f/kpis`, `/admin/kpis`, `/staff/scorecard`, `/admin/staff/[id]/scorecard`, mig `1504` | A | Y | A | A | A | A | A | A |
| Payroll | Bi-weekly payroll for salaried and field staff, pay periods, pay details step, pay statement email | `f/payroll`, `/staff/payroll`, `sa/staff-pay.ts`, mig `0931`, `1503`, email `staff_pay_statement` | G | Y (group payroll) | Y | Y | Y | Y | Y | Y |
| Commissions | Rates by function, Sales-only commissions, add-on commission, owner-recruitment commission, approval and paid emails | `/admin/money/commissions`, `/staff/my-sales`, mig `0058`, `0059`, `0340`, `1109`, `2330`, emails `staff_commission_*` | A | Y | A | A | A | A | A | A |
| Staff gamification | Sales leaderboard (dashboard, Live, townhall), KPI scorecards, academy scores; no staff points/badges/challenges exist (gap) | `f/sales-leads/SalesDashboard.tsx`, `f/kpis` | G | Y (add points/challenges) | Y | Y | Y | Y | Y | Y |
| Team group messages | Team-wide announcement email | email `staff_team_group` | G | Y | Y | Y | Y | Y | Y | Y |
| Staff list and per-person pages | Staff, per-person sales, scorecard | `/admin/staff`, `/admin/staff/[id]/sales` | G | Y | Y | Y | Y | Y | Y | Y |
| Who has not signed | Staff agreements waiting list | `f/manual` | G | Y | Y | Y | Y | Y | Y | Y |

## 26. Staff productivity, help and guides

| Process | What it does | Key files | Type | almash | zillions | cleanguys | adrunners | tokenrocket | ejar | boook |
|---|---|---|---|---|---|---|---|---|---|---|
| To do (tasks) | Auto tasks per person/team that close themselves when the condition is met; counts lines; Your teams; queue hygiene (no duplicates, overdue sorted) | `/admin/tasks`, `/staff/tasks/[id]`, mig `0020`, `0235`, `0320`, `0325` | G | Y (combined To do) | Y | Y | Y | Y | Y | Y |
| Guided actions | Every recurring task prompted to the right person in a pre-filled pop-up on Today and on the record | `sa/guided.ts`, mig `0078`, `ch/10-21-guided-actions.md` | G | Y | Y | Y | Y | Y | Y | Y |
| Approvals | Approval-needed queue with guard limits | email `staff_approval_needed`, mig `0012` | G | Y | Y | Y | Y | Y | Y | Y |
| Unanswered | Customer messages waiting for reply, call-backs first | `f/unanswered`, `/admin/unanswered`, mig `1061`, `2321` | G | Y | Y | Y | Y | Y | Y | Y |
| Activity log | One timeline per person: messages, calls, chats, site usage, history | `f/activity`, `api/staff/activity`, mig `0850` | G | Y | Y | Y | Y | Y | Y | Y |
| Admin logs | Email/text log, job logs | `/admin/logs` | G | Y | Y | Y | Y | Y | Y | Y |
| "Stuck?" help | Detects someone stuck on a page and offers the guide chapter and academy lesson | `f/help`, `api/help`, mig `0510` | G | Y | Y | Y | Y | Y | Y | Y |
| User guides that update themselves | Per-portal guides from content JSON, screenshots retaken after deploys, one version per run, AI rewrite, PDFs stored, generated chapters per migration, change-guide check | `f/guides`, `s/guides.ts`, `docs/guides/{content,src,pdf,portal-facts.md}`, `web/scripts/{guide-*,guides-pdf,seed-guides,portal-facts}.mjs`, `wf/guides.yml`, `guides-pdf.yml`, `api/jobs/guide-*`, `app/guide-pdf/[portal]`, `/admin/settings/guides`, mig `0044`, `0049`, `0050`, `0055`, `0059`, `0168` | G | Y | Y | Y | Y | Y | Y | Y |
| Bug reports | Staff report with description, severity, page, context, last 50 console errors (redacted), screenshots; triage statuses; release that fixed it | `f/bug-report`, `api/bug-report`, `/admin/bug-reports`, `/staff/bug-reports`, mig `2340` | G | Y | Y | Y | Y | Y | Y | Y |
| View-as and portals list | Admin opens any person's portal; Portals page | `/admin/portals` | G | Y | Y | Y | Y | Y | Y | Y |
| Admin overview | Company overview figures | `/admin/overview` | A | Y | A | A | A | A | A | A |
| Similar items check | Duplicate/similar listing detection | `/admin/similar-cars`, mig `0040`, `0041` | A | N | A | N | N | N | Y | Y |
| New-request pulse | Toast with pulse when a new request comes in | mig `1055` | G | Y | Y | Y | Y | Y | Y | Y |

## 27. Native apps and devices

| Process | What it does | Key files | Type | almash | zillions | cleanguys | adrunners | tokenrocket | ejar | boook |
|---|---|---|---|---|---|---|---|---|---|---|
| Store app (Capacitor) | iOS/Android shell around the site, native camera and push bridge, store listings, build workflow | `apps/carmacars/`, `wf/apps.yml`, `docs/apps/`, `l/native/`, mig `0390` | A | A (one staff app for all brands) | A | A (crew app) | A | N | A | A |
| Field staff manifest | Separate installable field app | `app/staff/field/manifest.webmanifest`, `web/scripts/gen-field-icons.mjs` | A | N | A | Y | Y | N | A | A |
| Camera + barcode in browser | VIN barcode scan in browser, camera capture | `f/vin`, `l/native/camera.ts`, mig `0560` | A | N | A (barcode SKU) | N | N | N | A | N |

## 28. Testing and quality

| Process | What it does | Key files | Type | almash | zillions | cleanguys | adrunners | tokenrocket | ejar | boook |
|---|---|---|---|---|---|---|---|---|---|---|
| E2E (Playwright) | 141 specs at 375 and 1440 with axe, every portal and role | `web/tests/e2e/`, `web/playwright.config.ts` | G | Y | Y | Y | Y | Y | Y | Y |
| Crawl as every role | Broken page and console error crawl per role | `web/tests/lint/{crawl,crawl-roles}.mjs` | G | Y | Y | Y | Y | Y | Y | Y |
| Unit tests (Vitest) | Next to code, incl. guards, money math, deploy scripts | `**/*.test.ts` | G | Y | Y | Y | Y | Y | Y | Y |
| Lighthouse | Performance/accessibility budget | `web/tests/lint/lighthouse.mjs` | G | Y | Y | Y | Y | Y | Y | Y |
| Link check, SEO audit, copy lint, email DB check | Lint crawlers | `web/tests/lint/*` | G | Y | Y | Y | Y | Y | Y | Y |
| Screenshot + overflow tools | Shots and overflow scanner | `web/tests/tools/{shots,overflow}.mjs` | G | Y | Y | Y | Y | Y | Y | Y |
| Flaky = failure, no focused tests | Policy | `docs/engineering-rules.md` | G | Y | Y | Y | Y | Y | Y | Y |
| Test data rules | Only `example.test` addresses, no real people | `web/tests/fixtures/` | G | Y | Y | Y | Y | Y | Y | Y |

## 29. Self-healing, auto-repair and watchdogs (complete list)

**Build for Almash: every row** (one watchdog set at the hub, per-brand signatures).

| Watchdog / auto-repair | What it detects and does | Key files |
|---|---|---|
| Self-heal runbook signatures | `api_down` (reboot, 6 h cooldown, after 3 runs), `site_down` (wait, escalate 30 min), `site_db_down` (wait, escalate 45 min), `site_slow` (wait), `schema_behind` (wait for deploy), `email_capped` (wait, outbox paces), `server_disk` (apply retention), `backup_failed` (dispatch backup), `cron_failed` (rerun failed jobs once), `cert_site`, `cert_api` (wait/reboot proxy); ledger; GitHub issue for unknown | `.github/self-heal/{runbook.json,heal.mjs}`, `l/self-heal/decide.ts`, `wf/self-heal.yml` |
| VPS health (5 min) | Site, DB, auth, storage, functions, disk | `wf/vps-health.yml`, `infra/vps/health/` |
| In-DB site check + job failure email | pg_net page checks; failing scheduled job named with last error, emails only when it keeps failing | mig `0062`, `0075`, `0104` |
| Data health nightly | Stuck records, duplicates, orphans, test leakage: fixed or reported | mig `0441` |
| Tasks close themselves | Tasks whose condition is met close | mig `0235` |
| Outbox stale + backlog release | Old queued emails expired; held backlog released gradually | mig `0601`, `0530`, `0583` |
| Usage guard + degrade | Usage over thresholds degrades features, serves saved copies | mig `0080`, `1860` |
| Client errors | First crash of a kind per day opens an Admin item; stale chunk reload | mig `0433`, `l/chunk-guard.ts` |
| Request failure retry | Failed request kept and retried once by itself | mig `2670` |
| Photos stuck in processing | Photos reach site from the original when the service is busy, redone later | mig `2372`, `2450` |
| Missed debit recovery | Missed owner debit recovered from next statement | mig `0871` |
| Expired holds fallback | Extended-auth fail places usual hold | mig `2650` |
| Calendar feed recovery | Failing iCal feed alerts and recovers | mig `0062` |
| Email provider fallback | Next sender takes over when one cannot send | mig `2570`, `2600` |
| SES suppression | Bounces/complaints suppressed | mig `2630` |
| Account merge | Duplicate persons merged by themselves | mig `0955` |
| Deploy self-check | Failing key pages fail the deploy; rollback workflow | `web/scripts/verify-live.mjs`, `wf/worker-rollback.yml` |
| Backups restore-tested | Nightly restore + weekly PITR test | `wf/backup.yml`, `wf/vps-backup.yml` |
## 30. Build for Almash: summary of what the user asked to have everywhere

- **Phone stack on one shared number** (section 10 + 10b): caller pop-up with brand pill and brand record card, brand-specific Call helper scripts and FAQ/objection answers, notes tagged by brand, after-call summaries, missed-call tasks routed by brand, shared inbox with brand tags, per-brand SMS signatures and opt-outs, Twilio bridge with a brand whisper, Quo contacts with brand suffix, recording notice.
- **Signals and leads** (section 12): beacon, 29 visitor signals with brand-specific rules, likelihood score, signal alerts, one-click actions, person timeline across every channel, intent score, claims/holds/bulk assign/outcomes, auto leads, unassigned alerts, one cross-brand lead inbox at the hub. Build a single **risk panel** per person (does not exist in CarmaCars as one thing).
- **Self-heal and watchdogs** (section 29) at the hub, one runbook with per-brand signatures.
- **Staff gamification**: reuse the Sales leaderboard, KPI scorecards and townhall; points, badges and challenges must be built new (none exist).
- **Everything marked G** in sections 1 to 9, 11, 13 to 15, 25 to 29 belongs in the shared Almash platform layer.

## Gaps vs platform-catalog.md

The old catalog (~216 items) is missing, under-describes or mislabels the following. Each is in the tables above.

### Missing entirely
1. Owner-steps annotation on every deploy (mig `0321`, `scripts/deploy/owner-steps.sh`).
2. VPS ops workflow and server helper scripts as named operations (`wf/vps-ops.yml`, `infra/vps/scripts/*`).
3. Self-heal's actual signature list (api_down, site_down, site_db_down, site_slow, schema_behind, email_capped, server_disk, backup_failed, cron_failed, cert_site, cert_api) and its actions.
4. Events core `app.emit_event` as the hub every notification and alert hangs off (mig `0017`).
5. Status-transitions engine as a generic lifecycle tool (mig `0011`), not only as a guard.
6. `pg_safeupdate` rule (mig `0194`, `2254`).
7. Data retention purge job (`api/jobs/purge`, mig `0071`, `0121`) and 13-month visit retention.
8. Self-serve account deletion (mig `0390`, `sa/account-deletion.ts`).
9. Admin access only by allow-listed addresses; "an Admin is only an Admin" (mig `0054`, `0882`).
10. SSRF guard on partner feeds and photo URLs.
11. Signed document links `/d/<token>` and signed file routes.
12. Session cookie compatibility and edge session refresh (`l/auth/session-cookie.ts`, `edge-refresh.ts`).
13. Change own sign-in email (mig `0742`); phone saved without SMS for staff abroad (mig `0843`); security notice emails.
14. Caller pop-up internals: `caller_live` polling, booking/balance/deposit/waiting-on card, 3-minute after-call window, logged opening outside window (mig `0800`).
15. Renter notes (append-only, Admin removal with reason) (mig `0800`).
16. **Call helper**: greetings by caller kind, situation scripts, searchable FAQ/objection answers, live policy tokens, Admin editor, minimize-to-chip behaviour (mig `2720`, `2721`).
17. Missed-call task and optional text-back; missed call becomes a lead (mig `0085`, `0950`).
18. Customer phone masking for Sales with audited reveal (mig `0970`).
19. Call lanes (Fleet lane vs customer service) (mig `0970`).
20. Lead hold for customer service/Fleet on a call (mig `2320`).
21. Quo deep links Call/Text with `from=` (`f/phone/quo-links.ts`).
22. Recording of Twilio calls with no caller notice (flag for Almash) (mig `1880`).
23. Lead claims with timers, extension, max live claims, Next lead, outcomes, 60-day won attribution (mig `0950`); bulk assignment (mig `2411`).
24. One-click visitor actions (invite to chat, single-use code, assign, suggest similar) and per-item "most compared" (mig `0086`).
25. Sales leaderboard (dashboard, Live, townhall) and the fact that no staff points/badges/challenges exist.
26. Risk-style flags as a set (licence checks, unverified banner, card network refusal, debit override, deposit guard, similarity) and the absence of one risk score.
27. Places gazetteer pipeline and ODbL `/place-data` page (mig `0095`, `web/scripts/places`).
28. `llms.txt` / `llms-full.txt` for AI answer engines.
29. Google Business Profile review sync via OAuth (`s/reviews/google.ts`); review pre-ask on last full day (mig `1870`).
30. Comeback emails (1 week, 1 month); chat transcript email; team group email; owner weekly summary.
31. Per-person staff digest frequency (hourly/daily/none) (mig `0583`) and role digests (morning/EOD per function).
32. Bookings > Now board (mig `0330`, `0332`).
33. Owner trip-complete email instead of new-booking email (mig `2620`).
34. Affiliate coverage link with click counting (`/go/coverage`).
35. Placeholder bookings and conflicting-date handling (mig `0283`, `0284`).
36. Edit dates at the same rate, "longer never cheaper", short-notice waiver with reason (mig `1066`, `1200`, `2370`).
37. Change the item on a booking (mig `0910`).
38. Long rentals, monthly agreements and payment plans as an adaptable process (mig `0139`, `0148`, `0331`), not only "car-only".
39. Charges after the service (extra charge, final statement, cleaning fee) (mig `0542`, `0750`).
40. Nightly list of unlinked Stripe payments (mig `1081`).
41. Agreement wording editable per booking; amended agreements without re-sign (mig `0198`, `0542`).
42. Document expiry watch and document-due emails.
43. Daily checks (`/staff/checks`).
44. Clock-in location (mig `0881`); shift give-up/swap (mig `0931`, `1770`).
45. Expenses page; customer invoices (`/admin/invoices/new`, mig `1108`).
46. Investor yearly statements and Admin "Add an investor" (mig `0210`).
47. One-step Hire (mig `0730`); WhatsApp groups step of onboarding (mig `1151`); Google Meet interviews (mig `2303`).
48. Admin logs page; similar-items check (mig `0040`); sample items/photos generators.
49. Google Maps daily caps per SKU (mig `0113`).
50. Blueprint + traceability matrix, HTML prototypes (`docs/blueprint`, `prototype/`, `seo/`).
51. Legal source documents set (`docs/source/*`: enrollment, flat rate, fleet lease, investment, referral override, rental, title holding, VA agreement, field staff agreement, hiring package, website terms).
52. Fee audit at deploy (`scripts/deploy/fee-audit.sh`).
53. Brand kit for PDFs/emails (`f/brand`, `app/brand/email/[surface]`).
54. Field staff separate installable manifest.
55. Number-format and phone-number single source replacement across guides/academy (mig `1851`) as a pattern.
56. Partner widget and partner feed (`app/partner-widget`, `app/partner-feed`).
57. Instant-book choice for Gold/verified repeat customers (mig `2430`).
58. Booking search across number formats, name, phone, plate (mig `0200`).

### Under-described in the old catalog
- "Signals / intent scoring" lumped visitor signals (29 rules, 5 groups, settings) with person intent (rules + AI over every channel) and person timeline (mig `2411`); now three rows.
- "Leads" did not describe claims, holds, outcomes, attribution, bulk assign, open pool rules.
- "Call helper / caller popup" described only identity and own-mobile bridge.
- "Quo phone/SMS integration" omitted matching order, transactional texts, STOP/START, retention, AI drafts, missed calls.
- Notifications omitted per-person quiet hours for email/texts, dedupe window, limit fallback to SMS, customer push topics.
- Hiring omitted Meet, one-step hire, decision batching, instant-hire-only-for-Sales, location rules.

### Corrections to the old catalog
- "Staff phone gate: staff must have a verified phone" is wrong: `0280_phone_gate`/`0490` is the **visitor** phone box shown after N photos; the staff phone rule is the onboarding/profile step (`0843`, `2460`).
- `0052_cookie_notice_site_health` is a test file (`supabase/tests/52_cookie_notice_site_health.sql`), not a migration; migration `0052` is owner settings.
- "Booking moments (celebration, progress)": `0430` is messages when a booking starts and ends (also when pickup was never recorded).
- "Request-failure follow-up, migration 2430_* series": the migrations are `2670`/`2671`; `2430` is the Book now choice.
- "Two-step sign-in mandatory for staff" lives in auth settings, not in a migration; keep as setting.
- The retention purge lives in `0071_coverage_proof` (not obvious from its name).
