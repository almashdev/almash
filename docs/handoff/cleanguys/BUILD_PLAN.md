# CleanGuys build plan

Ordered releases for CleanGuys on the Almash platform. Each release is one combined CI run and one deploy. Every inventory row marked Y or A for this business in `docs/spec/carmacars-inventory.md` (the column `cleanguys`) is placed in exactly one release below (430 rows; section 29 watchdogs included). Rows marked N are listed at the end so nobody ports them by mistake.

## How to use each row

1. Open the cited files in the attached CarmaCars repo (read only). Path short forms: `mig` = `supabase/migrations/`, `f/` = `web/src/features/`, `s/` = `web/src/server/`, `sa/` = `web/src/server/actions/`, `i/` = `web/src/integrations/`, `l/` = `web/src/lib/`, `api/` = `web/src/app/api/`, `wf/` = `.github/workflows/`, `ch/` = `docs/changes/`. A bare `/path` is a page under `web/src/app/`.
2. For a migration, port the final state of each function, not the history: find the newest CarmaCars migration that defines it (`grep -l "function app.<name>" supabase/migrations/* | tail -1`).
3. Use the @almash/kit module first where one exists (sso, auth, email, comms, payments, seo, storage, forms, ui, sql templates); port CarmaCars code only for what the kit does not cover.
4. Apply the "Change for" note, rename nouns (see CLAUDE.md), write the DB test, the change record and the guide chapter in the same release.

Emails: sources are `emails/src/emails/<code>.mjs` in CarmaCars, built by `emails/build.mjs`; trigger, timing and variables are in `emails/catalogue.json`. Rename when porting: renter_* becomes client_*, owner_* becomes subcontractor_* (crews use staff_field_*), booking becomes job, rental started/complete becomes crew on the way/job done. Global variables (support phone and the like) come from settings, never from CarmaCars values.

## Releases at a glance

| Release | Title | Inventory rows | Emails | Size |
|---|---|---|---|---|
| R1 | Quote-request MVP on the new platform | 197 | 11 | L: about 22 migrations, 3 sessions |
| R2 | Quotes to booked jobs, payments and client portal | 84 | 57 | L: about 20 migrations, 3 sessions |
| R3 | Crews, scheduling and field work | 32 | 30 | L: about 18 migrations, 3 sessions |
| R4 | Invoices, statements, pay and partners | 16 | 20 | M: about 12 migrations, 2 sessions |
| R5 | Growth: AI, marketing and sales depth | 52 | 20 | L: about 14 migrations, 3 sessions |
| R6 | Team: crew hiring, training, pay | 24 | 18 | M: about 10 migrations, 2 sessions |
| R7 | Ops hardening and security audit | 25 | 1 | M: about 8 migrations, 2 sessions |

Dependency: R1 texts and calls need the hub phone gateway (Almash R1). Until it is live, the outbox keeps texts queued (the kit `sms` fake in tests) and calls ring the shared line as today.

## R1. Quote-request MVP on the new platform

**Goal.** A GTA property owner finds the right service page, asks for a quote by form, call or text, and staff act on it the same hour.

**Size.** L: about 22 migrations, 3 sessions.

**Build.**

- Platform base: Next.js standalone on the Almash server, kit SQL templates (platform, door, signals, alerts, telephony), RLS and grants, schema marker, `/api/health`, minute tick, CI from the kit.
- Staff sign-in through the hub SSO; clients sign in with the business's own Auth (email and password, magic link, Google, SMS code).
- Public site: home, services, service pages, service x GTA city landing pages, about, contact, FAQ, legal; quote-request form with address autofill and service-area check.
- Leads: capture from every form, unassigned-lead alerts, beacon, live visitors, signals, intent score; auto To-dos (follow up quote) that close themselves.
- Email outbox through SES with the fallback, consent for CleanGuys only, one-click unsubscribe; calls and texts through the shared line.
- SEO via the kit (LocalBusiness and Service JSON-LD, sitemap, robots, OG, llms.txt), Search Console, IndexNow.
- Internal API v1 for the hub (leads, quotes open, jobs today, To-dos, health) passing `almash-contract-test`.

**What changes for CleanGuys.**

- The request to book becomes a quote request (service, property type, address, photos optional, preferred dates); no vehicle, no dates engine.
- Status flows: quote `requested > quoted > accepted | expired | declined`; job `scheduled > in_progress > done > invoiced > paid` (plus `cancelled`).
- Copy check fails on CarmaCars words ("vehicle", "rental", "renter") in CleanGuys source.

**Acceptance (each is a test or a command).**

- [ ] `/api/health` shows `schema == db_schema`; every response carries `x-almash-schema`.
- [ ] E2E at 375 and 1440: submit a quote request from a city page, see it in `/staff` within 2 seconds, the client gets the "request received" email row in the outbox.
- [ ] An address outside the service area is told so in plain words and still saved as a lead.
- [ ] `almash-seo-audit` passes; each service x city page has a unique title and description; sitemap holds only indexable 200 pages.
- [ ] `npx almash-contract-test` passes; `/internal/v1/*` is 404 from the internet.
- [ ] A call from a number already in CleanGuys' clients opens the hub pop-up on the CleanGuys record and scripts tab.
- [ ] DB tests: RLS on every table; the callable function list is pinned.
- [ ] One combined CI run is green (text, lint, types, migrations, schema marker, unit, DB, build, smoke, contract test, e2e 375/1440 with axe, audit); post-deploy live check green; release notes and change records written; knowledge base updated.

**Emails to copy.** `account_password_reset`, `account_sign_in_link`, `account_security_notice`, `renter_account_created`, `renter_continue_request`, `staff_site_alert`, `staff_site_recovered`, `staff_job_failed`, `renter_request_received`, `staff_booking_request_new`, `staff_request_waiting`.

**Inventory rows.**

| § | Inventory row | Copy from CarmaCars | Change for CleanGuys |
|---|---|---|---|
| 1 | One Next.js app for site + every portal | `web/src/app`, `web/README.md`, `docs/architecture.md` | Take as is; rename CarmaCars nouns. |
| 1 | Self-hosted Supabase on a VPS | `infra/vps/` (`bootstrap.sh`, `cloud-init.yaml`, `supabase/docker-compose.yml`, `bin/`), mig `0194_self_hosted_usage_safeupdate` | Take as is; rename CarmaCars nouns. |
| 1 | VPS provisioning, copy and cutover | `wf/vps-provision.yml`, `vps-copy.yml`, `vps-cutover.yml`, `infra/vps/CUTOVER.md`, `infra/vps/scripts/{copy,cutover,sequences.sql,filter-data.py}` | Take as is; rename CarmaCars nouns. |
| 1 | VPS operations workflow | `wf/vps-ops.yml`, `infra/vps/scripts/{backend.sh,make-env.sh,jwt-keys.mjs,auth-env.mjs}` | Take as is; rename CarmaCars nouns. |
| 1 | Website as Node server in Docker behind Caddy | `infra/vps/web/{Dockerfile,site.caddy,docker-compose.yml}`, `web/scripts/vps-server.mjs`, `l/platform/{runtime,node-edge,cron-plan}.ts`, `docs/hosting/off-cloudflare.md` | Take as is; rename CarmaCars nouns. |
| 1 | Deploy pipeline (VPS) | `wf/deploy-vps.yml`, `scripts/deploy/{vps.sh,web-vps.sh,web-vps-remote.sh,supabase.sh,sb.sh,email-templates-sql.mjs,auth-templates.mjs,vapid.sh,quo.mjs,fee-audit.sh,owner-steps.sh,lib.sh}` | Take as is; rename CarmaCars nouns. |
| 1 | Owner-steps annotation | mig `0321_owner_steps`, `scripts/deploy/owner-steps.sh` | Take as is; rename CarmaCars nouns. |
| 1 | Worker/Node smoke and bundle budget | `web/scripts/{worker-smoke,node-smoke,worker-size}.mjs`, `ch/10-22-worker-size.md` | Take as is; rename CarmaCars nouns. |
| 1 | Cloudflare free tier in front | `infra/cloudflare/email-forwarder/`, `i/turnstile`, `f/forms/Turnstile.tsx` | Take as is; rename CarmaCars nouns. |
| 1 | Integration adapters with fakes | `i/README.md` and 17 adapters | Take as is; rename CarmaCars nouns. |
| 1 | Edge page cache + last-good copy | `l/edge/{page-cache,global-store,warm,tag-cache-gen}.ts` | Take as is; rename CarmaCars nouns. |
| 1 | Public read cache in the database | mig `0533_public_read_cache`, `0534_public_read_cache_safeupdate` | Take as is; rename CarmaCars nouns. |
| 1 | Fleet signature + public rebuild | `l/edge/fleet-sig.ts`, `api/jobs/public-rebuild` | Adapt: services. |
| 1 | Usage-based degrade to saved copy | mig `1860_r35g3_seo_loop`, `l/edge/page-cache.ts` | Take as is; rename CarmaCars nouns. |
| 1 | Minute/5-minute cron plan + jobs-due gate | `l/platform/cron-plan.ts`, `l/edge/cron-gate.ts`, mig `0076_cpu_and_storage` | Take as is; rename CarmaCars nouns. |
| 1 | Token-gated job endpoints | `api/jobs/*`, `s/job-auth.ts` | Take as is; rename CarmaCars nouns. |
| 1 | Edge Functions for outside calls | `supabase/functions/*` | Take as is (send-outbox); rename CarmaCars nouns. |
| 1 | Encrypted secrets in the repo | `scripts/secrets/sops-init.sh`, `docs/runbooks/sops-secrets.md`, `infra/vps/bin/secret` | Take as is; rename CarmaCars nouns. |
| 1 | Setup and env documentation | `docs/setup.md`, `docs/decisions/`, `infra/vps/web/web.env.example` | Take as is; rename CarmaCars nouns. |
| 1 | GeoIP and visitor place | `l/platform/node-edge.ts` | Take as is; rename CarmaCars nouns. |
| 2 | CI pipeline | `wf/ci.yml`, `.github/ci-run.sh`, `scripts/test-merge.sh`, `docs/ci-minutes.md` | Take as is; rename CarmaCars nouns. |
| 2 | CI minutes budget | `docs/ci-minutes.md` | Take as is; rename CarmaCars nouns. |
| 2 | Migration guard | `scripts/check-migrations.mjs`, `docs/engineering-rules.md` | Take as is; rename CarmaCars nouns. |
| 2 | Generated DB types | `web/scripts/gen-types.mjs`, `l/db/types.ts` | Take as is; rename CarmaCars nouns. |
| 2 | Schema marker | `l/schema-marker.ts`, `api/health` | Take as is; rename CarmaCars nouns. |
| 2 | Release notes from change records | `scripts/{gen-release-notes,check-release-notes,check-change-guides}.mjs`, `docs/runbooks/release.md`, `docs/releases/` | Take as is; rename CarmaCars nouns. |
| 2 | Post-deploy live verification | `web/scripts/verify-live.mjs`, `wf/verify.yml` | Take as is; rename CarmaCars nouns. |
| 2 | Engineering rules with checks | `docs/engineering-rules.md`, `web/eslint.config.mjs` | Take as is; rename CarmaCars nouns. |
| 2 | Text/copy checks | `scripts/check-text.sh`, `web/tests/lint/copylint.mjs` | Take as is; rename CarmaCars nouns. |
| 2 | SEO copy check | `scripts/check-seo-copy.mjs`, `web/tests/lint/seo-audit.mjs` | Take as is; rename CarmaCars nouns. |
| 2 | Audits as records | `docs/audit/`, mig `0034_audit_fixes`, `0035_launch_audit`, `0079_audit_fixes`, `0104_audit3_fixes` | Take as is; rename CarmaCars nouns. |
| 2 | Blueprint + traceability | `docs/blueprint/00..15, 99-traceability.md` | Take as is; rename CarmaCars nouns. |
| 2 | Release checks migrations | mig `0128_release_4_checks`, `2140_wave1_integration_fixes`, `2160_wave2_integration_fixes`, `2360_r38_release_fixes`, `2426_r40_policies_audit_grants` | Take as is; rename CarmaCars nouns. |
| 2 | Engineering prototypes | `prototype/`, `seo/` (DESIGN.md, PHOTOS.md, batches) | Take as is; rename CarmaCars nouns. |
| 3 | Encrypted nightly backup + restore test | `wf/backup.yml`, `scripts/backup/{backup,restore-test,prune-reports,keep}.sh`, `docs/backups.md` | Take as is; rename CarmaCars nouns. |
| 3 | WAL archiving + point-in-time restore test | `wf/vps-backup.yml`, `infra/vps/bin/{walg,walg-base,wal-push,wal-archive,walg-restore-test,backup-configure}`, `infra/vps/systemd/*`, `ch/10-30-backup-wal-size.md` | Take as is; rename CarmaCars nouns. |
| 3 | Storage (files) backup | `infra/vps/bin/storage-backup`, `systemd/carmacars-storage-backup.*`, `infra/vps/scripts/backup-retention.sh` | Take as is; rename CarmaCars nouns. |
| 3 | VPS health probe | `wf/vps-health.yml`, `infra/vps/health/`, `infra/vps/bin/health-local` | Take as is; rename CarmaCars nouns. |
| 3 | In-database site health + uptime | mig `0062_calendar_sync_recovery_uptime`, `0075_site_health_quiet`, `0104_audit3_fixes`; emails `staff_site_alert`, `staff_site_recovered`, `staff_job_failed` | Take as is; rename CarmaCars nouns. |
| 3 | Scheduled jobs framework | mig `0001_foundation`, `0015_scheduled_jobs`, `0024_gap_fixes` | Take as is; rename CarmaCars nouns. |
| 3 | Outbox stale guard | mig `0601_outbox_stale`, `scripts/deploy/outbox-stale.sh` | Take as is; rename CarmaCars nouns. |
| 3 | Client error capture | `l/client-error/`, `l/chunk-guard.ts`, `api/client-error`, mig `0433_client_errors` | Take as is; rename CarmaCars nouns. |
| 3 | Outage runbook | `docs/runbook-outage.md` | Take as is; rename CarmaCars nouns. |
| 3 | Phone line check | `wf/quo-check.yml` | Take as is; rename CarmaCars nouns. |
| 4 | Database holds the rules | `docs/architecture.md`, `docs/data-model.md` | Take as is; rename CarmaCars nouns. |
| 4 | Foundation schema | mig `0001_foundation` | Take as is; rename CarmaCars nouns. |
| 4 | Program settings (no constants) | mig `0001_foundation`, `0014_reference_data`, `/admin/settings/[section]` | Take as is; rename CarmaCars nouns. |
| 4 | Reference data seed | mig `0014_reference_data`, `supabase/seed/` | Adapt: same engine, CleanGuys nouns and rules. |
| 4 | Status flows table + history | mig `0011_status_flows` | Take as is (jobs); rename CarmaCars nouns. |
| 4 | Audit every change | mig `0013_audit`, `/admin/audit` | Take as is; rename CarmaCars nouns. |
| 4 | Events core (`emit_event`) | mig `0017_events_core` | Take as is; rename CarmaCars nouns. |
| 4 | The door (single DB access seam) | `l/db/repo.ts`, `s/door.ts`, mig `0825_r34p_door`, `1309_r35a_door` | Take as is; rename CarmaCars nouns. |
| 4 | Friendly refusals | `l/db/{friendly,refusal}.ts` | Take as is; rename CarmaCars nouns. |
| 4 | Safe updates | mig `0194_self_hosted_usage_safeupdate`, `2254_safeupdate_where` | Take as is; rename CarmaCars nouns. |
| 4 | FK indexes everywhere | mig `2252_r36b_fk_indexes`, `2160_wave2_integration_fixes`, `supabase/tests/99_r35sec_security.sql` | Take as is; rename CarmaCars nouns. |
| 4 | DB test suite | `scripts/test.sh`, `supabase/tests/`, `supabase/tests/shim` | Take as is; rename CarmaCars nouns. |
| 4 | Local stack | `web/scripts/local-db.sh`, `l/db/local.ts`, `l/auth/local.ts`, `api/rpc/[fn]`, `i/storage/local.ts` | Take as is; rename CarmaCars nouns. |
| 4 | Seed and fixtures | `web/scripts/seed.mjs`, `web/tests/fixtures/` | Take as is; rename CarmaCars nouns. |
| 4 | Test accounts fenced | mig `0343_test_accounts_never_credited`, `0440_test_accounts_fenced`, `1831_r35g_test_bookings` | Take as is; rename CarmaCars nouns. |
| 4 | Person roles | mig `0470_person_roles` | Adapt: crew, client. |
| 4 | Newest-first ordering | mig `2580_r41_newest_first`, `l/sort.ts`, `f/list-filters` | Take as is; rename CarmaCars nouns. |
| 4 | Live version number | mig `2522_r41_live_updates`, `f/live`, `l/poll/poll.ts` | Take as is; rename CarmaCars nouns. |
| 5 | RLS on every table | mig `0012_security`, `1600_r35sec_hardening`, `supabase/tests/04_rls.sql`, `99_r35sec_security.sql`, `docs/permissions.md` | Take as is; rename CarmaCars nouns. |
| 5 | Function grants fixed in a test | `99_r35sec_security.sql`, mig `2426_r40_policies_audit_grants` | Take as is; rename CarmaCars nouns. |
| 5 | Limited views | mig `0012_security`, `docs/permissions.md` | Take as is; rename CarmaCars nouns. |
| 5 | Approval and money-limit guards | mig `0012_security`, `0011_status_flows`, `0970_r35z_roles_alerts` | Take as is; rename CarmaCars nouns. |
| 5 | Suspension kills access at once | `docs/permissions.md` | Take as is; rename CarmaCars nouns. |
| 5 | Admin access by allow-listed address | mig `0054_admin_access_samples_applications`, `0882_r35t_admin_only` | Take as is; rename CarmaCars nouns. |
| 5 | Cross-site write guard | `l/security/request-guard.ts` | Take as is; rename CarmaCars nouns. |
| 5 | Nonce CSP + security headers | `l/security/csp.ts`, `web/custom-worker.ts` | Take as is; rename CarmaCars nouns. |
| 5 | Webhook signature checks | `s/stripe-events.ts`, `i/payments/signature.ts`, `l/ses-sns.ts`, `api/webhooks/*` | Take as is; rename CarmaCars nouns. |
| 5 | Upload hardening | `l/file-sniff.ts`, `f/uploads` | Take as is; rename CarmaCars nouns. |
| 5 | Signed file links | `i/storage/sign.ts`, `app/d/[token]`, `app/files/[kind]/[key]`, `api/storage/[...key]` | Take as is; rename CarmaCars nouns. |
| 5 | Rate limits | mig `0012_security`, `2670_r42_request_failures` | Take as is; rename CarmaCars nouns. |
| 5 | Bot shield + scraper guard + crawl scope | `l/edge/{bot-shield,scraper-guard,crawl-scope}.ts`, mig `0324_crawler_guard_greeting`, `ch/10-30-bot-traffic.md`, `ch/11-03-crawl-scope.md` | Take as is; rename CarmaCars nouns. |
| 5 | Turnstile on forms | `f/forms/Turnstile.tsx`, `i/turnstile` | Take as is; rename CarmaCars nouns. |
| 5 | Secrets server-side + vault | `l/env.ts`, `l/public-env.ts`, `s/crypto.ts` | Take as is; rename CarmaCars nouns. |
| 5 | No personal data in logs/URLs | `docs/engineering-rules.md` | Take as is; rename CarmaCars nouns. |
| 5 | Cookie notice and consent record | `web/src/components/CookieBanner.tsx`, test `52_cookie_notice_site_health.sql` | Take as is; rename CarmaCars nouns. |
| 5 | Consents ("saved as you type") | mig `0004_renters`, `0094_release_3` | Take as is; rename CarmaCars nouns. |
| 5 | Legal texts managed in DB | mig `0051_legal_texts_fixes`, `0053_legal_review`, `2560_r41_privacy_marketing`, `f/legal`, `docs/source/website_terms_policies.md`, `/terms`, `/privacy` | Adapt: same engine, CleanGuys nouns and rules. |
| 5 | CASL implied consent + one-click unsubscribe | mig `2520_r41_marketing_everyone`, `2560_r41_privacy_marketing`, `api/unsubscribe`, `/unsubscribe`, `sa/unsubscribe.ts` | Take as is; rename CarmaCars nouns. |
| 5 | Visit summaries retention | mig `0118_visitor_history`, `0121_retention_auto_services` | Take as is; rename CarmaCars nouns. |
| 6 | Email + password sign-in and sign-up | `/sign-in`, `/create-account`, `/choose-portal`, `l/auth/`, `sa/auth.ts`, mig `0036_sign_in` | Take as is; rename CarmaCars nouns. |
| 6 | Password links | `/reset-password`, `/update-password`, `/link-expired`, `s/auth-links.ts`, email `account_password_reset` | Take as is; rename CarmaCars nouns. |
| 6 | Magic links | email `account_sign_in_link`, `app/continue`, mig `0090_contact_capture` | Take as is; rename CarmaCars nouns. |
| 6 | One confirmation email per sign-up | mig `0045_one_confirmation_email`, `scripts/deploy/auth-templates.mjs`, `/verify` | Take as is; rename CarmaCars nouns. |
| 6 | Google OAuth sign-in | `s/oauth-sign-in.ts`, `l/auth/oauth.ts`, `app/auth/{oauth,callback}` | Take as is; rename CarmaCars nouns. |
| 6 | Phone sign-in by SMS code | mig `0091_phone_sign_in`, `s/auth-sms.ts`, `api/webhooks/auth-sms`, `sa/phone-auth.ts` | Take as is; rename CarmaCars nouns. |
| 6 | Two-step sign-in (TOTP) | `/two-step`, `/two-step/setup`, `l/auth/totp.ts`, `ch/10-21-passwords-cookies-health.md` | Take as is; rename CarmaCars nouns. |
| 6 | Sessions and edge refresh | `l/auth/{session-cookie,edge-refresh,jwt-verify}.ts` | Take as is; rename CarmaCars nouns. |
| 6 | Self profile everywhere | mig `0812_r34o_self_profile`, `s/self-profile.ts`, `/account/profile`, `/owner/profile`, `/staff/profile`, `/investor/profile`, `/admin/settings/profile` | Take as is; rename CarmaCars nouns. |
| 6 | After-sign-in routing | `s/after-sign-in.ts`, `s/portals.ts`, `app/app` | Take as is; rename CarmaCars nouns. |
| 6 | Sign-in settings | `s/sign-in-settings.ts` | Take as is; rename CarmaCars nouns. |
| 7 | Role matrix | `docs/permissions.md`, mig `0012_security`, `0197_staff_portal`, `0970_r35z_roles_alerts` | Adapt: Sales, Dispatch, Finance, Crew, Client. |
| 7 | Admin portal | `web/src/app/admin/*` (~140 pages), `f/admin`, mig `0030_admin_portal`, `0157_admin_portal_design`, `0500_consolidation`, `ch/11-05-fewer-pages.md` | Adapt: same engine, CleanGuys nouns and rules. |
| 7 | One staff portal, role-based pages | `web/src/app/staff/*` (~110 pages), `f/staff`, `f/shared-pages`, mig `0197_staff_portal`, `0500_consolidation`, `0620_staff_listing_link` | Take as is; rename CarmaCars nouns. |
| 7 | Portal switcher | `app/staff/switch`, `/choose-portal`, `f/access` | Take as is; rename CarmaCars nouns. |
| 7 | No-access and read-only pages | `/admin/no-access`, `/staff/no-access`, `/investor/no-access`, `/owner/not-an-owner`, `/read-only` | Take as is; rename CarmaCars nouns. |
| 7 | Portal design revamps | `ch/11-06-portals-revamp.md`, `ch/11-07-simple-portals.md`, mig `0600_r31_simple_guides` | Take as is; rename CarmaCars nouns. |
| 8 | Shared UI kit + tokens | `web/src/styles/{ui-kit,tokens}.css`, `web/src/components/ui/`, `docs/style-guide.md`, `/admin/style-guide` | Take as is; rename CarmaCars nouns. |
| 8 | Portal UI parts | `web/src/components/portal-ui/` | Take as is; rename CarmaCars nouns. |
| 8 | App shell and nav | `f/app-shell`, `f/portal-nav`, `s/app-shell.ts` | Take as is; rename CarmaCars nouns. |
| 8 | Form guard | `web/src/components/FormGuard.tsx`, `l/forms/`, `ch/11-12-r40-forms.md` | Take as is; rename CarmaCars nouns. |
| 8 | Address autofill | `f/addresses`, `api/address`, `api/address/place`, `wf/addresses.yml`, `web/scripts/addresses/load.mjs`, mig `2120_r36x_ca_addresses` | Take as is; rename CarmaCars nouns. |
| 8 | Date/range pickers, quick ranges, clock | `web/src/components/{DateInput,DateRangePicker,QuickRange}.tsx`, `l/{date-input,dates,clock}.ts`, mig `0189_interview_slots_dst`, `0282_text_quiet_end_clock` | Take as is; rename CarmaCars nouns. |
| 8 | Info tips | `web/src/components/InfoTip.tsx`, `f/info`, `ch/11-01-info-tips.md` | Take as is; rename CarmaCars nouns. |
| 8 | Motion and toasts | `l/motion.ts`, `f/motion`, `l/toast.ts`, `web/src/components/Skeleton.tsx`, `l/wait-words.ts`, mig `1055_r35s2_alert_pulse` | Take as is; rename CarmaCars nouns. |
| 8 | Accessibility | `docs/style-guide.md`, `web/tests/e2e` | Take as is; rename CarmaCars nouns. |
| 8 | Phone-first rule + overflow tool | `web/tests/tools/overflow.mjs` | Take as is; rename CarmaCars nouns. |
| 8 | Admin keeps scroll | `ch/10-31-admin-keeps-scroll.md`, `l/nav/same-page.ts` | Take as is; rename CarmaCars nouns. |
| 8 | Site search (header) | `f/search`, `api/search/{index,mine}`, mig `0561_site_search`, `/admin/search` | Take as is; rename CarmaCars nouns. |
| 8 | Brand kit | `f/brand`, `app/brand/email/[surface]`, `web/scripts/{gen-app-icons,og-image,og-pages}.mjs` | Take as is; rename CarmaCars nouns. |
| 9 | Outbox pattern | `supabase/functions/send-outbox`, mig `0018_notifications`, `0023_notification_wiring`, `0670_instant_notifications`, `0827_r34p_notify_speed`, `l/edge/notify-kick.ts` | Take as is; rename CarmaCars nouns. |
| 9 | Notification catalogue | `emails/catalogue.json`, mig `0018_notifications`, `0026_reply_to_alignment` | Adapt: same engine, CleanGuys nouns and rules. |
| 9 | Hand-built email templates | `emails/{build,check,shots}.mjs`, `emails/src/*`, `web/tests/lint/emails-db.mjs` | Adapt: same engine, CleanGuys nouns and rules. |
| 9 | Email providers + sender chain | `l/{email-ses,email-mail,email-combine}.ts`, `s/email-send.ts`, `i/email`, `docs/email-providers.md`, mig `0222_cloudflare_email`, `0531_email_provider_budgets`, `1750_r35_email_cloudflare_first`, `2570_r41_ses`, `2600_r41_email_route` | Take as is; rename CarmaCars nouns. |
| 9 | Daily email cap + capacity | mig `0043_email_cap`, `0530_hotfix_load_email_alerts`, `0900_r35v_fewer_repeats`, `1501_r35c_email_capacity` | Take as is; rename CarmaCars nouns. |
| 9 | Bounces and complaints | `api/ses/events`, `l/ses-sns.ts`, mig `2630_r42_ses_events` | Take as is; rename CarmaCars nouns. |
| 9 | Email status tracking | `api/email-status`, `api/email/send` | Take as is; rename CarmaCars nouns. |
| 9 | Dedupe: one message per moment | mig `0270_no_double_texts`, `0535_r27b_texts_emails`, `0900_r35v_fewer_repeats` | Take as is; rename CarmaCars nouns. |
| 9 | Quiet hours (customer texts) | mig `0282_text_quiet_end_clock`, `1871_r35gaps4_renter_text_quiet` | Take as is; rename CarmaCars nouns. |
| 9 | Plain staff emails | `ch/11-06-plain-staff-emails.md`, mig `0584_owner_debit_amounts` | Take as is; rename CarmaCars nouns. |
| 9 | In-app alerts bell | `f/alerts`, `s/alerts.ts`, `api/alerts/{latest,snooze}`, mig `0460_lead_alerts`, `0462_staff_alert_rules`, `0464_r27_alert_wiring`, `0465_staff_alerts_wired`, `docs/alerts/matrix.md`, `/admin/alerts`, `/staff/alerts` | Take as is; rename CarmaCars nouns. |
| 10 | Quo webhook intake | `api/webhooks/quo`, `f/phone/webhook.ts`, mig `0085_quo_phone`, `0270`, `0535` | Adapt: same engine, CleanGuys nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Caller matching | mig `0085_quo_phone` (`app.phone_match`), `0190_quo_contacts_visitor_names` | Adapt: same engine, CleanGuys nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Caller pop-up (incoming call) | `f/caller/{CallerPopup.tsx,model.ts,caller.css}`, `api/staff/phone`, mig `0800_r34n_caller_popup`, `0970_r35z_roles_alerts`, `ch/11-08-r34-caller-popup.md`, e2e `caller-popup.spec.ts` | Adapt: same engine, CleanGuys nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Pop-up behaviour | `f/caller/CallerPopup.tsx`, `ch/11-12-r43-call-helper.md` | Take as is; rename CarmaCars nouns. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Notes box (renter notes) | `f/caller/RenterNotes.tsx`, mig `0800_r34n_caller_popup`, `2320_r37_cs_lead_hold`, `0850_r35r_activity_log` | Adapt: same engine, CleanGuys nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Call helper (scripts) | `f/caller/CallHelper.tsx`, `/admin/settings/call-helper`, mig `2720_r43_call_helper`, `2721_r43_call_helper_guides` | Adapt: same engine, CleanGuys nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | After-call summary | mig `0085_quo_phone`, `1880_r35_call_recordings`, `s/twilio-call.ts`, `i/transcribe`, `api/staff/phone/recording` | Adapt: same engine, CleanGuys nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Missed-call handling | mig `0085_quo_phone`, `0950_r35y_sales_leads`, `2321_r37_calls_first`, `1061_r35k_clock_partners_unanswered`, `f/unanswered` | Adapt: same engine, CleanGuys nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Texts inbox (Texts and calls) | `f/phone/{PhoneInbox,InboxTabs,PhoneTimeline}.tsx`, `/admin/messages`, `/staff/messages`, mig `0085`, `0500_consolidation` | Adapt: same engine, CleanGuys nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Transactional texts | mig `0085_quo_phone`, `0213_deposit_link_text`, `f/phone/templates.ts`, `scripts/deploy/quo.mjs` | Adapt: same engine, CleanGuys nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Quo contacts sync | `f/phone/quo-contacts.ts`, `api/jobs/phone`, mig `0190_quo_contacts_visitor_names` | Adapt: same engine, CleanGuys nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Call and Text buttons via Quo | `f/phone/{QuoButtons.tsx,quo-links.ts}`, mig `0500_consolidation` | Adapt: same engine, CleanGuys nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Site Call button (Twilio bridge) | `s/twilio-call.ts`, `f/phone/twilio.ts`, `api/webhooks/twilio/[leg]`, mig `0970_r35z_roles_alerts`, `1880_r35_call_recordings` | Adapt: same engine, CleanGuys nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Number masking for Sales | mig `0970_r35z_roles_alerts` | Take as is; rename CarmaCars nouns. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Quiet hours on phone | mig `1871`, `1872`, `0466`, `0282` | Take as is; rename CarmaCars nouns. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Email the customer from the portal | `f/messages`, mig `0187_portal_emails_deposits`, emails `renter_staff_message`, `insurance_staff_message` | Adapt: same engine, CleanGuys nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 12 | First-party beacon | `l/track/{emit,shared}.ts`, `api/t`, mig `0060`, `0086`, `0103_live_visitors_heartbeat` | Take as is; rename CarmaCars nouns. |
| 12 | Live visitors | `f/visitors`, `/admin/visitors`, `/staff/visitors`, `/admin/live`, mig `0060`, `0103`, `0190` | Take as is; rename CarmaCars nouns. |
| 12 | Visitor signals (29 rules) | mig `0086_live_visitor_signals`, `/admin/live/signals` | Adapt: service rules. |
| 12 | Booking likelihood score | mig `0086`, `0460` | Adapt: same engine, CleanGuys nouns and rules. |
| 12 | Signal alerts on their own | mig `0814_r34o_signal_alerts` | Take as is; rename CarmaCars nouns. |
| 12 | Visitor history | `/admin/live/history`, mig `0118`, `0121` | Take as is; rename CarmaCars nouns. |
| 12 | Live map | `f/live-map`, `/admin/live-map`, `api/staff/live-map`, `web/scripts/live-map/`, mig `0242`, `0311`, `1064`, `1080` | Adapt: crews on map. |
| 12 | Lead capture from every form | `f/capture`, `s/capture.ts`, `api/capture`, mig `0090`, `0344` | Take as is; rename CarmaCars nouns. |
| 12 | Auto leads | mig `0741`, `0950`, `2670` | Adapt: same engine, CleanGuys nouns and rules. |
| 12 | One Sales lead list | `f/sales-leads`, `/admin/sales-leads`, `/staff/sales-leads`, mig `0950` | Take as is; rename CarmaCars nouns. |
| 12 | Open pool (no auto-assign) | mig `1152`, `2428` | Take as is; rename CarmaCars nouns. |
| 12 | Unassigned lead alerts | mig `1153` | Take as is; rename CarmaCars nouns. |
| 12 | Whole person on the lead | mig `2411_r40_leads`, `0850_r35r_activity_log`, `f/activity` | Take as is; rename CarmaCars nouns. |
| 12 | Person signals timeline | mig `2411_r40_leads` | Take as is; rename CarmaCars nouns. |
| 12 | Lead intent score | mig `1506`, `1703`, `f/intent` | Adapt: same engine, CleanGuys nouns and rules. |
| 12 | Lead alerts | mig `0460`, `0461` | Take as is; rename CarmaCars nouns. |
| 13 | SEO foundation | `f/seo`, `web/src/components/{JsonLd,Faq,AnswerBlock,Crumbs}.tsx`, mig `0061_seo`, `docs/blueprint/14-seo.md` | Take as is; rename CarmaCars nouns. |
| 13 | Per-item search copy | mig `0061`, `0073`, `0074`, `0082` | Adapt: services. |
| 13 | Search terms x places (programmatic) | `f/places`, `/car-rental/[slug]/[place]`, mig `0095`, `0098`, `0115`, `0522`, `1102`, `2402` | Adapt: <service> <city>. |
| 13 | Places gazetteer pipeline | `web/scripts/places/{build,load}.mjs`, `wf/places.yml`, `/place-data`, mig `0095`, `0108` | Take as is; rename CarmaCars nouns. |
| 13 | Region and scope switches | mig `2350_r37_seo_market`, `2402_r40_seo_scope`, `2403` | Take as is; rename CarmaCars nouns. |
| 13 | Sitemaps at scale | `app/sitemap*.xml`, `app/sitemap-*/*`, `app/sitemap-files/*`, mig `0107`, `0109`, `0110`, `0119`, `0124` | Take as is; rename CarmaCars nouns. |
| 13 | IndexNow + crawl speed | mig `0124`, `0220`, `1101` | Take as is; rename CarmaCars nouns. |
| 13 | Search Console API | `s/gsc/google.ts`, `api/google/search-console/*`, `api/jobs/gsc`, `web/scripts/gsc*.mjs`, `wf/gsc.yml`, `f/seo/{gsc-sync,actions-model,ActionsView}.ts*`, mig `1860`, `1103`, `2640`, email `staff_seo_digest` | Take as is; rename CarmaCars nouns. |
| 13 | Index coverage tracking | mig `0564`, `1103` | Take as is; rename CarmaCars nouns. |
| 13 | SEO admin page | `/admin/marketing/seo`, `/staff/marketing/seo`, `sa/seo.ts` | Take as is; rename CarmaCars nouns. |
| 13 | OG images | `web/scripts/{og-image,og-pages}.mjs` | Take as is; rename CarmaCars nouns. |
| 13 | llms.txt for AI search | `app/llms.txt`, `app/llms-full.txt`, `ch/10-23-ai-search.md` | Take as is; rename CarmaCars nouns. |
| 13 | Redirects | `/rent/[hub]`, `l/redirects.test.ts` | Take as is; rename CarmaCars nouns. |
| 13 | SEO audits | `web/tests/lint/{seo-audit,linkcheck}.mjs`, `scripts/check-seo-copy.mjs` | Take as is; rename CarmaCars nouns. |
| 13 | Writing kit | `f/kit`, `ch/10-24-writing-kit.md` | Take as is; rename CarmaCars nouns. |
| 13 | SEO batches doc | `docs/seo-batches.md`, `seo/batches` | Take as is; rename CarmaCars nouns. |
| 14 | Public pages set | `web/src/app/{about,how-it-works,faq,contact,requirements,cancellation-policy,...}`, `f/home`, mig `0027_web_app`, `0563_hero_fleet` | Adapt: same engine, CleanGuys nouns and rules. |
| 14 | Site facts | mig `0027` (`public.site_facts`) | Take as is; rename CarmaCars nouns. |
| 14 | Catalogue listing + filters | `/cars`, `f/fleet`, mig `0102`, `0126`, `0352`, `0520`, `0035`, `0065` | Adapt: services. |
| 14 | Item page | `/cars/[slug]`, `f/car`, `f/vehicle-page`, `f/listing-page` | Adapt: same engine, CleanGuys nouns and rules. |
| 14 | My request page | `/my-request`, `/book/sent/[number]` | Adapt: same engine, CleanGuys nouns and rules. |
| 14 | PWA manifest + install | `app/manifest.webmanifest`, `app/app` | Take as is; rename CarmaCars nouns. |
| 14 | Guides on the public site | `/guides`, `/guides/[slug]` | Take as is; rename CarmaCars nouns. |
| 16 | Request to book | `/book`, `/book/[slug]`, `f/booking`, `s/request.ts`, mig `0016`, `0019`, `0130` | Adapt: quote request. |
| 26 | To do (tasks) | `/admin/tasks`, `/staff/tasks/[id]`, mig `0020`, `0235`, `0320`, `0325` | Take as is; rename CarmaCars nouns. |
| 26 | Unanswered | `f/unanswered`, `/admin/unanswered`, mig `1061`, `2321` | Take as is; rename CarmaCars nouns. |
| 26 | Activity log | `f/activity`, `api/staff/activity`, mig `0850` | Take as is; rename CarmaCars nouns. |
| 26 | Admin logs | `/admin/logs` | Take as is; rename CarmaCars nouns. |
| 26 | Bug reports | `f/bug-report`, `api/bug-report`, `/admin/bug-reports`, `/staff/bug-reports`, mig `2340` | Take as is; rename CarmaCars nouns. |
| 26 | Admin overview | `/admin/overview` | Adapt: same engine, CleanGuys nouns and rules. |
| 28 | E2E (Playwright) | `web/tests/e2e/`, `web/playwright.config.ts` | Take as is; rename CarmaCars nouns. |
| 28 | Crawl as every role | `web/tests/lint/{crawl,crawl-roles}.mjs` | Take as is; rename CarmaCars nouns. |
| 28 | Unit tests (Vitest) | `**/*.test.ts` | Take as is; rename CarmaCars nouns. |
| 28 | Lighthouse | `web/tests/lint/lighthouse.mjs` | Take as is; rename CarmaCars nouns. |
| 28 | Link check, SEO audit, copy lint, email DB check | `web/tests/lint/*` | Take as is; rename CarmaCars nouns. |
| 28 | Screenshot + overflow tools | `web/tests/tools/{shots,overflow}.mjs` | Take as is; rename CarmaCars nouns. |
| 28 | Flaky = failure, no focused tests | `docs/engineering-rules.md` | Take as is; rename CarmaCars nouns. |
| 28 | Test data rules | `web/tests/fixtures/` | Take as is; rename CarmaCars nouns. |
| 29 | Tasks close themselves | mig `0235` | Take as is; rename CarmaCars nouns. |
| 29 | Email provider fallback | mig `2570`, `2600` | Take as is; rename CarmaCars nouns. |
| 29 | SES suppression | mig `2630` | Take as is; rename CarmaCars nouns. |

## R2. Quotes to booked jobs, payments and client portal

**Goal.** A quote becomes a booked, paid job without a phone call if the client wants it that way.

**Size.** L: about 20 migrations, 3 sessions.

**Build.**

- One quote per request with lines, add-ons, tax (HST), rush pricing; expiry, reminders, reopen; accept and schedule; staff "book it now" override.
- Stripe payments, pay links, one card charge, deposits on large jobs, saved card for recurring clients, refunds with limits, manual payments, extra charges after the job, balance chase.
- Service agreement e-sign on accept; document store; signed links.
- Client portal: jobs, quotes, invoices, photos, documents, profile, delete my account; change requests and cancellations with tiers; add hours (extensions).
- Discount games and promo codes (seasonal), exit intent, phone box; staff digests, reminders, booking-moment texts (crew on the way, job done).

**What changes for CleanGuys.**

- "Offer" is a quote; "Edit dates, same rate" is rescheduling at the quoted price; extensions are added hours.

**Acceptance (each is a test or a command).**

- [ ] E2E: client accepts a quote, signs, pays the deposit, the job appears on the Dispatch list unscheduled with an auto To-do.
- [ ] A refund above the Finance limit needs Admin; nobody approves their own.
- [ ] A quote left unanswered past its expiry returns to Sales as a lead and the client gets one reminder before that.
- [ ] One combined CI run is green (text, lint, types, migrations, schema marker, unit, DB, build, smoke, contract test, e2e 375/1440 with axe, audit); post-deploy live check green; release notes and change records written; knowledge base updated.

**Emails to copy.** `renter_payment_receipt`, `renter_payment_failed`, `renter_booking_confirmed`, `staff_offer_approved_paid`, `staff_payment_failed`, `renter_offer_ready`, `renter_offer_reminder`, `renter_offer_expired`, `renter_offer_withdrawn`, `renter_request_declined`, `renter_request_needs_info`, `renter_booking_cancelled`, `renter_booking_cancelled_by_us`, `renter_booking_reminder`, `renter_change_request_received`, `renter_change_request_approved`, `renter_change_request_declined`, `renter_change_proposed`, `renter_change_proposal_reminder`, `renter_change_proposal_expired`, `renter_change_applied`, `renter_agreement_ready`, `renter_agreement_signed`, `renter_agreement_version`, `renter_signing_code`, `document_signing_code`, `renter_refund_issued`, `renter_balance_overdue`, `renter_game_code`, `renter_game_code_reminder`, `renter_game_code_reminder_3d`, `renter_promo_expiry_1d`, `renter_promo_expiry_3d`, `renter_accounts_merged`, `renter_staff_message`, `staff_change_request_received`, `staff_change_proposal_answered`, `staff_renter_replied`, `staff_cancellation_received`, `staff_dispute_opened`, `staff_approval_needed`, `staff_digest_hourly`, `staff_digest_morning_admin`, `staff_digest_eod_admin`, `staff_digest_morning_va_cs`, `staff_digest_eod_va_cs`, `staff_digest_morning_va_sales`, `staff_digest_eod_va_sales`, `staff_digest_morning_va_finance`, `staff_digest_eod_va_finance`, `renter_extension_requested`, `renter_extension_approved`, `renter_extension_declined`, `renter_extension_confirmed`, `staff_extension_requested`, `renter_extra_charge`, `renter_final_statement`.

**Inventory rows.**

| § | Inventory row | Copy from CarmaCars | Change for CleanGuys |
|---|---|---|---|
| 2 | Self-QA checks | `web/scripts/selfqa-checks.mjs`, `l/selfqa-checks.test.ts` | Adapt: same engine, CleanGuys nouns and rules. |
| 3 | Google Maps daily caps | mig `0113_maps_daily_cap`, `i/maps/{budget,address-book}.ts` | Take as is; rename CarmaCars nouns. |
| 4 | Account merge | mig `0955_r35y_account_merge`, email `renter_accounts_merged` | Take as is; rename CarmaCars nouns. |
| 5 | In-window access | `docs/permissions.md` s2 | Adapt: open job. |
| 5 | View-as (read-only) | `l/security/view-as-guard.ts`, `s/view-as.ts`, `api/view-as/{start,exit}`, mig `0036_sign_in`, `2425_r40_view_as_unonboarded_field`, `/read-only` | Take as is; rename CarmaCars nouns. |
| 5 | Forced acceptance of updated terms | mig `0721_updated_terms_acceptance`, `f/terms`, `s/terms.ts`, `/admin/settings/terms` | Take as is; rename CarmaCars nouns. |
| 5 | Account deletion | `sa/account-deletion.ts`, mig `0390_native_apps`, `0391_native_apps_guides` | Take as is; rename CarmaCars nouns. |
| 6 | Security notice emails | emails `account_security_notice`, `owner_bank_details_changed` | Take as is; rename CarmaCars nouns. |
| 6 | Change own sign-in email | mig `0742_r33h_change_own_email` | Take as is; rename CarmaCars nouns. |
| 6 | Phone without SMS (abroad) | mig `0843_hotfix_contact_phone` | Take as is; rename CarmaCars nouns. |
| 7 | Customer (renter) portal | `web/src/app/account/*`, `f/portal`, mig `0028_renter_portal`, `0152_renter_portal_design`, `0452_portals_guides`, `1203_r35h_still_needed`, `2422_r40_guides` | Adapt: jobs, quotes, invoices. |
| 8 | Bookings search | mig `0200_bookings_search` | Adapt: job no.. |
| 8 | XLSX/CSV/ZIP export | `l/xlsx.ts`, `l/zip.ts`, `app/admin/reports/export`, `api/payments/export` | Take as is; rename CarmaCars nouns. |
| 8 | PDF generation | `s/pdf-jobs.ts`, `api/jobs/pdf`, mig `0032_pipeline_documents` | Take as is; rename CarmaCars nouns. |
| 9 | Email volume pacing | mig `0583_email_volume`, `ch/11-06-email-volume.md` | Take as is; rename CarmaCars nouns. |
| 9 | Limit-reached falls back to text | mig `0212_email_limit_texts` | Take as is; rename CarmaCars nouns. |
| 9 | Inbound email | `infra/cloudflare/email-forwarder/worker.js`, `l/platform/inbound-email.ts`, `api/inbound/{ask,turo}` | Take as is; rename CarmaCars nouns. |
| 9 | Email aliases and reply-to desks | `docs/email-aliases.md`, mig `0026_reply_to_alignment` | Adapt: same engine, CleanGuys nouns and rules. |
| 9 | Text alerts (customer choice) | mig `0096_text_alerts`, `sa/notify-channel.ts`, `/account/notifications`, `/owner/notifications` | Take as is; rename CarmaCars nouns. |
| 9 | Staff quiet hours + focus mode | mig `0466_staff_alerts_features`, `1872_r35gaps4_staff_quiet_texts_emails` | Take as is; rename CarmaCars nouns. |
| 9 | Staff digests | emails `staff_digest_*`, `staff_weekly_summary`, `emails/src/emails/_digest.mjs`, `f/notifications`, mig `0583_email_volume` | Adapt: same engine, CleanGuys nouns and rules. |
| 9 | Web push + native push | `f/push`, `l/push/{webpush,fcm}.ts`, `s/push.ts`, `api/jobs/push`, mig `0300_push_notifications`, `0463_customer_push_topics`, `0523_alert_prompts_app_links`, `scripts/deploy/vapid.sh` | Take as is; rename CarmaCars nouns. |
| 9 | One alert per booking moment | mig `0970_r35z_roles_alerts` | Adapt: crew late. |
| 9 | Customer push topics | mig `0463_customer_push_topics` | Take as is; rename CarmaCars nouns. |
| 9 | Reminders engine | mig `0181_no_evening_reminder`, `0199_interview_reminder_text_only`, `2590_r41_reminders` | Take as is; rename CarmaCars nouns. |
| 9 | Calendar invites (ICS) | `api/booking-ics/[token]`, `api/townhall-ics`, `api/ical/[token]` | Take as is; rename CarmaCars nouns. |
| 9 | Booking moments messages | mig `0430_booking_moments`, emails `renter_trip_started`, `renter_trip_checkin` | Adapt: crew on way/done. |
| 9 | Guide/guides links in emails | mig `0681_licence_link_emails` | Adapt: same engine, CleanGuys nouns and rules. |
| 10 | Caller's own mobile | `f/phone/my-number.ts`, mig `2460_r40_caller_mobile`, `2461_r40_calls_guides` | Take as is; rename CarmaCars nouns. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Call lanes (Fleet vs CS) | mig `0970_r35z_roles_alerts`, `/staff/fleet/calls` | Adapt: dispatch vs sales. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Calls first rule | mig `2321_r37_calls_first` | Take as is; rename CarmaCars nouns. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 12 | Request-failure follow-up | mig `2670`, `2671` | Take as is; rename CarmaCars nouns. |
| 14 | Discount games (customer) | `f/games`, `api/games`, mig `0069`, `0081`, `0100`, `0101`, `0170`, `0171`, `0172`, `0176`, `0353`, emails `renter_game_code*`, `/staff/game-leads` | Adapt: same engine, CleanGuys nouns and rules. |
| 14 | Phone number box (gate) | `f/phone-gate`, `api/phone-gate`, mig `0280`, `0490` | Adapt: same engine, CleanGuys nouns and rules. |
| 14 | Exit intent | mig `0101` | Take as is; rename CarmaCars nouns. |
| 14 | Greeting by name | mig `0324`, `ch/11-06-greeting-name.md` | Take as is; rename CarmaCars nouns. |
| 15 | Promo codes + expiry | mig `0161`, emails `renter_promo_expiry_*` | Take as is; rename CarmaCars nouns. |
| 15 | My discounts | mig `2423`, `/account/rewards` | Take as is; rename CarmaCars nouns. |
| 16 | One offer per request | `f/offers`, `/admin/offers/new`, `/staff/offers/new`, `/staff/quotes/new`, mig `0129`, `0177`, `1300` | Adapt: same engine, CleanGuys nouns and rules. |
| 16 | Choices drive charges | mig `0250`, `ch/11-04-send-an-offer-one-flow.md` | Adapt: same engine, CleanGuys nouns and rules. |
| 16 | Offer expiry, reminders, reopen | mig `0502`, `0569`, `0741`, emails `renter_offer_*` | Adapt: same engine, CleanGuys nouns and rules. |
| 16 | Instant book / Book now choice | mig `1304`, `2430`, `s/book-now.ts` | Adapt: same engine, CleanGuys nouns and rules. |
| 16 | Book it now (staff override) | mig `0770`, `0810`, `/admin/bookings/new` | Adapt: same engine, CleanGuys nouns and rules. |
| 16 | Booked when accepted | mig `0540`, `0184` | Adapt: same engine, CleanGuys nouns and rules. |
| 16 | Drafts (finish later) | mig `0148` | Take as is; rename CarmaCars nouns. |
| 16 | Manual rentals + rentals in progress | mig `0046`, `0072`, `0195`, `/staff/field/rentals/new` | Adapt: walk-in jobs. |
| 16 | Booking page (six sections) | `/admin/bookings/[number]`, `f/booking-page`, `f/booking-sections` | Adapt: same engine, CleanGuys nouns and rules. |
| 16 | Renter walkthrough + Do this next | `/account/bookings/[number]/walkthrough`, `f/walkthrough`, mig `0291`, `1203`, `2422` | Adapt: job prep. |
| 16 | Change requests and proposals | `/account/bookings/[number]/change`, `s/portal/change.ts`, mig `0040`, `0502`, emails `renter_change_*` | Adapt: same engine, CleanGuys nouns and rules. |
| 16 | Edit dates, same rate | mig `1066`, `1200`, `2370` | Adapt: same engine, CleanGuys nouns and rules. |
| 16 | Extensions | `/account/bookings/[number]/extend`, mig `0480`, `0482`, `1201`, emails `renter_extension_*` | Adapt: add hours. |
| 16 | Cancellation tiers + non-refundable | `/account/bookings/[number]/cancel`, mig `0003`, `0241` | Adapt: same engine, CleanGuys nouns and rules. |
| 16 | Change the item | mig `0910`, `1500` | Adapt: reassign crew. |
| 16 | Pricing: rate cards + overrides | mig `0003`, `0271`, `/admin/vehicles/bulk-rates`, `f/rates` | Adapt: service price list. |
| 16 | Lead-time pricing | mig `0360` | Adapt: rush. |
| 16 | Add-ons | `f/addons`, `/staff/addons`, `/account/bookings/[number]/addons/pay`, mig `0066`, `1109` | Take as is; rename CarmaCars nouns. |
| 16 | Tax rules | mig `0112`, `0175`, `0873`, `1105` | Adapt: same engine, CleanGuys nouns and rules. |
| 16 | Delivery priced by distance | `f/delivery`, `l/delivery.ts`, mig `1403`, `1701` | Adapt: travel fee. |
| 16 | Secondary contact | mig `1302` | Take as is; rename CarmaCars nouns. |
| 16 | Insurer-billed rentals | mig `0163`, `0183`, `0191`, `0234`, `2310`, `2510`, `/admin/insurers` | Adapt: insurance claim work. Car-only row: reuse the pattern only. |
| 16 | Wallet + calendar link | `f/wallet`, `s/wallet.ts`, `app/account/bookings/[number]/wallet`, mig `0215` | Take as is; rename CarmaCars nouns. |
| 17 | Stripe payments | `i/payments/stripe.ts`, `s/pay-card.ts`, `/account/bookings/[number]/pay`, `s/stripe-events.ts`, `api/webhooks/stripe` | Take as is; rename CarmaCars nouns. |
| 17 | Pay links | `/pay/[token]`, `s/{paylink,pay-token}.ts`, mig `0260` | Take as is; rename CarmaCars nouns. |
| 17 | One card charge | mig `0680` | Take as is; rename CarmaCars nouns. |
| 17 | Sign and pay on one page | mig `0185`, `0750` | Take as is; rename CarmaCars nouns. |
| 17 | Card payments outside + Stripe link | mig `0201`, `1081` | Take as is; rename CarmaCars nouns. |
| 17 | Manual payments (cash, e-Transfer) | mig `0044`, `0970`, `sa/manual-records.ts` | Take as is; rename CarmaCars nouns. |
| 17 | Payments view (Finance) | `/admin/payments`, `/staff/payments`, `f/money`, `api/payments/export`, mig `0151` | Take as is; rename CarmaCars nouns. |
| 17 | Deposit holds | `s/deposit-auto.ts`, `api/jobs/deposits`, mig `0261`, `0262`, `0541`, `0582`, `2650`, `0213` | Adapt: large job deposit. |
| 17 | Refunds and disputes | mig `0005`, `0032`, `s/agreements/dispute-pack.ts`, email `renter_refund_issued`, `staff_dispute_opened` | Take as is; rename CarmaCars nouns. |
| 17 | Extra charges after the rental | mig `0542`, `0750`, `1402`, emails `renter_extra_charge`, `renter_final_statement` | Adapt: same engine, CleanGuys nouns and rules. |
| 17 | Balance overdue chase | email `renter_balance_overdue` | Take as is; rename CarmaCars nouns. |
| 17 | Dev fake payments | `api/dev/fake-payments`, `i/payments/fake.ts` | Take as is; rename CarmaCars nouns. |
| 18 | In-house e-signature everywhere | `f/signing`, `s/signing/{certified,content,prepare}.ts`, `api/sign/prepare`, mig `0154`, `0186`, `0193`, `0720`, `0790` | Take as is; rename CarmaCars nouns. |
| 18 | Sign links and sign-now | `/sign/agreement/[token]`, `/sign/driver/[token]`, `/sign/owner/[token]`, `/admin/bookings/[number]/sign-now`, `s/sign-requests.ts` | Take as is; rename CarmaCars nouns. |
| 18 | Agreement generation, versions, wording per booking | `s/agreements/{bundle,versions}.ts`, `s/agreement-auto.ts`, `api/jobs/agreements`, `api/agreement-version/[token]/[which]`, mig `0154`, `0178`, `0198`, `0542` | Adapt: service terms. |
| 18 | Paper signature fallback (refused) | mig `0044`, `0790` | Take as is; rename CarmaCars nouns. |
| 18 | Document store | `f/documents`, `s/files.ts`, `app/*/documents/[id]`, mig `0001`, `0032`, emails `owner_document_due`, `staff_expiry_watch` | Take as is; rename CarmaCars nouns. |
| 18 | Forms drafts | mig `0022`, `0094` | Take as is; rename CarmaCars nouns. |
| 18 | Legal texts for lawyer | mig `0051`, `0053` | Take as is; rename CarmaCars nouns. |
| 26 | Approvals | email `staff_approval_needed`, mig `0012` | Take as is; rename CarmaCars nouns. |
| 26 | View-as and portals list | `/admin/portals` | Take as is; rename CarmaCars nouns. |
| 26 | New-request pulse | mig `1055` | Take as is; rename CarmaCars nouns. |
| 29 | Account merge | mig `0955` | Take as is; rename CarmaCars nouns. |

## R3. Crews, scheduling and field work

**Goal.** Dispatch schedules crews, crews run the day from their phones, every job has proof.

**Size.** L: about 18 migrations, 3 sessions.

**Build.**

- Crew portal (large-tap job app): today's jobs, map, checklists per service type, before and after photos, notes, hours, pay.
- Calendar for Dispatch with conflicts, Google Calendar sync, "Now" board (jobs today); shifts, clock in/out with location, daily checks.
- Recurring work (maintenance contracts, seasonal visits) built on the reminders and scheduled jobs engine.
- Subcontractor crews: application, onboarding, agreements, supplier portal for crew companies; card reader on site; field cash.
- Incidents and damage claims; equipment maintenance tracker.

**What changes for CleanGuys.**

- Field portal is taken as is (crews); handover becomes before and after photos; condition reports stay.
- Recurring jobs are new: modelled on CarmaCars reminders (`f/notifications`) and scheduled jobs (mig `0015`).

**Acceptance (each is a test or a command).**

- [ ] A crew member on a 375-wide phone opens today, starts a job, cannot finish it without the required photos, and the client gets the "job done" message.
- [ ] A double-booked crew raises a calendar conflict alert at once.
- [ ] A recurring contract creates the next job on schedule and never twice (DB test).
- [ ] One combined CI run is green (text, lint, types, migrations, schema marker, unit, DB, build, smoke, contract test, e2e 375/1440 with axe, audit); post-deploy live check green; release notes and change records written; knowledge base updated.

**Emails to copy.** `owner_application_received`, `owner_application_approved`, `owner_application_declined`, `owner_application_info_requested`, `owner_account_created`, `owner_onboarding_steps`, `owner_agreement_ready`, `owner_agreement_to_sign`, `owner_agreement_signed`, `owner_new_booking`, `owner_booking_changed`, `owner_booking_confirmed`, `owner_document_due`, `owner_form_approved`, `owner_form_rejected`, `staff_owner_application_received`, `staff_owner_form_uploaded`, `staff_expiry_watch`, `staff_field_job_assigned`, `staff_field_job_changed`, `staff_field_jobs_today`, `staff_field_jobs_tomorrow`, `staff_agreement_reminder`, `staff_incident_reported`, `staff_calendar_conflict`, `staff_digest_morning_va_fleet`, `staff_digest_eod_va_fleet`, `renter_rental_started`, `renter_return_complete`, `renter_damage_found`.

**Inventory rows.**

| § | Inventory row | Copy from CarmaCars | Change for CleanGuys |
|---|---|---|---|
| 5 | SSRF guard on partner feeds/photos | `ch/11-11-r35-security-audit.md`, `s/drive-import.ts` | Take as is; rename CarmaCars nouns. |
| 7 | Supplier (owner) portal | `web/src/app/owner/*`, `f/owner`, mig `0029_owner_portal`, `0150_owner_investor_portal_design` | Adapt: subcontractor crews. |
| 7 | Field (crew) portal | `web/src/app/staff/field/*`, `f/field`, `f/field-portal`, mig `0159_field_portal_design`, `0930_r35x_field_work` | Take as is (crews); rename CarmaCars nouns. |
| 12 | Sales brings in suppliers | mig `0340`, `0342`, `/staff/owner-leads` | Adapt: subcontractors. |
| 15 | Supplier pipeline (recruitment) | `f/owner-pipeline`, `/admin/marketing/owner-pipeline`, mig `0217`, `0344` | Adapt: subcontractors. |
| 16 | Placeholders and conflicting dates | mig `0283`, `0284` | Adapt: crew calendar. |
| 16 | Calendar (Admin/staff) | `/admin/calendar`, `/staff/calendar`, `f/calendar` | Take as is; rename CarmaCars nouns. |
| 16 | Calendar sync (iCal) | `supabase/functions/calendar-sync`, `/admin/calendar-sync`, `api/ical/[token]`, mig `0062`, email `staff_calendar_feed_failing`, `staff_calendar_conflict` | Adapt: Google Calendar. |
| 16 | Bookings > Now | `f/bookings-now`, `s/bookings-now.ts`, `api/staff/bookings-now`, mig `0330`, `0332` | Adapt: jobs today. |
| 16 | Long rentals + monthly | mig `0139`, `0148`, `0331` | Adapt: maintenance contracts. |
| 17 | Card reader (Stripe Terminal) | `f/terminal`, `i/payments/terminal.ts`, mig `0202` | Take as is (on site); rename CarmaCars nouns. |
| 17 | Field cash deposit | mig `0153` | Adapt: same engine, CleanGuys nouns and rules. Car-only row: reuse the pattern only. |
| 18 | Supplier agreement set | `f/owner-agreement(s)`, `docs/source/v2_*.md`, `web/scripts/gen-owner-agreements.mjs`, mig `0205`, `0640`, emails `owner_agreement_*`, `owner_cosigner_sign` | Adapt: subcontractor. |
| 20 | Field jobs | `f/field`, `/admin/field-jobs`, `/staff/field/jobs/[id]`, mig `0006`, `0020`, `0880`, `1051`, emails `staff_field_job_*` | Take as is (crew jobs); rename CarmaCars nouns. |
| 20 | Handover (check-out/check-in) | `f/handover`, `/admin/bookings/[number]/handover/[job]`, `api/handover-photo`, `api/handover/dash-read`, mig `0130`, `0263`, `0545`, `0549`, `0740`, `0770`, `0910` | Adapt: before/after job photos. |
| 20 | Condition reports | `/admin/bookings/[number]/report`, emails `staff_return_findings`, `renter_damage_found` | Take as is; rename CarmaCars nouns. |
| 20 | Daily checks | `/staff/checks`, mig `0006` | Take as is; rename CarmaCars nouns. |
| 20 | Field shifts and picker | `f/staff-schedule`, `/staff/field/shifts`, mig `0931`, `1770`, `2250` | Take as is; rename CarmaCars nouns. |
| 20 | Clock in/out with location | `f/staff-clock`, mig `0881`, `1061` | Take as is; rename CarmaCars nouns. |
| 20 | Field pay and spending | `f/field-pay`, `s/field-finance.ts`, `/admin/money/field-pay`, `/staff/field-spending`, mig `0151`, `0165` | Take as is; rename CarmaCars nouns. |
| 20 | Field help and referrals | `/staff/field/{help,referrals,sales}` | Take as is; rename CarmaCars nouns. |
| 20 | Incidents and accidents | `/account/incident`, `/account/bookings/[number]/accident-card`, `f/accident-card`, `api/accident-media`, `/admin/incidents`, mig `0008`, `0912`, emails `renter_accident_instructions`, `renter_breakdown_help`, `owner_incident_*`, `staff_incident_reported` | Adapt: job incidents. |
| 20 | Damage and claims | `/admin/damages`, mig `0008`, `1873` | Adapt: damage claims. |
| 20 | Maintenance tracker | `f/maintenance`, `/admin/maintenance`, mig `0089`, `2740` | Adapt: equipment. |
| 21 | Supplier application | `/list-your-car/apply`, `app/list-your-car/apply/resume`, `/admin/applications`, `sa/apply.ts`, mig `0022`, `0344`, emails `owner_application_*` | Adapt: subcontractor apply. |
| 21 | Onboarding checklist | `f/onboarding`, `s/onboarding.ts`, mig `0022`, `0821`, `0823`, email `owner_onboarding_steps` | Adapt: same engine, CleanGuys nouns and rules. |
| 21 | Supplier terms per item | `f/terms`, mig `0067`, `0135`, `0820` | Adapt: same engine, CleanGuys nouns and rules. |
| 21 | Listing pipeline | `f/listing`, `s/listing-worker.ts`, `api/jobs/listing`, `/admin/listings`, mig `0032`, `0040`, `0070`, `0236`, `0432`, `0521`, `2690`, emails `staff_listing_*`, `owner_vehicle_listed` | Adapt: service listing. |
| 21 | Listing photo studio | `f/listing/{worker,showroom,flyer,Cover,plate-auto-view,photo-sort}.ts*`, `s/{listing-photos,car-photos}.ts`, `api/listing/{cutout,plate,upload}`, mig `0566`, `0567`, `0568`, `0660`, `0700`, `0990`, `1050`, `1054`, `1056`, `2200`, `2372`, `2400`, `2440`, `2450`, `2530` | Adapt: before/after. |
| 21 | Drive photo import | `s/drive-import.ts`, `api/jobs/drive-import`, `/admin/vehicles/import-photos`, mig `0760` | Take as is; rename CarmaCars nouns. |
| 21 | Sample items + sample photos | `/admin/vehicles/samples`, `web/scripts/gen-sample-*.mjs`, `app/sample-photos/studio/*`, mig `0035`, `0065` | Adapt: same engine, CleanGuys nouns and rules. |
| 27 | Field staff manifest | `app/staff/field/manifest.webmanifest`, `web/scripts/gen-field-icons.mjs` | Take as is; rename CarmaCars nouns. |

## R4. Invoices, statements, pay and partners

**Goal.** Money out and money in reconcile; partners who send work get paid.

**Size.** M: about 12 migrations, 2 sessions.

**Build.**

- Client invoices and commercial monthly statements, reconciliation, expenses, fee audit at deploy, finance model sheets.
- Subcontractor statements and payouts; crew pay per job.
- Referral partners (realtors, property managers) with commission rates, partner portal by keyed link, partner widget and feed, partner invoices.

**What changes for CleanGuys.**

- Owner statements become subcontractor statements; kickbacks become partner commissions.

**Acceptance (each is a test or a command).**

- [ ] A commercial client's monthly statement equals the sum of its jobs and payments to the cent.
- [ ] A partner-referred job credits the partner once and appears on the partner's keyed page.
- [ ] One combined CI run is green (text, lint, types, migrations, schema marker, unit, DB, build, smoke, contract test, e2e 375/1440 with axe, audit); post-deploy live check green; release notes and change records written; knowledge base updated.

**Emails to copy.** `owner_statement_ready`, `owner_payout_sent`, `owner_fee_invoice`, `owner_invoice_issued`, `owner_invoice_voided`, `owner_payment_received`, `owner_payment_recorded`, `owner_payment_failed`, `owner_payment_reversed`, `owner_bank_details_changed`, `owner_in_arrears`, `owner_weekly_summary`, `staff_monthly_statements_ready`, `staff_monthly_statements_pdfs`, `staff_statements_ready_for_approval`, `staff_payouts_due`, `staff_owner_invoice_failed`, `partner_invoice`, `staff_commission_approved`, `staff_commission_paid`.

**Inventory rows.**

| § | Inventory row | Copy from CarmaCars | Change for CleanGuys |
|---|---|---|---|
| 7 | Partner portal (no sign-in key link) | `/partners/portal/[id]/[key]`, `app/partner-widget/[partner]`, `app/partner-feed/[partner]`, `s/referral/portal.ts` | Adapt: realtors/property managers. |
| 14 | Referral/partner links | `app/r/[code]`, `app/p/[code]/[slug]` | Take as is; rename CarmaCars nouns. |
| 22 | Supplier fee invoices | `f/owner-billing`, `/owner/invoices`, `/admin/invoices`, mig `0007`, `0067`, `0077`, `0874`, emails `owner_invoice_*`, `owner_fee_invoice`, `owner_in_arrears` | Adapt: same engine, CleanGuys nouns and rules. |
| 22 | Supplier statements | `s/statement-mail.ts`, `/owner/statements`, `/admin/statements`, `api/jobs/statements`, mig `0007`, `0039`, `0281`, `1155`, `1702`, emails `owner_statement_ready`, `staff_statements_ready_for_approval` | Adapt: subcontractor. |
| 22 | Payouts | `/admin/payouts`, `/owner/payouts`, mig `0196`, `0238`, emails `owner_payout_sent`, `staff_payouts_due` | Adapt: same engine, CleanGuys nouns and rules. |
| 22 | Company monthly statement | `/admin/reports`, `/admin/money`, mig `0037`, `docs/source/owner_billing_spec.md` | Take as is; rename CarmaCars nouns. |
| 22 | Reconciliation | `s/money-steps.ts`, `/admin/reconciliation`, `/staff/reconciliation` | Take as is; rename CarmaCars nouns. |
| 22 | Expenses | `/admin/expenses` | Take as is; rename CarmaCars nouns. |
| 22 | Kickbacks and repair costs in profit | `/admin/money/kickbacks`, `api/staff/profit-extras`, mig `0581` | Adapt: same engine, CleanGuys nouns and rules. |
| 22 | Customer invoices | `/admin/invoices/new`, mig `1108` | Take as is; rename CarmaCars nouns. |
| 22 | Insurer billing | `f/insurers`, `/admin/insurers`, `/admin/insurer-invoices`, mig `0163`, `0191`, `0234`, emails `insurer_invoice`, `staff_insurer_invoice_due` | Adapt: insurance claim billing. Car-only row: reuse the pattern only. |
| 22 | Partner invoices | `f/partner-invoices`, `api/partner-invoice/[token]`, `api/staff/partner-invoice`, mig `0547`, email `partner_invoice` | Adapt: same engine, CleanGuys nouns and rules. |
| 22 | Finance model sheets | `f/finance-model`, `s/finance-model.ts`, `/admin/money/model`, `app/admin/money/model/excel`, mig `0420` | Adapt: same engine, CleanGuys nouns and rules. |
| 22 | Fee audit at deploy | `scripts/deploy/fee-audit.sh` | Adapt: same engine, CleanGuys nouns and rules. |
| 24 | Referral partners | `f/referral`, `f/referral-agreement`, `/admin/referral-partners`, `app/admin/referral-partners/[id]/flyer`, `/partners/body-shops`, `/partners/tow-trucks`, mig `0164`, `2361`, `2424` | Adapt: realtors, property managers. |
| 24 | Partner widget and feed | `app/partner-widget/[partner]`, `app/partner-feed/[partner]`, `s/partner-feed.ts` | Adapt: same engine, CleanGuys nouns and rules. |

## R5. Growth: AI, marketing and sales depth

**Goal.** More quote requests per visit and faster replies.

**Size.** L: about 14 migrations, 3 sessions.

**Build.**

- AI: chat answers, auto replies on every channel (quote questions, scheduling), lead intent reading (service, property size), property photo reading, before and after image edits.
- Marketing: seasonal campaigns (snow, leaves, spring cleanup), social scheduler, short video, directories, local listings, rewards, review requests after each job, Google review sync, reviews on every page.
- Sales: claims with timers, bulk assign, outcomes, leaderboard, work modes, risk flags (bad payers).
- SEO at scale: seasonal page families, service facts, longer pages, languages.
- Claude connector (OAuth + MCP) and API keys.

**What changes for CleanGuys.**

- Weather-driven rescheduling is new (not in CarmaCars): a daily job reads a free forecast and proposes moves; staff confirm.

**Acceptance (each is a test or a command).**

- [ ] A review request goes once per job, after "job done", never in quiet hours.
- [ ] A snow-day forecast creates one proposed reschedule list for Dispatch, not texts to clients.
- [ ] One combined CI run is green (text, lint, types, migrations, schema marker, unit, DB, build, smoke, contract test, e2e 375/1440 with axe, audit); post-deploy live check green; release notes and change records written; knowledge base updated.

**Emails to copy.** `marketing_weekly`, `marketing_new_vehicle`, `renter_comeback_1w`, `renter_comeback_1m`, `renter_review_request`, `renter_review_ask`, `renter_review_preask`, `renter_review_reminder`, `renter_review_final`, `renter_google_review_request`, `renter_chat_transcript`, `staff_chat_waiting`, `staff_review_received`, `staff_seo_digest`, `renter_rewards_expiring`, `owner_recruit_outreach`, `renter_recovery_request`, `renter_recovery_offer`, `renter_recovery_pay`, `renter_recovery_change`.

**Inventory rows.**

| § | Inventory row | Copy from CarmaCars | Change for CleanGuys |
|---|---|---|---|
| 6 | OAuth server + MCP connector | `api/oauth/*`, `/oauth/authorize`, `api/mcp`, `f/api-access`, mig `0562_api_access`, `0732_connector_admin_actions`, `0810_r34o_book_now_connector`, `1156_r35g_connector_admin_ops`, `1873_r35gaps4_connector_claim_files` | Take as is; rename CarmaCars nouns. |
| 6 | API keys (bearer) | mig `0562_api_access`, `sa/api-access.ts` | Take as is; rename CarmaCars nouns. |
| 9 | Comeback emails | emails `renter_comeback_1w`, `renter_comeback_1m` | Take as is; rename CarmaCars nouns. |
| 10 | Lead hold on a call | mig `2320_r37_cs_lead_hold` | Take as is; rename CarmaCars nouns. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Live chat | `f/chat`, `s/chat.ts`, `api/chat`, mig `0060_live_visitors_chat`, `0100_games3_chat_greeting`, `0370_live_chat_ai_autoclose`, email `renter_chat_transcript`, `staff_chat_waiting` | Take as is; rename CarmaCars nouns. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | Meta messaging (Messenger, Instagram, WhatsApp) | `i/meta-messaging.ts`, `api/webhooks/meta`, mig `2110_r36x_auto_replies` | Take as is; rename CarmaCars nouns. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 10 | AI auto-replies on all channels | `f/auto-reply/{faq.ts,AutoReplies.tsx}`, `s/auto-reply.ts`, `api/inbound/ask`, mig `2110_r36x_auto_replies`, `2515_r40_go_live_settings` | Adapt: same engine, CleanGuys nouns and rules. Shared line: the hub owns Quo; this app answers `/customers/lookup?phone=`, keeps brand-tagged records and sends through `comms/text` (10b). |
| 11 | LLM adapter (Workers AI) + fake | `i/llm/{workers-ai,fake,index}.ts` | Take as is; rename CarmaCars nouns. |
| 11 | AI budget by feature | mig `0133_ai_budget_and_assistant_tools`, `i/ai/{guard,paused}.ts` | Take as is; rename CarmaCars nouns. |
| 11 | Staff assistant (floating) | `f/assistant`, `s/assistant.ts`, `api/staff/assistant`, mig `0080`, `0133`, `0810` | Adapt: same engine, CleanGuys nouns and rules. |
| 11 | Claude connector (MCP) | `api/mcp`, mig `0562`, `0732`, `0810`, `1156`, `1873` | Take as is; rename CarmaCars nouns. |
| 11 | AI chat answers | `s/chat.ts`, mig `0370` | Take as is; rename CarmaCars nouns. |
| 11 | AI auto-replies | `s/auto-reply.ts` | Adapt: same engine, CleanGuys nouns and rules. |
| 11 | AI lead intent reading | `s/intent-ai.ts`, mig `1506_r35c_lead_intent`, `1703_r35fix_intent_channels` | Adapt: service, property size. |
| 11 | Call transcription + summaries | `i/transcribe/workers-ai.ts`, mig `1880` | Take as is; rename CarmaCars nouns. |
| 11 | AI interview scoring | `s/interviews.ts`, `api/careers/interview/[token]`, mig `0380`, `0585`, `2590`, `2672`, `2680`, `2695` | Take as is; rename CarmaCars nouns. |
| 11 | Vision: document/permit/licence reading | `i/vision/{gemini,workers-ai}.ts`, `s/licence-read.ts`, `api/permit/read`, `api/vin/read`, `api/staff/vision`, mig `0290`, `0602`, `0042` | Adapt: property photos. |
| 11 | AI image editing | `i/photos/{gemini,cloudflare,local}.ts`, mig `0990`, `2100`, `2200`, `2400`, `2690` | Adapt: before/after. |
| 11 | AI social video | `f/social/video.ts`, `api/social/video`, mig `2210` | Take as is; rename CarmaCars nouns. |
| 11 | AI SEO writing queue | `web/scripts/seo-queue.mjs`, `wf/seo-queue.yml`, `s/seo-job.ts`, mig `1860_r35g3_seo_loop` | Take as is; rename CarmaCars nouns. |
| 11 | AI guide rewrite | `api/jobs/guide-rewrite` | Take as is; rename CarmaCars nouns. |
| 12 | One-click visitor actions | mig `0086` | Adapt: same engine, CleanGuys nouns and rules. |
| 12 | Per-item interest | mig `0086` | Adapt: services. |
| 12 | Claims with timers | mig `0950`, `0177` | Take as is; rename CarmaCars nouns. |
| 12 | Bulk assignment | mig `2411_r40_leads` | Take as is; rename CarmaCars nouns. |
| 12 | Outcomes + attribution | mig `0950`, `0057` | Take as is; rename CarmaCars nouns. |
| 12 | Risk-style flags (existing) | `f/licence/LicenceChecks.tsx`, mig `2300`, `0230`, `0155`, `0040`, `0441` | Adapt: bad payers. |
| 12 | Sales dashboard + leaderboard | `f/sales-leads/SalesDashboard.tsx`, `f/townhall/Townhall.tsx`, mig `0950`, `0970` | Take as is; rename CarmaCars nouns. |
| 12 | Sales work modes | mig `0174`, `1106`, `1107`, `/staff/sales-start` | Adapt: same engine, CleanGuys nouns and rules. |
| 12 | Sales tracking + first reply target | mig `0057`, `0177`, `0184`, `api/staff/request-claim` | Take as is; rename CarmaCars nouns. |
| 12 | No credit for support | mig `2330` | Take as is; rename CarmaCars nouns. |
| 12 | Staff gamification (what exists) | see section 20 | Take as is; rename CarmaCars nouns. |
| 12 | Partner CRM sync | `f/partner-crm`, `i/crm`, `api/jobs/partner-crm`, mig `0147` | Adapt: same engine, CleanGuys nouns and rules. |
| 13 | SEO data loads | `web/scripts/{seo-data,seo-import}.mjs`, `web/scripts/seo-photos/`, `wf/seo-data.yml`, `seo-import.yml`, `seo-photos.yml`, mig `0149`, `2001` | Adapt: service facts. |
| 13 | Page families | `f/{events,airports,rent-vs-own}`, `/events`, `/airport-car-rental`, `/body-shop`, `/detailing`, mig `2003`, `0121`, `0123` | Adapt: seasonal services. |
| 13 | Longer pages from real data | mig `1100_r35m_seo_depth`, `2000_r36s_positive_copy_demand_steer` | Take as is; rename CarmaCars nouns. |
| 13 | Languages (18) | `/[lang]/*`, `f/i18n`, `web/scripts/seo-i18n.mjs`, `wf/seo-i18n.yml`, mig `2004`, `2302` | Take as is; rename CarmaCars nouns. |
| 13 | Reviews on SEO pages | mig `2002_r36s_reviews_everywhere`, `web/src/components/Reviews.tsx` | Take as is; rename CarmaCars nouns. |
| 15 | Email campaigns | `f/marketing-emails`, `/admin/marketing/emails`, `/staff/marketing/emails`, mig `2520`, `2521`, emails `marketing_weekly`, `marketing_new_vehicle` | Take as is; rename CarmaCars nouns. |
| 15 | Social scheduler | `f/social/SocialQueue.tsx`, `/admin/marketing/social`, `/admin/settings/meta-publishing`, `i/meta.ts`, mig `2220` | Take as is; rename CarmaCars nouns. |
| 15 | Short social video | `f/social/ShortVideo.tsx`, mig `2210` | Take as is; rename CarmaCars nouns. |
| 15 | Marketing photo scenes | `f/marketing-photos`, `s/marketing-photos.ts`, `api/marketing-photos/[vehicle]`, mig `1053`, `2100` | Adapt: same engine, CleanGuys nouns and rules. |
| 15 | Advertising automation | `f/ads`, `s/ads.ts`, `api/jobs/ads`, `/admin/marketing/ads`, `/admin/marketing/recruit`, mig `0167`, email `owner_recruit_outreach` | Adapt: same engine, CleanGuys nouns and rules. |
| 15 | Facebook Marketplace kits | `f/marketplace`, `s/marketplace-zip.ts`, `/admin/marketing/marketplace`, `/staff/marketplace`, mig `0410`, `0510`, `docs/runbooks/marketplace.md` | Adapt: local services. |
| 15 | "How did you hear about us?" | mig `0410`, `/admin/marketing/report` | Take as is; rename CarmaCars nouns. |
| 15 | Listing channels | `/admin/marketing/channels`, `api/feeds/[token]`, mig `0216` | Adapt: directories. |
| 15 | Marketplace/directory sign-ups | `/admin/marketing/listings` | Adapt: same engine, CleanGuys nouns and rules. |
| 15 | Rewards (loyalty) | `f/rewards`, `sa/rewards.ts`, `/admin/settings/rewards`, `app/account/rewards/follow/[platform]`, mig `0214`, `1305`, `2421`, email `renter_rewards_expiring` | Adapt: same engine, CleanGuys nouns and rules. |
| 15 | Reviews: requests | `f/reviews`, `api/jobs/reviews`, `/review/[token]`, mig `0146`, `1870`, emails `renter_review_*` | Take as is; rename CarmaCars nouns. |
| 15 | Reviews: Google sync + outside reviews | `s/reviews/google.ts`, `api/google/reviews/*`, `sa/outside-reviews.ts`, `api/review-photo`, mig `2002`, `/admin/reviews`, `/staff/reviews` | Take as is; rename CarmaCars nouns. |
| 15 | Review helper for staff | `sa/review-helper.ts`, `/staff/review-requests`, `/staff/review/[number]` | Take as is; rename CarmaCars nouns. |
| 15 | Event pages for marketing | `/admin/marketing/events` | Adapt: same engine, CleanGuys nouns and rules. |

## R6. Team: crew hiring, training, pay

**Goal.** Crews are hired, trained and paid in the platform.

**Size.** M: about 10 migrations, 2 sessions.

**Build.**

- Crew hiring with careers site, scoring, interviews (AI interviews optional), one-step hire, onboarding gate, staff agreements.
- Academy (crew training), guides, townhall, schedules, KPIs per crew, payroll, commissions for Sales, team messages; store app and field manifest.

**What changes for CleanGuys.**

- Per-crew KPIs: jobs done, photos complete, call-backs, reviews.

**Acceptance (each is a test or a command).**

- [ ] An applicant goes from apply to hired; the crew portal opens for them only after onboarding is complete.
- [ ] Payroll for a test period matches clocked hours and per-job pay to the cent.
- [ ] One combined CI run is green (text, lint, types, migrations, schema marker, unit, DB, build, smoke, contract test, e2e 375/1440 with axe, audit); post-deploy live check green; release notes and change records written; knowledge base updated.

**Emails to copy.** `applicant_received`, `applicant_confirm`, `applicant_unconfirmed`, `applicant_invited`, `applicant_booked`, `applicant_reminder`, `applicant_new_times`, `applicant_no_show`, `applicant_cancelled`, `applicant_declined`, `applicant_hired`, `applicant_referred`, `applicant_ai_interview`, `applicant_ai_interview_sorry`, `staff_pay_statement`, `staff_team_group`, `staff_inactivity_warning`, `staff_weekly_summary`.

**Inventory rows.**

| § | Inventory row | Copy from CarmaCars | Change for CleanGuys |
|---|---|---|---|
| 6 | Native app links | `api/app-links/{apple,android}` | Take as is; rename CarmaCars nouns. |
| 18 | Staff agreements auto | `f/person-agreements`, `s/staff-agreement-auto.ts`, `web/scripts/gen-person-agreements.mjs`, mig `1060`, `2470`, `docs/source/va_agreement.md` | Take as is; rename CarmaCars nouns. |
| 25 | Careers site + applications | `/careers`, `/careers/[slug]/apply`, `f/careers`, `s/careers.ts`, mig `0173`, `0179`, `0180`, `0219`, `1067`, `docs/source/va_hiring_package.md` | Take as is; rename CarmaCars nouns. |
| 25 | Scoring and stages | `/admin/hiring`, `sa/hiring.ts`, mig `0173`, `0226`, emails `applicant_*` | Take as is; rename CarmaCars nouns. |
| 25 | Interview booking | `/careers/book/[token]`, `/careers/book/[token]/confirm`, mig `0179`, `0189`, `0199`, `0211`, `0229`, `1068`, `2590` | Take as is; rename CarmaCars nouns. |
| 25 | Google Meet interviews | `f/meet`, `s/meet/google.ts`, `api/google/calendar/*`, `api/jobs/meet`, mig `2303` | Take as is; rename CarmaCars nouns. |
| 25 | AI interviews | `/careers/interview/[token]`, `s/interviews.ts`, `api/jobs/interviews`, mig `0380`, `0585`, `2590`, `2672`, `2680`, `2695`, `ch/11-06-interview-microphone.md` | Take as is; rename CarmaCars nouns. |
| 25 | One-step Hire | `s/hire.ts`, `s/invite.ts`, mig `0730`, `0970` | Take as is; rename CarmaCars nouns. |
| 25 | Staff onboarding gate | `f/staff-onboarding`, `/staff/welcome`, `sa/welcome.ts`, mig `1060`, `1151`, `1154`, `2251`, `2373`, `2470`, email `staff_agreement_reminder` | Take as is; rename CarmaCars nouns. |
| 25 | Academy | `f/academy`, `s/academy.ts`, `/admin/academy`, `/staff/academy`, `api/academy/video`, mig `0207`, `0208`, `0731`, `0802`, `0840`, `0842`, `2301`, `2151` | Take as is; rename CarmaCars nouns. |
| 25 | Townhall | `f/townhall`, `/admin/townhall`, `/staff/townhall`, `api/townhall-ics`, `api/townhall-join`, mig `1062`, `1068`, `1505`, `2590` | Take as is; rename CarmaCars nouns. |
| 25 | Schedules | `f/staff-schedule`, `/admin/schedules`, `/staff/schedule`, mig `1502`, `2250` | Take as is; rename CarmaCars nouns. |
| 25 | Clock, breaks, inactivity | `f/staff-clock`, `/admin/timesheet`, `/staff/timesheet`, `/staff/hours`, mig `1061`, `1800`, email `staff_inactivity_warning` | Take as is; rename CarmaCars nouns. |
| 25 | Role KPIs + scorecards | `f/kpis`, `/admin/kpis`, `/staff/scorecard`, `/admin/staff/[id]/scorecard`, mig `1504` | Adapt: same engine, CleanGuys nouns and rules. |
| 25 | Payroll | `f/payroll`, `/staff/payroll`, `sa/staff-pay.ts`, mig `0931`, `1503`, email `staff_pay_statement` | Take as is; rename CarmaCars nouns. |
| 25 | Commissions | `/admin/money/commissions`, `/staff/my-sales`, mig `0058`, `0059`, `0340`, `1109`, `2330`, emails `staff_commission_*` | Adapt: same engine, CleanGuys nouns and rules. |
| 25 | Staff gamification | `f/sales-leads/SalesDashboard.tsx`, `f/kpis` | Take as is; rename CarmaCars nouns. |
| 25 | Team group messages | email `staff_team_group` | Take as is; rename CarmaCars nouns. |
| 25 | Staff list and per-person pages | `/admin/staff`, `/admin/staff/[id]/sales` | Take as is; rename CarmaCars nouns. |
| 25 | Who has not signed | `f/manual` | Take as is; rename CarmaCars nouns. |
| 26 | Guided actions | `sa/guided.ts`, mig `0078`, `ch/10-21-guided-actions.md` | Take as is; rename CarmaCars nouns. |
| 26 | "Stuck?" help | `f/help`, `api/help`, mig `0510` | Take as is; rename CarmaCars nouns. |
| 26 | User guides that update themselves | `f/guides`, `s/guides.ts`, `docs/guides/{content,src,pdf,portal-facts.md}`, `web/scripts/{guide-*,guides-pdf,seed-guides,portal-facts}.mjs`, `wf/guides.yml`, `guides-pdf.yml`, `api/jobs/guide-*`, `app/guide-pdf/[portal]`, `/admin/settings/guides`, mig `0044`, `0049`, `0050`, `0055`, `0059`, `0168` | Take as is; rename CarmaCars nouns. |
| 27 | Store app (Capacitor) | `apps/carmacars/`, `wf/apps.yml`, `docs/apps/`, `l/native/`, mig `0390` | Adapt: crew app. |

## R7. Ops hardening and security audit

**Goal.** The site heals itself, warns before costs and passes a full audit.

**Size.** M: about 8 migrations, 2 sessions.

**Build.**

- Self-heal with CleanGuys signatures, usage guard, data health, load guards, trimming, retention purge (job photos), GPS tracker dashboard only if crew vehicles get trackers.
- Every applicable watchdog from inventory section 29; security audit release with a written record.

**What changes for CleanGuys.**

- Retention: job photos kept for the set months, then purged unless a claim is open.

**Acceptance (each is a test or a command).**

- [ ] Self-heal restarts a stopped container once and opens one issue.
- [ ] The audit record lists zero open high findings.
- [ ] One combined CI run is green (text, lint, types, migrations, schema marker, unit, DB, build, smoke, contract test, e2e 375/1440 with axe, audit); post-deploy live check green; release notes and change records written; knowledge base updated.

**Emails to copy.** `staff_usage_alert`.

**Inventory rows.**

| § | Inventory row | Copy from CarmaCars | Change for CleanGuys |
|---|---|---|---|
| 1 | Cloudflare Worker target (OpenNext) | `web/custom-worker.ts`, `web/wrangler.jsonc`, `web/open-next.config.ts`, `scripts/deploy/{cloudflare.sh,wrangler-config.mjs,keep-assets.mjs,open-next/}` | Take as is; rename CarmaCars nouns. |
| 1 | Dual hosting switch | `l/platform/runtime.ts`, `docs/hosting/off-cloudflare.md` | Take as is; rename CarmaCars nouns. |
| 1 | Worker rollback, tail and logs | `wf/worker-rollback.yml`, `worker-tail.yml`, `cf-logs.yml`, `web/scripts/{cf-errors,cf-traffic,cf-analytics}.mjs` | Take as is; rename CarmaCars nouns. |
| 3 | Self-heal that learns | `wf/self-heal.yml`, `.github/self-heal/{heal.mjs,runbook.json}`, `l/self-heal/decide.ts`, `docs/runbook-outage.md` | Take as is; rename CarmaCars nouns. |
| 3 | Usage guard | mig `0080_usage_guard_assistant`, `0221_usage_alert_texts`, `0320_owner_todo_usage_noise`, `0323_usage_alerts_in_app`, `f/usage`, `wf/usage.yml`, `web/scripts/cf-usage.mjs`, `api/jobs/usage`, `/admin/settings/usage` | Take as is; rename CarmaCars nouns. |
| 3 | Data health nightly | mig `0441_data_health`, `0442_data_health_guides`, `ch/11-07-data-health.md` | Take as is; rename CarmaCars nouns. |
| 3 | Load guards (busy DB) | mig `0106_gentle_imports`, `0111_anon_timeout_5s`, `0099_wrappers_evaluate_once`, `l/import-pace.ts`, `ch/10-22-stay-up-when-busy.md`, `ch/11-06-r27b-load-guard.md` | Take as is; rename CarmaCars nouns. |
| 3 | CPU and storage trimming | mig `0076_cpu_and_storage`, `docs/sql/2026-10-21-audit-compaction.sql` | Take as is; rename CarmaCars nouns. |
| 4 | Data retention purge | `api/jobs/purge`, mig `0071_coverage_proof`, `0121_retention_auto_services` | Adapt: job photos. |
| 5 | Security audit release | mig `1600_r35sec_hardening`, `ch/11-11-r35-security-audit.md` | Take as is; rename CarmaCars nouns. |
| 20 | GPS tracker dashboard | `f/tracking`, `f/tracker-product`, `s/tracker.ts`, `api/tracker/ingest`, `/admin/vehicles/tracking`, `web/scripts/tracker-sim.mjs`, mig `0400`, `0239` | Adapt: crew vehicles. Car-only row: reuse the pattern only. |
| 29 | Self-heal runbook signatures | `.github/self-heal/{runbook.json,heal.mjs}`, `l/self-heal/decide.ts`, `wf/self-heal.yml` | Take as is; rename CarmaCars nouns. |
| 29 | VPS health (5 min) | `wf/vps-health.yml`, `infra/vps/health/` | Take as is; rename CarmaCars nouns. |
| 29 | In-DB site check + job failure email | mig `0062`, `0075`, `0104` | Take as is; rename CarmaCars nouns. |
| 29 | Data health nightly | mig `0441` | Take as is; rename CarmaCars nouns. |
| 29 | Outbox stale + backlog release | mig `0601`, `0530`, `0583` | Take as is; rename CarmaCars nouns. |
| 29 | Usage guard + degrade | mig `0080`, `1860` | Take as is; rename CarmaCars nouns. |
| 29 | Client errors | mig `0433`, `l/chunk-guard.ts` | Take as is; rename CarmaCars nouns. |
| 29 | Request failure retry | mig `2670` | Take as is; rename CarmaCars nouns. |
| 29 | Photos stuck in processing | mig `2372`, `2450` | Take as is; rename CarmaCars nouns. |
| 29 | Missed debit recovery | mig `0871` | Take as is; rename CarmaCars nouns. |
| 29 | Expired holds fallback | mig `2650` | Take as is; rename CarmaCars nouns. |
| 29 | Calendar feed recovery | mig `0062` | Take as is; rename CarmaCars nouns. |
| 29 | Deploy self-check | `web/scripts/verify-live.mjs`, `wf/worker-rollback.yml` | Take as is; rename CarmaCars nouns. |
| 29 | Backups restore-tested | `wf/backup.yml`, `wf/vps-backup.yml` | Take as is; rename CarmaCars nouns. |

## Not ported (inventory says N)

| § | Inventory row | Why not |
|---|---|---|
| 1 | Hardware telemetry relay | car-only |
| 5 | Owner fee privacy | not needed for CleanGuys |
| 6 | Channel API for distribution partners | not needed for CleanGuys |
| 7 | Investor portal | not needed for CleanGuys |
| 9 | Owner trip-complete email | not needed for CleanGuys |
| 11 | AI car value estimate | car-only |
| 11 | AI Turo email matching | car-only |
| 13 | Vehicle catalogue pages | car-only |
| 13 | Investor search traction | not needed for CleanGuys |
| 14 | Earnings calculator | not needed for CleanGuys |
| 14 | Affiliate coverage link | not needed for CleanGuys |
| 15 | Investor video | not needed for CleanGuys |
| 16 | Unverified requests | not needed for CleanGuys |
| 16 | Price limits for dynamic pricing | not needed for CleanGuys |
| 16 | Chauffeur service | car-only |
| 16 | Owner's own trip | not needed for CleanGuys |
| 16 | Rideshare docs | car-only |
| 17 | Credit card required + overrides | not needed for CleanGuys |
| 17 | Deposit guard + review | not needed for CleanGuys |
| 17 | Coverage choice + card coverage | car-only |
| 17 | RentalCover quotes | car-only |
| 18 | Second (partner) agreement | car-only |
| 18 | Government forms filler | not needed for CleanGuys |
| 18 | Incident card (printable + digital) | car-only |
| 19 | ID/licence upload + read | not needed for CleanGuys |
| 19 | Identity review queue | not needed for CleanGuys |
| 19 | Additional drivers | car-only |
| 19 | Renter details completion | not needed for CleanGuys |
| 20 | Self check-in / checkout | not needed for CleanGuys |
| 20 | Returns and overdue | not needed for CleanGuys |
| 20 | Tolls, tickets, fines | car-only |
| 20 | Supplier handoffs | not needed for CleanGuys |
| 20 | Vehicle disable | car-only |
| 20 | Fuel shortfall | car-only |
| 21 | Supplier added alone, draft items | not needed for CleanGuys |
| 21 | Add items (VIN first, VIN list, permit photo, Drive import) | car-only |
| 21 | Fleet supplier route | not needed for CleanGuys |
| 21 | Partner rental companies | not needed for CleanGuys |
| 21 | Move item to another owner | not needed for CleanGuys |
| 21 | Owner exit, buyout, mode change | not needed for CleanGuys |
| 21 | Supplier visibility rules | car-only |
| 21 | Profit extras for supplier | not needed for CleanGuys |
| 21 | Owner referral links | not needed for CleanGuys |
| 21 | Registry visits / gov forms for supplier | car-only |
| 21 | Turo/marketplace import | car-only |
| 22 | Automatic monthly debit (PAD) | not needed for CleanGuys |
| 22 | Booking split | not needed for CleanGuys |
| 22 | Franchisor monthly | car-only |
| 23 | Investor register + contracts | not needed for CleanGuys |
| 23 | Investor deck | not needed for CleanGuys |
| 23 | Live model sheets | not needed for CleanGuys |
| 23 | Investor statements + docs + signing | not needed for CleanGuys |
| 23 | Investor updates | not needed for CleanGuys |
| 24 | Channel partners (distribution) | not needed for CleanGuys |
| 26 | Similar items check | not needed for CleanGuys |
| 27 | Camera + barcode in browser | not needed for CleanGuys |
