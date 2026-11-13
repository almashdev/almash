# AdRunners build plan

Ordered releases for AdRunners on the Almash platform. Each release is one combined CI run and one deploy. Every inventory row marked Y or A for this business in `docs/spec/carmacars-inventory.md` (the column `adrunners`) is placed in exactly one release below (838 rows; section 29 watchdogs included). Every row carries a **Status** against the existing site (`EXISTING.md` in this folder): "Exists — keep", "Exists — upgrade (what)", "Copy from CarmaCars" or "New". Features of the existing site that the inventory does not have are in "Existing-site rows" near the end; none of them may be dropped. Rows marked N are listed at the end so nobody ports them by mistake.

## How to use each row

1. Open the cited files in the attached CarmaCars repo (read only). Path short forms: `mig` = `supabase/migrations/`, `f/` = `web/src/features/`, `s/` = `web/src/server/`, `sa/` = `web/src/server/actions/`, `i/` = `web/src/integrations/`, `l/` = `web/src/lib/`, `api/` = `web/src/app/api/`, `wf/` = `.github/workflows/`, `ch/` = `docs/changes/`. A bare `/path` is a page under `web/src/app/`.
2. For a migration, port the final state of each function, not the history: find the newest CarmaCars migration that defines it (`grep -l "function app.<name>" supabase/migrations/* | tail -1`).
3. Use the @almash/kit module first where one exists (sso, auth, email, comms, payments, seo, storage, forms, ui, sql templates); port CarmaCars code only for what the kit does not cover.
4. Apply the "Change for" note, rename nouns (see CLAUDE.md), write the DB test, the change record and the guide chapter in the same release.

Emails: sources are `emails/src/emails/<code>.mjs` in CarmaCars, built by `emails/build.mjs`; trigger, timing and variables are in `emails/catalogue.json`. Rename when porting: renter_* becomes advertiser_*, owner_* becomes distributor_*, booking becomes slot booking, rental started/complete becomes run started/run done. Global variables (support phone and the like) come from settings, never from CarmaCars values.

## Releases at a glance

| Release | Title | Inventory rows | Emails | Size |
|---|---|---|---|---|
| R1 | Slot-request MVP on the new platform | 349 | 11 | L: about 22 migrations, 3 sessions |
| R2 | Quotes, bundles, payments and advertiser portal | 201 | 55 | L: about 20 migrations, 3 sessions |
| R2a | iOS and Android apps (owner rule 2026-11-13) | 2 | 0 | M: 1 to 2 sessions |
| R3 | Distributors and runs | 73 | 30 | L: about 16 migrations, 3 sessions |
| R4 | Invoices, statements, payouts and partners | 38 | 26 | M: about 12 migrations, 2 sessions |
| R5 | Growth: AI, marketing and sales depth | 82 | 20 | L: about 14 migrations, 3 sessions |
| R6 | Team: hiring, training, pay | 60 | 18 | M: about 10 migrations, 2 sessions |
| R7 | Ops hardening and security audit | 33 | 1 | M: about 8 migrations, 2 sessions |

Dependency: R1 texts and calls need the hub phone gateway (Almash R1). Until it is live, the outbox keeps texts queued (the kit `sms` fake in tests) and calls ring the shared line as today.

## R1. Slot-request MVP on the new platform

- **Branded email theme** (CLAUDE.md, "Email branding"): every email in this business's own brand from the first send.

**First steps: build on the existing site (EXISTING.md).**

1. Import the existing repo into the new layout: its pages, components, copy, logos and styles move into `src/app/(site)` and `src/features/site/` unchanged, in one commit, and the site builds and looks the same at 375 and 1440 (screenshot pair, the only screenshots this release). Every URL in EXISTING.md "Public URLs to keep" answers 200.
2. Delete what EXISTING.md marks "Remove" (dead Resend routes, MDX example, unused shadcn files, hooks and PNGs, Vercel analytics) in a second commit.
3. Then layer the platform: kit tokens (the existing colours renamed to `brand`), kit SQL templates, hub SSO, capture, outbox, SEO. The calculator, area pages, blog and forms keep their look and copy and switch to the database and settings as their rows below say.
4. Rows with Status "Exists — upgrade" start from the existing code, not from a blank port; "Copy from CarmaCars" rows port as before.

**Goal.** A local business finds its area, sees open slots and prices, and books or asks for a run; staff act on it the same hour.

**Size.** L: about 22 migrations, 3 sessions.

**Build.**

- Platform base: Next.js standalone on the Almash server, kit SQL templates (platform, door, signals, alerts, telephony), RLS and grants, schema marker, `/api/health`, minute tick, CI from the kit.
- Staff sign-in through the hub SSO; advertisers sign in with the business's own Auth (email and password, magic link, Google).
- Public site: home, how it works, areas list and area pages, pages per business type (area x business type), pricing, FAQ, legal; slot request form (area, slot type, run date, artwork later).
- Areas, slot types (flyer, door-hanger) and runs from the existing repo's data, moved into the own database; capacity per run as a setting.
- Leads: capture from every form, unassigned-lead alerts, beacon, live visitors, signals, intent score; auto To-dos (slot sold but artwork missing, run due) that close themselves.
- Email outbox through SES with the fallback, consent for AdRunners only, one-click unsubscribe; calls and texts through the shared line.
- SEO via the kit (LocalBusiness, Service, Breadcrumb JSON-LD, sitemap, robots, OG, llms.txt), Search Console, IndexNow.
- Internal API v1 for the hub (leads, slots sold, runs due, To-dos, health) passing `almash-contract-test`.

**What changes for AdRunners.**

- The request to book becomes a slot request; the "vehicle" is an ad slot in an area on a run date; conflicting dates become a full run.
- Status flows: slot booking `requested > quoted > booked > artwork_ok > printed > delivered` (plus `cancelled`); run `planned > printing > out > done`.
- Copy check fails on CarmaCars words in AdRunners source.

**Acceptance (each is a test or a command).**

- [ ] `/api/health` shows `schema == db_schema`; every response carries `x-almash-schema`.
- [ ] E2E at 375 and 1440: pick an area, see open slots, send a slot request, see it in `/staff` within 2 seconds; a full run cannot be requested (refusal in plain words).
- [ ] A slot booked without artwork opens an "artwork missing" To-do that closes itself when artwork is uploaded (DB test).
- [ ] `almash-seo-audit` passes on area pages; sitemap holds only indexable 200 pages.
- [ ] `npx almash-contract-test` passes; `/internal/v1/*` is 404 from the internet.
- [ ] DB tests: RLS on every table; the callable function list is pinned.
- [ ] One combined CI run is green (text, lint, types, migrations, schema marker, unit, DB, build, smoke, contract test, e2e 375/1440 with axe, audit); post-deploy live check green; release notes and change records written; knowledge base updated.

**Emails to copy.** `account_password_reset`, `account_sign_in_link`, `account_security_notice`, `renter_account_created`, `renter_continue_request`, `staff_site_alert`, `staff_site_recovered`, `staff_job_failed`, `renter_request_received`, `staff_booking_request_new`, `staff_request_waiting`.

**Inventory rows.**

| § | Inventory row | Status | Copy from CarmaCars | Change for AdRunners |
|---|---|---|---|---|
| 1 | One Next.js app for site + every portal | Exists — upgrade (import the existing App Router site as the `(site)` route group, keep its pages and URLs; add the portals) | `web/src/app`, `web/README.md`, `docs/architecture.md` | Take as is; rename CarmaCars nouns. |
| 1 | Self-hosted Supabase on a VPS | Copy from CarmaCars | `infra/vps/` (`bootstrap.sh`, `cloud-init.yaml`, `supabase/docker-compose.yml`, `bin/`), mig `0194_self_hosted_usage_safeupdate` | Take as is; rename CarmaCars nouns. |
| 1 | VPS provisioning, copy and cutover | Copy from CarmaCars | `wf/vps-provision.yml`, `vps-copy.yml`, `vps-cutover.yml`, `infra/vps/CUTOVER.md`, `infra/vps/scripts/{copy,cutover,sequences.sql,filter-data.py}` | Take as is; rename CarmaCars nouns. |
| 1 | VPS operations workflow | Copy from CarmaCars | `wf/vps-ops.yml`, `infra/vps/scripts/{backend.sh,make-env.sh,jwt-keys.mjs,auth-env.mjs}` | Take as is; rename CarmaCars nouns. |
| 1 | Website as Node server in Docker behind Caddy | Copy from CarmaCars | `infra/vps/web/{Dockerfile,site.caddy,docker-compose.yml}`, `web/scripts/vps-server.mjs`, `l/platform/{runtime,node-edge,cron-plan}.ts`, `docs/hosting/off-cloudflare.md` | Take as is; rename CarmaCars nouns. |
| 1 | Deploy pipeline (VPS) | Copy from CarmaCars | `wf/deploy-vps.yml`, `scripts/deploy/{vps.sh,web-vps.sh,web-vps-remote.sh,supabase.sh,sb.sh,email-templates-sql.mjs,auth-templates.mjs,vapid.sh,quo.mjs,fee-audit.sh,owner-steps.sh,lib.sh}` | Take as is; rename CarmaCars nouns. |
| 1 | Owner-steps annotation | Copy from CarmaCars | mig `0321_owner_steps`, `scripts/deploy/owner-steps.sh` | Take as is; rename CarmaCars nouns. |
| 1 | Worker/Node smoke and bundle budget | Copy from CarmaCars | `web/scripts/{worker-smoke,node-smoke,worker-size}.mjs`, `ch/10-22-worker-size.md` | Take as is; rename CarmaCars nouns. |
| 1 | Cloudflare free tier in front | Copy from CarmaCars | `infra/cloudflare/email-forwarder/`, `i/turnstile`, `f/forms/Turnstile.tsx` | Take as is; rename CarmaCars nouns. |
| 1 | Integration adapters with fakes | Copy from CarmaCars | `i/README.md` and 17 adapters | Take as is; rename CarmaCars nouns. |
| 1 | Edge page cache + last-good copy | Copy from CarmaCars | `l/edge/{page-cache,global-store,warm,tag-cache-gen}.ts` | Take as is; rename CarmaCars nouns. |
| 1 | Public read cache in the database | Copy from CarmaCars | mig `0533_public_read_cache`, `0534_public_read_cache_safeupdate` | Take as is; rename CarmaCars nouns. |
| 1 | Fleet signature + public rebuild | Copy from CarmaCars | `l/edge/fleet-sig.ts`, `api/jobs/public-rebuild` | Adapt: areas/slots. |
| 1 | Usage-based degrade to saved copy | Copy from CarmaCars | mig `1860_r35g3_seo_loop`, `l/edge/page-cache.ts` | Take as is; rename CarmaCars nouns. |
| 1 | Minute/5-minute cron plan + jobs-due gate | Copy from CarmaCars | `l/platform/cron-plan.ts`, `l/edge/cron-gate.ts`, mig `0076_cpu_and_storage` | Take as is; rename CarmaCars nouns. |
| 1 | Token-gated job endpoints | Copy from CarmaCars | `api/jobs/*`, `s/job-auth.ts` | Take as is; rename CarmaCars nouns. |
| 1 | Edge Functions for outside calls | Copy from CarmaCars | `supabase/functions/*` | Take as is (send-outbox); rename CarmaCars nouns. |
| 1 | Encrypted secrets in the repo | Copy from CarmaCars | `scripts/secrets/sops-init.sh`, `docs/runbooks/sops-secrets.md`, `infra/vps/bin/secret` | Take as is; rename CarmaCars nouns. |
| 1 | Setup and env documentation | Copy from CarmaCars | `docs/setup.md`, `docs/decisions/`, `infra/vps/web/web.env.example` | Take as is; rename CarmaCars nouns. |
| 1 | GeoIP and visitor place | Copy from CarmaCars | `l/platform/node-edge.ts` | Take as is; rename CarmaCars nouns. |
| 2 | CI pipeline | Copy from CarmaCars | `wf/ci.yml`, `.github/ci-run.sh`, `scripts/test-merge.sh`, `docs/ci-minutes.md` | Take as is; rename CarmaCars nouns. |
| 2 | CI minutes budget | Copy from CarmaCars | `docs/ci-minutes.md` | Take as is; rename CarmaCars nouns. |
| 2 | Migration guard | Copy from CarmaCars | `scripts/check-migrations.mjs`, `docs/engineering-rules.md` | Take as is; rename CarmaCars nouns. |
| 2 | Generated DB types | Copy from CarmaCars | `web/scripts/gen-types.mjs`, `l/db/types.ts` | Take as is; rename CarmaCars nouns. |
| 2 | Schema marker | Copy from CarmaCars | `l/schema-marker.ts`, `api/health` | Take as is; rename CarmaCars nouns. |
| 2 | Release notes from change records | Copy from CarmaCars | `scripts/{gen-release-notes,check-release-notes,check-change-guides}.mjs`, `docs/runbooks/release.md`, `docs/releases/` | Take as is; rename CarmaCars nouns. |
| 2 | Post-deploy live verification | Copy from CarmaCars | `web/scripts/verify-live.mjs`, `wf/verify.yml` | Take as is; rename CarmaCars nouns. |
| 2 | Engineering rules with checks | Copy from CarmaCars | `docs/engineering-rules.md`, `web/eslint.config.mjs` | Take as is; rename CarmaCars nouns. |
| 2 | Text/copy checks | Copy from CarmaCars | `scripts/check-text.sh`, `web/tests/lint/copylint.mjs` | Take as is; rename CarmaCars nouns. |
| 2 | SEO copy check | Copy from CarmaCars | `scripts/check-seo-copy.mjs`, `web/tests/lint/seo-audit.mjs` | Take as is; rename CarmaCars nouns. |
| 2 | Audits as records | Copy from CarmaCars | `docs/audit/`, mig `0034_audit_fixes`, `0035_launch_audit`, `0079_audit_fixes`, `0104_audit3_fixes` | Take as is; rename CarmaCars nouns. |
| 2 | Blueprint + traceability | Copy from CarmaCars | `docs/blueprint/00..15, 99-traceability.md` | Take as is; rename CarmaCars nouns. |
| 2 | Release checks migrations | Copy from CarmaCars | mig `0128_release_4_checks`, `2140_wave1_integration_fixes`, `2160_wave2_integration_fixes`, `2360_r38_release_fixes`, `2426_r40_policies_audit_grants` | Take as is; rename CarmaCars nouns. |
| 2 | Engineering prototypes | Copy from CarmaCars | `prototype/`, `seo/` (DESIGN.md, PHOTOS.md, batches) | Take as is; rename CarmaCars nouns. |
| 3 | Encrypted nightly backup + restore test | Copy from CarmaCars | `wf/backup.yml`, `scripts/backup/{backup,restore-test,prune-reports,keep}.sh`, `docs/backups.md` | Take as is; rename CarmaCars nouns. |
| 3 | WAL archiving + point-in-time restore test | Copy from CarmaCars | `wf/vps-backup.yml`, `infra/vps/bin/{walg,walg-base,wal-push,wal-archive,walg-restore-test,backup-configure}`, `infra/vps/systemd/*`, `ch/10-30-backup-wal-size.md` | Take as is; rename CarmaCars nouns. |
| 3 | Storage (files) backup | Copy from CarmaCars | `infra/vps/bin/storage-backup`, `systemd/carmacars-storage-backup.*`, `infra/vps/scripts/backup-retention.sh` | Take as is; rename CarmaCars nouns. |
| 3 | VPS health probe | Copy from CarmaCars | `wf/vps-health.yml`, `infra/vps/health/`, `infra/vps/bin/health-local` | Take as is; rename CarmaCars nouns. |
| 3 | In-database site health + uptime | Copy from CarmaCars | mig `0062_calendar_sync_recovery_uptime`, `0075_site_health_quiet`, `0104_audit3_fixes`; emails `staff_site_alert`, `staff_site_recovered`, `staff_job_failed` | Take as is; rename CarmaCars nouns. |
| 3 | Scheduled jobs framework | Copy from CarmaCars | mig `0001_foundation`, `0015_scheduled_jobs`, `0024_gap_fixes` | Take as is; rename CarmaCars nouns. |
| 3 | Outbox stale guard | Copy from CarmaCars | mig `0601_outbox_stale`, `scripts/deploy/outbox-stale.sh` | Take as is; rename CarmaCars nouns. |
| 3 | Client error capture | Copy from CarmaCars | `l/client-error/`, `l/chunk-guard.ts`, `api/client-error`, mig `0433_client_errors` | Take as is; rename CarmaCars nouns. |
| 3 | Outage runbook | Copy from CarmaCars | `docs/runbook-outage.md` | Take as is; rename CarmaCars nouns. |
| 3 | Phone line check | Copy from CarmaCars | `wf/quo-check.yml` | Take as is; rename CarmaCars nouns. |
| 4 | Database holds the rules | Copy from CarmaCars | `docs/architecture.md`, `docs/data-model.md` | Take as is; rename CarmaCars nouns. |
| 4 | Foundation schema | Copy from CarmaCars | mig `0001_foundation` | Take as is; rename CarmaCars nouns. |
| 4 | Program settings (no constants) | Copy from CarmaCars | mig `0001_foundation`, `0014_reference_data`, `/admin/settings/[section]` | Take as is; rename CarmaCars nouns. |
| 4 | Reference data seed | Copy from CarmaCars | mig `0014_reference_data`, `supabase/seed/` | Adapt: same engine, AdRunners nouns and rules. |
| 4 | Status flows table + history | Copy from CarmaCars | mig `0011_status_flows` | Take as is (runs); rename CarmaCars nouns. |
| 4 | Audit every change | Copy from CarmaCars | mig `0013_audit`, `/admin/audit` | Take as is; rename CarmaCars nouns. |
| 4 | Events core (`emit_event`) | Copy from CarmaCars | mig `0017_events_core` | Take as is; rename CarmaCars nouns. |
| 4 | The door (single DB access seam) | Copy from CarmaCars | `l/db/repo.ts`, `s/door.ts`, mig `0825_r34p_door`, `1309_r35a_door` | Take as is; rename CarmaCars nouns. |
| 4 | Friendly refusals | Copy from CarmaCars | `l/db/{friendly,refusal}.ts` | Take as is; rename CarmaCars nouns. |
| 4 | Safe updates | Copy from CarmaCars | mig `0194_self_hosted_usage_safeupdate`, `2254_safeupdate_where` | Take as is; rename CarmaCars nouns. |
| 4 | FK indexes everywhere | Copy from CarmaCars | mig `2252_r36b_fk_indexes`, `2160_wave2_integration_fixes`, `supabase/tests/99_r35sec_security.sql` | Take as is; rename CarmaCars nouns. |
| 4 | DB test suite | Copy from CarmaCars | `scripts/test.sh`, `supabase/tests/`, `supabase/tests/shim` | Take as is; rename CarmaCars nouns. |
| 4 | Local stack | Copy from CarmaCars | `web/scripts/local-db.sh`, `l/db/local.ts`, `l/auth/local.ts`, `api/rpc/[fn]`, `i/storage/local.ts` | Take as is; rename CarmaCars nouns. |
| 4 | Seed and fixtures | Copy from CarmaCars | `web/scripts/seed.mjs`, `web/tests/fixtures/` | Take as is; rename CarmaCars nouns. |
| 4 | Test accounts fenced | Copy from CarmaCars | mig `0343_test_accounts_never_credited`, `0440_test_accounts_fenced`, `1831_r35g_test_bookings` | Take as is; rename CarmaCars nouns. |
| 4 | Person roles | Copy from CarmaCars | mig `0470_person_roles` | Adapt: distributor, advertiser. |
| 4 | Newest-first ordering | Copy from CarmaCars | mig `2580_r41_newest_first`, `l/sort.ts`, `f/list-filters` | Take as is; rename CarmaCars nouns. |
| 4 | Live version number | Copy from CarmaCars | mig `2522_r41_live_updates`, `f/live`, `l/poll/poll.ts` | Take as is; rename CarmaCars nouns. |
| 5 | RLS on every table | Copy from CarmaCars | mig `0012_security`, `1600_r35sec_hardening`, `supabase/tests/04_rls.sql`, `99_r35sec_security.sql`, `docs/permissions.md` | Take as is; rename CarmaCars nouns. |
| 5 | Function grants fixed in a test | Copy from CarmaCars | `99_r35sec_security.sql`, mig `2426_r40_policies_audit_grants` | Take as is; rename CarmaCars nouns. |
| 5 | Limited views | Copy from CarmaCars | mig `0012_security`, `docs/permissions.md` | Take as is; rename CarmaCars nouns. |
| 5 | Approval and money-limit guards | Copy from CarmaCars | mig `0012_security`, `0011_status_flows`, `0970_r35z_roles_alerts` | Take as is; rename CarmaCars nouns. |
| 5 | Suspension kills access at once | Copy from CarmaCars | `docs/permissions.md` | Take as is; rename CarmaCars nouns. |
| 5 | Admin access by allow-listed address | Copy from CarmaCars | mig `0054_admin_access_samples_applications`, `0882_r35t_admin_only` | Take as is; rename CarmaCars nouns. |
| 5 | Cross-site write guard | Copy from CarmaCars | `l/security/request-guard.ts` | Take as is; rename CarmaCars nouns. |
| 5 | Nonce CSP + security headers | Copy from CarmaCars | `l/security/csp.ts`, `web/custom-worker.ts` | Take as is; rename CarmaCars nouns. |
| 5 | Webhook signature checks | Copy from CarmaCars | `s/stripe-events.ts`, `i/payments/signature.ts`, `l/ses-sns.ts`, `api/webhooks/*` | Take as is; rename CarmaCars nouns. |
| 5 | Upload hardening | Copy from CarmaCars | `l/file-sniff.ts`, `f/uploads` | Take as is; rename CarmaCars nouns. |
| 5 | Signed file links | Copy from CarmaCars | `i/storage/sign.ts`, `app/d/[token]`, `app/files/[kind]/[key]`, `api/storage/[...key]` | Take as is; rename CarmaCars nouns. |
| 5 | Rate limits | Copy from CarmaCars | mig `0012_security`, `2670_r42_request_failures` | Take as is; rename CarmaCars nouns. |
| 5 | Bot shield + scraper guard + crawl scope | Copy from CarmaCars | `l/edge/{bot-shield,scraper-guard,crawl-scope}.ts`, mig `0324_crawler_guard_greeting`, `ch/10-30-bot-traffic.md`, `ch/11-03-crawl-scope.md` | Take as is; rename CarmaCars nouns. |
| 5 | Turnstile on forms | Copy from CarmaCars | `f/forms/Turnstile.tsx`, `i/turnstile` | Take as is; rename CarmaCars nouns. |
| 5 | Secrets server-side + vault | Copy from CarmaCars | `l/env.ts`, `l/public-env.ts`, `s/crypto.ts` | Take as is; rename CarmaCars nouns. |
| 5 | No personal data in logs/URLs | Copy from CarmaCars | `docs/engineering-rules.md` | Take as is; rename CarmaCars nouns. |
| 5 | Cookie notice and consent record | Copy from CarmaCars | `web/src/components/CookieBanner.tsx`, test `52_cookie_notice_site_health.sql` | Take as is; rename CarmaCars nouns. |
| 5 | Consents ("saved as you type") | Copy from CarmaCars | mig `0004_renters`, `0094_release_3` | Take as is; rename CarmaCars nouns. |
| 5 | Legal texts managed in DB | Copy from CarmaCars | mig `0051_legal_texts_fixes`, `0053_legal_review`, `2560_r41_privacy_marketing`, `f/legal`, `docs/source/website_terms_policies.md`, `/terms`, `/privacy` | Adapt: same engine, AdRunners nouns and rules. |
| 5 | CASL implied consent + one-click unsubscribe | Copy from CarmaCars | mig `2520_r41_marketing_everyone`, `2560_r41_privacy_marketing`, `api/unsubscribe`, `/unsubscribe`, `sa/unsubscribe.ts` | Take as is; rename CarmaCars nouns. |
| 5 | Visit summaries retention | Copy from CarmaCars | mig `0118_visitor_history`, `0121_retention_auto_services` | Take as is; rename CarmaCars nouns. |
| 6 | Email + password sign-in and sign-up | Copy from CarmaCars | `/sign-in`, `/create-account`, `/choose-portal`, `l/auth/`, `sa/auth.ts`, mig `0036_sign_in` | Take as is; rename CarmaCars nouns. |
| 6 | Password links | Copy from CarmaCars | `/reset-password`, `/update-password`, `/link-expired`, `s/auth-links.ts`, email `account_password_reset` | Take as is; rename CarmaCars nouns. |
| 6 | Magic links | Copy from CarmaCars | email `account_sign_in_link`, `app/continue`, mig `0090_contact_capture` | Take as is; rename CarmaCars nouns. |
| 6 | One confirmation email per sign-up | Copy from CarmaCars | mig `0045_one_confirmation_email`, `scripts/deploy/auth-templates.mjs`, `/verify` | Take as is; rename CarmaCars nouns. |
| 6 | Google OAuth sign-in | Copy from CarmaCars | `s/oauth-sign-in.ts`, `l/auth/oauth.ts`, `app/auth/{oauth,callback}` | Take as is; rename CarmaCars nouns. |
| 6 | Phone sign-in by SMS code | Copy from CarmaCars | mig `0091_phone_sign_in`, `s/auth-sms.ts`, `api/webhooks/auth-sms`, `sa/phone-auth.ts` | Take as is; rename CarmaCars nouns. |
| 6 | Two-step sign-in (TOTP) | Copy from CarmaCars | `/two-step`, `/two-step/setup`, `l/auth/totp.ts`, `ch/10-21-passwords-cookies-health.md` | Take as is; rename CarmaCars nouns. |
| 6 | Sessions and edge refresh | Copy from CarmaCars | `l/auth/{session-cookie,edge-refresh,jwt-verify}.ts` | Take as is; rename CarmaCars nouns. |
| 6 | Self profile everywhere | Copy from CarmaCars | mig `0812_r34o_self_profile`, `s/self-profile.ts`, `/account/profile`, `/owner/profile`, `/staff/profile`, `/investor/profile`, `/admin/settings/profile` | Take as is; rename CarmaCars nouns. |
| 6 | After-sign-in routing | Copy from CarmaCars | `s/after-sign-in.ts`, `s/portals.ts`, `app/app` | Take as is; rename CarmaCars nouns. |
| 6 | Sign-in settings | Copy from CarmaCars | `s/sign-in-settings.ts` | Take as is; rename CarmaCars nouns. |
| 7 | Role matrix | Copy from CarmaCars | `docs/permissions.md`, mig `0012_security`, `0197_staff_portal`, `0970_r35z_roles_alerts` | Adapt: Sales, Ops, Finance, Distributor, Advertiser. |
| 7 | Admin portal | Copy from CarmaCars | `web/src/app/admin/*` (~140 pages), `f/admin`, mig `0030_admin_portal`, `0157_admin_portal_design`, `0500_consolidation`, `ch/11-05-fewer-pages.md` | Adapt: same engine, AdRunners nouns and rules. |
| 7 | One staff portal, role-based pages | Copy from CarmaCars | `web/src/app/staff/*` (~110 pages), `f/staff`, `f/shared-pages`, mig `0197_staff_portal`, `0500_consolidation`, `0620_staff_listing_link` | Take as is; rename CarmaCars nouns. |
| 7 | Portal switcher | Copy from CarmaCars | `app/staff/switch`, `/choose-portal`, `f/access` | Take as is; rename CarmaCars nouns. |
| 7 | No-access and read-only pages | Copy from CarmaCars | `/admin/no-access`, `/staff/no-access`, `/investor/no-access`, `/owner/not-an-owner`, `/read-only` | Take as is; rename CarmaCars nouns. |
| 7 | Portal design revamps | Copy from CarmaCars | `ch/11-06-portals-revamp.md`, `ch/11-07-simple-portals.md`, mig `0600_r31_simple_guides` | Take as is; rename CarmaCars nouns. |
| 8 | Shared UI kit + tokens | Copy from CarmaCars | `web/src/styles/{ui-kit,tokens}.css`, `web/src/components/ui/`, `docs/style-guide.md`, `/admin/style-guide` | Take as is; rename CarmaCars nouns. |
| 8 | Portal UI parts | Copy from CarmaCars | `web/src/components/portal-ui/` | Take as is; rename CarmaCars nouns. |
| 8 | App shell and nav | Copy from CarmaCars | `f/app-shell`, `f/portal-nav`, `s/app-shell.ts` | Take as is; rename CarmaCars nouns. |
| 8 | Form guard | Copy from CarmaCars (forms have no guard today) | `web/src/components/FormGuard.tsx`, `l/forms/`, `ch/11-12-r40-forms.md` | Take as is; rename CarmaCars nouns. |
| 8 | Address autofill | Copy from CarmaCars | `f/addresses`, `api/address`, `api/address/place`, `wf/addresses.yml`, `web/scripts/addresses/load.mjs`, mig `2120_r36x_ca_addresses` | Take as is; rename CarmaCars nouns. |
| 8 | Date/range pickers, quick ranges, clock | Copy from CarmaCars | `web/src/components/{DateInput,DateRangePicker,QuickRange}.tsx`, `l/{date-input,dates,clock}.ts`, mig `0189_interview_slots_dst`, `0282_text_quiet_end_clock` | Take as is; rename CarmaCars nouns. |
| 8 | Info tips | Copy from CarmaCars | `web/src/components/InfoTip.tsx`, `f/info`, `ch/11-01-info-tips.md` | Take as is; rename CarmaCars nouns. |
| 8 | Motion and toasts | Copy from CarmaCars | `l/motion.ts`, `f/motion`, `l/toast.ts`, `web/src/components/Skeleton.tsx`, `l/wait-words.ts`, mig `1055_r35s2_alert_pulse` | Take as is; rename CarmaCars nouns. |
| 8 | Accessibility | Copy from CarmaCars | `docs/style-guide.md`, `web/tests/e2e` | Take as is; rename CarmaCars nouns. |
| 8 | Phone-first rule + overflow tool | Copy from CarmaCars | `web/tests/tools/overflow.mjs` | Take as is; rename CarmaCars nouns. |
| 8 | Admin keeps scroll | Copy from CarmaCars | `ch/10-31-admin-keeps-scroll.md`, `l/nav/same-page.ts` | Take as is; rename CarmaCars nouns. |
| 8 | Site search (header) | Copy from CarmaCars | `f/search`, `api/search/{index,mine}`, mig `0561_site_search`, `/admin/search` | Take as is; rename CarmaCars nouns. |
| 8 | Brand kit | Exists — upgrade (tokens in `app/globals.css` (blue named `orange`), logo SVGs, Plus Jakarta Sans + Inter; move into kit tokens, rename to `brand`) | `f/brand`, `app/brand/email/[surface]`, `web/scripts/{gen-app-icons,og-image,og-pages}.mjs` | Take as is; rename CarmaCars nouns. |
| 9 | Outbox pattern | Exists — upgrade (unused Resend send routes exist; delete them, send through the outbox) | `supabase/functions/send-outbox`, mig `0018_notifications`, `0023_notification_wiring`, `0670_instant_notifications`, `0827_r34p_notify_speed`, `l/edge/notify-kick.ts` | Take as is; rename CarmaCars nouns. |
| 9 | Notification catalogue | Copy from CarmaCars | `emails/catalogue.json`, mig `0018_notifications`, `0026_reply_to_alignment` | Adapt: same engine, AdRunners nouns and rules. |
| 9 | Hand-built email templates | Copy from CarmaCars | `emails/{build,check,shots}.mjs`, `emails/src/*`, `web/tests/lint/emails-db.mjs` | Adapt: same engine, AdRunners nouns and rules. |
| 9 | Email providers + sender chain | Copy from CarmaCars | `l/{email-ses,email-mail,email-combine}.ts`, `s/email-send.ts`, `i/email`, `docs/email-providers.md`, mig `0222_cloudflare_email`, `0531_email_provider_budgets`, `1750_r35_email_cloudflare_first`, `2570_r41_ses`, `2600_r41_email_route` | Take as is; rename CarmaCars nouns. Order since `2600`: Amazon SES first, then Resend's free plan; Cloudflare sending is off by default; marketing uses Resend only. |
| 9 | Daily email cap + capacity | Copy from CarmaCars | mig `0043_email_cap`, `0530_hotfix_load_email_alerts`, `0900_r35v_fewer_repeats`, `1501_r35c_email_capacity` | Take as is; rename CarmaCars nouns. |
| 9 | Bounces and complaints | Copy from CarmaCars | `api/ses/events`, `l/ses-sns.ts`, mig `2630_r42_ses_events` | Take as is; rename CarmaCars nouns. |
| 9 | Email status tracking | Copy from CarmaCars | `api/email-status`, `api/email/send` | Take as is; rename CarmaCars nouns. |
| 9 | Dedupe: one message per moment | Copy from CarmaCars | mig `0270_no_double_texts`, `0535_r27b_texts_emails`, `0900_r35v_fewer_repeats` | Take as is; rename CarmaCars nouns. |
| 9 | Quiet hours (customer texts) | Copy from CarmaCars | mig `0282_text_quiet_end_clock`, `1871_r35gaps4_renter_text_quiet` | Take as is; rename CarmaCars nouns. |
| 9 | Plain staff emails | Copy from CarmaCars | `ch/11-06-plain-staff-emails.md`, mig `0584_owner_debit_amounts` | Take as is; rename CarmaCars nouns. |
| 9 | In-app alerts bell | Copy from CarmaCars | `f/alerts`, `s/alerts.ts`, `api/alerts/{latest,snooze}`, mig `0460_lead_alerts`, `0462_staff_alert_rules`, `0464_r27_alert_wiring`, `0465_staff_alerts_wired`, `docs/alerts/matrix.md`, `/admin/alerts`, `/staff/alerts` | Take as is; rename CarmaCars nouns. |
| 10 | Quo webhook intake | Copy from CarmaCars | `api/webhooks/quo`, `f/phone/webhook.ts`, mig `0085_quo_phone`, `0270`, `0535` | Adapt: same engine, AdRunners nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Caller matching | Copy from CarmaCars | mig `0085_quo_phone` (`app.phone_match`), `0190_quo_contacts_visitor_names` | Adapt: same engine, AdRunners nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Caller pop-up (incoming call) | Copy from CarmaCars | `f/caller/{CallerPopup.tsx,model.ts,caller.css}`, `api/staff/phone`, mig `0800_r34n_caller_popup`, `0970_r35z_roles_alerts`, `ch/11-08-r34-caller-popup.md`, e2e `caller-popup.spec.ts` | Adapt: same engine, AdRunners nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Pop-up behaviour | Copy from CarmaCars | `f/caller/CallerPopup.tsx`, `ch/11-12-r43-call-helper.md` | Take as is; rename CarmaCars nouns. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Notes box (renter notes) | Copy from CarmaCars | `f/caller/RenterNotes.tsx`, mig `0800_r34n_caller_popup`, `2320_r37_cs_lead_hold`, `0850_r35r_activity_log` | Adapt: same engine, AdRunners nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Call helper (scripts) | Copy from CarmaCars | `f/caller/CallHelper.tsx`, `/admin/settings/call-helper`, mig `2720_r43_call_helper`, `2721_r43_call_helper_guides` | Adapt: same engine, AdRunners nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | After-call summary | Copy from CarmaCars | mig `0085_quo_phone`, `1880_r35_call_recordings`, `s/twilio-call.ts`, `i/transcribe`, `api/staff/phone/recording` | Adapt: same engine, AdRunners nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Missed-call handling | Copy from CarmaCars | mig `0085_quo_phone`, `0950_r35y_sales_leads`, `2321_r37_calls_first`, `1061_r35k_clock_partners_unanswered`, `f/unanswered` | Adapt: same engine, AdRunners nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Texts inbox (Texts and calls) | Copy from CarmaCars | `f/phone/{PhoneInbox,InboxTabs,PhoneTimeline}.tsx`, `/admin/messages`, `/staff/messages`, mig `0085`, `0500_consolidation` | Adapt: same engine, AdRunners nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Transactional texts | Copy from CarmaCars | mig `0085_quo_phone`, `0213_deposit_link_text`, `f/phone/templates.ts`, `scripts/deploy/quo.mjs` | Adapt: same engine, AdRunners nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Quo contacts sync | Copy from CarmaCars | `f/phone/quo-contacts.ts`, `api/jobs/phone`, mig `0190_quo_contacts_visitor_names` | Adapt: same engine, AdRunners nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Call and Text buttons via Quo | Exists — upgrade (`tel:` and `wa.me` links hard-coded in 4 places; read the shared number from settings) | `f/phone/{QuoButtons.tsx,quo-links.ts}`, mig `0500_consolidation` | Adapt: same engine, AdRunners nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Site Call button (Twilio bridge) | Copy from CarmaCars | `s/twilio-call.ts`, `f/phone/twilio.ts`, `api/webhooks/twilio/[leg]`, mig `0970_r35z_roles_alerts`, `1880_r35_call_recordings` | Adapt: same engine, AdRunners nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Number masking for Sales | Copy from CarmaCars | mig `0970_r35z_roles_alerts` | Take as is; rename CarmaCars nouns. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Quiet hours on phone | Copy from CarmaCars | mig `1871`, `1872`, `0466`, `0282` | Take as is; rename CarmaCars nouns. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Email the customer from the portal | Copy from CarmaCars | `f/messages`, mig `0187_portal_emails_deposits`, emails `renter_staff_message`, `insurance_staff_message` | Adapt: same engine, AdRunners nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 12 | First-party beacon | Exists — upgrade (replace Vercel Analytics and Speed Insights with the beacon) | `l/track/{emit,shared}.ts`, `api/t`, mig `0060`, `0086`, `0103_live_visitors_heartbeat` | Take as is; rename CarmaCars nouns. |
| 12 | Live visitors | Copy from CarmaCars | `f/visitors`, `/admin/visitors`, `/staff/visitors`, `/admin/live`, mig `0060`, `0103`, `0190` | Take as is; rename CarmaCars nouns. |
| 12 | Visitor signals (29 rules) | Copy from CarmaCars | mig `0086_live_visitor_signals`, `/admin/live/signals` | Adapt: same engine, AdRunners nouns and rules. |
| 12 | Booking likelihood score | Copy from CarmaCars | mig `0086`, `0460` | Adapt: same engine, AdRunners nouns and rules. |
| 12 | Signal alerts on their own | Copy from CarmaCars | mig `0814_r34o_signal_alerts` | Take as is; rename CarmaCars nouns. |
| 12 | Visitor history | Copy from CarmaCars | `/admin/live/history`, mig `0118`, `0121` | Take as is; rename CarmaCars nouns. |
| 12 | Live map | Copy from CarmaCars | `f/live-map`, `/admin/live-map`, `api/staff/live-map`, `web/scripts/live-map/`, mig `0242`, `0311`, `1064`, `1080` | Adapt: distributors. Admin only, always dark, two-step sign-in (`0242`, `0243`, `0311`); the early GTA-only description is superseded. |
| 12 | Lead capture from every form | Exists — upgrade (contact form and estimate modal post to the hub contact endpoint today; capture into the AdRunners DB first, same fields) | `f/capture`, `s/capture.ts`, `api/capture`, mig `0090`, `0344` | Take as is; rename CarmaCars nouns. |
| 12 | Auto leads | Copy from CarmaCars | mig `0741`, `0950`, `2670` | Adapt: same engine, AdRunners nouns and rules. |
| 12 | One Sales lead list | Copy from CarmaCars | `f/sales-leads`, `/admin/sales-leads`, `/staff/sales-leads`, mig `0950` | Take as is; rename CarmaCars nouns. |
| 12 | Open pool (no auto-assign) | Copy from CarmaCars | mig `1152`, `2428` | Take as is; rename CarmaCars nouns. |
| 12 | Unassigned lead alerts | Copy from CarmaCars | mig `1153` | Take as is; rename CarmaCars nouns. |
| 12 | Whole person on the lead | Copy from CarmaCars | mig `2411_r40_leads`, `0850_r35r_activity_log`, `f/activity` | Take as is; rename CarmaCars nouns. |
| 12 | Person signals timeline | Copy from CarmaCars | mig `2411_r40_leads` | Take as is; rename CarmaCars nouns. |
| 12 | Lead intent score | Copy from CarmaCars | mig `1506`, `1703`, `f/intent` | Adapt: same engine, AdRunners nouns and rules. |
| 12 | Lead alerts | Copy from CarmaCars | mig `0460`, `0461` | Take as is; rename CarmaCars nouns. |
| 13 | SEO foundation | Exists — upgrade (root metadata, per-area title/description/canonical, LocalBusiness JSON-LD, robots.ts, sitemap.ts exist; move to kit `seo`, add Service/Breadcrumb JSON-LD, OG image, blog in sitemap, real lastmod) | `f/seo`, `web/src/components/{JsonLd,Faq,AnswerBlock,Crumbs}.tsx`, mig `0061_seo`, `docs/blueprint/14-seo.md` | Take as is; rename CarmaCars nouns. |
| 13 | Per-item search copy | Copy from CarmaCars | mig `0061`, `0073`, `0074`, `0082` | Adapt: areas. |
| 13 | Search terms x places (programmatic) | Exists — upgrade (the 5 area pages are the seed; SEO_PAGES.md families build on them) | `f/places`, `/car-rental/[slug]/[place]`, mig `0095`, `0098`, `0115`, `0522`, `1102`, `2402` | Adapt: flyer delivery <area>. |
| 13 | Places gazetteer pipeline | Copy from CarmaCars | `web/scripts/places/{build,load}.mjs`, `wf/places.yml`, `/place-data`, mig `0095`, `0108` | Take as is; rename CarmaCars nouns. |
| 13 | Region and scope switches | Copy from CarmaCars | mig `2350_r37_seo_market`, `2402_r40_seo_scope`, `2403` | Take as is; rename CarmaCars nouns. |
| 13 | Sitemaps at scale | Exists — upgrade (static `app/sitemap.ts` with home, contact, blog, 5 areas becomes the DB-driven sitemap; keep every URL) | `app/sitemap*.xml`, `app/sitemap-*/*`, `app/sitemap-files/*`, mig `0107`, `0109`, `0110`, `0119`, `0124` | Take as is; rename CarmaCars nouns. |
| 13 | IndexNow + crawl speed | Copy from CarmaCars | mig `0124`, `0220`, `1101` | Take as is; rename CarmaCars nouns. |
| 13 | Search Console API | Copy from CarmaCars | `s/gsc/google.ts`, `api/google/search-console/*`, `api/jobs/gsc`, `web/scripts/gsc*.mjs`, `wf/gsc.yml`, `f/seo/{gsc-sync,actions-model,ActionsView}.ts*`, mig `1860`, `1103`, `2640`, email `staff_seo_digest` | Take as is; rename CarmaCars nouns. |
| 13 | Index coverage tracking | Copy from CarmaCars | mig `0564`, `1103` | Take as is; rename CarmaCars nouns. |
| 13 | SEO admin page | Copy from CarmaCars | `/admin/marketing/seo`, `/staff/marketing/seo`, `sa/seo.ts` | Take as is; rename CarmaCars nouns. |
| 13 | OG images | Copy from CarmaCars | `web/scripts/{og-image,og-pages}.mjs` | Take as is; rename CarmaCars nouns. |
| 13 | llms.txt for AI search | Copy from CarmaCars | `app/llms.txt`, `app/llms-full.txt`, `ch/10-23-ai-search.md` | Take as is; rename CarmaCars nouns. |
| 13 | Redirects | Copy from CarmaCars | `/rent/[hub]`, `l/redirects.test.ts` | Take as is; rename CarmaCars nouns. |
| 13 | SEO audits | Copy from CarmaCars | `web/tests/lint/{seo-audit,linkcheck}.mjs`, `scripts/check-seo-copy.mjs` | Take as is; rename CarmaCars nouns. |
| 13 | Writing kit | Copy from CarmaCars | `f/kit`, `ch/10-24-writing-kit.md` | Take as is; rename CarmaCars nouns. |
| 13 | SEO batches doc | Copy from CarmaCars | `docs/seo-batches.md`, `seo/batches` | Take as is; rename CarmaCars nouns. |
| 14 | Public pages set | Copy from CarmaCars | `web/src/app/{about,how-it-works,faq,contact,requirements,cancellation-policy,...}`, `f/home`, mig `0027_web_app`, `0563_hero_fleet` | Adapt: same engine, AdRunners nouns and rules. |
| 14 | Site facts | Copy from CarmaCars | mig `0027` (`public.site_facts`) | Take as is; rename CarmaCars nouns. |
| 14 | Catalogue listing + filters | Exists — upgrade (Areas grid of 5 areas on the home page becomes the areas and open slots list) | `/cars`, `f/fleet`, mig `0102`, `0126`, `0352`, `0520`, `0035`, `0065` | Adapt: slots. |
| 14 | Item page | Copy from CarmaCars | `/cars/[slug]`, `f/car`, `f/vehicle-page`, `f/listing-page` | Adapt: same engine, AdRunners nouns and rules. |
| 14 | My request page | Copy from CarmaCars | `/my-request`, `/book/sent/[number]` | Adapt: same engine, AdRunners nouns and rules. |
| 14 | PWA manifest + install | Copy from CarmaCars | `app/manifest.webmanifest`, `app/app` | Take as is; rename CarmaCars nouns. |
| 14 | Guides on the public site | Exists — upgrade (`/blog` exists; keep it as the guides index URL) | `/guides`, `/guides/[slug]` | Take as is; rename CarmaCars nouns. |
| 16 | Request to book | Exists — upgrade (estimate modal "Submit this estimate as inquiry" becomes the slot request; keep the saved configuration) | `/book`, `/book/[slug]`, `f/booking`, `s/request.ts`, mig `0016`, `0019`, `0130` | Adapt: slot request. |
| 26 | To do (tasks) | Copy from CarmaCars | `/admin/tasks`, `/staff/tasks/[id]`, mig `0020`, `0235`, `0320`, `0325` | Take as is; rename CarmaCars nouns. |
| 26 | Unanswered | Copy from CarmaCars | `f/unanswered`, `/admin/unanswered`, mig `1061`, `2321` | Take as is; rename CarmaCars nouns. |
| 26 | Activity log | Copy from CarmaCars | `f/activity`, `api/staff/activity`, mig `0850` | Take as is; rename CarmaCars nouns. |
| 26 | Admin logs | Copy from CarmaCars | `/admin/logs` | Take as is; rename CarmaCars nouns. |
| 26 | Bug reports | Copy from CarmaCars | `f/bug-report`, `api/bug-report`, `/admin/bug-reports`, `/staff/bug-reports`, mig `2340` | Take as is; rename CarmaCars nouns. |
| 26 | Admin overview | Copy from CarmaCars | `/admin/overview` | Adapt: same engine, AdRunners nouns and rules. |
| 28 | E2E (Playwright) | Copy from CarmaCars | `web/tests/e2e/`, `web/playwright.config.ts` | Take as is; rename CarmaCars nouns. |
| 28 | Crawl as every role | Copy from CarmaCars | `web/tests/lint/{crawl,crawl-roles}.mjs` | Take as is; rename CarmaCars nouns. |
| 28 | Unit tests (Vitest) | Copy from CarmaCars | `**/*.test.ts` | Take as is; rename CarmaCars nouns. |
| 28 | Lighthouse | Copy from CarmaCars | `web/tests/lint/lighthouse.mjs` | Take as is; rename CarmaCars nouns. |
| 28 | Link check, SEO audit, copy lint, email DB check | Copy from CarmaCars | `web/tests/lint/*` | Take as is; rename CarmaCars nouns. |
| 28 | Screenshot + overflow tools | Copy from CarmaCars | `web/tests/tools/{shots,overflow}.mjs` | Take as is; rename CarmaCars nouns. |
| 28 | Flaky = failure, no focused tests | Copy from CarmaCars | `docs/engineering-rules.md` | Take as is; rename CarmaCars nouns. |
| 28 | Test data rules | Copy from CarmaCars | `web/tests/fixtures/` | Take as is; rename CarmaCars nouns. |
| 29 | Tasks close themselves | Copy from CarmaCars | mig `0235` | Take as is; rename CarmaCars nouns. |
| 29 | Email provider fallback | Copy from CarmaCars | mig `2570`, `2600` | Take as is; rename CarmaCars nouns. |
| 29 | SES suppression | Copy from CarmaCars | mig `2630` | Take as is; rename CarmaCars nouns. |
| 1 | Build without database timeouts, schema marker | Copy from CarmaCars | mig `0063`, `web/src/lib/db/postgrest.ts` | Take as is; rename CarmaCars nouns. |
| 1 | Edge copy of public pages (rules) | Copy from CarmaCars | mig `0076` (`public.server_jobs_due()`), `web/src/lib/edge/*`, `wrangler.jsonc` | Take as is; rename CarmaCars nouns. |
| 1 | Listing row cache and post-deploy warming | Copy from CarmaCars | mig `0102` | Take as is; rename CarmaCars nouns. |
| 1 | Stale-on-error serving and fail-fast reads | Copy from CarmaCars | mig `0106`, `web/src/lib/import-pace.ts`, `web/src/lib/db/postgrest.ts` | Take as is; rename CarmaCars nouns. |
| 2 | Site self-check report | Copy from CarmaCars | mig `2400_r39_showroom_photos`, `web/scripts/verify-live.mjs`, `web/scripts/selfqa-checks.mjs` | Take as is; rename CarmaCars nouns. |
| 2 | CI on a public repository | Copy from CarmaCars | `.github/workflows/ci.yml`, `docs/ci-minutes.md`, `web/scripts/verify-live.mjs` | Take as is; rename CarmaCars nouns. |
| 2 | Guide-per-change CI rule | Copy from CarmaCars | `scripts/check-change-guides.mjs` | Take as is; rename CarmaCars nouns. |
| 2 | Friendly database errors | Copy from CarmaCars | `web/src/server/door.ts`, `friendly.ts`, `friendly.test.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 2 | Deploy resolves owner steps and secrets | Copy from CarmaCars | mig `0321`, `0322`, `scripts/deploy/{supabase.sh,vapid.sh,email-binding.sh,owner-steps.sh}`, `l/deploy-scripts.test.ts`, suite `99_owner_todo_usage_noise.sql` | Take as is; rename CarmaCars nouns. |
| 3 | Uptime check settings | Copy from CarmaCars | mig `0062_calendar_sync_recovery_uptime` and `0063` (settings `uptime_enabled`, `uptime_interval_minutes`, `uptime_fail_threshold`, `uptime_page_alert_minutes`, `uptime_email_alert_minutes`, `uptime_stripe_alert_minutes`, `uptime_max_alert_emails`, `uptime_alert_cooldown_minutes`, `uptime_quiet_from_hour`, `uptime_quiet_until_hour`, `uptime_quiet_outage_minutes`, `uptime_backup_max_hours`, `uptime_keep_days`) | Take as is; rename CarmaCars nouns. |
| 3 | Housekeeping jobs (0024) | Copy from CarmaCars | mig `0024_gap_fixes` (`app.job_slot`, `app.job_rate_limit_purge`, `app.job_form_drafts_purge`, `app.job_lapse_extensions`, `app.job_listing_sweep`, `app.job_publish_listings`, `app.schedule_listing_publish`), cron `carmacars-*` (20 jobs where pg_cron exists) | Take as is; rename CarmaCars nouns. |
| 3 | Site check mechanics and alert rules | Copy from CarmaCars | mig `0062`, `api/health` | Take as is; rename CarmaCars nouns. |
| 3 | Worker failures report and report pruning | Copy from CarmaCars | `web/scripts/cf-errors.mjs`, `scripts/backup/prune-reports.sh`, mig `0076` | Take as is; rename CarmaCars nouns. |
| 3 | Site-check hardening, Workers AI guard, import caps | Copy from CarmaCars | mig `0104`, `0097` | Take as is; rename CarmaCars nouns. |
| 3 | Nightly backup retention | Copy from CarmaCars | `wf/vps-backup.yml`, `infra/vps/scripts/backup-retention.sh apply`, `scripts/backup/keep.sh`, `scripts/deploy/email-templates-sql.mjs`, `app.seo_snapshot_refresh`, `ch/2026-11-06-owner-todo-usage-noise.md` | Take as is; rename CarmaCars nouns. |
| 3 | Emails card and Cloudflare binding check | Copy from CarmaCars | `app.cf_email_setup`, `scripts/deploy/email-binding.sh`, `f/usage`, mig `0322` | Take as is; rename CarmaCars nouns. |
| 3 | Guide upkeep trigger | Copy from CarmaCars | `.github/workflows/guides.yml`, `f/guides/upkeep.ts` (`rewriteTargets`), `web/scripts/guide-upkeep.mjs` | Take as is; rename CarmaCars nouns. |
| 4 | Test bookings marked and deleted with the car | Copy from CarmaCars | mig `1831_r35g_test_bookings`, `0046_supply_manual_rentals`, table `deleted_booking_requests` | Adapt: campaigns; rename CarmaCars nouns. |
| 4 | Data health checks (17) | Copy from CarmaCars | mig `0441_data_health` (`app.data_health`, `data_health_fix`), `ch/11-07-data-health.md`, Admin Today card | Adapt: own checks; rename CarmaCars nouns. |
| 5 | Encrypted pay identity (SIN, void cheque) | Copy from CarmaCars | mig `0931_r35x_field_shifts_pay` (`staff_pay_identity`), `0730`, `0022` (same pattern as payout accounts), `l/security/` | Take as is; rename CarmaCars nouns. |
| 5 | Public sign-in code limits | Copy from CarmaCars | mig `0091_phone_sign_in` (`signin_phone_*`, `signin_confirm_*`), `0154` (`esign_code_minutes`), `s/auth-sms.ts` | Take as is; rename CarmaCars nouns. |
| 5 | Never-send-twice guard on staff and customer messages | Copy from CarmaCars | mig `0900_r35v_fewer_repeats` (`notify_repeat_window_minutes` 30, `notify_merge_window_minutes` 2, `notify_reminder_confirm_gap_hours` 12), `l/email-combine.ts`, `ch/11-08-r35-fewer-repeat-messages.md` | Take as is; rename CarmaCars nouns. |
| 5 | Company address on documents | Copy from CarmaCars | mig `0079` | Take as is; rename CarmaCars nouns. |
| 5 | Microphone allowed for the site's own pages | Copy from CarmaCars | `l/security/csp.ts`, `web/scripts/serve.mjs`, security blueprint | Take as is; rename CarmaCars nouns. |
| 5 | Scraper guard on long-tail pages | Copy from CarmaCars | `web/custom-worker.ts`, `l/edge/{scraper-guard,bot-shield,crawlers}.ts`, `wf/cf-logs.yml`, `ch/2026-11-06-r27b-load-guard.md`, `ch/2026-11-06-r27b-load-texts-emails.md` | Take as is; rename CarmaCars nouns. |
| 5 | Database capacity for staff: public slots and cached-only mode | Copy from CarmaCars | mig `0535`, `web/custom-worker.ts`, `l/edge/scraper-guard.ts`, `wf/vps-health.yml` | Take as is; rename CarmaCars nouns. |
| 5 | Drive API key kept hidden | Copy from CarmaCars | mig `0781` | Take as is; rename CarmaCars nouns. |
| 5 | Image optimizer path closed | Exists — keep (`images.unoptimized` already on); keep it closed | mig `1600`, `l/file-sniff.ts`, `99_r35sec_security.sql` | Take as is; rename CarmaCars nouns. |
| 6 | Sign-in method settings | Copy from CarmaCars | mig `0091`, `0019` (`require_staff_two_step`), `s/sign-in-settings.ts`, `/admin/settings` | Take as is; rename CarmaCars nouns. |
| 6 | One door for portals and second-factor rule | Copy from CarmaCars | mig `0030_admin_portal`, `0031_staff_investor_portals` (`app.door`, `app.admin_begin`, `app.admin_do`, `app.admin_save`, `app.admin_list`, `app.admin_read`, `request_response_target_minutes` 120) | Take as is; rename CarmaCars nouns. |
| 6 | Function switcher and portals a person has | Copy from CarmaCars | mig `0033_gap_close`, `0036_sign_in` (`app.view_as_start`, `app.person_portals`, `app.admin_invite_account`, `app.admin_account_link`, `app.verify_accounts`, `app.admin_rail_counts`), `ch/2026-10-14-sign-in.md` | Take as is; rename CarmaCars nouns. |
| 6 | Renter account registration | Copy from CarmaCars | mig `0027_web_app`, `0028_renter_portal`, `0034` | Take as is; rename CarmaCars nouns. |
| 6 | Session refresh, landing and link handling | Copy from CarmaCars | `web/src/lib/auth/edge-refresh.ts`, mig `0036_sign_in`, `ch/2026-10-14-sign-in.md` | Take as is; rename CarmaCars nouns. |
| 6 | Phone sign-in: hook, intent and linking rules | Copy from CarmaCars | mig `0091_phone_sign_in`, `web/src/features/auth/sms-hook.ts`, `web/src/server/actions/phone-auth.ts` | Take as is; rename CarmaCars nouns. |
| 6 | Show/Hide password and region cookie notice | Copy from CarmaCars | mig `0075_site_health_quiet`, `CookieBanner.tsx`, `custom-worker.ts` | Take as is; rename CarmaCars nouns. |
| 6 | Sign without confirming the account; fix a wrong phone while signing | Copy from CarmaCars | mig `0183`, `f/signing/EsignFlow.tsx` | Take as is; rename CarmaCars nouns. |
| 6 | Everyone's profile: display name and legal-name change | Copy from CarmaCars | mig `0812`, `f/portal/SelfProfile.tsx` | Take as is; rename CarmaCars nouns. |
| 7 | Admin portal menu and To do | Copy from CarmaCars | mig `0053`/`0054`, `ch/2026-10-16-legal-review-admin-redesign.md` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 7 | Portal cleanup: shared frame | Copy from CarmaCars | `web/src/features/portal/Chrome.tsx` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 7 | Portal design system rules | Copy from CarmaCars | `web/src/components/portal-ui/`, `portal-ui.css`, `pt--lux`, `pt--renter`, mig `0150`, `0152` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 7 | Assistant portal To do (Next up and lanes) | Copy from CarmaCars | mig `0158_va_portal_design` (guides only), `f/va/{QueueHome,FleetDay,lanes,carboard}.ts(x)`, `components/portal-ui/WaitTimer.tsx`, `styles/va.css` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 7 | Which staff agreement a person signs | Copy from CarmaCars | mig `0197`, `f/person-agreements/model.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 7 | Booking page "Next step" and More actions menu | Copy from CarmaCars | `f/admin/{next-step.ts,NextStep.tsx}`, `next-step.test.ts`, e2e `offers-and-rentals.spec.ts` | Take as is; rename CarmaCars nouns. |
| 7 | Page groups, sections and the revamped look | Copy from CarmaCars | `f/admin/{hubs,revamp,settings-index/groups,ui}.ts(x)`, `f/staff/nav.ts`, mig `0450_row_car_photos`, `0451_fewer_pages_guides`, e2e `fewer-pages.spec.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 7 | Bookings area structure (Now / All bookings) | Copy from CarmaCars | `ch/2026-11-06-bookings-now` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 7 | Customer portal menus: at most five links, merged tabs | Copy from CarmaCars | `f/portal-nav/tabs.ts` (`movedTo`), `f/portal/menu.ts`, `f/owner/menu.ts`, `f/investor/menu.ts`, `tests/e2e/portals-revamp.spec.ts`, `ch/2026-11-06-portals-revamp.md` | Take as is; rename CarmaCars nouns. |
| 7 | View as matches the person's own portal | Copy from CarmaCars | mig `0325`, `tests/e2e/signin.spec.ts` | Take as is; rename CarmaCars nouns. |
| 7 | Staff parity and Visitors tabs | Copy from CarmaCars | mig `0500`, `0501`, `99_consolidation.sql`, `f/admin/hubs.test.ts`, `f/staff/nav.test.ts` | Take as is; rename CarmaCars nouns. |
| 7 | Choose a portal and no renter portal for Admins | Copy from CarmaCars | `f/access/PortalChooser.tsx`, `cc_last_portal` | Take as is; rename CarmaCars nouns. |
| 7 | One shared page per object, one filter rule | Copy from CarmaCars | `f/booking-page`, `f/vehicle-page`, `f/listing-page`, `f/requests-page`, `f/list-filters`, mig `0600`, `0620`, `tests/e2e/shared-pages.spec.ts` | Take as is; rename CarmaCars nouns. |
| 8 | Small pop-ups on a schedule: 'What's new' | Copy from CarmaCars | mig `2730_r43_whats_new`, `f/whats-new`, `s/whats-new.ts`, `l/whats-new.ts`, `sa/whats-new.ts`, `docs/releases/` | Take as is; rename CarmaCars nouns. |
| 8 | Sort control on every list | Copy from CarmaCars | mig `2580_r41_newest_first`, `l/sort.ts`, `f/list-filters` | Take as is; rename CarmaCars nouns. |
| 8 | Self-hosted fonts, no third-party requests | Exists — keep (next/font already self-hosts the fonts at build) | `web/src/app/fonts.ts`, `web/src/fonts/` | Take as is; rename CarmaCars nouns. |
| 8 | Motion layer | Copy from CarmaCars | mig `0070`, `web/tests/e2e/motion.spec.ts` | Take as is; rename CarmaCars nouns. |
| 8 | Photos shrunk in the browser before upload | Copy from CarmaCars | `l/image-shrink.ts` (unit tests) | Take as is; rename CarmaCars nouns. |
| 8 | Class pickers read the real class list | Copy from CarmaCars | mig `0233_vehicle_classes_everywhere` | Adapt: slot types; rename CarmaCars nouns. |
| 8 | Staff screen polling pace | Copy from CarmaCars | `l/poll/poll.ts`, `ch/2026-11-06-owner-todo-usage-noise.md` | Take as is; rename CarmaCars nouns. |
| 8 | Error page says whose problem it is | Copy from CarmaCars | `app/error.tsx`, `app/global-error.tsx`, `l/client-error/ErrorPanel.tsx`, `recover.ts` | Take as is; rename CarmaCars nouns. |
| 8 | No jump to the top on same-page clicks | Copy from CarmaCars | `components/{Link,GetForm,QuickRange,DateInput,DateRangePicker}.tsx`, `l/nav/same-page.ts`, `l/nav/nav.test.ts` | Take as is; rename CarmaCars nouns. |
| 8 | One primary action, the rest under More | Copy from CarmaCars | `f/admin/{MoreMenu.tsx,jumpPages.ts}`, `components/BrandMark.tsx`, classes `hd-act`/`hd-lbl` | Take as is; rename CarmaCars nouns. |
| 8 | Moments of motion | Copy from CarmaCars | mig `1055`, `src/features/motion` | Take as is; rename CarmaCars nouns. |
| 8 | Booking and checklist progress motion | Copy from CarmaCars | mig `2130`, `features/motion/Progress.tsx` | Take as is; rename CarmaCars nouns. |
| 9 | Notification timing settings | Copy from CarmaCars | mig `0018_notifications` (`notify_*`), `0430_booking_moments` (`notify_pickup_soon_hours` 2, `notify_return_soon_hours` 3, `notify_late_first_minutes` 15, `notify_pickup_unrecorded_minutes` 30, `notify_not_back_minutes` 15), `/admin/settings` Text alerts + Program > Email and notifications | Take as is; rename CarmaCars nouns. |
| 9 | Email capacity wording | Copy from CarmaCars | mig `1501_r35c_email_capacity`, `0043_email_cap` (`notify_count_auth_emails`), `0531`, `1750_r35_email_cloudflare_first` (`notify_cf_daily_budget`, `cf_email_enabled`), `2570_r41_ses` (`email_ses_daily_max`, `email_ses_marketing`), `2600`, `f/usage` (`emailCapLabel`) | Take as is; rename CarmaCars nouns. |
| 9 | Event to outbox engine | Copy from CarmaCars | mig `0018_notifications`, `0023_notification_wiring`, `0017` (`app.emit_event`), tables `notification_outbox`, `notification_catalogue`, `staff_digest_items`, `notifications`, `notification_preferences` | Take as is; rename CarmaCars nouns. |
| 9 | Notification exception thresholds | Copy from CarmaCars | mig `0018`, `0023_notification_wiring` (`app.notify_followups`) | Take as is; rename CarmaCars nouns. |
| 9 | Email duplicate-avoidance wiring rules | Copy from CarmaCars | mig `0023`, `0018`, `ch/0018_notifications.md` | Take as is; rename CarmaCars nouns. |
| 9 | Marketing waits for the mailing address | Copy from CarmaCars | mig `0034_audit_fixes`, `0035_launch_audit` (`app.outbox_claim`, `public.server_unsubscribe`) | Take as is; rename CarmaCars nouns. |
| 9 | Staff reply and renter reply on a booking | Copy from CarmaCars | mig `0033_gap_close` (`app.staff_send_message`, `public.renter_send_message`, `public.my_booking_messages`) | Take as is; rename CarmaCars nouns. |
| 9 | Text alert opt-out confirmations and quiet hours | Copy from CarmaCars | mig `0096` | Take as is; rename CarmaCars nouns. |
| 9 | Unstaffed-function emails go to Admins in their digest | Copy from CarmaCars | mig `0322`/`0583`, `app.staff_fallback_urgent`, `ch/2026-11-06-owner-todo-usage-noise.md` | Take as is; rename CarmaCars nouns. |
| 9 | Cloudflare-first email budget release | Copy from CarmaCars | mig `0535`, `send-outbox` Edge Function | Take as is; rename CarmaCars nouns. |
| 9 | Notification speed: settings read once | Copy from CarmaCars | mig `0827` | Take as is; rename CarmaCars nouns. |
| 10 | Call recording via the Twilio bridge | Copy from CarmaCars | mig `1880_r35_call_recordings` (`phone_twilio_record`, `phone_twilio_delete_recording`), `s/twilio-call.ts`, `api/webhooks/twilio` | Adapt: shared line; rename CarmaCars nouns. |
| 10 | Text template and missed-call settings | Copy from CarmaCars | mig `0085_quo_phone` (`phone_sms_*`, `phone_missed_call_*`, `phone_ai_*`, `phone_link_visitors`), `0096` (`sms_*`, STOP/START confirm texts), `0190` (`phone_quo_contacts`), `0500` (`phone_quo_buttons`) | Adapt: shared line; rename CarmaCars nouns. |
| 10 | Quo webhook mechanics, STOP words, AI limits | Copy from CarmaCars | mig `0085_quo_phone`, `web/src/features/phone/`, `scripts/deploy/quo.mjs` | Take as is; rename CarmaCars nouns. |
| 10 | Quo webhook duration rounding | Copy from CarmaCars | `api/webhooks/quo`, `ch/2026-10-27-quo-whole-seconds` | Take as is; rename CarmaCars nouns. |
| 10 | Text button sends once | Copy from CarmaCars | mig `0535` (`app.phone_compose`), `QuoButtons.tsx`, `/api/staff/phone`, `s/phone.ts`, `l/postgrest.ts`, `friendly.ts` | Take as is; rename CarmaCars nouns. |
| 10 | Call from the site needs the caller's mobile | Copy from CarmaCars | mig `2460`, `2461`, `QuoButtons.tsx` | Take as is; rename CarmaCars nouns. |
| 12 | Visitor signal thresholds as settings | Copy from CarmaCars | mig `0060_live_visitors_chat` (`visitor_live_minutes`, `visitor_spree_cars`, `visitor_spree_minutes`, `visitor_returning_visits`, `visitor_offer_no_answer_hours`, `visitor_proposal_opens`, `visitor_pay_left_minutes`, `visitor_request_stopped_minutes`, `visitor_followup_tasks`), `0103` (`visitor_heartbeat_seconds`) | Take as is; rename CarmaCars nouns. |
| 12 | Lead alert burst and money alert rules | Copy from CarmaCars | mig `0460_lead_alerts` (`notify_lead_new`, `notify_lead_burst_count`, `notify_lead_burst_minutes`), `0462` (`alert_money_threshold_cents`, `alert_escalate_minutes`, `alert_brief_enabled`), `0465` (`alert_complaint_words`), `0466` (`alert_burst_count`) | Take as is; rename CarmaCars nouns. |
| 12 | Returning customer goes to their last salesperson | Copy from CarmaCars | mig `1152_r35g_leads_open_list`, `2750_r43_sales_chat_ownership` (`bookings.sales_staff_id`), `0177` (`request_claim_minutes` 20, `request_sales_after_minutes` 15) | Adapt: campaigns; rename CarmaCars nouns. |
| 12 | Next lead order and old leads | Copy from CarmaCars | mig `1152`, `2428_r40_old_leads_in_pool`, `0950` (`app.sl_open_pool`), `2411_r40_leads` | Take as is; rename CarmaCars nouns. |
| 12 | Lead intent score settings | Copy from CarmaCars | mig `1506_r35c_lead_intent` (`app.intent_extract`, `intent_scores`, `app.job_intent`, `intent_hot_score`, `intent_warm_score`), `1703_r35fix_intent_channels`, `s/intent-ai.ts`, `f/intent` | Take as is; rename CarmaCars nouns. |
| 12 | What is recorded, privacy of visitor signals | Copy from CarmaCars | mig `0060_live_visitors_chat`, `web/src/lib/track/shared.ts` | Take as is; rename CarmaCars nouns. |
| 12 | Beacon path and rate limits | Copy from CarmaCars | mig `0060` | Take as is; rename CarmaCars nouns. |
| 12 | Visitor follow-up tasks | Copy from CarmaCars | mig `0060` | Take as is; rename CarmaCars nouns. |
| 12 | Contact capture rules (what, when, limits) | Copy from CarmaCars | mig `0090_contact_capture`, `useCapture`, `api/capture` | Take as is; rename CarmaCars nouns. |
| 12 | Account opened by a captured form | Copy from CarmaCars | mig `0090` | Take as is; rename CarmaCars nouns. |
| 12 | Unverified session (cc-pending) threat model | Copy from CarmaCars | mig `0090` | Take as is; rename CarmaCars nouns. |
| 12 | "Continue your request" email and retention | Copy from CarmaCars | mig `0090` | Take as is; rename CarmaCars nouns. |
| 12 | Extra tracking events for signals (analytics consent only) | Copy from CarmaCars | mig `0086`, `web/src/lib/track/shared.ts` | Take as is; rename CarmaCars nouns. |
| 12 | Live heartbeat and "on the site now" | Copy from CarmaCars | mig `0103_live_visitors_heartbeat` | Take as is; rename CarmaCars nouns. |
| 12 | Name a live visitor | Copy from CarmaCars | mig `0190_quo_contacts_visitor_names` (`app.visitor_who`, `app.visitor_chat_name`, `app.assert_live_staff`, `live_name`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 12 | Live chat counts, alerts and auto-close | Copy from CarmaCars | mig `0370`, `0371`, `app.job_chat_auto_close`, `chat_counts` | Take as is; rename CarmaCars nouns. |
| 12 | Visitors page (Live now, History, map) and Show contact | Copy from CarmaCars | mig `0311`, `/admin/visitors`, `f/live/contact.ts`, `f/live-map/model.ts`, suites `live-map.spec.ts`, `visitor-history.spec.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 12 | Sales bring in car owners and earn a requested commission | Copy from CarmaCars | mig `0340`, `0341`, `f/sales/SalesOwners.tsx`, `s/actions/sales-owners.ts`, `va_read sales_owners`, `va_do sales_owner_invite`/`sales_owner_commission_request`, `admin_do owner_recruit_decide`, job `carmacars-owner-recruit` (hourly) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 12 | Sales see only their own owner leads | Copy from CarmaCars | mig `0342` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 12 | Owner leads from the application as it is filled in | Copy from CarmaCars | mig `0344`, `f/owner/apply-schema.ts`, `/list-your-car/apply`, `99_owner_unfinished_applications.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 12 | People are tagged by what they are, not as renters | Copy from CarmaCars | mig `0470`, `99_person_roles.sql` | Take as is; rename CarmaCars nouns. |
| 12 | Missed calls and Hot visitors become leads | Copy from CarmaCars | mig `0950`, `0969`, `app.job_capture` | Take as is; rename CarmaCars nouns. |
| 12 | Leads open to every salesperson: pacing and cap | Copy from CarmaCars | mig `1152`, `app.sl_cap` | Take as is; rename CarmaCars nouns. |
| 13 | Service synonyms: 'Also searched as' | Copy from CarmaCars | mig `2402_r40_seo_scope`, `2403`, `l/edge/`, `custom-worker.ts`, `ch/11-12-r40*` | Adapt: products; rename CarmaCars nouns. |
| 13 | Search growth loop settings | Copy from CarmaCars | mig `1860_r35g3_seo_loop` (`seo_click_goal`, `seo_low_ctr_pct`, `seo_low_ctr_min_impressions`, `seo_digest_on`), `2350` (`seo_striking_min_pos`, `_max_pos`), `2640` (`gsc_sync_on`, `gsc_rewrite_on`, `gsc_rewrite_daily_max`, `gsc_inspect_daily_max`), `1103`, `web/scripts/gsc-coverage.mjs`, `gsc-search.mjs`, email `staff_seo_digest` | Take as is; rename CarmaCars nouns. |
| 13 | IndexNow and sitemap limits | Copy from CarmaCars | mig `0097` (`indexnow_*`), `1101_r35m_indexnow_backoff`, `0095` (`place_sitemap_file_urls`, `place_hubs_index`) | Take as is; rename CarmaCars nouns. |
| 13 | Listing publish gate and redirects | Copy from CarmaCars | mig `0022` (`app.publish_listing`, `app.unlist_listing`, `listing_redirects`, `app.car_page`, `app.sitemap_rows`, `vehicle_listings` new columns) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 13 | Listing intake queue | Copy from CarmaCars | mig `0022` (`listing_intakes`, `listing_jobs`, `provider_calls`, `app.claim_listing_jobs`, `app.review_listing`, `app.listing_cost_report`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 13 | Editable site settings and content blocks | Copy from CarmaCars | mig `0022` (`site_settings`, `site_content_blocks`, `app.public_site_settings`, `app.public_site_content`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 13 | Car copy written by itself: facts, structure, checks | Copy from CarmaCars | mig `0061_seo`, `web/src/features/seo/copy.ts`, `CarCopyPanel` | Take as is; rename CarmaCars nouns. |
| 13 | Landing pages (places and uses) | Exists — upgrade (5 hand-written `/areas/<slug>` pages with copy in `lib/areas.ts`; keep URLs and copy, generate from the places table) | mig `0061`, `0068_seo_speed`, `web/scripts/content/seo-content.json` | Take as is; rename CarmaCars nouns. |
| 13 | Guides (articles) and technical SEO details | Exists — upgrade (`/blog` and `/blog/<slug>` read the hub blog API; keep URLs, sanitise HTML, list posts in the sitemap) | mig `0061`, `0068`, `web/tests/lint/seo-audit.mjs` | Take as is; rename CarmaCars nouns. |
| 13 | Vehicle page tree, tiers and switches | Copy from CarmaCars | mig `0097`, `web/src/features/vehicles/` | Take as is; rename CarmaCars nouns. |
| 13 | Vehicle page sitemaps, IndexNow sweep, cost guardrails | Copy from CarmaCars | mig `0097`, `web/src/lib/edge/page-cache.ts` | Take as is; rename CarmaCars nouns. |
| 13 | IndexNow back-off and hub sitemap | Copy from CarmaCars | mig `0104_audit3_fixes`, `0102`, `web/src/server/seo-job.ts` | Take as is; rename CarmaCars nouns. |
| 13 | Partner car titles, gearbox/colour case, trim address | Copy from CarmaCars | mig `0104` | Take as is; rename CarmaCars nouns. |
| 13 | Intent landing pages and matching rules | Copy from CarmaCars | mig `0095`, `web/src/features/seo/` | Take as is; rename CarmaCars nouns. |
| 13 | Place pages mechanics | Exists — upgrade (`/areas/[slug]` with `generateStaticParams`; keep the URL family, move data to the DB) | mig `0095`, `web/src/features/places/` | Take as is; rename CarmaCars nouns. |
| 13 | Place request leads | Copy from CarmaCars | mig `0095` | Take as is; rename CarmaCars nouns. |
| 13 | Extra rental search terms | Copy from CarmaCars | mig `0098` | Take as is; rename CarmaCars nouns. |
| 13 | AI crawler robots, llms.txt facts, answer blocks | Copy from CarmaCars | `web/src/features/seo/crawlers.ts`, `facts.ts`, `llms.ts`, `web/src/components/AnswerBlock.tsx` | Take as is; rename CarmaCars nouns. |
| 13 | Root-level sitemaps and Search Console submission plan | Copy from CarmaCars | mig `0124`, `.github/workflows/gsc.yml`, `web/scripts/gsc.mjs` | Take as is; rename CarmaCars nouns. |
| 13 | Arranged mechanical work on per-car pages | Copy from CarmaCars | mig `0123` | Take as is; rename CarmaCars nouns. |
| 13 | Stable public fleet order | Copy from CarmaCars | mig `0126_fleet_order` | Take as is; rename CarmaCars nouns. |
| 13 | Search scope Full/Core and the crawler CPU guard | Copy from CarmaCars | mig none for the scope (`program_settings.search_scope`), `l/edge/crawl-scope.ts`, `l/edge/bot-shield.ts`, `/admin/settings` Vehicle pages | Take as is; rename CarmaCars nouns. |
| 13 | Every page in search and sitemap lastmod | Copy from CarmaCars | mig `1100`, `docs/runbooks/release.md`, `features/seo/lastmod.ts` | Take as is; rename CarmaCars nouns. |
| 13 | Index coverage buckets and IndexNow sizes | Copy from CarmaCars | mig `1101`, `1103`, `features/seo/coverage.ts` | Take as is; rename CarmaCars nouns. |
| 13 | 01 Motors comparison pages | Copy from CarmaCars | mig `1102`, `app.vpage_terms` | Take as is; rename CarmaCars nouns. |
| 13 | Turo-search landing pages | Copy from CarmaCars | mig `2003` | Take as is; rename CarmaCars nouns. |
| 13 | Positive SEO copy rule and car data | Copy from CarmaCars | mig `2000`, `2001` | Take as is; rename CarmaCars nouns. |
| 14 | Site facts from settings | Copy from CarmaCars | mig `0027_web_app` (`public.site_facts`, `public.handover_places`, `public.delivery_origin`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 14 | Sample photos for cars without photos | Copy from CarmaCars | mig `0054`, `0065` | Take as is; rename CarmaCars nouns. |
| 14 | Real cars look like sample cars (page format) | Copy from CarmaCars | mig `0073_real_car_listing_format`, `0074_car_seo_unique`, `web/src/app/cars/[slug]/page.tsx` | Take as is; rename CarmaCars nouns. |
| 14 | Studio stand-in images for real cars | Copy from CarmaCars | mig `0073`, `web/src/features/listing/worker.ts` | Take as is; rename CarmaCars nouns. |
| 14 | Car card photo hover and swipe | Copy from CarmaCars | `l/card-photos.ts`, `Effects`, `.car-card__deck`, `tests/e2e/card-photos.spec.ts` | Take as is; rename CarmaCars nouns. |
| 14 | Renter quick links and licence link in emails | Copy from CarmaCars | mig `0681`, `f/portal/quick-links.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 14 | Logo watermark on public car photos | Copy from CarmaCars | `pages.css`, `f/brand/draw-logo.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 14 | Customer reviews added from outside, with ratings on pages | Copy from CarmaCars | mig `2002` | Take as is; rename CarmaCars nouns. |
| 19 | Renter profile changes after verification | Copy from CarmaCars | mig `1110_r35x_renter_dob`, `1302_r35a_secondary_contact`, `s/self-profile.ts` | Take as is; rename CarmaCars nouns. |
| 19 | Identity review count = what is approved | Copy from CarmaCars | mig `0780`, `99_r33l_admin_fixes.sql` | Take as is; rename CarmaCars nouns. |
| 19 | What we still need from you (renter checklist) | Copy from CarmaCars | mig `1203`, `features/portal/StillNeeded.tsx` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 26 | Unanswered queue | Copy from CarmaCars | mig `1061_r35k_clock_partners_unanswered` (`unanswered_sla_minutes`), `2321_r37_calls_first`, `/admin/unanswered`, `/staff/unanswered`, `f/unanswered` | Take as is; rename CarmaCars nouns. |
| 26 | Bug report | Copy from CarmaCars | mig `2340_r37_bug_reports`, `sa/bug-reports.ts`, `f/bug-report`, `api/bug-report` | Take as is; rename CarmaCars nouns. |
| 26 | Release 'What's new' feed for staff | Copy from CarmaCars | mig `2730_r43_whats_new`, `docs/releases/*.md`, `scripts/gen-release-notes.mjs` | Take as is; rename CarmaCars nouns. |
| 26 | Scheduled operations jobs | Copy from CarmaCars | mig `0020` (`app.job_ops_watch`, `app.job_deposits_due`, `app.job_expiry_watch`, `app.job_reconcile`), `0015` | Take as is; rename CarmaCars nouns. |
| 26 | Staff scorecard | Copy from CarmaCars | mig `0033` (`app.staff_scorecard`), `/va/scorecard`, `/admin/staff/[id]/scorecard` | Take as is; rename CarmaCars nouns. |
| 26 | Find a renter, staff quotes, Turo trip import | Copy from CarmaCars | mig `0033` (`app.staff_quote_request`, `app.save_turo_trip`), `/va/renters`, `/va/quotes/new`, `/va/turo` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 26 | Nobody real on staff yet and tasks close by rule | Copy from CarmaCars | mig `0078` | Take as is; rename CarmaCars nouns. |
| 26 | To do grouping and stale duplicate flags | Copy from CarmaCars | mig `0104` | Take as is; rename CarmaCars nouns. |
| 26 | Staff To do without stale or duplicate tasks | Copy from CarmaCars | mig `0325`, `app.task_merge_new`, `l/portal-ui/time.ts` | Take as is; rename CarmaCars nouns. |
| 28 | Address autofill and official-form coverage tests | Copy from CarmaCars | `f/forms/address-coverage.test.ts`, `f/official-forms/not-mapped.ts`, `f/blindspot/boxes.ts` | Take as is; rename CarmaCars nouns. |
| 28 | Time-of-day-proof database tests | Copy from CarmaCars | `supabase/tests/99_now_board.sql`, `99_lead_time_partner_pricing.sql` | Take as is; rename CarmaCars nouns. |
| 28 | No sideways scroll crawl | Copy from CarmaCars | `web/src/styles/core.css`, `web/tests/lint/crawl-roles.mjs` | Take as is; rename CarmaCars nouns. |

## R2. Quotes, bundles, payments and advertiser portal

**Goal.** Advertisers pay, upload artwork, approve a proof and see their campaigns without staff help.

**Size.** L: about 20 migrations, 3 sessions.

**Build.**

- One quote per request, bundles (multi-area, multi-month, flyer plus door-hanger) as add-ons, promo codes, late-booking pricing, tax; expiry, reminders, reopen; booked when accepted.
- Stripe payments, pay links, deposits, saved card for repeat advertisers, refunds with limits, manual payments, balance chase.
- Artwork upload with file checks (size, resolution), proof approval and advertising terms e-sign; document store and signed links.
- Advertiser portal: campaigns, proofs, run reports, invoices, profile, delete my account; change requests, cancellations with tiers, extra runs (extensions); multi-month campaigns.
- Discount games, exit intent, phone box; staff digests, reminders (artwork deadline), booking-moment messages (run started, run done).

**What changes for AdRunners.**

- "Choices drive charges" maps to area size, volume and slot type; lead-time pricing is the late-booking rule.

**Acceptance (each is a test or a command).**

- [ ] E2E: advertiser accepts a quote, pays, uploads artwork, approves the proof; the booking moves to `artwork_ok`.
- [ ] A file below the set resolution is refused with the exact size needed.
- [ ] A refund above the Finance limit needs Admin approval; no self-approval.
- [ ] One combined CI run is green (text, lint, types, migrations, schema marker, unit, DB, build, smoke, contract test, e2e 375/1440 with axe, audit); post-deploy live check green; release notes and change records written; knowledge base updated.

**Emails to copy.** `renter_payment_receipt`, `renter_payment_failed`, `renter_booking_confirmed`, `staff_offer_approved_paid`, `staff_payment_failed`, `renter_offer_ready`, `renter_offer_reminder`, `renter_offer_expired`, `renter_offer_withdrawn`, `renter_request_declined`, `renter_request_needs_info`, `renter_booking_cancelled`, `renter_booking_cancelled_by_us`, `renter_booking_reminder`, `renter_change_request_received`, `renter_change_request_approved`, `renter_change_request_declined`, `renter_change_proposed`, `renter_change_proposal_reminder`, `renter_change_proposal_expired`, `renter_change_applied`, `renter_agreement_ready`, `renter_agreement_signed`, `renter_agreement_version`, `renter_signing_code`, `document_signing_code`, `renter_refund_issued`, `renter_balance_overdue`, `renter_game_code`, `renter_game_code_reminder`, `renter_game_code_reminder_3d`, `renter_promo_expiry_1d`, `renter_promo_expiry_3d`, `renter_accounts_merged`, `renter_staff_message`, `staff_change_request_received`, `staff_change_proposal_answered`, `staff_renter_replied`, `staff_cancellation_received`, `staff_dispute_opened`, `staff_approval_needed`, `staff_digest_hourly`, `staff_digest_morning_admin`, `staff_digest_eod_admin`, `staff_digest_morning_va_cs`, `staff_digest_eod_va_cs`, `staff_digest_morning_va_sales`, `staff_digest_eod_va_sales`, `staff_digest_morning_va_finance`, `staff_digest_eod_va_finance`, `renter_extension_requested`, `renter_extension_approved`, `renter_extension_declined`, `renter_extension_confirmed`, `staff_extension_requested`.

**Inventory rows.**

| § | Inventory row | Status | Copy from CarmaCars | Change for AdRunners |
|---|---|---|---|---|
| 2 | Self-QA checks | Copy from CarmaCars | `web/scripts/selfqa-checks.mjs`, `l/selfqa-checks.test.ts` | Adapt: same engine, AdRunners nouns and rules. |
| 3 | Google Maps daily caps | Copy from CarmaCars | mig `0113_maps_daily_cap`, `i/maps/{budget,address-book}.ts` | Take as is; rename CarmaCars nouns. |
| 4 | Account merge | Copy from CarmaCars | mig `0955_r35y_account_merge`, email `renter_accounts_merged` | Take as is; rename CarmaCars nouns. |
| 5 | In-window access | Copy from CarmaCars | `docs/permissions.md` s2 | Adapt: live campaign. |
| 5 | View-as (read-only) | Copy from CarmaCars | `l/security/view-as-guard.ts`, `s/view-as.ts`, `api/view-as/{start,exit}`, mig `0036_sign_in`, `2425_r40_view_as_unonboarded_field`, `/read-only` | Take as is; rename CarmaCars nouns. |
| 5 | Forced acceptance of updated terms | Copy from CarmaCars | mig `0721_updated_terms_acceptance`, `f/terms`, `s/terms.ts`, `/admin/settings/terms` | Take as is; rename CarmaCars nouns. |
| 5 | Account deletion | Copy from CarmaCars | `sa/account-deletion.ts`, mig `0390_native_apps`, `0391_native_apps_guides` | Take as is; rename CarmaCars nouns. |
| 6 | Security notice emails | Copy from CarmaCars | emails `account_security_notice`, `owner_bank_details_changed` | Take as is; rename CarmaCars nouns. |
| 6 | Change own sign-in email | Copy from CarmaCars | mig `0742_r33h_change_own_email` | Take as is; rename CarmaCars nouns. |
| 6 | Phone without SMS (abroad) | Copy from CarmaCars | mig `0843_hotfix_contact_phone` | Take as is; rename CarmaCars nouns. |
| 7 | Customer (renter) portal | Copy from CarmaCars | `web/src/app/account/*`, `f/portal`, mig `0028_renter_portal`, `0152_renter_portal_design`, `0452_portals_guides`, `1203_r35h_still_needed`, `2422_r40_guides` | Adapt: campaigns, proofs, run reports. |
| 8 | Bookings search | Copy from CarmaCars | mig `0200_bookings_search` | Adapt: campaign no.. |
| 8 | XLSX/CSV/ZIP export | Copy from CarmaCars | `l/xlsx.ts`, `l/zip.ts`, `app/admin/reports/export`, `api/payments/export` | Take as is; rename CarmaCars nouns. |
| 8 | PDF generation | Copy from CarmaCars | `s/pdf-jobs.ts`, `api/jobs/pdf`, mig `0032_pipeline_documents` | Take as is; rename CarmaCars nouns. |
| 9 | Email volume pacing | Copy from CarmaCars | mig `0583_email_volume`, `ch/11-06-email-volume.md` | Take as is; rename CarmaCars nouns. |
| 9 | Limit-reached falls back to text | Copy from CarmaCars | mig `0212_email_limit_texts` | Take as is; rename CarmaCars nouns. |
| 9 | Inbound email | Copy from CarmaCars | `infra/cloudflare/email-forwarder/worker.js`, `l/platform/inbound-email.ts`, `api/inbound/{ask,turo}` | Take as is; rename CarmaCars nouns. |
| 9 | Email aliases and reply-to desks | Copy from CarmaCars | `docs/email-aliases.md`, mig `0026_reply_to_alignment` | Adapt: same engine, AdRunners nouns and rules. |
| 9 | Text alerts (customer choice) | Copy from CarmaCars | mig `0096_text_alerts`, `sa/notify-channel.ts`, `/account/notifications`, `/owner/notifications` | Take as is; rename CarmaCars nouns. |
| 9 | Staff quiet hours + focus mode | Copy from CarmaCars | mig `0466_staff_alerts_features`, `1872_r35gaps4_staff_quiet_texts_emails` | Take as is; rename CarmaCars nouns. |
| 9 | Staff digests | Copy from CarmaCars | emails `staff_digest_*`, `staff_weekly_summary`, `emails/src/emails/_digest.mjs`, `f/notifications`, mig `0583_email_volume` | Adapt: same engine, AdRunners nouns and rules. |
| 9 | Web push + native push | Copy from CarmaCars | `f/push`, `l/push/{webpush,fcm}.ts`, `s/push.ts`, `api/jobs/push`, mig `0300_push_notifications`, `0463_customer_push_topics`, `0523_alert_prompts_app_links`, `scripts/deploy/vapid.sh` | Take as is; rename CarmaCars nouns. |
| 9 | One alert per booking moment | Copy from CarmaCars | mig `0970_r35z_roles_alerts` | Adapt: run late. |
| 9 | Customer push topics | Copy from CarmaCars | mig `0463_customer_push_topics` | Take as is; rename CarmaCars nouns. |
| 9 | Reminders engine | Copy from CarmaCars | mig `0181_no_evening_reminder`, `0199_interview_reminder_text_only`, `2590_r41_reminders` | Take as is; rename CarmaCars nouns. |
| 9 | Calendar invites (ICS) | Copy from CarmaCars | `api/booking-ics/[token]`, `api/townhall-ics`, `api/ical/[token]` | Take as is; rename CarmaCars nouns. |
| 9 | Booking moments messages | Copy from CarmaCars | mig `0430_booking_moments`, emails `renter_trip_started`, `renter_trip_checkin` | Adapt: run started/done. |
| 9 | Guide/guides links in emails | Copy from CarmaCars | mig `0681_licence_link_emails` | Adapt: same engine, AdRunners nouns and rules. |
| 10 | Caller's own mobile | Copy from CarmaCars | `f/phone/my-number.ts`, mig `2460_r40_caller_mobile`, `2461_r40_calls_guides` | Take as is; rename CarmaCars nouns. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Call lanes (Fleet vs CS) | Copy from CarmaCars | mig `0970_r35z_roles_alerts`, `/staff/fleet/calls` | Adapt: ops vs sales. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Calls first rule | Copy from CarmaCars | mig `2321_r37_calls_first` | Take as is; rename CarmaCars nouns. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 12 | Request-failure follow-up | Copy from CarmaCars | mig `2670`, `2671` | Take as is; rename CarmaCars nouns. |
| 14 | Discount games (customer) | Copy from CarmaCars | `f/games`, `api/games`, mig `0069`, `0081`, `0100`, `0101`, `0170`, `0171`, `0172`, `0176`, `0353`, emails `renter_game_code*`, `/staff/game-leads` | Adapt: same engine, AdRunners nouns and rules. Defaults per `0081`: first game after 1 car page or 15 seconds; the 14-day dismissed wait is gone (`game_dismiss_days` keeps the drawn prize 14 days). |
| 14 | Phone number box (gate) | Copy from CarmaCars | `f/phone-gate`, `api/phone-gate`, mig `0280`, `0490` | Adapt: same engine, AdRunners nouns and rules. |
| 14 | Exit intent | Copy from CarmaCars | mig `0101` | Take as is; rename CarmaCars nouns. |
| 14 | Greeting by name | Copy from CarmaCars | mig `0324`, `ch/11-06-greeting-name.md` | Admin To do greeting name only (Settings > My profile stores `users.greeting_name`, mig `0324`); it is not a returning-visitor greeting (that is `0100`/`0060`, see Live chat). |
| 15 | Promo codes + expiry | Copy from CarmaCars | mig `0161`, emails `renter_promo_expiry_*` | Take as is; rename CarmaCars nouns. |
| 15 | My discounts | Copy from CarmaCars | mig `2423`, `/account/rewards` | Take as is; rename CarmaCars nouns. |
| 16 | One offer per request | Copy from CarmaCars | `f/offers`, `/admin/offers/new`, `/staff/offers/new`, `/staff/quotes/new`, mig `0129`, `0177`, `1300` | Adapt: same engine, AdRunners nouns and rules. |
| 16 | Choices drive charges | Copy from CarmaCars | mig `0250`, `ch/11-04-send-an-offer-one-flow.md` | Adapt: same engine, AdRunners nouns and rules. |
| 16 | Offer expiry, reminders, reopen | Copy from CarmaCars | mig `0502`, `0569`, `0741`, emails `renter_offer_*` | Adapt: same engine, AdRunners nouns and rules. |
| 16 | Instant book / Book now choice | Copy from CarmaCars | mig `1304`, `2430`, `s/book-now.ts` | Adapt: same engine, AdRunners nouns and rules. |
| 16 | Book it now (staff override) | Copy from CarmaCars | mig `0770`, `0810`, `/admin/bookings/new` | Adapt: same engine, AdRunners nouns and rules. |
| 16 | Booked when accepted | Copy from CarmaCars | mig `0540`, `0184` | Adapt: same engine, AdRunners nouns and rules. |
| 16 | Drafts (finish later) | Copy from CarmaCars | mig `0148` | Take as is; rename CarmaCars nouns. |
| 16 | Manual rentals + rentals in progress | Copy from CarmaCars | mig `0046`, `0072`, `0195`, `/staff/field/rentals/new` | Adapt: same engine, AdRunners nouns and rules. |
| 16 | Booking page (six sections) | Copy from CarmaCars | `/admin/bookings/[number]`, `f/booking-page`, `f/booking-sections` | Adapt: same engine, AdRunners nouns and rules. |
| 16 | Renter walkthrough + Do this next | Copy from CarmaCars | `/account/bookings/[number]/walkthrough`, `f/walkthrough`, mig `0291`, `1203`, `2422` | Adapt: artwork, proof. |
| 16 | Change requests and proposals | Copy from CarmaCars | `/account/bookings/[number]/change`, `s/portal/change.ts`, mig `0040`, `0502`, emails `renter_change_*` | Adapt: same engine, AdRunners nouns and rules. |
| 16 | Edit dates, same rate | Copy from CarmaCars | mig `1066`, `1200`, `2370` | Adapt: same engine, AdRunners nouns and rules. |
| 16 | Extensions | Copy from CarmaCars | `/account/bookings/[number]/extend`, mig `0480`, `0482`, `1201`, emails `renter_extension_*` | Adapt: extra run. |
| 16 | Cancellation tiers + non-refundable | Copy from CarmaCars | `/account/bookings/[number]/cancel`, mig `0003`, `0241` | Adapt: same engine, AdRunners nouns and rules. |
| 16 | Pricing: rate cards + overrides | Exists — upgrade (`lib/pricing.ts` print, distribution, area, frequency, quantity-break tables become rate-card settings with the same numbers) | mig `0003`, `0271`, `/admin/vehicles/bulk-rates`, `f/rates` | Adapt: slot prices. |
| 16 | Lead-time pricing | Copy from CarmaCars | mig `0360` | Adapt: late booking. |
| 16 | Long rentals + monthly | Copy from CarmaCars | mig `0139`, `0148`, `0331` | Adapt: multi-month runs. |
| 16 | Add-ons | Copy from CarmaCars | `f/addons`, `/staff/addons`, `/account/bookings/[number]/addons/pay`, mig `0066`, `1109` | Take as is; rename CarmaCars nouns. |
| 16 | Tax rules | Copy from CarmaCars | mig `0112`, `0175`, `0873`, `1105` | Adapt: same engine, AdRunners nouns and rules. |
| 16 | Delivery priced by distance | Copy from CarmaCars | `f/delivery`, `l/delivery.ts`, mig `1403`, `1701` | Adapt: distance. |
| 16 | Secondary contact | Copy from CarmaCars | mig `1302` | Take as is; rename CarmaCars nouns. |
| 16 | Wallet + calendar link | Copy from CarmaCars | `f/wallet`, `s/wallet.ts`, `app/account/bookings/[number]/wallet`, mig `0215` | Take as is; rename CarmaCars nouns. |
| 17 | Stripe payments | Copy from CarmaCars | `i/payments/stripe.ts`, `s/pay-card.ts`, `/account/bookings/[number]/pay`, `s/stripe-events.ts`, `api/webhooks/stripe` | Take as is; rename CarmaCars nouns. |
| 17 | Pay links | Copy from CarmaCars | `/pay/[token]`, `s/{paylink,pay-token}.ts`, mig `0260` | Take as is; rename CarmaCars nouns. |
| 17 | One card charge | Copy from CarmaCars | mig `0680` | Take as is; rename CarmaCars nouns. |
| 17 | Sign and pay on one page | Copy from CarmaCars | mig `0185`, `0750` | Take as is; rename CarmaCars nouns. |
| 17 | Card payments outside + Stripe link | Copy from CarmaCars | mig `0201`, `1081` | Take as is; rename CarmaCars nouns. |
| 17 | Manual payments (cash, e-Transfer) | Copy from CarmaCars | mig `0044`, `0970`, `sa/manual-records.ts` | Take as is; rename CarmaCars nouns. |
| 17 | Payments view (Finance) | Copy from CarmaCars | `/admin/payments`, `/staff/payments`, `f/money`, `api/payments/export`, mig `0151` | Take as is; rename CarmaCars nouns. |
| 17 | Deposit holds | Copy from CarmaCars | `s/deposit-auto.ts`, `api/jobs/deposits`, mig `0261`, `0262`, `0541`, `0582`, `2650`, `0213` | Adapt: same engine, AdRunners nouns and rules. |
| 17 | Refunds and disputes | Copy from CarmaCars | mig `0005`, `0032`, `s/agreements/dispute-pack.ts`, email `renter_refund_issued`, `staff_dispute_opened` | Take as is; rename CarmaCars nouns. |
| 17 | Balance overdue chase | Copy from CarmaCars | email `renter_balance_overdue` | Take as is; rename CarmaCars nouns. |
| 17 | Dev fake payments | Copy from CarmaCars | `api/dev/fake-payments`, `i/payments/fake.ts` | Take as is; rename CarmaCars nouns. |
| 18 | In-house e-signature everywhere | Copy from CarmaCars | `f/signing`, `s/signing/{certified,content,prepare}.ts`, `api/sign/prepare`, mig `0154`, `0186`, `0193`, `0720`, `0790` | Take as is; rename CarmaCars nouns. |
| 18 | Sign links and sign-now | Copy from CarmaCars | `/sign/agreement/[token]`, `/sign/driver/[token]`, `/sign/owner/[token]`, `/admin/bookings/[number]/sign-now`, `s/sign-requests.ts` | Take as is; rename CarmaCars nouns. |
| 18 | Agreement generation, versions, wording per booking | Copy from CarmaCars | `s/agreements/{bundle,versions}.ts`, `s/agreement-auto.ts`, `api/jobs/agreements`, `api/agreement-version/[token]/[which]`, mig `0154`, `0178`, `0198`, `0542` | Adapt: ad terms. |
| 18 | Paper signature fallback (refused) | Copy from CarmaCars | mig `0044`, `0790`, mig `0720` | No paper signature for anyone since `0720` (`app.no_paper_guard` refuses it); every agreement goes through e-signature; old paper records stay readable and voidable. |
| 18 | Document store | Copy from CarmaCars | `f/documents`, `s/files.ts`, `app/*/documents/[id]`, mig `0001`, `0032`, emails `owner_document_due`, `staff_expiry_watch` | Take as is; rename CarmaCars nouns. |
| 18 | Forms drafts | Copy from CarmaCars | mig `0022`, `0094` | Take as is; rename CarmaCars nouns. |
| 18 | Legal texts for lawyer | Copy from CarmaCars | mig `0051`, `0053` | Take as is; rename CarmaCars nouns. |
| 26 | Approvals | Copy from CarmaCars | email `staff_approval_needed`, mig `0012` | Take as is; rename CarmaCars nouns. |
| 26 | View-as and portals list | Copy from CarmaCars | `/admin/portals` | Take as is; rename CarmaCars nouns. |
| 26 | New-request pulse | Copy from CarmaCars | mig `1055` | Take as is; rename CarmaCars nouns. |
| 29 | Account merge | Copy from CarmaCars | mig `0955` | Take as is; rename CarmaCars nouns. |
| 3 | Google Maps SKU caps as settings | Copy from CarmaCars | mig `0113_maps_daily_cap`, `2120_r36x_ca_addresses`, `l/forms/` | Take as is; rename CarmaCars nouns. |
| 3 | Email day limit wording from settings | Copy from CarmaCars | mig `0869`, `0900`, `f/usage` (`cfEmailSentence`) | Take as is; rename CarmaCars nouns. |
| 5 | Staff inactivity lock | Copy from CarmaCars | mig `1060_r35k_staff_onboarding` (`staff_inactive_lock_days` 10, `staff_inactive_warn_days` 7, `app.job_staff_inactivity`, `staff_profiles.last_seen_at`, `lock_reason`), `1062`, email `staff_inactivity_warning`, alert `staff_inactive_locked` | Take as is; rename CarmaCars nouns. |
| 6 | Assistant portal limits | Copy from CarmaCars | mig `0031` (`app.va_list`, `app.va_read`, `app.va_do`, `app.va_guard_booking_edit`, `app.investor_do`, `staff_blocked_terms`, `task_rules approve_refund`/`investor_request`) | Take as is; rename CarmaCars nouns. |
| 6 | Finance works the Partners section | Copy from CarmaCars | mig `1061` | Take as is; rename CarmaCars nouns. |
| 9 | Email footer contact values | Copy from CarmaCars | mig `2427_r40_outbox_contact_values`, `1851_r35g2_phone_number`, `emails/build.mjs` | Take as is; rename CarmaCars nouns. |
| 9 | Outbox decisions, consent and suppression | Copy from CarmaCars | mig `0018` (`app.has_marketing_consent`, `app.email_suppressed`, `app.unsubscribe`, `app.outbox_record_bounce`) | Take as is; rename CarmaCars nouns. |
| 9 | Send priority classes and daily cap rules | Copy from CarmaCars | mig `0018` (`notify_daily_cap`, `notify_monthly_cap`, `notify_class_limits`, `notify_marketing_*`, `notify_backoff_minutes`, `notify_sending_lock_minutes`, `notify_max_attempts`), `0043_email_cap`; function `app.outbox_claim` | Take as is; rename CarmaCars nouns. |
| 9 | Notification jobs and run keys | Copy from CarmaCars | mig `0023_notification_wiring` (`app.job_notify_reminders`, `app.job_notify_scheduled`) | Take as is; rename CarmaCars nouns. |
| 9 | Emails carry no numbered-company name | Copy from CarmaCars | `emails/src/brand.mjs`, `emails/src/layout.mjs`, `emails/check.mjs`, mig `0023` (`notify_photo_base_url`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 9 | Reply-to resolution order | Copy from CarmaCars | mig `0025`, `0026_reply_to_alignment` (`email_aliases`, `email_reply_to`, `app.email_reply_to_for`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 9 | Hand-added charge line emails | Copy from CarmaCars | mig `0024_gap_fixes` (`app.manual_charge_after`, `app.ntf_payload_base`) | Take as is; rename CarmaCars nouns. |
| 9 | Email cap protects sign-in emails | Copy from CarmaCars | mig `0043_email_cap` (`app.auth_emails_today`, `app.outbox_defer`, `app.email_usage`, `notify_class_limits`, `notify_cap_warn_bps`), `supabase/functions/send-outbox` | Take as is; rename CarmaCars nouns. |
| 9 | Statement and invoice emails with PDFs | Copy from CarmaCars | mig `0032_pipeline_documents`, `0033_gap_close` (`app.statement_mail_due`, `app.statement_mail_release`, `app.outbox_file_refs`, `app.send_insurer_invoice_email`), `web/src/server/statement-mail.ts`, `/api/jobs/statements` | Take as is; rename CarmaCars nouns. |
| 9 | No typed days or amounts in emails | Copy from CarmaCars | mig `0051` (`app.ntf_setting_words`), `supabase/seed/0051_gen_catalogue.mjs` | Take as is; rename CarmaCars nouns. |
| 9 | Text alert routing rules | Copy from CarmaCars | mig `0096_text_alerts`, `web/src/features/phone/` | Take as is; rename CarmaCars nouns. |
| 9 | Text quiet hours end on the Toronto clock | Copy from CarmaCars | mig `0282_text_quiet_end_clock` | Take as is; rename CarmaCars nouns. |
| 9 | Alerts asked at the right moment | Copy from CarmaCars | mig `0523` | Take as is; rename CarmaCars nouns. |
| 9 | Quiet-hours summary | Copy from CarmaCars | mig `0970` | Take as is; rename CarmaCars nouns. |
| 14 | Discount game settings | Copy from CarmaCars | mig `0069_discount_games` (`game_*`), `0081`, `0094`, `0172`, `0176`, `0353`, `f/games` | Take as is; rename CarmaCars nouns. |
| 14 | Phone-number box limits | Copy from CarmaCars | mig `0280_phone_gate`, `0490_phone_gate_four_photos` (`phone_gate_*`), `sa/phone-gate.ts`, `api/phone-gate` | Adapt: order form; rename CarmaCars nouns. |
| 14 | Contact-capture follow-up | Copy from CarmaCars | mig `0090_contact_capture` (`capture_*`), `0320` (`capture_followup_days`), email `renter_continue_request` | Take as is; rename CarmaCars nouns. |
| 14 | Live chat settings | Copy from CarmaCars | mig `0060` (`chat_*`), `0100` (`chat_greeting_topic_text`), `0370` (`chat_auto_close_minutes`), `2751_r43_auto_reply_after_staff` (`auto_reply_after_staff_minutes`) | Take as is; rename CarmaCars nouns. |
| 14 | Game prizes, draw and code rules | Copy from CarmaCars | mig `0069_discount_games` (`game_prizes`, `game_claims`, `game_plays`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 14 | When the game shows and what it never does | Copy from CarmaCars | mig `0069`, `web/src/features/games/rules.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 14 | Game claim lead, task, emails, retention | Copy from CarmaCars | mig `0069`, `/admin/leads`, `/va/game-leads`, `/admin/settings/discount-games` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 14 | Game timing, re-show and booking-form offer rules | Copy from CarmaCars | mig `0081_games_timing_booking` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 14 | Card pack game, rare prizes and the prize table | Copy from CarmaCars | mig `0081` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 14 | Address lookup fills the parts in admin forms and abroad | Copy from CarmaCars | `address-parts.ts`, `api/address`, `api/address/place`, `address-autofill.spec.ts` (17 fields) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 14 | Saved game prize pops up once a visit | Copy from CarmaCars | mig `0176_games_repop_play_again`, `f/games/{rules,GameGate,GamePopup}`, `games.css` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 14 | Play again keeps the better prize | Copy from CarmaCars | mig `0176` (`app.game_start_core`, `app.game_prize_value`, `app.game_keep_better`, `app.server_game_claim` refuses a closed play `kept_other`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 14 | Discount game visit rules and Preview | Copy from CarmaCars | mig `0353`/`0100` settings, `f/games/rules.ts`, e2e `games-0100.spec.ts`, `games-preview.spec.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 14 | Canadian address database | Copy from CarmaCars | mig `2120`, `integrations/maps/address-book.ts` | Take as is; rename CarmaCars nouns. |
| 15 | Promo code end dates and reminders | Copy from CarmaCars | mig `0161_promo_code_expiry` (`promo_reminders`, `app.promo_reminders_run`, `app.promo_code_problem`, `public.server_my_promo_codes`), suite `99_promo_expiry.sql` | Take as is; rename CarmaCars nouns. |
| 16 | Offer lifetime and reminders | Copy from CarmaCars | mig `0016_request_to_book` (`offer_expiry_hours`), `0018` (`notify_offer_reminder_hours`, `notify_offer_halfway_below_hours`), `0064` (`stale_request_expire`, `stale_request_email_renter`), `0569`, `0741` | Take as is; rename CarmaCars nouns. |
| 16 | Recovery emails (abandoned steps) | Copy from CarmaCars | mig `0062` (`recovery_emails_enabled`, `recovery_request_hours`, `recovery_offer_hours`, `recovery_pay_minutes`, `recovery_change_hours`, `recovery_second_hours`, `recovery_max_emails`, `recovery_send_from_hour`, `recovery_send_until_hour`), emails `renter_recovery_request`, `_offer`, `_pay`, `_change` | Take as is; rename CarmaCars nouns. |
| 16 | Request that fails is kept | Copy from CarmaCars | mig `2670_r42_request_failures` (`app.request_refusal`, `booking_request_failures`, `server_booking_request_failed`, `server_request_failures`), `2672`, `ch/11-12-r42-request-failures.md` | Take as is; rename CarmaCars nouns. |
| 16 | Long rental settings | Copy from CarmaCars | mig `0139_long_rentals` (`long_rental_*`, `staff_may_edit_*`), `1066_r35k_same_rate_fixed_plan`, `0331`, `0148` | Adapt: recurring runs; rename CarmaCars nouns. |
| 16 | Price and policy defaults | Exists — upgrade (seed defaults from `lib/pricing.ts` and the calculator defaults (EXISTING.md)) | mig `0271_weekend_above_daily` (`weekend_premium_bps`), `0079` (`cancel_refund_*`), `0241` (`non_refundable_min_days`), `0058` (`custom_price_max_discount_bps`), `0064` (`default_km_allowance_per_day`), `0161` (`promo_default_valid_days`), `0230` (`card_types_accepted`), `1304` (`instant_book_repeat_enabled`, `instant_book_min_rentals`), `2430` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Lead-time pricing tiers | Copy from CarmaCars | mig `0360_lead_time_pricing` (`lead_time_enabled`, `lead_time_tiers`, `lead_time_insurer`), `0361` (`partner_discount_bps`), `2370_r38_short_notice_waiver` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Booking status machine and database guards | Copy from CarmaCars | mig `0016_request_to_book` (`app.booking_before_write`, `app.request_booking`, `app.adjust_booking`, `app.reprice_booking`, `app.send_offer`, `app.approve_offer`, `app.request_offer_change`, `app.decline_booking_request`, `app.withdraw_offer`), `ch/0016_request_to_book.md` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Offer versions and booking history | Copy from CarmaCars | mig `0016` (`booking_offers`, `booking_events`, `app.log_booking_event`, `app.issue_offer`, `app.close_offer`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Expired offer closes the request, staff can reopen | Copy from CarmaCars | mig `0016_request_to_book` (`offer_expiry_hours` 24, `app.job_offers_expire`), `0025_owner_answers` (`app.expire_offers`, `app.reopen_expired_request`) | Take as is; rename CarmaCars nouns. |
| 16 | Promo codes (rules) | Copy from CarmaCars | mig `0016` (`promo_codes`, `promo_redemptions`, `app.promo_code_problem`, `app.apply_promo_code`, `app.remove_promo_code`, `app.promo_discount_cents`, charge types `promo_discount`, `staff_discount`) | Take as is; rename CarmaCars nouns. |
| 16 | Reviews (submission rules) | Copy from CarmaCars | mig `0016` (`reviews`, `app.submit_review`, `app.public_reviews`, `app.guard_review`) | Take as is; rename CarmaCars nouns. |
| 16 | Booking numbers and permission rules for the flow | Copy from CarmaCars | mig `0016` (`booking_number_seq`, RLS on the seven new tables, `renter_bookings`/`owner_bookings` views) | Take as is; rename CarmaCars nouns. |
| 16 | Public request submission (one transaction) | Copy from CarmaCars | mig `0019_booking_app` (`app.submit_booking_request`, `bookings.request_key`, `request_details`), `ch/0019_booking_app.md` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Request rate limits | Copy from CarmaCars | mig `0019` (`app.rate_limit`, `app.request_ip`, `app.public_rate_check`) | Take as is; rename CarmaCars nouns. |
| 16 | Quote and availability search | Copy from CarmaCars | mig `0019` (`app.price_quote`, `app.quote_booking`, `app.search_available`, `app.age_band`), `public` wrappers `quote_booking`, `search_available` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Browser vs server action split | Copy from CarmaCars | mig `0019` section 1, `supabase/tests/04_rls.sql` | Take as is; rename CarmaCars nouns. |
| 16 | Agreement opening and signature records | Copy from CarmaCars | mig `0019` (`app.open_rental_agreement`, `app.record_signature`, `app.complete_signature_request`, `app.attach_signed_agreement`, `rental_agreement_number_seq`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Confirmation under a vehicle lock | Copy from CarmaCars | mig `0019` (`app.record_booking_payment`, `app.confirm_unpaid_booking`, `app.booking_payment_capture_failed`, `webhook_events`) | Take as is; rename CarmaCars nouns. |
| 16 | Questions from staff on a request | Copy from CarmaCars | mig `0019` (`booking_info_requests`, `app.ask_booking_info`, `app.reply_booking_info`, `app.close_booking_info`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Renter cancel, extend and change rules (as built) | Copy from CarmaCars | mig `0019` (`app.cancel_booking`, `app.request_extension`, `app.apply_booking_change`, `booking_change_requests`), `0020` task triggers | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | One task per event (merged design) | Copy from CarmaCars | `ch/0019_0020_integration.md`, mig `0019`, `0020` | Take as is; rename CarmaCars nouns. |
| 16 | Timing answers as defaults | Copy from CarmaCars | mig `0025` (`booking_min_notice_minutes`, `turnaround_buffer_minutes`, `take_deposit_lead_minutes`, `app.add_opening_minutes`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Vehicle classes, deposit tiers, km choices | Copy from CarmaCars | mig `0025` (`vehicle_classes`, `vehicle_class_links`, `deposit_tiers`, `km_allowance_choices`, `app.set_vehicle_classes`, `app.rate_card_choices`, `app.set_vehicle_deposit`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Delivery fee rules and airports | Copy from CarmaCars | mig `0025` (`app.delivery_fee`, `app.apply_booking_places`, `app.set_booking_places`, `airports`, `bookings.pickup_location_kind`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Review request hold on problem bookings | Copy from CarmaCars | mig `0025` (`review_request_decisions`, `app.booking_review_problems`, `app.decide_review_request`, trigger `marketing_sends_review_guard`) | Take as is; rename CarmaCars nouns. |
| 16 | Staff-proposed booking change and amendment | Copy from CarmaCars | mig `0040_operations_gaps` (`app.propose_booking_change`, `app.job_booking_changes`, `app.open_booking_amendment`, `app.sign_booking_amendment`, `app.attach_signed_amendment`), `web/src/features/agreement/amendment.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Earlier requests attach on verified email | Copy from CarmaCars | mig `0040` (`app.account_email_verified`, `account_links`) | Take as is; rename CarmaCars nouns. |
| 16 | Add a rental by hand (rules) | Copy from CarmaCars | mig `0046`, `0049` (`/admin/bookings/new`, `/va/.../new`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Add-ons catalogue (rules) | Copy from CarmaCars | mig `0066_add_ons` (`addons`, `app.addons_resolve`, `booking_addons`, `booking_line_items.booking_addon_id`) | Take as is; rename CarmaCars nouns. |
| 16 | Add-ons on a booking and money | Copy from CarmaCars | mig `0066` | Take as is; rename CarmaCars nouns. |
| 16 | Recovery email rules (consent, stops, quiet) | Copy from CarmaCars | mig `0062` (`recovery_emails`, `app.job_booking_recovery`) | Take as is; rename CarmaCars nouns. |
| 16 | Pickup fee default | Copy from CarmaCars | mig `0079` | Take as is; rename CarmaCars nouns. |
| 16 | Draft autosave and Unfinished rentals | Copy from CarmaCars | mig `0148_long_rentals_2` (`rental_drafts`), door `ops_read drafts/draft_get`, `ops_do draft_save/draft_close` | Take as is; rename CarmaCars nouns. |
| 16 | Hold the car while I finish | Copy from CarmaCars | mig `0148` | Adapt: slots; rename CarmaCars nouns. |
| 16 | Merge duplicate renters | Copy from CarmaCars | mig `0148`, door `ops_read renter_duplicates`, `ops_do renter_merge` | Take as is; rename CarmaCars nouns. |
| 16 | Offer sign-in link for unconfirmed renters | Copy from CarmaCars | mig `0148` (`app.offer_continue_link`, 0090 link) | Take as is; rename CarmaCars nouns. |
| 16 | Staff-made offer housekeeping | Copy from CarmaCars | mig `0148` (`app.booking_price_spec`), `deliveryDistance` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Request claim ("I'm answering this") | Copy from CarmaCars | mig `0177_one_offer_per_request` (`request_claims`, `app.request_answer_guard`), `f/offers/claim.ts`, suite `99_offer_claims.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | One answer enforced in the database | Copy from CarmaCars | mig `0177` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Sales wait before answering | Copy from CarmaCars | mig `0177`, Program settings > Booking requests and offers | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Why the answer buttons are off | Copy from CarmaCars | `ch/2026-10-28-sales-request-answer`, `f/offers/claim.test.ts`, e2e `sales-request-offer.spec.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Sales opens a booking waiting for payment | Copy from CarmaCars | mig `0184_sales_sees_pending_payment` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Amounts typed before or after tax | Copy from CarmaCars | mig `0175_tax_included_prices` (`app.price_lines.rate_sheet_rental_cents`, `app.price_quote` staff options, `price_tax` included/plus from 0112), `f/sales/taxIncluded.ts`, `TaxModeToggle.tsx` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Discounts apply to the rental charge only | Copy from CarmaCars | mig `0186_esign_no_code_discount_scope` (`app.price_lines`, `app.promo_discount_cents`, `app.preview_extension`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Staff assistant tax-included arguments | Copy from CarmaCars | `f/assistant`, `ch/2026-10-27-tax-included-prices` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Renters complete the agreement's missing details | Copy from CarmaCars | mig `0195`, `f/portal/CompleteDetails.tsx`, `renter-details.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Cars filters make, model, colour | Copy from CarmaCars | `ch/2026-10-31-hiring-calls-and-fleet-filters` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Review screen mode conversion fix | Copy from CarmaCars | `f/sales/taxIncluded.ts` (`convertBoxes`), `f/admin/BookingReview.tsx`, e2e `release-21b.spec.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Send an offer as seven steps | Copy from CarmaCars | mig `0250_choices_drive_charges` (SCHEMA_MARKER 0250), `f/offers/{OfferComposer,model}.ts(x)`, `f/admin/BookingReview.tsx`, `f/supply/ManualRentalForm.tsx`, `missingFields` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Payment plans (pay every) | Copy from CarmaCars | mig `0330` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Requests and offers queue and All bookings rows | Copy from CarmaCars | mig `0332`, `0333`, `f/bookings-now/{parts,RequestsQueue,BookingRows}.tsx`, `app.booking_cards` (`ops_read booking_cards`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Short-notice and ahead-of-time price interplay with the weekend rule | Copy from CarmaCars | mig `0360`, `0271` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Duplicate expired requests are archived | Copy from CarmaCars | mig `0780` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Filter chips and Requests numbers | Copy from CarmaCars | `ListFilters`, `chipHref`, mig `0741` | Take as is; rename CarmaCars nouns. |
| 16 | Replaced by / Replaces notes | Copy from CarmaCars | mig `0810` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Change the car before pickup | Copy from CarmaCars | mig `0910`, `app.car_change`, `99_r35w_booking_ops.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Sales gets a renter ready | Copy from CarmaCars | mig `1106`, `features/booking-page/readiness.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 17 | Delivery price by distance | Copy from CarmaCars | mig `1403_r35b_delivery_distance` (`delivery_base_cents`, `delivery_included_km`, `delivery_per_km_cents`, `delivery_road_factor`), `1701_r35fix_delivery_origin` (`delivery_origin_address`, `company_latitude`, `company_longitude`), `l/delivery.ts`, `f/delivery` | Adapt: distributor travel; rename CarmaCars nouns. |
| 17 | Pay again and Apple Pay note | Copy from CarmaCars | `s/pay-token.ts`, `s/pay-card.ts`, `ch/10-31-pay-again-after-refusal.md`, `ch/10-31-apply-pay-note.md`, `ch/11-04-pay-link-confirms.md` | Take as is; rename CarmaCars nouns. |
| 17 | Link outside payment to a booking | Copy from CarmaCars | mig `1081_r35l_stripe_link`, `s/stripe-events.ts`, `ch/11-08-r35-live-map-speed-stripe-link.md` | Take as is; rename CarmaCars nouns. |
| 17 | Card payment guard settings | Copy from CarmaCars | mig `0129` (`stripe_moto_enabled`), `0230`, `0262_debit_deposit`, `0750`, `2650`, `s/pay-card.ts` | Take as is; rename CarmaCars nouns. |
| 17 | Issue an approved refund | Copy from CarmaCars | mig `0032` (`app.refund_issue_begin`, `app.refund_issue_finish`, `app.deposit_preview`) | Take as is; rename CarmaCars nouns. |
| 17 | Generated documents and who may download | Copy from CarmaCars | mig `0032` (`generated_documents`, `app.pdf_facts`, `app.file_access`, `app.file_record`), routes `/files/<kind>/<record>`, `/d/<token>` | Take as is; rename CarmaCars nouns. |
| 17 | Paid before signing (rules) | Copy from CarmaCars | mig `0185_paid_before_signing` | Take as is; rename CarmaCars nouns. |
| 17 | Card payment hotfix (extended authorization refusal) | Copy from CarmaCars | `ch/2026-10-30-card-hold-no-extended-authorization`, `s/pay-card.ts`, `i/payments/stripe` | Take as is; rename CarmaCars nouns. |
| 17 | Record a card payment taken outside the site | Copy from CarmaCars | mig `0201_card_payment_outside` (`app.record_card_payment`), `f/money/CardTools.tsx`, `ops_do record_card_payment` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 17 | Staff pay links take the booking's cards | Copy from CarmaCars | mig `0213`, `s/pay-card.ts` | Take as is; rename CarmaCars nouns. |
| 17 | Text first by default | Copy from CarmaCars | mig `0213`, `0212`, `f/offers/model.ts`, `OfferComposer.tsx` | Take as is; rename CarmaCars nouns. |
| 17 | Pay link paid in full confirms the booking | Copy from CarmaCars | mig `0260` | Take as is; rename CarmaCars nouns. |
| 17 | Booking Money tab: Rental charges and Security deposit | Copy from CarmaCars | mig `0582`, `f/money/{BookingMoney.tsx,money-panels.ts}`, e2e `booking-money-panels.spec.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 17 | Deposits stay holds, with re-authorize | Copy from CarmaCars | mig `0541`, `f/payments/stripe.ts` | Take as is; rename CarmaCars nouns. |
| 17 | Charge the renter and deposit reasons | Copy from CarmaCars | mig `0750`, `f/booking-page/BookingPage.tsx`, `f/money/charge-reasons` | Take as is; rename CarmaCars nouns. |
| 17 | Expired deposit holds | Copy from CarmaCars | mig `0750` | Take as is; rename CarmaCars nouns. |
| 17 | Debit deposit processing fee | Copy from CarmaCars | mig `0750` | Take as is; rename CarmaCars nouns. |
| 17 | Finance countdowns | Copy from CarmaCars | mig `1010`, `app.drr_countdowns` | Take as is; rename CarmaCars nouns. |
| 18 | Booking-level agreement versions | Copy from CarmaCars | mig `0542`, `0900` (`app.agreement_changes`), `0154` (`agreement_claim_check`, `esign_strict`, `esign_typed_fallback`, `esign_code_required`, `esign_code_minutes`), `s/signature-lines.ts` | Take as is; rename CarmaCars nouns. |
| 18 | Signatures on paper | Copy from CarmaCars | mig `0044` (`paper_signatures`, `app.record_paper_signature`) | Take as is; rename CarmaCars nouns. |
| 18 | Signing without crashing: prepare per document, copies as jobs | Copy from CarmaCars | mig `0077`, `/api/sign/prepare`, `/api/jobs/pdf` | Take as is; rename CarmaCars nouns. |
| 18 | E-sign steps for every signature | Copy from CarmaCars | mig `0193_esign_everywhere`, `f/signing/{terms,EsignFlow,PackageSignForm,certificate}.ts(x)`, `s/actions/esign.ts`, `s/signing/certified.ts`, email `document_signing_code`, suite `99_esign_everywhere.sql` | Take as is; rename CarmaCars nouns. |
| 18 | E-sign one-time code optional | Copy from CarmaCars | mig `0186`, `0154`, `f/signing/EsignFlow.tsx`, `certificate.ts` | Take as is; rename CarmaCars nouns. |
| 18 | Edit the agreement (every printed field) | Copy from CarmaCars | mig `0183_staff_docs_insurer_agreement` | Take as is; rename CarmaCars nouns. |
| 18 | Agreement wording per booking (Edit the wording) | Copy from CarmaCars | mig `0198_agreement_wording`, `booking_clause_overrides`, `agreement_clauses`, `f/agreement/wording.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 18 | Legal name alone on invoices, receipts and statements | Copy from CarmaCars | mig `0321`, `0322`, `f/documents/pdf.ts`, `pdf-company.test.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 19 | Staff upload a renter's documents | Copy from CarmaCars | mig `0183` | Take as is; rename CarmaCars nouns. |
| 26 | Staff assistant: model, tools and confirm flow | Copy from CarmaCars | mig `0080`, `web/src/features/assistant/tools.ts`, `api/staff/assistant` | Take as is; rename CarmaCars nouns. |

## R2a: iOS and Android apps (owner rule, 2026-11-13) (M)

Owner decision 2026-11-13: every business gets real iOS and Android apps. This release ships right after R2, the first release with customer accounts, so the app has something to sign in to. It is a copy of CarmaCars' store app with AdRunners's branding (CLAUDE.md "Apps (owner rule)").

**Goal.** AdRunners on the App Store and Google Play as one app for advertisers and distributors (Apple guideline 4.3 refuses near-identical apps, so one app for every role): a Capacitor shell around the site's `/app`, so every later site release reaches the app at once.

**Copy from CarmaCars.** `apps/carmacars/` (`capacitor.config.ts`, `scripts/{gen-assets,native-setup,check-app}.mjs`, `scripts/ios-project.rb`, `store/ios/en-CA`, `store/android/en-CA`, `www/` offline screen), `.github/workflows/apps.yml`, `docs/apps/{publish,store-listing}.md`, `web/src/lib/native/{bridge,camera,shell}.ts` (+ tests), `web/src/server/app-shell.ts`, `web/src/features/app-shell/*` (AppShell, AppShellMount, AppProfile, AppUnlockCard, DeleteAccountCard, ShareButton), `l/push/fcm.ts`, `api/app-links/{apple,android}`, mig `0390_native_apps`, `0391_native_apps_guides`. Inventory rows: Store app (Capacitor) (27), Native app links (6) (both moved here), plus Web push + native push (9) and Account deletion (5), already shipped in the earlier release, wired to the app.

**What changes for AdRunners.**

- Folder `apps/adrunners/`, app name `AdRunners`, bundle and package id `ca.adrunners.app`, user agent `AdRunnersApp/1 ios|android`, Android alert channel "AdRunners alerts". Icons, splash, Play feature graphic generated by `gen-assets.mjs` from the brand kit (no CarmaCars marks).
- Deep links and universal links for `adrunners.ca`: `/account/*`, `/quote/*`, `/areas/*`, `/distribution/*`. `/.well-known/apple-app-site-association` and `assetlinks.json` from repository variables `APP_APPLE_TEAM_ID` and `APP_ANDROID_CERT_SHA256` (404 until set).
- Native camera: artwork photo or scan upload on the slot booking, distributor proof-of-delivery photos and street photos (R3) returned to the same field.
- Push (FCM, APNs through Firebase): quote ready, proof to approve, payment due, run started, run done; for distributors (R3) new drop, drop changed, drops today. Off until the Firebase service account is in the server env as `FCM_SERVICE_ACCOUNT`; browser push unaffected.
- Inside the app: hide footer link lists, provider sign-in buttons and Add-to-Home-Screen steps (`data-shell="app"`), App lock with Face ID / Touch ID / fingerprint, offline screen with Try again, share sheet on public pages, in-app banner for alerts. 
- Store listings in `apps/adrunners/store/{ios,android}/en-CA` and `docs/apps/store-listing.md`: name, subtitle, description and keywords written in AdRunners's voice from the site copy, privacy labels and data safety (no tracking), age rating, screenshot plan at 375 and tablet, review notes with a demo account on `example.test`.
- Builds by `apps.yml`, run manually only: Android signed bundle to Internal testing, iPhone to TestFlight with cloud signing; a platform with missing secrets is skipped with a notice. `check-app.mjs` runs in the one CI run (config, offline screen, icon sizes, listing limits, no keys in the folder).
- Developer accounts: Almash Corp's Apple Developer and Google Play organisation accounts (OPEN_QUESTIONS); owner steps in SETUP.md.

**Acceptance.**

1. `check-app.mjs` passes in CI; no key, keystore or Firebase file is committed.
2. A TestFlight build and an Internal testing build install, open `/app`, sign in by email, show the right portal, and work offline with the Try again screen.
3. A tapped push opens the right page; a `adrunners.ca` link opens the app on both phones.
4. Delete my account works in the app; App lock asks on open and after 5 minutes away.
5. Store listing drafts pass the length limits and contain no other brand's name.

**Inventory rows.**

| § | Inventory row | Status | Copy from CarmaCars | Change for AdRunners |
|---|---|---|---|---|
| 27 | Store app (Capacitor) | Copy from CarmaCars | `apps/carmacars/`, `wf/apps.yml`, `docs/apps/`, `l/native/`, mig `0390` | Adapt: one AdRunners app for advertisers and distributors, see above. |
| 6 | Native app links | Copy from CarmaCars | `api/app-links/{apple,android}` | Take as is; ships with the app. |

## R3. Distributors and runs

**Goal.** Runs are planned, printed, delivered and proven.

**Size.** L: about 16 migrations, 3 sessions.

**Build.**

- Distributor application, onboarding, agreements, distributor portal (assigned routes, checklist, photo proof of drops, pay); earnings calculator for recruits.
- Run calendar with capacity and conflicts, "Now" board (runs this week), shifts, clock in/out with location, daily checks; field manifest.
- Print partner handoff (supplier handoffs), incidents, overdue runs tracker; distributor never sees advertiser prices (DB-enforced).

**What changes for AdRunners.**

- Field jobs are distribution runs taken as is; handover becomes proof-of-delivery photos.

**Acceptance (each is a test or a command).**

- [ ] A distributor on a 375-wide phone cannot close a route without the required drop photos.
- [ ] A DB test proves the distributor role cannot read advertiser price columns.
- [ ] An unfinished run past its date raises an overdue alert once.
- [ ] One combined CI run is green (text, lint, types, migrations, schema marker, unit, DB, build, smoke, contract test, e2e 375/1440 with axe, audit); post-deploy live check green; release notes and change records written; knowledge base updated.

**Emails to copy.** `owner_application_received`, `owner_application_approved`, `owner_application_declined`, `owner_application_info_requested`, `owner_account_created`, `owner_onboarding_steps`, `owner_agreement_ready`, `owner_agreement_to_sign`, `owner_agreement_signed`, `owner_new_booking`, `owner_booking_changed`, `owner_booking_confirmed`, `owner_document_due`, `owner_form_approved`, `owner_form_rejected`, `staff_owner_application_received`, `staff_owner_form_uploaded`, `staff_expiry_watch`, `staff_field_job_assigned`, `staff_field_job_changed`, `staff_field_jobs_today`, `staff_field_jobs_tomorrow`, `staff_agreement_reminder`, `staff_incident_reported`, `staff_calendar_conflict`, `staff_digest_morning_va_fleet`, `staff_digest_eod_va_fleet`, `renter_rental_started`, `renter_return_complete`, `owner_trip_completed`.

**Inventory rows.**

| § | Inventory row | Status | Copy from CarmaCars | Change for AdRunners |
|---|---|---|---|---|
| 5 | SSRF guard on partner feeds/photos | Copy from CarmaCars | `ch/11-11-r35-security-audit.md`, `s/drive-import.ts` | Take as is; rename CarmaCars nouns. |
| 5 | Owner fee privacy | Copy from CarmaCars | mig `1830_r35g_owner_fee_privacy`, `0156_owner_hide_revenue` | Adapt: distributor. |
| 7 | Supplier (owner) portal | Copy from CarmaCars | `web/src/app/owner/*`, `f/owner`, mig `0029_owner_portal`, `0150_owner_investor_portal_design` | Adapt: distributor portal. |
| 7 | Field (crew) portal | Copy from CarmaCars | `web/src/app/staff/field/*`, `f/field`, `f/field-portal`, mig `0159_field_portal_design`, `0930_r35x_field_work` | Adapt: distributors. |
| 9 | Owner trip-complete email | Copy from CarmaCars | mig `2620_r41_owner_trip_email`, emails `owner_trip_completed`, `owner_weekly_summary` | Adapt: distributor. |
| 12 | Sales brings in suppliers | Copy from CarmaCars | mig `0340`, `0342`, `/staff/owner-leads` | Adapt: distributors. |
| 14 | Earnings calculator | Exists — upgrade (the campaign estimate calculator (print, distribution, bundle) is the AdRunners calculator; keep its maths) | mig `0354`, `/list-your-car` | Adapt: distributor earnings. |
| 15 | Supplier pipeline (recruitment) | Copy from CarmaCars | `f/owner-pipeline`, `/admin/marketing/owner-pipeline`, mig `0217`, `0344` | Adapt: distributors. |
| 16 | Placeholders and conflicting dates | Copy from CarmaCars | mig `0283`, `0284` | Adapt: run calendar. |
| 16 | Calendar (Admin/staff) | Copy from CarmaCars | `/admin/calendar`, `/staff/calendar`, `f/calendar` | Take as is; rename CarmaCars nouns. |
| 16 | Bookings > Now | Copy from CarmaCars | `f/bookings-now`, `s/bookings-now.ts`, `api/staff/bookings-now`, mig `0330`, `0332` | Adapt: runs this week. |
| 18 | Supplier agreement set | Copy from CarmaCars | `f/owner-agreement(s)`, `docs/source/v2_*.md`, `web/scripts/gen-owner-agreements.mjs`, mig `0205`, `0640`, emails `owner_agreement_*`, `owner_cosigner_sign` | Adapt: distributor. |
| 20 | Field jobs | Copy from CarmaCars | `f/field`, `/admin/field-jobs`, `/staff/field/jobs/[id]`, mig `0006`, `0020`, `0880`, `1051`, emails `staff_field_job_*` | Take as is (distribution runs); rename CarmaCars nouns. |
| 20 | Handover (check-out/check-in) | Copy from CarmaCars | `f/handover`, `/admin/bookings/[number]/handover/[job]`, `api/handover-photo`, `api/handover/dash-read`, mig `0130`, `0263`, `0545`, `0549`, `0740`, `0770`, `0910` | Adapt: proof of delivery photos. Naming since `0740`: check-in is the pickup, check-out is the return. |
| 20 | Condition reports | Copy from CarmaCars | `/admin/bookings/[number]/report`, emails `staff_return_findings`, `renter_damage_found` | Adapt: same engine, AdRunners nouns and rules. |
| 20 | Daily checks | Copy from CarmaCars | `/staff/checks`, mig `0006` | Take as is; rename CarmaCars nouns. |
| 20 | Field shifts and picker | Copy from CarmaCars | `f/staff-schedule`, `/staff/field/shifts`, mig `0931`, `1770`, `2250` | Take as is; rename CarmaCars nouns. |
| 20 | Clock in/out with location | Copy from CarmaCars | `f/staff-clock`, mig `0881`, `1061` | Take as is; rename CarmaCars nouns. Location is asked only of field staff; customer service, Fleet and Finance clock in without it (`1061`). |
| 20 | Field pay and spending | Copy from CarmaCars | `f/field-pay`, `s/field-finance.ts`, `/admin/money/field-pay`, `/staff/field-spending`, mig `0151`, `0165` | Take as is; rename CarmaCars nouns. |
| 20 | Field help and referrals | Copy from CarmaCars | `/staff/field/{help,referrals,sales}` | Take as is; rename CarmaCars nouns. |
| 20 | Incidents and accidents | Copy from CarmaCars | `/account/incident`, `/account/bookings/[number]/accident-card`, `f/accident-card`, `api/accident-media`, `/admin/incidents`, mig `0008`, `0912`, emails `renter_accident_instructions`, `renter_breakdown_help`, `owner_incident_*`, `staff_incident_reported` | Adapt: same engine, AdRunners nouns and rules. |
| 21 | Supplier application | Copy from CarmaCars | `/list-your-car/apply`, `app/list-your-car/apply/resume`, `/admin/applications`, `sa/apply.ts`, mig `0022`, `0344`, emails `owner_application_*` | Adapt: distributor apply. |
| 21 | Onboarding checklist | Copy from CarmaCars | `f/onboarding`, `s/onboarding.ts`, mig `0022`, `0821`, `0823`, email `owner_onboarding_steps` | Adapt: same engine, AdRunners nouns and rules. |
| 21 | Supplier terms per item | Copy from CarmaCars | `f/terms`, mig `0067`, `0135`, `0820` | Adapt: same engine, AdRunners nouns and rules. |
| 21 | Owner exit, buyout, mode change | Copy from CarmaCars | mig `0002`, emails `owner_exit_*`, `owner_mode_change_notice`, `staff_exit_notice_received` | Adapt: same engine, AdRunners nouns and rules. |
| 21 | Listing pipeline | Copy from CarmaCars | `f/listing`, `s/listing-worker.ts`, `api/jobs/listing`, `/admin/listings`, mig `0032`, `0040`, `0070`, `0236`, `0432`, `0521`, `2690`, emails `staff_listing_*`, `owner_vehicle_listed` | Adapt: slot listing. |
| 21 | Listing photo studio | Copy from CarmaCars | `f/listing/{worker,showroom,flyer,Cover,plate-auto-view,photo-sort}.ts*`, `s/{listing-photos,car-photos}.ts`, `api/listing/{cutout,plate,upload}`, mig `0566`, `0567`, `0568`, `0660`, `0700`, `0990`, `1050`, `1054`, `1056`, `2200`, `2372`, `2400`, `2440`, `2450`, `2530` | Adapt: same engine, AdRunners nouns and rules. |
| 21 | Drive photo import | Copy from CarmaCars | `s/drive-import.ts`, `api/jobs/drive-import`, `/admin/vehicles/import-photos`, mig `0760` | Take as is; rename CarmaCars nouns. |
| 21 | Sample items + sample photos | Copy from CarmaCars | `/admin/vehicles/samples`, `web/scripts/gen-sample-*.mjs`, `app/sample-photos/studio/*`, mig `0035`, `0065` | Adapt: same engine, AdRunners nouns and rules. |
| 27 | Field staff manifest | Copy from CarmaCars | `app/staff/field/manifest.webmanifest`, `web/scripts/gen-field-icons.mjs` | Take as is; rename CarmaCars nouns. |
| 7 | Portal homes: next thing first | Copy from CarmaCars | `f/portal/now.ts` (`NowPanel`), `f/portal-nav/tabs.test.ts`, `ch/2026-11-06-portals-revamp.md` | Take as is; rename CarmaCars nouns. |
| 14 | Address lookup gives the parts | Copy from CarmaCars | mig `0130`, `maps/google.test.ts` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 15 | Owner recruitment pipeline follow-ups | Copy from CarmaCars | mig `0217_owner_pipeline`, `f/owner-pipeline`, `/admin/marketing/owner-pipeline`, `/staff/owner-pipeline`, suite `99_owner_pipeline.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Confirming one booking pushes competitors back | Copy from CarmaCars | mig `0016` (`app.booking_request_after`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Calendar blocking switch | Copy from CarmaCars | mig `0016` (`bookings.blocks_calendar*`, `app.set_blocks_calendar`, `vehicle_calendar_blocks.removed_*`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Availability, public calendar and master calendar | Copy from CarmaCars | mig `0016` (`calendar_entries` view, `app.master_calendar`, `app.public_vehicle_calendar`), test `supabase/tests/04_rls.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Listing gates relaxed (no roadblocks) | Copy from CarmaCars | mig `0070_listing_no_roadblocks` | Take as is; rename CarmaCars nouns. |
| 16 | Bookings list: waiting for payment first | Copy from CarmaCars | `ch/2026-10-30-bookings-waiting-for-payment` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 16 | Bookings search details | Copy from CarmaCars | `app.bookings_search`, door `ops_read bookings_search`, `/staff/bookings`, suite `99_bookings_search.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 20 | Standing weekly shifts | Copy from CarmaCars | mig `1770_r35sp_shift_picker` (`field_standing_shifts`, `field_standing_ahead_days`, `field_shift_book`), `/staff/field/shifts` | Adapt: distributors; rename CarmaCars nouns. |
| 20 | Field availability grid | Copy from CarmaCars | mig `1770_r35sp_shift_picker` (`staff_profiles.availability_grandfathered`), `f/staff-schedule` | Adapt: distributors; rename CarmaCars nouns. |
| 20 | Minimum shifts and unclaimed-slot alerts | Copy from CarmaCars | mig `1770_r35sp_shift_picker` (`field_min_shifts_week`, `field_claim_ahead_days`, `field_unclaimed_alert_hours`) | Adapt: distributors; rename CarmaCars nouns. |
| 20 | Give up and swap a shift | Copy from CarmaCars | mig `0931_r35x_field_shifts_pay` (`field_offer_alert_hours` 12, `field_late_cancel_hours` 24), `1051` | Adapt: distributors; rename CarmaCars nouns. |
| 20 | Jobs belong to shifts, not people | Copy from CarmaCars | mig `1051_r35s2_shift_jobs` (`field_jobs_auto`, `field_jobs_auto_assign` = `least_busy`), `0880_r35t_field_assign_gate`, `2250_field_on_today` | Adapt: distributors; rename CarmaCars nouns. |
| 20 | Condition report engine and photo list | Copy from CarmaCars | mig `0020_operations` (`required_shots`, `app.save_condition_report`, `app.required_shots_for`, `app.condition_report_problems`, `app.condition_report_actor`, `app.complete_condition_report`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 20 | Vehicle moves log | Copy from CarmaCars | mig `0020` (`vehicle_moves`, `app.start_vehicle_move`, `app.end_vehicle_move`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 20 | Calendar functions (preview and apply change) | Copy from CarmaCars | mig `0020` (`app.calendar_preview_change`, `app.calendar_apply_change`, `app.vehicle_calendar`, `app.master_calendar` re-created) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 20 | Field checklists by job kind | Copy from CarmaCars | mig `0033_gap_close` (`app.field_checklist`, `field_jobs.checklist`, `app.field_job_checklist`, `app.field_complete_job`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 20 | Field job window and report | Copy from CarmaCars | mig `0031`, `0033` (`app.field_read`, `app.field_do`, `app.field_report`, `field_job_details`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 20 | Public car code | Copy from CarmaCars | mig `0079`, `0087` | Take as is; rename CarmaCars nouns. |
| 20 | Standard settings on every car added | Copy from CarmaCars | mig `0087`, `0079` | Take as is; rename CarmaCars nouns. |
| 20 | Listing row made when a car is added | Copy from CarmaCars | mig `0079` | Take as is; rename CarmaCars nouns. |
| 20 | Record the pickup or return now, photos later | Copy from CarmaCars | mig `0195_record_now_renter_details_vlf` (`app.handover_record_now`, `app.handover_details_complete`), door `ops_do handover_record_now`, `f/handover/{HandoverPanel,panel}.ts(x)`, `f/field/Checklist.tsx` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 20 | Handover essentials as hard gates and reminders | Copy from CarmaCars | mig `0263_handover_essentials` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 20 | Returned in one tap | Copy from CarmaCars | `f/handover/{ReturnedButton.tsx,returned.ts}`, mig `0195`, `99_r32_booking_flows.sql` | Take as is; rename CarmaCars nouns. |
| 20 | Field portal: one Today list | Copy from CarmaCars | mig `0930`, `0931`, `0932`, `f/field-portal/model.ts`, `99_r35x_field_portal.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 21 | Listing publish settings | Copy from CarmaCars | mig `0022_owners_forms_listings` (`listing_*`), `0070` (`listing_publish_new_cars_automatically`), `0040` (`listing_similarity_*`), `0042` (`listing_plate_check_required`), `0087_car_defaults` (`fleet_number_prefix`, `fleet_number_first`) | Adapt: slots; rename CarmaCars nouns. |
| 21 | Owner application and situations | Copy from CarmaCars | mig `0022_owners_forms_listings` (`app.submit_owner_application`, `app.add_owner_vehicle`, `onboarding_situations`, `owner_private_details`, `app.submit_lead`, `leads`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 21 | Retire and delete a car | Copy from CarmaCars | mig `0046` | Take as is; rename CarmaCars nouns. |
| 21 | Simple signing packages | Copy from CarmaCars | mig `0049_simple_signing_guide_upkeep` (`signing_packages`, `signing_package_documents`), `web/src/features/person-agreements/model.ts` | Take as is; rename CarmaCars nouns. |
| 21 | Staff home address (required) | Copy from CarmaCars | mig `0059` (`app.staff_home_address_save`, `home_address_save`), `/va/profile` | Take as is; rename CarmaCars nouns. |
| 21 | Why a car is not on the site yet | Copy from CarmaCars | mig `0065` | Take as is; rename CarmaCars nouns. |
| 21 | VIN-first entry and decode fallback | Copy from CarmaCars | mig `0082_vin_first_entry`, `web/src/features/vin/` | Take as is; rename CarmaCars nouns. |
| 21 | Class inference rules | Copy from CarmaCars | mig `0082`, `0165` | Take as is; rename CarmaCars nouns. |
| 21 | After a car is added (hook) and colour reading | Copy from CarmaCars | mig `0082` | Take as is; rename CarmaCars nouns. |
| 21 | Trim lists, gearbox and seats confirmation | Copy from CarmaCars | mig `0094` release 3, `web/src/features/vin/vin.ts` | Take as is; rename CarmaCars nouns. |
| 21 | Owner fees taken from the revenue statement | Copy from CarmaCars | mig `0204_owner_fees_from_statement`, suite `99_owner_fees_from_statement.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 21 | Owner invoice "How it's paid" (deduct from payouts) | Copy from CarmaCars | mig `0238_owner_charges_from_payouts`, suite `99_release_23.sql` section 12 | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 21 | Published listings always have a slug | Copy from CarmaCars | mig `0310_listing_slug_verify_link`, suite `99_listing_slug_verify_link.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 21 | VIN by barcode or photo | Copy from CarmaCars | mig `0560`, `f/vin/{VinScan.tsx,vin-read.ts}`, `/api/vin/read`, `public/vendor/zxing-wasm-3.1.6` | Take as is; rename CarmaCars nouns. |
| 21 | Photos made in the Worker, not the image service | Copy from CarmaCars | mig `1050`, `f/listing/worker.ts`, `i/photos/local.ts` | Take as is; rename CarmaCars nouns. |
| 21 | Make the missing angle | Copy from CarmaCars | mig `2200` | Take as is; rename CarmaCars nouns. |
| 21 | Listing's first photo: plain, model or flyer | Copy from CarmaCars | mig `2100` | Take as is; rename CarmaCars nouns. |

## R4. Invoices, statements, payouts and partners

**Goal.** Advertisers get invoices, distributors get paid per drop, partners earn commission.

**Size.** M: about 12 migrations, 2 sessions.

**Build.**

- Advertiser invoices, distributor statements and payouts, automatic monthly debit (PAD) where chosen, reconciliation, expenses, fee audit, finance model.
- Referral partners and agencies, print partners on the partner portal by keyed link, partner widget and feed, partner invoices.

**What changes for AdRunners.**

- Booking split becomes slot revenue vs print cost vs distributor pay per drop.

**Acceptance (each is a test or a command).**

- [ ] A distributor statement equals proven drops times the per-drop rate to the cent.
- [ ] An agency-referred booking credits the agency once.
- [ ] One combined CI run is green (text, lint, types, migrations, schema marker, unit, DB, build, smoke, contract test, e2e 375/1440 with axe, audit); post-deploy live check green; release notes and change records written; knowledge base updated.

**Emails to copy.** `owner_statement_ready`, `owner_payout_sent`, `owner_fee_invoice`, `owner_invoice_issued`, `owner_invoice_voided`, `owner_payment_received`, `owner_payment_recorded`, `owner_payment_failed`, `owner_payment_reversed`, `owner_bank_details_changed`, `owner_in_arrears`, `owner_weekly_summary`, `staff_monthly_statements_ready`, `staff_monthly_statements_pdfs`, `staff_statements_ready_for_approval`, `staff_payouts_due`, `staff_owner_invoice_failed`, `partner_invoice`, `staff_commission_approved`, `staff_commission_paid`, `owner_pad_confirmed`, `owner_debit_notice`, `owner_debit_returned`, `owner_debit_setup_needed`, `staff_owner_debit_run`, `staff_owner_debit_exception`.

**Inventory rows.**

| § | Inventory row | Status | Copy from CarmaCars | Change for AdRunners |
|---|---|---|---|---|
| 7 | Partner portal (no sign-in key link) | Copy from CarmaCars | `/partners/portal/[id]/[key]`, `app/partner-widget/[partner]`, `app/partner-feed/[partner]`, `s/referral/portal.ts` | Adapt: print partners. |
| 14 | Referral/partner links | Copy from CarmaCars | `app/r/[code]`, `app/p/[code]/[slug]` | Take as is; rename CarmaCars nouns. |
| 21 | Owner referral links | Copy from CarmaCars | mig `0543`, `/owner/referral-agreement/[id]` | Adapt: same engine, AdRunners nouns and rules. |
| 22 | Supplier fee invoices | Copy from CarmaCars | `f/owner-billing`, `/owner/invoices`, `/admin/invoices`, mig `0007`, `0067`, `0077`, `0874`, emails `owner_invoice_*`, `owner_fee_invoice`, `owner_in_arrears` | Adapt: same engine, AdRunners nouns and rules. |
| 22 | Supplier statements | Copy from CarmaCars | `s/statement-mail.ts`, `/owner/statements`, `/admin/statements`, `api/jobs/statements`, mig `0007`, `0039`, `0281`, `1155`, `1702`, emails `owner_statement_ready`, `staff_statements_ready_for_approval` | Take as is (distributor); rename CarmaCars nouns. |
| 22 | Automatic monthly debit (PAD) | Copy from CarmaCars | `supabase/functions/owner-debit`, `/admin/debits`, mig `0037`, `0038`, `0056`, `0204`, `0584`, `0871`, emails `owner_debit_*`, `owner_pad_confirmed`, `staff_owner_debit_*` | Adapt: same engine, AdRunners nouns and rules. |
| 22 | Payouts | Copy from CarmaCars | `/admin/payouts`, `/owner/payouts`, mig `0196`, `0238`, emails `owner_payout_sent`, `staff_payouts_due` | Take as is; rename CarmaCars nouns. |
| 22 | Booking split | Copy from CarmaCars | mig `0007` | Adapt: same engine, AdRunners nouns and rules. |
| 22 | Company monthly statement | Copy from CarmaCars | `/admin/reports`, `/admin/money`, mig `0037`, `docs/source/owner_billing_spec.md` | Take as is; rename CarmaCars nouns. |
| 22 | Reconciliation | Copy from CarmaCars | `s/money-steps.ts`, `/admin/reconciliation`, `/staff/reconciliation` | Take as is; rename CarmaCars nouns. |
| 22 | Expenses | Copy from CarmaCars | `/admin/expenses` | Take as is; rename CarmaCars nouns. |
| 22 | Kickbacks and repair costs in profit | Copy from CarmaCars | `/admin/money/kickbacks`, `api/staff/profit-extras`, mig `0581` | Adapt: same engine, AdRunners nouns and rules. |
| 22 | Customer invoices | Copy from CarmaCars | `/admin/invoices/new`, mig `1108` | Take as is; rename CarmaCars nouns. |
| 22 | Partner invoices | Copy from CarmaCars | `f/partner-invoices`, `api/partner-invoice/[token]`, `api/staff/partner-invoice`, mig `0547`, email `partner_invoice` | Adapt: same engine, AdRunners nouns and rules. |
| 22 | Finance model sheets | Copy from CarmaCars | `f/finance-model`, `s/finance-model.ts`, `/admin/money/model`, `app/admin/money/model/excel`, mig `0420` | Adapt: same engine, AdRunners nouns and rules. |
| 22 | Fee audit at deploy | Copy from CarmaCars | `scripts/deploy/fee-audit.sh` | Adapt: same engine, AdRunners nouns and rules. |
| 24 | Referral partners | Copy from CarmaCars | `f/referral`, `f/referral-agreement`, `/admin/referral-partners`, `app/admin/referral-partners/[id]/flyer`, `/partners/body-shops`, `/partners/tow-trucks`, mig `0164`, `2361`, `2424` | Adapt: print shops. |
| 24 | Partner widget and feed | Copy from CarmaCars | `app/partner-widget/[partner]`, `app/partner-feed/[partner]`, `s/partner-feed.ts` | Adapt: same engine, AdRunners nouns and rules. |
| 22 | Payment detail block on invoices | Copy from CarmaCars | mig `1108_r35x_invoices_unreturned` (`cc_pay_*`, `bs_pay_*`, `bs_billing_*`), `0547` (`partner_invoice_*`), `f/insurers`, `f/partner-invoices` | Take as is; rename CarmaCars nouns. |
| 22 | Payroll run | Copy from CarmaCars | mig `1503_r35c_payroll` (`va_salary_defaults`, `va_salary_currency`, `payroll_submit`, `payroll_adjust`, `payroll_pay_all`, `my_pay_stubs`), `0165`, `f/payroll`, `/admin/money/field-pay`, `/staff/payroll`, email `staff_pay_statement` | Take as is; rename CarmaCars nouns. |
| 22 | Field pay rules | Copy from CarmaCars | mig `0165_field_pay_class_rules_mode` (`field_default_hourly_cents`, `field_overtime_*`, `field_vacation_pay_bps`, `field_shift_max_hours`), `0881_r35t_clock_location` | Take as is; rename CarmaCars nouns. |
| 22 | Rates and fees admin functions | Copy from CarmaCars | mig `0020` (`app.set_rate_card`, `app.set_vehicle_fee_override`, `app.booking_fee_term`, `app.snapshot_booking_fee_terms`, `app.preview_bulk_rate_change`, `app.apply_bulk_rate_change`) | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 22 | Company statement draft job, expenses, chart of accounts, exports | Copy from CarmaCars | mig `0021` (`company_expenses`, `company_expense_categories`, `gl_accounts`, `gl_account_map`, `app.company_statement_csv`, `app.owner_statement_csv`, `app.company_ledger_csv`, `app.job_company_statement_draft`) | Take as is; rename CarmaCars nouns. |
| 22 | Test owners and test-notice routing | Copy from CarmaCars | mig `0037`, `0038` (`owners.is_test`) | Take as is; rename CarmaCars nouns. |
| 22 | Company statement sections and PDFs | Copy from CarmaCars | mig `0037` (`company_statements.sections`, `app.outbox_attachments`), `/admin/reports` | Take as is; rename CarmaCars nouns. |
| 22 | Record a manual payment and void | Copy from CarmaCars | mig `0044` (`app.record_manual_payment`, `app.void_manual_payment`, `manual_payments`), emails `owner_payment_recorded`, `owner_payment_reversed` | Take as is; rename CarmaCars nouns. |
| 22 | Commission base: what comes off on refunds | Copy from CarmaCars | mig `0079` audit fixes | Take as is; rename CarmaCars nouns. |
| 22 | Cancellation refund tiers as settings | Copy from CarmaCars | mig `0079` | Take as is; rename CarmaCars nouns. |
| 22 | Card forms opened log | Copy from CarmaCars | mig `0079` | Take as is; rename CarmaCars nouns. |
| 22 | Pay for add-ons online (no card on file) | Copy from CarmaCars | mig `0079` | Take as is; rename CarmaCars nouns. |
| 22 | Company model forecast engine and actuals job | Copy from CarmaCars | mig `0420`, `0421`, `f/finance-model/engine.ts`, `l/xlsx.ts`, `l/zip.ts`, `/admin/money/model`, suite `99_investor_model.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 22 | Company statement cash tie for an owner invoice on a not-yet-enrolled car | Copy from CarmaCars | mig `0281`, Admin company statements | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 22 | Owner debit preview, hold and setup link | Copy from CarmaCars | mig `0584`, ops_read `owner_debit_preview`, action `owner_debit_setup_link`, `tests/e2e/debit.spec.ts` | Take as is; rename CarmaCars nouns. |
| 22 | Owner-brought-in commission accrual | Copy from CarmaCars | mig `0340`, `app.booking_staff_commission_cents`, `f/sales/Commissions.tsx`, `/admin/money/commissions` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 22 | Already paid outside the platform | Copy from CarmaCars | mig `0780`, `record_manual_payment` | Take as is; rename CarmaCars nouns. |
| 22 | No HST on the owner Insurance Fee or Registration Fee | Copy from CarmaCars | mig `0873`, `0874`, `1105` | Take as is; rename CarmaCars nouns. |
| 24 | Referral partner sign-up, link and attribution | Copy from CarmaCars | mig `0164_referral_partners` (`referral_partners`, `app.resolve_referrer`, `public.server_referral_partner_signup`), `/admin/referral-partners/<id>/flyer` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 24 | Referral partner kickback ledger | Copy from CarmaCars | mig `0164`, `referral_partner_payouts`, Admin tabs Partners / Kickbacks / Payments made | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |

## R5. Growth: AI, marketing and sales depth

**Goal.** More advertisers rebook and more visitors become slot requests.

**Size.** L: about 14 migrations, 3 sessions.

**Build.**

- AI: chat answers and auto replies (slot availability and pricing), lead intent reading (area, run date, quantity), artwork proof reading, ad mockups from the advertiser's text and logo.
- Marketing: reactivation and next-run campaigns, social scheduler, photo scenes, directories, rewards, review requests after a run, Google review sync, results page per advertiser.
- Sales: claims with timers, bulk assign, outcomes, leaderboard, work modes, risk flags.
- SEO at scale: local-events page families, area demographics data loads, longer pages, languages.
- Claude connector (OAuth + MCP) and API keys.

**What changes for AdRunners.**

- Cover/flyer generation becomes proof mockups (AI image editing row).

**Acceptance (each is a test or a command).**

- [ ] A mockup is generated within the AI budget and marked as a draft until staff approve it.
- [ ] A next-run reminder goes once per advertiser per run, never in quiet hours.
- [ ] One combined CI run is green (text, lint, types, migrations, schema marker, unit, DB, build, smoke, contract test, e2e 375/1440 with axe, audit); post-deploy live check green; release notes and change records written; knowledge base updated.

**Emails to copy.** `marketing_weekly`, `marketing_new_vehicle`, `renter_comeback_1w`, `renter_comeback_1m`, `renter_review_request`, `renter_review_ask`, `renter_review_preask`, `renter_review_reminder`, `renter_review_final`, `renter_google_review_request`, `renter_chat_transcript`, `staff_chat_waiting`, `staff_review_received`, `staff_seo_digest`, `renter_rewards_expiring`, `owner_recruit_outreach`, `renter_recovery_request`, `renter_recovery_offer`, `renter_recovery_pay`, `renter_recovery_change`.

**Inventory rows.**

| § | Inventory row | Status | Copy from CarmaCars | Change for AdRunners |
|---|---|---|---|---|
| 6 | OAuth server + MCP connector | Copy from CarmaCars | `api/oauth/*`, `/oauth/authorize`, `api/mcp`, `f/api-access`, mig `0562_api_access`, `0732_connector_admin_actions`, `0810_r34o_book_now_connector`, `1156_r35g_connector_admin_ops`, `1873_r35gaps4_connector_claim_files` | Take as is; rename CarmaCars nouns. |
| 6 | API keys (bearer) | Copy from CarmaCars | mig `0562_api_access`, `sa/api-access.ts` | Take as is; rename CarmaCars nouns. |
| 9 | Comeback emails | Copy from CarmaCars | emails `renter_comeback_1w`, `renter_comeback_1m` | Take as is; rename CarmaCars nouns. |
| 10 | Lead hold on a call | Copy from CarmaCars | mig `2320_r37_cs_lead_hold` | Take as is; rename CarmaCars nouns. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Live chat | Copy from CarmaCars | `f/chat`, `s/chat.ts`, `api/chat`, mig `0060_live_visitors_chat`, `0100_games3_chat_greeting`, `0370_live_chat_ai_autoclose`, email `renter_chat_transcript`, `staff_chat_waiting` | Take as is; rename CarmaCars nouns. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Meta messaging (Messenger, Instagram, WhatsApp) | Exists — upgrade (WhatsApp link exists on the contact block; keep it, number from settings) | `i/meta-messaging.ts`, `api/webhooks/meta`, mig `2110_r36x_auto_replies` | Take as is; rename CarmaCars nouns. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | AI auto-replies on all channels | Copy from CarmaCars | `f/auto-reply/{faq.ts,AutoReplies.tsx}`, `s/auto-reply.ts`, `api/inbound/ask`, mig `2110_r36x_auto_replies`, `2515_r40_go_live_settings` | Adapt: same engine, AdRunners nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 11 | LLM adapter (Workers AI) + fake | Copy from CarmaCars | `i/llm/{workers-ai,fake,index}.ts` | Take as is; rename CarmaCars nouns. |
| 11 | AI budget by feature | Copy from CarmaCars | mig `0133_ai_budget_and_assistant_tools`, `i/ai/{guard,paused}.ts` | Take as is; rename CarmaCars nouns. |
| 11 | Staff assistant (floating) | Copy from CarmaCars | `f/assistant`, `s/assistant.ts`, `api/staff/assistant`, mig `0080`, `0133`, `0810` | Adapt: same engine, AdRunners nouns and rules. |
| 11 | Claude connector (MCP) | Copy from CarmaCars | `api/mcp`, mig `0562`, `0732`, `0810`, `1156`, `1873` | Take as is; rename CarmaCars nouns. |
| 11 | AI chat answers | Copy from CarmaCars | `s/chat.ts`, mig `0370` | Take as is; rename CarmaCars nouns. |
| 11 | AI auto-replies | Copy from CarmaCars | `s/auto-reply.ts` | Adapt: same engine, AdRunners nouns and rules. |
| 11 | AI lead intent reading | Copy from CarmaCars | `s/intent-ai.ts`, mig `1506_r35c_lead_intent`, `1703_r35fix_intent_channels` | Adapt: area, run date, qty. |
| 11 | Call transcription + summaries | Copy from CarmaCars | `i/transcribe/workers-ai.ts`, mig `1880` | Take as is; rename CarmaCars nouns. |
| 11 | AI interview scoring | Copy from CarmaCars | `s/interviews.ts`, `api/careers/interview/[token]`, mig `0380`, `0585`, `2590`, `2672`, `2680`, `2695` | Take as is; rename CarmaCars nouns. |
| 11 | Vision: document/permit/licence reading | Copy from CarmaCars | `i/vision/{gemini,workers-ai}.ts`, `s/licence-read.ts`, `api/permit/read`, `api/vin/read`, `api/staff/vision`, mig `0290`, `0602`, `0042` | Adapt: artwork proof. |
| 11 | AI image editing | Copy from CarmaCars | `i/photos/{gemini,cloudflare,local}.ts`, mig `0990`, `2100`, `2200`, `2400`, `2690` | Adapt: ad mockups. |
| 11 | AI social video | Copy from CarmaCars | `f/social/video.ts`, `api/social/video`, mig `2210` | Take as is; rename CarmaCars nouns. |
| 11 | AI SEO writing queue | Copy from CarmaCars | `web/scripts/seo-queue.mjs`, `wf/seo-queue.yml`, `s/seo-job.ts`, mig `1860_r35g3_seo_loop` | Take as is; rename CarmaCars nouns. |
| 11 | AI guide rewrite | Copy from CarmaCars | `api/jobs/guide-rewrite` | Take as is; rename CarmaCars nouns. |
| 12 | One-click visitor actions | Copy from CarmaCars | mig `0086` | Adapt: same engine, AdRunners nouns and rules. |
| 12 | Per-item interest | Copy from CarmaCars | mig `0086` | Adapt: areas. |
| 12 | Claims with timers | Copy from CarmaCars | mig `0950`, `0177` | Take as is; rename CarmaCars nouns. |
| 12 | Bulk assignment | Copy from CarmaCars | mig `2411_r40_leads` | Take as is; rename CarmaCars nouns. |
| 12 | Outcomes + attribution | Copy from CarmaCars | mig `0950`, `0057` | Take as is; rename CarmaCars nouns. |
| 12 | Risk-style flags (existing) | Copy from CarmaCars | `f/licence/LicenceChecks.tsx`, mig `2300`, `0230`, `0155`, `0040`, `0441` | Adapt: same engine, AdRunners nouns and rules. |
| 12 | Sales dashboard + leaderboard | Copy from CarmaCars | `f/sales-leads/SalesDashboard.tsx`, `f/townhall/Townhall.tsx`, mig `0950`, `0970` | Take as is; rename CarmaCars nouns. |
| 12 | Sales work modes | Copy from CarmaCars | mig `0174`, `1106`, `1107`, `/staff/sales-start` | Adapt: same engine, AdRunners nouns and rules. |
| 12 | Sales tracking + first reply target | Copy from CarmaCars | mig `0057`, `0177`, `0184`, `api/staff/request-claim` | Take as is; rename CarmaCars nouns. |
| 12 | No credit for support | Copy from CarmaCars | mig `2330` | Take as is; rename CarmaCars nouns. |
| 12 | Sales leaderboard and KPI scorecards (what exists) | Copy from CarmaCars | see section 20 | Sales leaderboard from the sales dashboard only; no staff points, badges or challenges (not wanted). |
| 12 | Partner CRM sync | Copy from CarmaCars | `f/partner-crm`, `i/crm`, `api/jobs/partner-crm`, mig `0147` | Adapt: same engine, AdRunners nouns and rules. |
| 13 | SEO data loads | Copy from CarmaCars | `web/scripts/{seo-data,seo-import}.mjs`, `web/scripts/seo-photos/`, `wf/seo-data.yml`, `seo-import.yml`, `seo-photos.yml`, mig `0149`, `2001` | Adapt: area demographics. |
| 13 | Page families | Copy from CarmaCars | `f/{events,airports,rent-vs-own}`, `/events`, `/airport-car-rental`, `/body-shop`, `/detailing`, mig `2003`, `0121`, `0123` | Adapt: local events advertising. |
| 13 | Longer pages from real data | Copy from CarmaCars | mig `1100_r35m_seo_depth`, `2000_r36s_positive_copy_demand_steer` | Take as is; rename CarmaCars nouns. |
| 13 | Languages (18) | Copy from CarmaCars | `/[lang]/*`, `f/i18n`, `web/scripts/seo-i18n.mjs`, `wf/seo-i18n.yml`, mig `2004`, `2302` | Take as is; rename CarmaCars nouns. |
| 13 | Reviews on SEO pages | Copy from CarmaCars | mig `2002_r36s_reviews_everywhere`, `web/src/components/Reviews.tsx` | Take as is; rename CarmaCars nouns. |
| 15 | Email campaigns | Copy from CarmaCars | `f/marketing-emails`, `/admin/marketing/emails`, `/staff/marketing/emails`, mig `2520`, `2521`, emails `marketing_weekly`, `marketing_new_vehicle` | Take as is; rename CarmaCars nouns. |
| 15 | Social scheduler | Copy from CarmaCars | `f/social/SocialQueue.tsx`, `/admin/marketing/social`, `/admin/settings/meta-publishing`, `i/meta.ts`, mig `2220` | Take as is; rename CarmaCars nouns. |
| 15 | Short social video | Copy from CarmaCars | `f/social/ShortVideo.tsx`, mig `2210` | Take as is; rename CarmaCars nouns. |
| 15 | Marketing photo scenes | Copy from CarmaCars | `f/marketing-photos`, `s/marketing-photos.ts`, `api/marketing-photos/[vehicle]`, mig `1053`, `2100` | Take as is; rename CarmaCars nouns. |
| 15 | Advertising automation | Copy from CarmaCars | `f/ads`, `s/ads.ts`, `api/jobs/ads`, `/admin/marketing/ads`, `/admin/marketing/recruit`, mig `0167`, email `owner_recruit_outreach` | Adapt: same engine, AdRunners nouns and rules. |
| 15 | Facebook Marketplace kits | Copy from CarmaCars | `f/marketplace`, `s/marketplace-zip.ts`, `/admin/marketing/marketplace`, `/staff/marketplace`, mig `0410`, `0510`, `docs/runbooks/marketplace.md` | Adapt: same engine, AdRunners nouns and rules. |
| 15 | "How did you hear about us?" | Copy from CarmaCars | mig `0410`, `/admin/marketing/report` | Take as is; rename CarmaCars nouns. |
| 15 | Listing channels | Copy from CarmaCars | `/admin/marketing/channels`, `api/feeds/[token]`, mig `0216` | Adapt: same engine, AdRunners nouns and rules. |
| 15 | Marketplace/directory sign-ups | Copy from CarmaCars | `/admin/marketing/listings` | Adapt: same engine, AdRunners nouns and rules. |
| 15 | Rewards (loyalty) | Copy from CarmaCars | `f/rewards`, `sa/rewards.ts`, `/admin/settings/rewards`, `app/account/rewards/follow/[platform]`, mig `0214`, `1305`, `2421`, email `renter_rewards_expiring` | Adapt: same engine, AdRunners nouns and rules. |
| 15 | Reviews: requests | Copy from CarmaCars | `f/reviews`, `api/jobs/reviews`, `/review/[token]`, mig `0146`, `1870`, emails `renter_review_*` | Take as is; rename CarmaCars nouns. |
| 15 | Reviews: Google sync + outside reviews | Copy from CarmaCars | `s/reviews/google.ts`, `api/google/reviews/*`, `sa/outside-reviews.ts`, `api/review-photo`, mig `2002`, `/admin/reviews`, `/staff/reviews` | Take as is; rename CarmaCars nouns. |
| 15 | Review helper for staff | Copy from CarmaCars | `sa/review-helper.ts`, `/staff/review-requests`, `/staff/review/[number]` | Take as is; rename CarmaCars nouns. |
| 15 | Event pages for marketing | Copy from CarmaCars | `/admin/marketing/events` | Adapt: same engine, AdRunners nouns and rules. |
| 6 | API access limits | Copy from CarmaCars | mig `0562_api_access` (`api_access_enabled`, `api_calls_per_minute`), `0216` (`channel_feed_hourly_max`), `s/job-auth.ts`, `sa/api-access.ts`, `f/api-access` | Take as is; rename CarmaCars nouns. |
| 6 | Claude connector: previews then confirms | Copy from CarmaCars | mig `0732`, `f/api-access/tools.ts`, `tests/e2e/mcp-connector.spec.ts` | Take as is; rename CarmaCars nouns. |
| 10 | AI auto-reply settings | Copy from CarmaCars | mig `2110_r36x_auto_replies` (`auto_reply_*`), `2515_r40_go_live_settings`, `2751_r43_auto_reply_after_staff`, `s/auto-reply.ts`, `f/auto-reply`, `api/webhooks/meta` | Take as is; rename CarmaCars nouns. |
| 10 | Live chat staff handling and settings | Copy from CarmaCars | mig `0060` | Take as is; rename CarmaCars nouns. |
| 11 | AI feature switches and daily limits | Copy from CarmaCars | mig `0133_ai_budget_and_assistant_tools` (`ai_assistant_reserve_bps`, `ai_background_bps`, `ai_release_hour`), `0370` (`ai_live_bps`), `0060`, `0061`, `0032`, `0042`, `0085`, `0290`, `0560`, `s/intent-ai.ts` | Take as is; rename CarmaCars nouns. |
| 11 | AI model choice as a setting | Copy from CarmaCars | mig `0042` (`ai_vision_model`, `ai_vision_fallback_model`), `0060` (`chat_ai_model`), `0380` (`hiring_ai_transcribe_model`), `0990` (`listing_showroom_ai_model`), `2110` (`auto_reply_model`), `0080` (`assistant_claude_model`) | Take as is; rename CarmaCars nouns. |
| 11 | Vision model for notices and plates | Copy from CarmaCars | mig `0042` (`app.ai_vision_gate`, `app.ai_call_record`, `ai_vision_*`), `web/src/integrations/vision/`, `POST /api/staff/vision` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 11 | Live chat assistant: model, tools, guardrails, budget | Copy from CarmaCars | mig `0060`, `web/src/features/chat/guardrails.ts`, `/api/chat` | Take as is; rename CarmaCars nouns. |
| 11 | Live chat assistant budget and cheaper replies | Copy from CarmaCars | mig `0370`, `0371`, `s/chat.ts`, `f/chat/{reply-path,guardrails}.ts`, suites `99_live_chat_autoclose.sql`, `85_ai_budget_assistant_tools.sql` | Take as is; rename CarmaCars nouns. |
| 11 | Short social video details and post scheduler | Copy from CarmaCars | mig `2210`, `2220` | Take as is; rename CarmaCars nouns. |
| 12 | Who a booking is credited to (sales credit) | Copy from CarmaCars | mig `0057_sales_tracking`, `0058_staff_commissions` (`app.sales_reassign`, `app.ops58`) | Take as is; rename CarmaCars nouns. |
| 12 | My sales figures and first-reply target | Copy from CarmaCars | mig `0057` (`app.sales_figures`, `app.sales_revenue_cents`, `request_response_target_minutes`), `/va/my-sales`, `/admin/staff/[id]/sales` | Take as is; rename CarmaCars nouns. |
| 12 | Staff commission rules (mechanics) | Copy from CarmaCars | mig `0058_staff_commissions` (`staff_commissions`, `app.commission_retier`, `staff_profiles.commission_bps`), `/admin/money/commissions` | Take as is; rename CarmaCars nouns. |
| 12 | Typed prices and price flags | Copy from CarmaCars | mig `0058` | Take as is; rename CarmaCars nouns. |
| 12 | Live visitor staff view and one-click actions | Copy from CarmaCars | mig `0086` (`app.ops86`, `/api/staff/live`) | Take as is; rename CarmaCars nouns. |
| 12 | Sales remote duties, touches and availability | Copy from CarmaCars | mig `0174_sales_work_modes` (`sales_touches`, `sales_availability`, `app.swm_*`), `f/sales/{RemoteDuties,AvailabilityForm,SalesModesAdmin}.tsx` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 12 | Sales work mode rules and locked months | Copy from CarmaCars | mig `0174` (`app.swm_rate`, `app.swm_snapshot`, `app.commission_retier`, `app.sales_month_progress`, `app.job_commission_month`), `/va/my-sales` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 13 | Comparison and 'renting vs owning' pages | Copy from CarmaCars | `app/rent-vs-own`, `f/rent-vs-own`, `f/seo`, mig `2003_r36s_page_families`, `1204`, `ch/11-11-r36-seo-growth.md` | Adapt: compare vs print/online ads; rename CarmaCars nouns. |
| 13 | Region and demand steering | Copy from CarmaCars | mig `2000_r36s_positive_copy_demand_steer` (`fleet_demand_cap_bps`, `fleet_demand_cap_rank`, `fleet_demand_min_requests`), `0352` (`fleet_trending_weights`, `fleet_trending_days`, `fleet_hot_count`), `s/listing-sort.ts` | Adapt: areas; rename CarmaCars nouns. |
| 13 | Vehicle pages data sources and trims | Copy from CarmaCars | mig `0097` (first written as 0092) | Take as is; rename CarmaCars nouns. |
| 13 | SEO page families: events, airports, tracker, rent vs own, parking | Copy from CarmaCars | mig `2003`, `2004`, `2001` | Take as is; rename CarmaCars nouns. |
| 13 | Languages: how they are built | Copy from CarmaCars | mig `2004` | Take as is; rename CarmaCars nouns. |
| 15 | Marketing email schedule and volume | Copy from CarmaCars | mig `2520_r41_marketing_everyone` (`marketing_weekly_dow`, `_hour`, `_cars`, `marketing_new_vehicle_enabled`, `marketing_auto_volume`, `marketing_transactional_reserve`), `2560`, `2570`, emails `marketing_weekly`, `marketing_new_vehicle`, `api/unsubscribe`, `/admin/marketing/emails` | Take as is; rename CarmaCars nouns. |
| 15 | Marketplace posting settings | Copy from CarmaCars | mig `0410_marketplace_kits` (`marketplace_posts_per_day`, `marketplace_renew_days`, `marketplace_location`), `0510` (`marketplace_max_live_per_car`, `marketplace_listing_days`), `1053`, `ch/11-06-marketplace-kits.md` | Adapt: slots; rename CarmaCars nouns. |
| 15 | Social video and post settings | Copy from CarmaCars | mig `2210_r36b_social_video` (`social_video_*`), `2220`, `0167` (`ads_rate_change_bps`, `ads_social_drafts_enabled`), `f/social` | Take as is; rename CarmaCars nouns. |
| 15 | Review programme settings | Copy from CarmaCars | mig `0146_review_requests` (`review_*`), `0061` (`google_review_delay_days`), `1870_r35gaps4_review_preask`, emails `renter_review_ask`, `renter_review_reminder`, `renter_review_final`, `renter_review_preask`, `renter_trip_checkin`, `renter_google_review_request` | Take as is; rename CarmaCars nouns. |
| 15 | Google review request email | Copy from CarmaCars | mig `0061`, email `renter_google_review_request` | Take as is; rename CarmaCars nouns. |
| 15 | Renter rewards (CarmaCars Rewards) | Copy from CarmaCars | mig `0214_rewards`, email `renter_rewards_expiring`, `/account/rewards`, `f/rewards`, `s/actions/rewards.ts`, suite `99_rewards.sql` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 15 | Calendar link in the confirmation email and Apple Wallet pass | Copy from CarmaCars | mig `0215_booking_calendar_wallet`, `f/wallet/pkpass.ts`, `f/portal/booking-ics.ts`, `api/booking-ics/[token]` | Take as is; rename CarmaCars nouns. |
| 19 | Upload choices: camera or photo library | Copy from CarmaCars | `StaffDocUpload`, `r32-b` | Take as is; rename CarmaCars nouns. |

## R6. Team: hiring, training, pay

**Goal.** Staff and distributors are hired, trained and paid inside the platform.

**Size.** M: about 10 migrations, 2 sessions.

**Build.**

- Careers and applications (or the Almash careers hub), scoring, interviews, one-step hire, onboarding gate, staff agreements.
- Academy, guides, townhall, schedules, KPIs, payroll, commissions, team messages. (Store app moved to R2a.)

**What changes for AdRunners.**

- Distributor pay per drop is the field pay rule.

**Acceptance (each is a test or a command).**

- [ ] An applicant goes from apply to hired; the distributor portal opens only after onboarding.
- [ ] Payroll for a test period matches drops and hours to the cent.
- [ ] One combined CI run is green (text, lint, types, migrations, schema marker, unit, DB, build, smoke, contract test, e2e 375/1440 with axe, audit); post-deploy live check green; release notes and change records written; knowledge base updated.

**Emails to copy.** `applicant_received`, `applicant_confirm`, `applicant_unconfirmed`, `applicant_invited`, `applicant_booked`, `applicant_reminder`, `applicant_new_times`, `applicant_no_show`, `applicant_cancelled`, `applicant_declined`, `applicant_hired`, `applicant_referred`, `applicant_ai_interview`, `applicant_ai_interview_sorry`, `staff_pay_statement`, `staff_team_group`, `staff_inactivity_warning`, `staff_weekly_summary`.

**Inventory rows.**

| § | Inventory row | Status | Copy from CarmaCars | Change for AdRunners |
|---|---|---|---|---|
| 18 | Staff agreements auto | Copy from CarmaCars | `f/person-agreements`, `s/staff-agreement-auto.ts`, `web/scripts/gen-person-agreements.mjs`, mig `1060`, `2470`, `docs/source/va_agreement.md` | Take as is; rename CarmaCars nouns. |
| 25 | Careers site + applications | Copy from CarmaCars | `/careers`, `/careers/[slug]/apply`, `f/careers`, `s/careers.ts`, mig `0173`, `0179`, `0180`, `0219`, `1067`, `docs/source/va_hiring_package.md` | Take as is; rename CarmaCars nouns. |
| 25 | Scoring and stages | Copy from CarmaCars | `/admin/hiring`, `sa/hiring.ts`, mig `0173`, `0226`, emails `applicant_*` | Take as is; rename CarmaCars nouns. |
| 25 | Interview booking | Copy from CarmaCars | `/careers/book/[token]`, `/careers/book/[token]/confirm`, mig `0179`, `0189`, `0199`, `0211`, `0229`, `1068`, `2590` | Take as is; rename CarmaCars nouns. |
| 25 | Google Meet interviews | Copy from CarmaCars | `f/meet`, `s/meet/google.ts`, `api/google/calendar/*`, `api/jobs/meet`, mig `2303` | Take as is; rename CarmaCars nouns. |
| 25 | AI interviews | Copy from CarmaCars | `/careers/interview/[token]`, `s/interviews.ts`, `api/jobs/interviews`, mig `0380`, `0585`, `2590`, `2672`, `2680`, `2695`, `ch/11-06-interview-microphone.md` | Take as is; rename CarmaCars nouns. |
| 25 | One-step Hire | Copy from CarmaCars | `s/hire.ts`, `s/invite.ts`, mig `0730`, `0970` | Take as is; rename CarmaCars nouns. |
| 25 | Staff onboarding gate | Copy from CarmaCars | `f/staff-onboarding`, `/staff/welcome`, `sa/welcome.ts`, mig `1060`, `1151`, `1154`, `2251`, `2373`, `2470`, email `staff_agreement_reminder` | Take as is; rename CarmaCars nouns. |
| 25 | Academy | Copy from CarmaCars | `f/academy`, `s/academy.ts`, `/admin/academy`, `/staff/academy`, `api/academy/video`, mig `0207`, `0208`, `0731`, `0802`, `0840`, `0842`, `2301`, `2151` | Take as is; rename CarmaCars nouns. |
| 25 | Townhall | Copy from CarmaCars | `f/townhall`, `/admin/townhall`, `/staff/townhall`, `api/townhall-ics`, `api/townhall-join`, mig `1062`, `1068`, `1505`, `2590` | Take as is; rename CarmaCars nouns. |
| 25 | Schedules | Copy from CarmaCars | `f/staff-schedule`, `/admin/schedules`, `/staff/schedule`, mig `1502`, `2250` | Take as is; rename CarmaCars nouns. |
| 25 | Clock, breaks, inactivity | Copy from CarmaCars | `f/staff-clock`, `/admin/timesheet`, `/staff/timesheet`, `/staff/hours`, mig `1061`, `1800`, email `staff_inactivity_warning` | Take as is; rename CarmaCars nouns. |
| 25 | Role KPIs + scorecards | Copy from CarmaCars | `f/kpis`, `/admin/kpis`, `/staff/scorecard`, `/admin/staff/[id]/scorecard`, mig `1504` | Adapt: same engine, AdRunners nouns and rules. |
| 25 | Payroll | Copy from CarmaCars | `f/payroll`, `/staff/payroll`, `sa/staff-pay.ts`, mig `0931`, `1503`, email `staff_pay_statement` | Take as is; rename CarmaCars nouns. |
| 25 | Commissions | Copy from CarmaCars | `/admin/money/commissions`, `/staff/my-sales`, mig `0058`, `0059`, `0340`, `1109`, `2330`, emails `staff_commission_*` | Adapt: same engine, AdRunners nouns and rules. |
| 25 | Sales leaderboard and KPI scorecards | Copy from CarmaCars | `f/sales-leads/SalesDashboard.tsx`, `f/kpis` | Sales leaderboard from the sales dashboard only; no staff points, badges or challenges (not wanted). |
| 25 | Team group messages | Copy from CarmaCars | email `staff_team_group` | Take as is; rename CarmaCars nouns. |
| 25 | Staff list and per-person pages | Copy from CarmaCars | `/admin/staff`, `/admin/staff/[id]/sales` | Take as is; rename CarmaCars nouns. |
| 25 | Who has not signed | Copy from CarmaCars | `f/manual` | Take as is; rename CarmaCars nouns. |
| 26 | Guided actions | Copy from CarmaCars | `sa/guided.ts`, mig `0078`, `ch/10-21-guided-actions.md` | Take as is; rename CarmaCars nouns. |
| 26 | "Stuck?" help | Copy from CarmaCars | `f/help`, `api/help`, mig `0510` | Take as is; rename CarmaCars nouns. |
| 26 | User guides that update themselves | Copy from CarmaCars | `f/guides`, `s/guides.ts`, `docs/guides/{content,src,pdf,portal-facts.md}`, `web/scripts/{guide-*,guides-pdf,seed-guides,portal-facts}.mjs`, `wf/guides.yml`, `guides-pdf.yml`, `api/jobs/guide-*`, `app/guide-pdf/[portal]`, `/admin/settings/guides`, mig `0044`, `0049`, `0050`, `0055`, `0059`, `0168` | Take as is; rename CarmaCars nouns. |
| 25 | Staff schedules and duty board | Copy from CarmaCars | mig `1502_r35c_staff_schedules` (`staff_schedules`, `app.staff_day_status`, `staff_late_grace_minutes`), `1061` (`va_clock_starts`, `va_clock_days`), `/admin/schedules`, `/staff/schedule`, alert `staff_clock_reminder` | Take as is; rename CarmaCars nouns. |
| 25 | Breaks and idle rules | Copy from CarmaCars | mig `1800_r35d_breaks_idle` (`va_breaks_paid`, `va_break_reminder_minutes`, `va_idle_alert_minutes`, `va_idle_followup_minutes`, `va_idle_nudge_minutes`, `va_idle_call_grace_minutes`, `va_idle_townhall_grace_minutes`, `kpi_idle_minutes_week`), `f/staff-clock/ActivityBeat.tsx` | Take as is; rename CarmaCars nouns. |
| 25 | Role KPI targets | Copy from CarmaCars | mig `1504_r35c_role_kpis` (`kpi_*`, `app.role_kpis`, `kpi_board`, `staff_scorecard`), `0057`, `f/kpis`, `f/va/Scorecard.tsx` | Take as is; rename CarmaCars nouns. |
| 25 | Townhall details | Copy from CarmaCars | mig `1062_r35k_townhall` (`townhall_weekday`, `townhall_time`, `townhall_minutes`, `townhall_call_url`, `townhall_finance_to_staff`), `1068`, `1505_r35c_townhall_deck` (`townhall_stories`, `townhall_social`, `townhall_attendance`, `app.townhall_lockouts`), `2590`, `api/townhall-join`, `api/townhall-ics` | Take as is; rename CarmaCars nouns. |
| 25 | Academy quiz rules | Copy from CarmaCars | mig `1154_r35g_approval_academy_rebooking` (`academy_read_wpm`, `academy_fail_cooldown_minutes`, `academy_attempts_per_day`, `academy_rapid_seconds`), `0207_academy` (`academy_gate`, `academy_pass_bps`), `2251_no_academy_grace`, `f/academy` | Take as is; rename CarmaCars nouns. |
| 25 | Staff onboarding approvals | Copy from CarmaCars | mig `1060_r35k_staff_onboarding`, `1151_r35g_staff_onboarding_gate`, `1154`, `2680`, `f/staff-onboarding/{Approvals,Pipeline}.tsx`, settings `whatsapp_sales_group_url`, `whatsapp_team_group_url`, `staff_onboarding_gate` | Take as is; rename CarmaCars nouns. |
| 25 | Hiring rules and AI interview settings | Copy from CarmaCars | mig `0380_ai_interviews` (`hiring_ai_*`), `0585` (`hiring_ai_answer_seconds`, `hiring_ai_retakes`, `hiring_ai_video_days`), `1060` (`hiring_refer_va_to_sales`, `hiring_auto_hire_sales`, `hiring_ai_all_roles`), `1067` (`in_person_area_km`), `2590` (`hiring_ai_auto_decide`, `hiring_ai_harder`), `2680`, `2695`, `0173` (`hiring_sms_reminders`, `hiring_apply_hourly_limit`) | Take as is; rename CarmaCars nouns. |
| 25 | Sales remote tiers and first-reply targets | Copy from CarmaCars | mig `0058_staff_commissions` (`staff_commission_bps`, `sales_tier_*`), `0174` (`sales_remote_*`), `0177`, `f/sales` | Adapt: this business's nouns, fields and rules; rename CarmaCars nouns. |
| 25 | Hiring roles, screening and booking | Copy from CarmaCars | mig `0173_careers_hiring` (`app.hiring_score`, `app.hiring_screen`, `public.server_hiring_apply`, `public.hiring_role_public`), `f/careers`, suite `99_careers_hiring.sql` | Take as is; rename CarmaCars nouns. |
| 25 | Interview days and slots | Copy from CarmaCars | mig `0173`, `0181_no_evening_reminder` | Take as is; rename CarmaCars nouns. |
| 25 | Interview rubric and ranking | Copy from CarmaCars | mig `0173`, `/admin/hiring`, `sa/hiring.ts` | Take as is; rename CarmaCars nouns. |
| 25 | Applicant privacy | Copy from CarmaCars | mig `0173` | Take as is; rename CarmaCars nouns. |
| 25 | Remote assistant screening and firm rate | Copy from CarmaCars | mig `0179_va_screening`, `0180_va_firm_rate`, `hiring_roles` | Take as is; rename CarmaCars nouns. |
| 25 | Interview reminder as a text only | Copy from CarmaCars | mig `0199_interview_reminder_text_only` | Take as is; rename CarmaCars nouns. |
| 25 | Interview slots follow the Toronto clock | Copy from CarmaCars | mig `0189_interview_slots_dst` | Take as is; rename CarmaCars nouns. |
| 25 | Application pay-mismatch note | Copy from CarmaCars | `f/careers` | Take as is; rename CarmaCars nouns. |
| 25 | Hiring calls table and Previous/Next call | Copy from CarmaCars | `/admin/hiring` | Take as is; rename CarmaCars nouns. |
| 25 | No interview invitation without an open call time | Copy from CarmaCars | mig `0211_hiring_waiting_for_day`, email `applicant_new_times`, suite `99_hiring_waiting_for_day.sql` | Take as is; rename CarmaCars nouns. |
| 25 | Interview mode follows the role; remote calls confirmed | Copy from CarmaCars | mig `0229_hiring_call_confirm`, `f/careers/ConfirmCall.tsx`, `/careers/book/[token]/confirm`, `s/actions/careers.ts` (`confirmCall`), emails `applicant_confirm`, `applicant_unconfirmed` | Take as is; rename CarmaCars nouns. |
| 25 | Hiring decisions and "Emails to send" | Copy from CarmaCars | mig `0226_hiring_decisions`, `f/careers/decisions.ts`, suite `99_release_23.sql` section 4 | Take as is; rename CarmaCars nouns. |
| 25 | Remote applicants go to the AI interview | Copy from CarmaCars | mig `0535`, `99_r27b_remote_to_ai.sql`, email `applicant_ai_interview_sorry` | Take as is; rename CarmaCars nouns. |
| 25 | AI interview for remote roles: flow, questions, follow-ups, privacy | Copy from CarmaCars | mig `0380`, `0381`, `s/interviews.ts`, `f/careers/{Interview.tsx,ai-interview.ts,admin/AiInterview.tsx}`, `api/jobs/interviews`, email `applicant_ai_interview` | Take as is; rename CarmaCars nouns. |
| 25 | Staff pay details | Copy from CarmaCars | mig `0730`, `f/staff/pay-details` | Take as is; rename CarmaCars nouns. |
| 25 | Academy gate: Welcome page, waivers, guide-driven review | Copy from CarmaCars | mig `0802`, `0840`, `0842`, `f/academy/{gate.ts,GateCard.tsx}`, `supabase/seed/academy/r34.mjs` | Take as is; rename CarmaCars nouns. |
| 25 | Staff agreement gate and team groups | Copy from CarmaCars | mig `1060`, `staff-agreement-auto.ts` | Take as is; rename CarmaCars nouns. |
| 25 | Staff onboarding gate: academy, agreement, WhatsApp, in order | Copy from CarmaCars | mig `1151`, `app.staff_fully_onboarded` | Take as is; rename CarmaCars nouns. |
| 25 | Applicant location checks | Copy from CarmaCars | mig `1067` | Take as is; rename CarmaCars nouns. |
| 25 | Field applicant live calls | Copy from CarmaCars | mig `1068` | Take as is; rename CarmaCars nouns. |
| 25 | Welcome says what the agreement waits for | Copy from CarmaCars | mig `2470` | Take as is; rename CarmaCars nouns. |
| 25 | Hiring pipeline and onboarding approval in sight | Copy from CarmaCars | `r43-ux`, `features/staff-onboarding/Pipeline.tsx` | Take as is; rename CarmaCars nouns. |
| 26 | 'Stuck?' help thresholds | Copy from CarmaCars | mig `0510_marketing_team_and_stuck_help` (`stuck_help_on`, `stuck_idle_minutes`, `stuck_errors`), `f/help` | Take as is; rename CarmaCars nouns. |
| 26 | Task rules and queues | Copy from CarmaCars | mig `0020` (`task_rules`, `quick_replies`, `app.raise_task`, `app.complete_task`, `app.snooze_task`, `app.wake_tasks`, `app.escalate_task`, views `work_queue`, `va_*_queue`, `admin_queue`) | Take as is; rename CarmaCars nouns. |
| 26 | In-portal guides (data, access, PDF) | Copy from CarmaCars | mig `0044_guides_manual_records` (`guides`, `guide_sections`, `guide_reads`, `guide_pdfs`, `app.guide_publish`), `web/src/features/guides/markdown.ts`, `web/scripts/guides-pdf.mjs`, `/<portal>/guide`, `/guide-pdf/<portal>` | Take as is; rename CarmaCars nouns. |
| 26 | CI minutes policy | Copy from CarmaCars | `.github/workflows/ci.yml`, `verify.yml`, `docs/ci-minutes.md`, mig `0044` | Take as is; rename CarmaCars nouns. |
| 26 | Guide screenshot upkeep (0049) | Copy from CarmaCars | mig `0048`, `0049`, `0050`, `web/scripts/guide-upkeep.mjs` | Take as is; rename CarmaCars nouns. |
| 26 | Guide upkeep retry ladder and queue clearing | Copy from CarmaCars | mig `0059_guides_auto_sales_commission_only` (`app.guide_auto_update`), `web/scripts/guide-upkeep.mjs` | Take as is; rename CarmaCars nouns. |
| 26 | Guided To do prompts | Copy from CarmaCars | mig `0078` | Take as is; rename CarmaCars nouns. |
| 26 | Renter document review without a task | Copy from CarmaCars | mig `0078` | Take as is; rename CarmaCars nouns. |

## R7. Ops hardening and security audit

**Goal.** The site heals itself, warns before costs and passes a full audit.

**Size.** M: about 8 migrations, 2 sessions.

**Build.**

- Self-heal with AdRunners signatures, usage guard, data health, load guards, trimming, retention purge (artwork).
- GPS proof of delivery through the tracker relay only if hardware trackers are bought; every applicable watchdog from section 29; security audit release.

**What changes for AdRunners.**

- Without trackers, proof of delivery stays photo plus phone location at each drop.

**Acceptance (each is a test or a command).**

- [ ] Self-heal restarts a stopped container once and opens one issue.
- [ ] The audit record lists zero open high findings.
- [ ] One combined CI run is green (text, lint, types, migrations, schema marker, unit, DB, build, smoke, contract test, e2e 375/1440 with axe, audit); post-deploy live check green; release notes and change records written; knowledge base updated.

**Emails to copy.** `staff_usage_alert`.

**Inventory rows.**

| § | Inventory row | Status | Copy from CarmaCars | Change for AdRunners |
|---|---|---|---|---|
| 1 | Cloudflare Worker target (OpenNext) | Copy from CarmaCars | `web/custom-worker.ts`, `web/wrangler.jsonc`, `web/open-next.config.ts`, `scripts/deploy/{cloudflare.sh,wrangler-config.mjs,keep-assets.mjs,open-next/}` | Take as is; rename CarmaCars nouns. |
| 1 | Dual hosting switch | Copy from CarmaCars | `l/platform/runtime.ts`, `docs/hosting/off-cloudflare.md` | Take as is; rename CarmaCars nouns. |
| 1 | Worker rollback, tail and logs | Copy from CarmaCars | `wf/worker-rollback.yml`, `worker-tail.yml`, `cf-logs.yml`, `web/scripts/{cf-errors,cf-traffic,cf-analytics}.mjs` | Take as is; rename CarmaCars nouns. |
| 1 | Hardware telemetry relay | Copy from CarmaCars | `infra/vps/tracker-relay/`, `i/tracker/gt06.ts`, `docs/tracker-ingest.md` | Adapt: distributor GPS proof of delivery. Car-only row: reuse the pattern only. |
| 3 | Self-heal that learns | Copy from CarmaCars | `wf/self-heal.yml`, `.github/self-heal/{heal.mjs,runbook.json}`, `l/self-heal/decide.ts`, `docs/runbook-outage.md` | Take as is; rename CarmaCars nouns. |
| 3 | Usage guard | Copy from CarmaCars | mig `0080_usage_guard_assistant`, `0221_usage_alert_texts`, `0320_owner_todo_usage_noise`, `0323_usage_alerts_in_app`, `f/usage`, `wf/usage.yml`, `web/scripts/cf-usage.mjs`, `api/jobs/usage`, `/admin/settings/usage` | Take as is; rename CarmaCars nouns. |
| 3 | Data health nightly | Copy from CarmaCars | mig `0441_data_health`, `0442_data_health_guides`, `ch/11-07-data-health.md` | Take as is; rename CarmaCars nouns. |
| 3 | Load guards (busy DB) | Copy from CarmaCars | mig `0106_gentle_imports`, `0111_anon_timeout_5s`, `0099_wrappers_evaluate_once`, `l/import-pace.ts`, `ch/10-22-stay-up-when-busy.md`, `ch/11-06-r27b-load-guard.md` | Take as is; rename CarmaCars nouns. |
| 3 | CPU and storage trimming | Copy from CarmaCars | mig `0076_cpu_and_storage`, `docs/sql/2026-10-21-audit-compaction.sql` | Take as is; rename CarmaCars nouns. |
| 4 | Data retention purge | Copy from CarmaCars | `api/jobs/purge`, mig `0071_coverage_proof`, `0121_retention_auto_services` | Adapt: artwork. |
| 5 | Security audit release | Copy from CarmaCars | mig `1600_r35sec_hardening`, `ch/11-11-r35-security-audit.md` | Take as is; rename CarmaCars nouns. |
| 20 | GPS tracker dashboard | Copy from CarmaCars | `f/tracking`, `f/tracker-product`, `s/tracker.ts`, `api/tracker/ingest`, `/admin/vehicles/tracking`, `web/scripts/tracker-sim.mjs`, mig `0400`, `0239` | Adapt: distributor tracking. Car-only row: reuse the pattern only. |
| 29 | Self-heal runbook signatures | Copy from CarmaCars | `.github/self-heal/{runbook.json,heal.mjs}`, `l/self-heal/decide.ts`, `wf/self-heal.yml` | Take as is; rename CarmaCars nouns. |
| 29 | VPS health (5 min) | Copy from CarmaCars | `wf/vps-health.yml`, `infra/vps/health/` | Take as is; rename CarmaCars nouns. |
| 29 | In-DB site check + job failure email | Copy from CarmaCars | mig `0062`, `0075`, `0104` | Take as is; rename CarmaCars nouns. |
| 29 | Data health nightly | Copy from CarmaCars | mig `0441` | Take as is; rename CarmaCars nouns. |
| 29 | Outbox stale + backlog release | Copy from CarmaCars | mig `0601`, `0530`, `0583` | Take as is; rename CarmaCars nouns. |
| 29 | Usage guard + degrade | Copy from CarmaCars | mig `0080`, `1860` | Take as is; rename CarmaCars nouns. |
| 29 | Client errors | Copy from CarmaCars | mig `0433`, `l/chunk-guard.ts` | Take as is; rename CarmaCars nouns. |
| 29 | Request failure retry | Copy from CarmaCars | mig `2670` | Take as is; rename CarmaCars nouns. |
| 29 | Photos stuck in processing | Copy from CarmaCars | mig `2372`, `2450` | Take as is; rename CarmaCars nouns. |
| 29 | Missed debit recovery | Copy from CarmaCars | mig `0871` | Take as is; rename CarmaCars nouns. |
| 29 | Expired holds fallback | Copy from CarmaCars | mig `2650` | Take as is; rename CarmaCars nouns. |
| 29 | Calendar feed recovery | Copy from CarmaCars | mig `0062` | Take as is; rename CarmaCars nouns. |
| 29 | Deploy self-check | Copy from CarmaCars | `web/scripts/verify-live.mjs`, `wf/worker-rollback.yml` | Take as is; rename CarmaCars nouns. |
| 29 | Backups restore-tested | Copy from CarmaCars | `wf/backup.yml`, `wf/vps-backup.yml` | Take as is; rename CarmaCars nouns. |
| 1 | Worker size guard | Copy from CarmaCars | `web/scripts/worker-size.mjs`, `.github/workflows/ci.yml` | Take as is; rename CarmaCars nouns. |
| 1 | Kept assets across deploys | Copy from CarmaCars | `scripts/deploy/keep-assets.mjs`, `l/chunk-guard.ts`, `tests/e2e/calendar-widths.spec.ts` | Take as is; rename CarmaCars nouns. |
| 3 | Retention windows as settings | Copy from CarmaCars | mig `0024_gap_fixes` (`housekeeping_hour`, `rate_limit_keep_hours`), `0060` (`visitor_events_keep_days`, `chat_keep_days`), `0118` (`visitor_sessions_keep_days`, `visitor_daily_keep_days`), `0085` (`phone_keep_months`), `0173` (`hiring_retention_months`), `0063` (`turo_email_keep_days`), `0585` (`hiring_ai_video_days`), `0022` (`form_submitted_keep_days`, `form_draft_days`), `api/jobs/purge` | Take as is; rename CarmaCars nouns. |
| 3 | Database size and usage thresholds | Copy from CarmaCars | mig `0104_audit3_fixes`, `0095_local_seo_places`, `0097`, `0320`, `0324`, `0080` (`usage_alert_max_emails`), `0043` (`notify_cap_warn_bps`), `1860` (`usage_cached_pct`), `f/usage` | Take as is; rename CarmaCars nouns. |
| 3 | Usage guard ledger and per-service rules (0080 defaults) | Copy from CarmaCars | mig `0080_usage_guard_assistant`, `.github/workflows/usage.yml` | Take as is; rename CarmaCars nouns. |
| 3 | Usage figures for a self-hosted server | Copy from CarmaCars | mig `0194_self_hosted_usage_safeupdate` | Take as is; rename CarmaCars nouns. |
| 3 | Usage banners in money | Copy from CarmaCars | mig `0320`, `0322`, `0323` (`app.usage_money`, `app.usage_quiet`), `f/usage/cloudflare.ts` (workersInvocationsAdaptive `cpuTimeUs`), `supabase/tests/99_owner_todo_usage_noise.sql`, `60_usage_guard_assistant.sql` | Take as is; rename CarmaCars nouns. |

## Existing-site rows (not in the inventory)

Features the current AdRunners site has that no inventory row covers. Each is placed in a release; none may be dropped. Source: `EXISTING.md`.

| Release | Row | Status | Existing source | What to build |
|---|---|---|---|---|
| R1 | Campaign estimate calculator | Exists — upgrade (read settings, save the estimate on the slot request) | `components/Calculator.tsx`, `components/EstimateModal.tsx` | Keep the three tabs (Printing, Distribution, Bundle Both), the fields, defaults and copy; prices come from the rate-card settings; "Submit this estimate" creates the slot request with the configuration and price snapshot. |
| R1 | Print pricing model | Exists — upgrade (numbers move to settings) | `lib/pricing.ts` | Settings rows: price per piece by size, colour and sides multipliers, paper add-ons, quantity breaks (EXISTING.md has every number). Unit test: the old and new calculators give the same total for a grid of inputs. |
| R1 | Distribution pricing model | Exists — upgrade (numbers move to settings) | `lib/pricing.ts` | Per-door base, area multiplier per area (on the areas table), frequency packs (one-time, monthly 4 drops, bi-weekly 8 drops). Same equality test. |
| R1 | Bundle discount (print plus distribution) | Exists — upgrade (shown in R1, applied on quotes in R2) | `lib/pricing.ts` `BUNDLE_DISCOUNT` | Setting `bundle_discount_pct` (10). Quotes in R2 apply it as a rule, not as a typed discount. |
| R1 | Industry exclusivity per run and zone | Exists — upgrade (copy only today; becomes a database rule) | `components/WhyAdRunners.tsx`, `HowItWorks.tsx` | Industry list setting; a slot request names its industry; one booked advertiser per industry per run and zone (constraint + DB test); a second request in the same industry is refused in plain words and offered the next run. |
| R1 | Service types: printing only, distribution only, bundle | Exists — upgrade | `components/ContactForm.tsx` service list, Calculator tabs | Slot request kinds; print-only orders have no area or run. |
| R1 | Area pages copy (5 areas) | Exists — keep | `lib/areas.ts` | Load the headline, intro, meta title and description into the areas table; `/areas/<slug>` keeps its URL. |
| R1 | Blog from the Almash hub blog feed | Exists — upgrade (sanitise, keep URLs) | `app/blog/*` | Keep `/blog` and `/blog/<slug>`; sanitise the HTML on the server; posts in the sitemap; move posts into Guides when that row ships. |
| R1 | Reply within 1 business day promise | Exists — upgrade | ContactForm, EstimateModal copy | Setting for the unanswered-lead alert threshold; copy reads it. |
| R1 | Brand motion (fade-up, shimmer, scroll progress, hero glow, marquee) | Exists — keep | `app/globals.css`, `hooks/useFadeUp.ts`, `useScrollProgress.ts`, `Hero.tsx` | Keep as client islands; honour `prefers-reduced-motion`. |
| R2 | Campaign landing page add-on | Exists — upgrade (copy and a form option today) | `components/WebSupport.tsx` | Sellable add-on on the quote (Add-ons catalogue row); delivered as a page under the advertiser's campaign. |
| R2 | QR code on the hanger with scan counts | New | `WebSupport.tsx` promise "mobile-optimized for hanger QR scans", "call tracking" | Per-campaign short link and QR for the artwork; scans counted by the first-party beacon; shown on the advertiser's run report. |

## Not ported (inventory says N)

| § | Inventory row | Status | Why not |
|---|---|---|---|
| 6 | Channel API for distribution partners | Not ported | not needed for AdRunners |
| 7 | Investor portal | Not ported | not needed for AdRunners |
| 11 | AI car value estimate | Not ported | car-only |
| 11 | AI Turo email matching | Not ported | car-only |
| 13 | Vehicle catalogue pages | Not ported | car-only |
| 13 | Investor search traction | Not ported | not needed for AdRunners |
| 14 | Affiliate coverage link | Not ported | not needed for AdRunners |
| 15 | Investor video | Not ported | not needed for AdRunners |
| 16 | Unverified requests | Not ported | not needed for AdRunners |
| 16 | Calendar sync (iCal) | Not ported | not needed for AdRunners |
| 16 | Change the item | Not ported | not needed for AdRunners |
| 16 | Price limits for dynamic pricing | Not ported | not needed for AdRunners |
| 16 | Chauffeur service | Not ported | car-only |
| 16 | Owner's own trip | Not ported | not needed for AdRunners |
| 16 | Insurer-billed rentals | Not ported | car-only |
| 16 | Rideshare docs | Not ported | car-only |
| 17 | Card reader (Stripe Terminal) | Not ported | not needed for AdRunners |
| 17 | Credit card required + overrides | Not ported | not needed for AdRunners |
| 17 | Deposit guard + review | Not ported | not needed for AdRunners |
| 17 | Field cash deposit | Not ported | car-only |
| 17 | Extra charges after the rental | Not ported | not needed for AdRunners |
| 17 | Coverage choice + card coverage | Not ported | car-only |
| 17 | RentalCover quotes | Not ported | car-only |
| 18 | Second (partner) agreement | Not ported | car-only |
| 18 | Government forms filler | Not ported | not needed for AdRunners |
| 18 | Incident card (printable + digital) | Not ported | car-only |
| 19 | ID/licence upload + read | Not ported | not needed for AdRunners |
| 19 | Identity review queue | Not ported | not needed for AdRunners |
| 19 | Additional drivers | Not ported | car-only |
| 19 | Renter details completion | Not ported | not needed for AdRunners |
| 20 | Self check-in / checkout | Not ported | not needed for AdRunners |
| 20 | Returns and overdue | Not ported | not needed for AdRunners |
| 20 | Damage and claims | Not ported | not needed for AdRunners |
| 20 | Tolls, tickets, fines | Not ported | car-only |
| 20 | Maintenance tracker | Not ported | not needed for AdRunners |
| 20 | Supplier handoffs | Not ported | not needed for AdRunners |
| 20 | Vehicle disable | Not ported | car-only |
| 20 | Fuel shortfall | Not ported | car-only |
| 21 | Supplier added alone, draft items | Not ported | not needed for AdRunners |
| 21 | Add items (VIN first, VIN list, permit photo, Drive import) | Not ported | car-only |
| 21 | Fleet supplier route | Not ported | not needed for AdRunners |
| 21 | Partner rental companies | Not ported | not needed for AdRunners |
| 21 | Move item to another owner | Not ported | not needed for AdRunners |
| 21 | Supplier visibility rules | Not ported | car-only |
| 21 | Profit extras for supplier | Not ported | not needed for AdRunners |
| 21 | Registry visits / gov forms for supplier | Not ported | car-only |
| 21 | Turo/marketplace import | Not ported | car-only |
| 22 | Insurer billing | Not ported | car-only |
| 22 | Franchisor monthly | Not ported | car-only |
| 23 | Investor register + contracts | Not ported | not needed for AdRunners |
| 23 | Investor deck | Not ported | not needed for AdRunners |
| 23 | Live model sheets | Not ported | not needed for AdRunners |
| 23 | Investor statements + docs + signing | Not ported | not needed for AdRunners |
| 23 | Investor updates | Not ported | not needed for AdRunners |
| 24 | Channel partners (distribution) | Not ported | not needed for AdRunners |
| 26 | Similar items check | Not ported | not needed for AdRunners |
| 27 | Camera + barcode in browser | Not ported | not needed for AdRunners |
| 7 | Tables become cards on a phone | Not ported | not needed for AdRunners |
| 7 | Owner portal menu: six tabs | Not ported | car-only |
| 7 | Admin portal menu: six groups | Not ported | car-only |
| 7 | Staff portal menu | Not ported | car-only |
| 7 | Field portal menu | Not ported | car-only |
| 7 | Investor portal frame | Not ported | car-only |
| 7 | Renter trips page tidied | Not ported | car-only |
| 7 | Renter trip hero | Not ported | car-only |
| 7 | Renter booking page layout | Not ported | car-only |
| 7 | Owner portal home redesign | Not ported | car-only |
| 7 | Investor portal home redesign | Not ported | car-only |
| 9 | Booking moments settings | Not ported | not needed for AdRunners |
| 12 | Live signals: events kept until the beacon starts | Not ported | not needed for AdRunners |
| 13 | Vehicle page settings | Not ported | not needed for AdRunners |
| 13 | Seat counts never guessed | Not ported | car-only |
| 13 | Listing worker, budgets and fallbacks | Not ported | not needed for AdRunners |
| 13 | Licence plate cover on listing photos | Not ported | not needed for AdRunners |
| 13 | Mechanical work pages (services we arrange, not do) | Not ported | car-only |
| 13 | Auto service request task | Not ported | car-only |
| 13 | Sitemap shape follows Admin switches at once | Not ported | Moved: family index switches take effect on the sitemaps at once, see "SEO pages (programmatic)" at the end |
| 13 | Each address in one sitemap file | Not ported | Moved: each URL in exactly one sitemap file (priority file excludes the family files), see "SEO pages (programmatic)" at the end |
| 13 | Make pages of the fleet are linked and mapped | Not ported | not needed for AdRunners |
| 13 | Writing kit: how text is built | Not ported | Moved: the engine is needed for the programmatic SEO pages (banks rewritten for this business), see "SEO pages (programmatic)" at the end |
| 13 | Writing kit: rules and word ranges | Not ported | Moved: word ranges and honesty rules apply to the programmatic SEO pages, see "SEO pages (programmatic)" at the end |
| 13 | Writing kit quality gates | Not ported | Moved: needed for the programmatic SEO pages, placed in the "SEO pages (programmatic)" section at the end |
| 13 | Programmatic page counts and sitemap limits | Not ported | Moved: needed for the programmatic SEO pages, placed in the "SEO pages (programmatic)" section at the end |
| 13 | Alternative searches | Not ported | Moved: the wording rule is used by the comparison and alternatives families, see "SEO pages (programmatic)" at the end |
| 14 | Booking request form limits | Not ported | not needed for AdRunners |
| 14 | Sample cars kept out of search | Not ported | not needed for AdRunners |
| 14 | Sample cars show/hide and enquiry | Not ported | not needed for AdRunners |
| 14 | Hide sample cars confirmation | Not ported | not needed for AdRunners |
| 14 | Why an address lookup failed is logged | Not ported | not needed for AdRunners |
| 15 | Photo scenes for marketing copies | Not ported | not needed for AdRunners |
| 15 | Review page for the renter | Not ported | car-only |
| 15 | Review sequence rules | Not ported | car-only |
| 15 | Review hold and stop | Not ported | car-only |
| 15 | Google review sync and matching | Not ported | car-only |
| 16 | Turnaround and cleaning blocks | Not ported | not needed for AdRunners |
| 16 | Buffer between trips and extension discounts | Not ported | not needed for AdRunners |
| 16 | Late return is a staff choice | Not ported | not needed for AdRunners |
| 16 | Licence and selfie requirements | Not ported | not needed for AdRunners |
| 16 | Booking change windows | Not ported | not needed for AdRunners |
| 16 | Calendar sync settings | Not ported | not needed for AdRunners |
| 16 | Who bears a discount (owner split) | Not ported | car-only |
| 16 | Insurer share and provisional dates | Not ported | car-only |
| 16 | Insurer invoice numbering and receipts | Not ported | car-only |
| 16 | Handover readiness roll-up and deposit waiver | Not ported | not needed for AdRunners |
| 16 | Identity and coverage uploads and retention | Not ported | not needed for AdRunners |
| 16 | Swap revenue follows the car (segments) | Not ported | car-only |
| 16 | Move a confirmed booking to another owner's car | Not ported | car-only |
| 16 | Age rule and percentage-of-rate fees | Not ported | not needed for AdRunners |
| 16 | Coverage sold through the company: pricing order | Not ported | car-only |
| 16 | Additional driver signing links (versions) | Not ported | car-only |
| 16 | One turnaround between trips | Not ported | not needed for AdRunners |
| 16 | Hand-added rentals await signature | Not ported | not needed for AdRunners |
| 16 | Toll matching around placeholders | Not ported | car-only |
| 16 | iCal import rules (platform trips block the car) | Not ported | not needed for AdRunners |
| 16 | Double-booking clash check and feed failure | Not ported | not needed for AdRunners |
| 16 | iCal export per platform | Not ported | not needed for AdRunners |
| 16 | Proof of coverage by option | Not ported | not needed for AdRunners |
| 16 | Rental already underway: case rules and tasks | Not ported | not needed for AdRunners |
| 16 | Sample car request finds a real match | Not ported | not needed for AdRunners |
| 16 | Send an offer without a request | Not ported | car-only |
| 16 | Offer edited in place | Not ported | car-only |
| 16 | One Protection Plan price | Not ported | car-only |
| 16 | Add a rental, fast | Not ported | car-only |
| 16 | Offer paid another way is confirmed by staff | Not ported | car-only |
| 16 | Quick start at pickup | Not ported | car-only |
| 17 | Deposit timing settings | Not ported | not needed for AdRunners |
| 17 | Card coverage list and check | Not ported | car-only |
| 17 | OPCF 27 pages | Not ported | car-only |
| 17 | Fuel shortfall at return | Not ported | car-only |
| 17 | RentalCover-style quote and value cap | Not ported | car-only |
| 17 | Add-ons not returned | Not ported | not needed for AdRunners |
| 17 | Payments by part and method | Not ported | car-only |
| 17 | Deposit taken in cash or e-Transfer | Not ported | car-only |
| 17 | Collect a card through the site (Stripe, from the booking) | Not ported | car-only |
| 17 | Charge the saved card, capture or release a hold | Not ported | car-only |
| 17 | Payments by day (reconcile) | Not ported | car-only |
| 17 | Refunds waiting, decided in the row | Not ported | car-only |
| 17 | Return settlement written at check-in | Not ported | car-only |
| 17 | Deposit release reminders without a release date | Not ported | not needed for AdRunners |
| 17 | Credit card coverage: the same card pays | Not ported | car-only |
| 17 | Deposit hold link by text before pickup | Not ported | not needed for AdRunners |
| 17 | Deposit hold on the pickup morning | Not ported | not needed for AdRunners |
| 17 | Higher deposit on a debit or prepaid card | Not ported | not needed for AdRunners |
| 17 | Card picked from a searchable list, with a coverage check | Not ported | not needed for AdRunners |
| 17 | Change protection (staff and renter) and the coverage order | Not ported | car-only |
| 17 | Pay with the card that covers the rental | Not ported | car-only |
| 18 | Government form pre-fill data model | Not ported | not needed for AdRunners |
| 18 | Official fillable PDFs: upload, map, use | Not ported | not needed for AdRunners |
| 18 | Forms A and B on screen; investor and staff agreements to sign | Not ported | car-only |
| 18 | Legal review changes (0053) | Not ported | car-only |
| 18 | Official PDF filled without re-writing it | Not ported | not needed for AdRunners |
| 18 | Original publisher PDFs stored and preferred | Not ported | not needed for AdRunners |
| 18 | Official forms are signed in ink, not on screen | Not ported | car-only |
| 18 | Form field mapping rules | Not ported | not needed for AdRunners |
| 18 | Corporation naming on agreements | Not ported | car-only |
| 18 | Agreement rendering fixes | Not ported | not needed for AdRunners |
| 18 | Second rental agreement on every booking | Not ported | car-only |
| 18 | Second agreement: what is changed on the form | Not ported | car-only |
| 18 | Second agreement: box values | Not ported | car-only |
| 18 | Second agreement: issue, sign, countersign | Not ported | car-only |
| 18 | Second agreement setup tasks | Not ported | car-only |
| 18 | Sign on the spot (in person) | Not ported | car-only |
| 18 | Coverage details before a proof exists | Not ported | not needed for AdRunners |
| 18 | Insurer picked from a list | Not ported | car-only |
| 18 | Blind Spot agreement: every box filled | Not ported | car-only |
| 18 | Blind Spot form arithmetic, signature and fuel | Not ported | car-only |
| 18 | Cleaning fee and amendments | Not ported | car-only |
| 18 | Form D on screen and second signing officer | Not ported | car-only |
| 19 | Licence read checks | Not ported | not needed for AdRunners |
| 19 | Identity review on one screen | Not ported | car-only |
| 19 | Licence with the request and before accepting an offer | Not ported | car-only |
| 19 | Insurance claim and adjuster card at any status | Not ported | car-only |
| 20 | Fuel shortfall (summary) | Not ported | car-only |
| 20 | Prepare checklist per pickup and delivery | Not ported | not needed for AdRunners |
| 20 | Close ended trips and past trips | Not ported | not needed for AdRunners |
| 20 | Two-person deposit review | Not ported | not needed for AdRunners |
| 20 | Maintenance settings | Not ported | car-only |
| 20 | Late-return chase | Not ported | not needed for AdRunners |
| 20 | Tracker settings | Not ported | car-only |
| 20 | Operations timers | Not ported | not needed for AdRunners |
| 20 | Verification timers | Not ported | not needed for AdRunners |
| 20 | Handover completion rules | Not ported | not needed for AdRunners |
| 20 | Return completion, late damage and findings | Not ported | not needed for AdRunners |
| 20 | Incident first-response steps | Not ported | not needed for AdRunners |
| 20 | Mid-rental vehicle swap | Not ported | car-only |
| 20 | Tracker disable request and approval | Not ported | car-only |
| 20 | Toll intake, validation and duplicates | Not ported | car-only |
| 20 | Toll and damage matching confidence | Not ported | car-only |
| 20 | Toll charge, bill-to-owner and settle | Not ported | car-only |
| 20 | Damage intake, match and bill | Not ported | car-only |
| 20 | Late-return panel, re-shoot and daily checks | Not ported | not needed for AdRunners |
| 20 | Cleaning block after each trip | Not ported | not needed for AdRunners |
| 20 | Owner witnessed Forms C and D | Not ported | car-only |
| 20 | Toll notice reading and review | Not ported | car-only |
| 20 | Toll reading profiles | Not ported | car-only |
| 20 | Tracker integration interface | Not ported | car-only |
| 20 | One rate card form and what each rate means | Not ported | not needed for AdRunners |
| 20 | Deleting sample cars with requests, stale requests | Not ported | not needed for AdRunners |
| 20 | Rentals before the listing is finished | Not ported | not needed for AdRunners |
| 20 | Insurer confirmed (handover blocker) | Not ported | car-only |
| 20 | Maintenance items, intervals and tires | Not ported | not needed for AdRunners |
| 20 | Odometer readings and km a day | Not ported | not needed for AdRunners |
| 20 | Recording a service and billing it | Not ported | not needed for AdRunners |
| 20 | Maintenance reminders and blocks | Not ported | not needed for AdRunners |
| 20 | Deposit at check-out on the field phone | Not ported | car-only |
| 20 | Sales may check cars out and in near the time | Not ported | car-only |
| 20 | Photo report location allowed | Not ported | not needed for AdRunners |
| 20 | Ready check fixed on the spot (field) | Not ported | car-only |
| 20 | Field deposit at the counter | Not ported | car-only |
| 20 | Release without the tracker | Not ported | car-only |
| 20 | Field jobs made from bookings | Not ported | car-only |
| 20 | Check-out and check-in by any staff | Not ported | car-only |
| 20 | Photo report for the renter | Not ported | car-only |
| 20 | Car registration card and plate/safety renewals | Not ported | car-only |
| 20 | Insurer gate on handovers is a setting | Not ported | not needed for AdRunners |
| 20 | One-screen handover and renter photos | Not ported | not needed for AdRunners |
| 20 | Admin override of a pickup or return | Not ported | not needed for AdRunners |
| 20 | Accident card per booking and Report an accident | Not ported | car-only |
| 20 | Fleet collects payments | Not ported | not needed for AdRunners |
| 21 | Plate check on every listing photo | Not ported | car-only |
| 21 | Retry and process photos without the resize service | Not ported | car-only |
| 21 | Real photographed showroom rooms | Not ported | car-only |
| 21 | First photo is the exterior front | Not ported | not needed for AdRunners |
| 21 | Car value and fuel card | Not ported | car-only |
| 21 | Fleet supplier route details | Not ported | not needed for AdRunners |
| 21 | Agreements checklist for owners | Not ported | not needed for AdRunners |
| 21 | Owner statement rules | Not ported | not needed for AdRunners |
| 21 | Owner dashboard live data | Not ported | not needed for AdRunners |
| 21 | Marketplace-trip email import settings | Not ported | car-only |
| 21 | Terms grid and upfront invoice | Not ported | car-only |
| 21 | Owner portal data rules | Not ported | not needed for AdRunners |
| 21 | Owner on-screen agreement signing | Not ported | car-only |
| 21 | Tracker fees only once trackers exist | Not ported | car-only |
| 21 | Owner invoice payment and offline payments | Not ported | car-only |
| 21 | Applications inbox | Not ported | car-only |
| 21 | Vehicle supply types | Not ported | car-only |
| 21 | Sales role is commission only | Not ported | car-only |
| 21 | Owner terms precedence and re-sign | Not ported | car-only |
| 21 | Approve: "Terms and first invoice" step | Not ported | car-only |
| 21 | Add a car for an owner (staff entry) | Not ported | car-only |
| 21 | Turo email reader rules | Not ported | car-only |
| 21 | Turo trips, block on Turo, review list | Not ported | car-only |
| 21 | Owner account without a car | Not ported | car-only |
| 21 | First and last month invoice only by Admin choice | Not ported | car-only |
| 21 | Turo smart car matching and learning | Not ported | car-only |
| 21 | Turo guest contact records (never marketing) | Not ported | car-only |
| 21 | Owner billing email payee name | Not ported | car-only |
| 21 | Owner month to date | Not ported | car-only |
| 21 | Per-car owner terms editor | Not ported | car-only |
| 21 | Car terms change rules | Not ported | car-only |
| 21 | Fee change notice email and PDF | Not ported | car-only |
| 21 | Owner sees terms car by car | Not ported | car-only |
| 21 | Owner agreements preview before approval | Not ported | not needed for AdRunners |
| 21 | Government form address, name and method fixes | Not ported | car-only |
| 21 | Flat monthly payment per car | Not ported | not needed for AdRunners |
| 21 | Flat-rate owner agreement set | Not ported | car-only |
| 21 | Tracker Fee only from installation | Not ported | car-only |
| 21 | Cars on sample photos: use the handover photos | Not ported | not needed for AdRunners |
| 21 | Ownership permit read from a photo | Not ported | car-only |
| 21 | Raise a car's fees before signing needs a reason | Not ported | not needed for AdRunners |
| 21 | One model per car family | Not ported | car-only |
| 21 | Listing steps, photo removal, interior windows | Not ported | car-only |
| 21 | Import listing photos from a Google Drive link | Not ported | not needed for AdRunners |
| 21 | Reframed photos return to the site | Not ported | car-only |
| 21 | Framing and plate-box fixes, reframe button | Not ported | car-only |
| 21 | Government forms made by themselves | Not ported | car-only |
| 21 | Car terms follow the current owner | Not ported | not needed for AdRunners |
| 21 | Owners sign each government form on screen | Not ported | car-only |
| 21 | Government forms editable by staff | Not ported | car-only |
| 21 | Showroom photo scene, providers and limits | Not ported | not needed for AdRunners |
| 21 | CARMA plate in place of the plate cover | Not ported | car-only |
| 22 | Owner debit schedule | Not ported | not needed for AdRunners |
| 22 | Insurer invoice due chase | Not ported | not needed for AdRunners |
| 22 | Toll and ticket handling windows | Not ported | not needed for AdRunners |
| 22 | Post-rental charge assessment | Not ported | not needed for AdRunners |
| 22 | Check-in statement, deposit settlement and closing | Not ported | not needed for AdRunners |
| 22 | Later owner revenue and statement reissue | Not ported | car-only |
| 22 | Owner debit mechanics | Not ported | not needed for AdRunners |
| 22 | Late fee and debit-return rules in settings | Not ported | not needed for AdRunners |
| 22 | PAD confirmation email | Not ported | not needed for AdRunners |
| 22 | Staff commissions in the owner statement | Not ported | car-only |
| 22 | Owner invoice lifecycle (draft, issue, void, credit note) | Not ported | car-only |
| 22 | Shareholder's own car | Not ported | car-only |
| 22 | Protection Plan default prices | Not ported | not needed for AdRunners |
| 22 | Owner invoice billed per day at each rate | Not ported | car-only |
| 22 | Insurer rate sheet (append-only history) | Not ported | car-only |
| 22 | Insurer rate on a booking (sheet vs typed) | Not ported | car-only |
| 22 | Insurer share, caps and invoice rate line | Not ported | car-only |
| 22 | Insurer billing history and CSV | Not ported | car-only |
| 22 | Charges to the insurer (VLF, LDW, T&LDW, PAP/PEC, Waiver Saver) | Not ported | car-only |
| 22 | Default VLF on insurer-billed bookings | Not ported | car-only |
| 22 | Insurer adjusters and what was billed | Not ported | car-only |
| 23 | Investor deck search traction and defaults | Not ported | not needed for AdRunners |
| 23 | Investor deck: access, settings and figures | Not ported | car-only |
| 23 | Investor deck slides, return calculator, print | Not ported | car-only |
| 23 | Deck: how we make money slide | Not ported | car-only |
| 23 | Investor video storage and build | Not ported | car-only |
| 23 | Investor Live sheets | Not ported | not needed for AdRunners |
| 23 | Add an investor | Not ported | not needed for AdRunners |
| 24 | Referral partner commission rules | Not ported | not needed for AdRunners |
| 24 | Partner-rate basis: pricing, tiers and payout split | Not ported | car-only |
| 24 | Partner fleet import and no-year cars | Not ported | car-only |
| 24 | Insurance included and no credit card cars | Not ported | not needed for AdRunners |
| 24 | Partner CRM link: what is shared (rule) | Not ported | car-only |
| 24 | Partner CRM link: connect and credentials | Not ported | car-only |
| 24 | Partner CRM link: what the partner sees and settings | Not ported | car-only |
| 24 | Partner CRM link: sync job | Not ported | not needed for AdRunners |
| 24 | Partner booking links and referrals | Not ported | car-only |
| 24 | Partner CRM: their cars coming in | Not ported | car-only |
| 24 | Partner CRM: leads both ways | Not ported | car-only |
| 24 | RentalCoverage affiliate link | Not ported | not needed for AdRunners |
| 24 | Partner fleet on our own pricing (listed rates, discount, kickback) | Not ported | not needed for AdRunners |
| 24 | Referral links between owners | Not ported | not needed for AdRunners |

## SEO pages (programmatic)

Owner request (2026-11-13): a very large number of search pages, built the way CarmaCars builds its place and vehicle pages. Full design in `SEO_PAGES.md` (this folder) and `docs/handoff/SEO_STRATEGY.md` in the Almash repo. Addressable URLs: 2,395,440,000 (2.40 billion); launch sitemap: 10,200 URLs; the indexed set grows only through the quality gate. This section places the work in releases; it adds to the release sections above and wins where they disagree (for example a row above marked "not needed": the writing kit quality gates and the programmatic page counts are needed).

| Release | SEO pages work (families by ID from SEO_PAGES.md) |
|---|---|
| R1 | AR1 for the GTA (the plan's "pages per area"), place set, sitemaps, IndexNow, cache layers, Search Console |
| R2 | AR4 cost pages (quotes and bundles land in R2), AR3 |
| R5 | AR2, AR5, growth loop, Ontario zones with runs |
| Later | AR6, AR7 by stage rule |

Rows this brings into the first family's release (inventory section 13, if not already placed there): Search terms x places (programmatic), Places gazetteer pipeline (from `@almash/kit/places`), Region and scope switches, Place pages mechanics, Writing kit and Writing kit quality gates, Longer pages from real data, Sitemaps at scale, IndexNow + crawl speed, IndexNow and sitemap limits, Search Console API, Search growth loop settings, Index coverage tracking, Service synonyms: 'Also searched as', Programmatic page counts and sitemap limits, Search scope Full/Core and the crawler CPU guard, Edge page cache + last-good copy (as the Node + Cloudflare translation in SEO_PAGES.md section 2).

Acceptance added to that release: every item of SEO_PAGES.md section 5, starting with: `/distribution/door-hangers/<a GTA FSA>` answers 200 with households by type, slots left, next run date and price per 1,000, at least 8 page-specific facts, Breadcrumb + Service + FAQPage JSON-LD.
