# Almash build plan

Ordered releases for Almash on the Almash platform. Each release is one combined CI run and one deploy. Every inventory row marked Y or A for this business in `docs/spec/carmacars-inventory.md` (the column `almash`) is placed in exactly one release below (370 rows; section 29 watchdogs included). Rows marked N are listed at the end so nobody ports them by mistake.

## How to use each row

1. Open the cited files in the attached CarmaCars repo (read only). Path short forms: `mig` = `supabase/migrations/`, `f/` = `web/src/features/`, `s/` = `web/src/server/`, `sa/` = `web/src/server/actions/`, `i/` = `web/src/integrations/`, `l/` = `web/src/lib/`, `api/` = `web/src/app/api/`, `wf/` = `.github/workflows/`, `ch/` = `docs/changes/`. A bare `/path` is a page under `web/src/app/`.
2. For a migration, port the final state of each function, not the history: find the newest CarmaCars migration that defines it (`grep -l "function app.<name>" supabase/migrations/* | tail -1`).
3. Use the @almash/kit module first where one exists (sso, auth, email, comms, payments, seo, storage, forms, ui, sql templates); port CarmaCars code only for what the kit does not cover.
4. Apply the "Change for" note, rename nouns (see CLAUDE.md), write the DB test, the change record and the guide chapter in the same release.

Emails: sources are `emails/src/emails/<code>.mjs` in CarmaCars, built by `emails/build.mjs`; trigger, timing and variables are in `emails/catalogue.json`. Rename when porting: renter_* becomes enquirer_* on the site; staff_* keep their names at the hub. Global variables (support phone and the like) come from settings, never from CarmaCars values.

## Releases at a glance

| Release | Title | Inventory rows | Emails | Size |
|---|---|---|---|---|
| R1 | Parent site MVP and the shared phone gateway | 188 | 7 | L: about 12 site migrations + 3 hub migrations, 3 sessions |
| R2 | Hub combined portal: leads, alerts, digests, health | 55 | 7 | L: about 10 hub migrations, 3 sessions |
| R3 | People: hiring, academy, time, pay | 26 | 17 | L: about 10 hub migrations, 3 sessions |
| R4 | Investors, documents, identity, finance | 41 | 11 | M: about 8 hub migrations, 2 sessions |
| R5 | AI, connector and group marketing | 38 | 8 | M: about 8 migrations, 2 sessions |
| R6 | Ops hardening and security audit | 22 | 1 | M: about 6 migrations, 2 sessions |

## R1. Parent site MVP and the shared phone gateway

**Goal.** almash.ca is live on the server and takes enquiries; the hub owns the one shared line so every business can call and text from R1.

**Size.** L: about 12 site migrations + 3 hub migrations, 3 sessions.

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

| § | Inventory row | Where | Copy from CarmaCars | Change |
|---|---|---|---|---|
| 1 | One Next.js app for site + every portal | site + hub | `web/src/app`, `web/README.md`, `docs/architecture.md` | Take as is; rename CarmaCars nouns. |
| 1 | Self-hosted Supabase on a VPS | site + hub | `infra/vps/` (`bootstrap.sh`, `cloud-init.yaml`, `supabase/docker-compose.yml`, `bin/`), mig `0194_self_hosted_usage_safeupdate` | Take as is (hub server); rename CarmaCars nouns. |
| 1 | VPS provisioning, copy and cutover | site + hub | `wf/vps-provision.yml`, `vps-copy.yml`, `vps-cutover.yml`, `infra/vps/CUTOVER.md`, `infra/vps/scripts/{copy,cutover,sequences.sql,filter-data.py}` | Take as is; rename CarmaCars nouns. |
| 1 | VPS operations workflow | site + hub | `wf/vps-ops.yml`, `infra/vps/scripts/{backend.sh,make-env.sh,jwt-keys.mjs,auth-env.mjs}` | Take as is; rename CarmaCars nouns. |
| 1 | Website as Node server in Docker behind Caddy | site + hub | `infra/vps/web/{Dockerfile,site.caddy,docker-compose.yml}`, `web/scripts/vps-server.mjs`, `l/platform/{runtime,node-edge,cron-plan}.ts`, `docs/hosting/off-cloudflare.md` | Take as is; rename CarmaCars nouns. |
| 1 | Deploy pipeline (VPS) | site + hub | `wf/deploy-vps.yml`, `scripts/deploy/{vps.sh,web-vps.sh,web-vps-remote.sh,supabase.sh,sb.sh,email-templates-sql.mjs,auth-templates.mjs,vapid.sh,quo.mjs,fee-audit.sh,owner-steps.sh,lib.sh}` | Take as is; rename CarmaCars nouns. |
| 1 | Owner-steps annotation | site + hub | mig `0321_owner_steps`, `scripts/deploy/owner-steps.sh` | Take as is; rename CarmaCars nouns. |
| 1 | Worker/Node smoke and bundle budget | site + hub | `web/scripts/{worker-smoke,node-smoke,worker-size}.mjs`, `ch/10-22-worker-size.md` | Take as is; rename CarmaCars nouns. |
| 1 | Cloudflare free tier in front | site + hub | `infra/cloudflare/email-forwarder/`, `i/turnstile`, `f/forms/Turnstile.tsx` | Take as is; rename CarmaCars nouns. |
| 1 | Integration adapters with fakes | site + hub | `i/README.md` and 17 adapters | Take as is; rename CarmaCars nouns. |
| 1 | Edge page cache + last-good copy | site + hub | `l/edge/{page-cache,global-store,warm,tag-cache-gen}.ts` | Take as is; rename CarmaCars nouns. |
| 1 | Public read cache in the database | site + hub | mig `0533_public_read_cache`, `0534_public_read_cache_safeupdate` | Take as is; rename CarmaCars nouns. |
| 1 | Usage-based degrade to saved copy | site + hub | mig `1860_r35g3_seo_loop`, `l/edge/page-cache.ts` | Take as is; rename CarmaCars nouns. |
| 1 | Minute/5-minute cron plan + jobs-due gate | site + hub | `l/platform/cron-plan.ts`, `l/edge/cron-gate.ts`, mig `0076_cpu_and_storage` | Take as is; rename CarmaCars nouns. |
| 1 | Token-gated job endpoints | site + hub | `api/jobs/*`, `s/job-auth.ts` | Take as is; rename CarmaCars nouns. |
| 1 | Edge Functions for outside calls | site + hub | `supabase/functions/*` | Take as is (send-outbox); rename CarmaCars nouns. |
| 1 | Encrypted secrets in the repo | site + hub | `scripts/secrets/sops-init.sh`, `docs/runbooks/sops-secrets.md`, `infra/vps/bin/secret` | Take as is; rename CarmaCars nouns. |
| 1 | Setup and env documentation | site + hub | `docs/setup.md`, `docs/decisions/`, `infra/vps/web/web.env.example` | Take as is; rename CarmaCars nouns. |
| 1 | GeoIP and visitor place | site + hub | `l/platform/node-edge.ts` | Take as is; rename CarmaCars nouns. |
| 2 | CI pipeline | site + hub | `wf/ci.yml`, `.github/ci-run.sh`, `scripts/test-merge.sh`, `docs/ci-minutes.md` | Take as is; rename CarmaCars nouns. |
| 2 | CI minutes budget | site + hub | `docs/ci-minutes.md` | Take as is; rename CarmaCars nouns. |
| 2 | Migration guard | site + hub | `scripts/check-migrations.mjs`, `docs/engineering-rules.md` | Take as is; rename CarmaCars nouns. |
| 2 | Generated DB types | site + hub | `web/scripts/gen-types.mjs`, `l/db/types.ts` | Take as is; rename CarmaCars nouns. |
| 2 | Schema marker | site + hub | `l/schema-marker.ts`, `api/health` | Take as is; rename CarmaCars nouns. |
| 2 | Release notes from change records | site + hub | `scripts/{gen-release-notes,check-release-notes,check-change-guides}.mjs`, `docs/runbooks/release.md`, `docs/releases/` | Take as is; rename CarmaCars nouns. |
| 2 | Post-deploy live verification | site + hub | `web/scripts/verify-live.mjs`, `wf/verify.yml` | Take as is; rename CarmaCars nouns. |
| 2 | Self-QA checks | site + hub | `web/scripts/selfqa-checks.mjs`, `l/selfqa-checks.test.ts` | Take as is; rename CarmaCars nouns. |
| 2 | Engineering rules with checks | site + hub | `docs/engineering-rules.md`, `web/eslint.config.mjs` | Take as is; rename CarmaCars nouns. |
| 2 | Text/copy checks | site + hub | `scripts/check-text.sh`, `web/tests/lint/copylint.mjs` | Take as is; rename CarmaCars nouns. |
| 2 | SEO copy check | site + hub | `scripts/check-seo-copy.mjs`, `web/tests/lint/seo-audit.mjs` | Take as is; rename CarmaCars nouns. |
| 2 | Audits as records | site + hub | `docs/audit/`, mig `0034_audit_fixes`, `0035_launch_audit`, `0079_audit_fixes`, `0104_audit3_fixes` | Take as is; rename CarmaCars nouns. |
| 2 | Blueprint + traceability | site + hub | `docs/blueprint/00..15, 99-traceability.md` | Take as is; rename CarmaCars nouns. |
| 2 | Release checks migrations | site + hub | mig `0128_release_4_checks`, `2140_wave1_integration_fixes`, `2160_wave2_integration_fixes`, `2360_r38_release_fixes`, `2426_r40_policies_audit_grants` | Take as is; rename CarmaCars nouns. |
| 2 | Engineering prototypes | site + hub | `prototype/`, `seo/` (DESIGN.md, PHOTOS.md, batches) | Take as is; rename CarmaCars nouns. |
| 3 | Encrypted nightly backup + restore test | site + hub | `wf/backup.yml`, `scripts/backup/{backup,restore-test,prune-reports,keep}.sh`, `docs/backups.md` | Take as is; rename CarmaCars nouns. |
| 3 | WAL archiving + point-in-time restore test | site + hub | `wf/vps-backup.yml`, `infra/vps/bin/{walg,walg-base,wal-push,wal-archive,walg-restore-test,backup-configure}`, `infra/vps/systemd/*`, `ch/10-30-backup-wal-size.md` | Take as is; rename CarmaCars nouns. |
| 3 | Storage (files) backup | site + hub | `infra/vps/bin/storage-backup`, `systemd/carmacars-storage-backup.*`, `infra/vps/scripts/backup-retention.sh` | Take as is; rename CarmaCars nouns. |
| 3 | Scheduled jobs framework | site + hub | mig `0001_foundation`, `0015_scheduled_jobs`, `0024_gap_fixes` | Take as is; rename CarmaCars nouns. |
| 3 | Outbox stale guard | site + hub | mig `0601_outbox_stale`, `scripts/deploy/outbox-stale.sh` | Take as is; rename CarmaCars nouns. |
| 3 | Client error capture | site + hub | `l/client-error/`, `l/chunk-guard.ts`, `api/client-error`, mig `0433_client_errors` | Take as is; rename CarmaCars nouns. |
| 3 | Outage runbook | site + hub | `docs/runbook-outage.md` | Take as is; rename CarmaCars nouns. |
| 3 | Phone line check | site + hub | `wf/quo-check.yml` | Take as is; rename CarmaCars nouns. |
| 4 | Database holds the rules | site + hub | `docs/architecture.md`, `docs/data-model.md` | Take as is; rename CarmaCars nouns. |
| 4 | Foundation schema | site + hub | mig `0001_foundation` | Take as is; rename CarmaCars nouns. |
| 4 | Program settings (no constants) | site + hub | mig `0001_foundation`, `0014_reference_data`, `/admin/settings/[section]` | Take as is; rename CarmaCars nouns. |
| 4 | Reference data seed | site + hub | mig `0014_reference_data`, `supabase/seed/` | Take as is; rename CarmaCars nouns. |
| 4 | Status flows table + history | site + hub | mig `0011_status_flows` | Take as is; rename CarmaCars nouns. |
| 4 | Audit every change | site + hub | mig `0013_audit`, `/admin/audit` | Take as is; rename CarmaCars nouns. Hub has it (0001 audit chain): extend, do not rebuild. |
| 4 | Events core (`emit_event`) | site + hub | mig `0017_events_core` | Take as is; rename CarmaCars nouns. |
| 4 | The door (single DB access seam) | site + hub | `l/db/repo.ts`, `s/door.ts`, mig `0825_r34p_door`, `1309_r35a_door` | Take as is; rename CarmaCars nouns. |
| 4 | Friendly refusals | site + hub | `l/db/{friendly,refusal}.ts` | Take as is; rename CarmaCars nouns. |
| 4 | Safe updates | site + hub | mig `0194_self_hosted_usage_safeupdate`, `2254_safeupdate_where` | Take as is; rename CarmaCars nouns. |
| 4 | FK indexes everywhere | site + hub | mig `2252_r36b_fk_indexes`, `2160_wave2_integration_fixes`, `supabase/tests/99_r35sec_security.sql` | Take as is; rename CarmaCars nouns. |
| 4 | DB test suite | site + hub | `scripts/test.sh`, `supabase/tests/`, `supabase/tests/shim` | Take as is; rename CarmaCars nouns. |
| 4 | Local stack | site + hub | `web/scripts/local-db.sh`, `l/db/local.ts`, `l/auth/local.ts`, `api/rpc/[fn]`, `i/storage/local.ts` | Take as is; rename CarmaCars nouns. |
| 4 | Seed and fixtures | site + hub | `web/scripts/seed.mjs`, `web/tests/fixtures/` | Take as is; rename CarmaCars nouns. |
| 4 | Test accounts fenced | site + hub | mig `0343_test_accounts_never_credited`, `0440_test_accounts_fenced`, `1831_r35g_test_bookings` | Take as is; rename CarmaCars nouns. |
| 4 | Person roles | site + hub | mig `0470_person_roles` | Take as is; rename CarmaCars nouns. |
| 4 | Account merge | site + hub | mig `0955_r35y_account_merge`, email `renter_accounts_merged` | Take as is; rename CarmaCars nouns. |
| 4 | Newest-first ordering | site + hub | mig `2580_r41_newest_first`, `l/sort.ts`, `f/list-filters` | Take as is; rename CarmaCars nouns. |
| 4 | Live version number | site + hub | mig `2522_r41_live_updates`, `f/live`, `l/poll/poll.ts` | Take as is; rename CarmaCars nouns. |
| 5 | RLS on every table | site + hub | mig `0012_security`, `1600_r35sec_hardening`, `supabase/tests/04_rls.sql`, `99_r35sec_security.sql`, `docs/permissions.md` | Take as is; rename CarmaCars nouns. |
| 5 | Function grants fixed in a test | site + hub | `99_r35sec_security.sql`, mig `2426_r40_policies_audit_grants` | Take as is; rename CarmaCars nouns. |
| 5 | Limited views | site + hub | mig `0012_security`, `docs/permissions.md` | Take as is; rename CarmaCars nouns. |
| 5 | Approval and money-limit guards | site + hub | mig `0012_security`, `0011_status_flows`, `0970_r35z_roles_alerts` | Take as is; rename CarmaCars nouns. |
| 5 | In-window access | site + hub | `docs/permissions.md` s2 | Take as is; rename CarmaCars nouns. |
| 5 | Suspension kills access at once | site + hub | `docs/permissions.md` | Take as is (cross-business); rename CarmaCars nouns. Hub has it (0002 memberships): extend, do not rebuild. |
| 5 | Admin access by allow-listed address | site + hub | mig `0054_admin_access_samples_applications`, `0882_r35t_admin_only` | Take as is; rename CarmaCars nouns. Hub has it (0002 staff): extend, do not rebuild. |
| 5 | Cross-site write guard | site + hub | `l/security/request-guard.ts` | Take as is; rename CarmaCars nouns. |
| 5 | Nonce CSP + security headers | site + hub | `l/security/csp.ts`, `web/custom-worker.ts` | Take as is; rename CarmaCars nouns. |
| 5 | Webhook signature checks | site + hub | `s/stripe-events.ts`, `i/payments/signature.ts`, `l/ses-sns.ts`, `api/webhooks/*` | Take as is; rename CarmaCars nouns. |
| 5 | SSRF guard on partner feeds/photos | site + hub | `ch/11-11-r35-security-audit.md`, `s/drive-import.ts` | Take as is; rename CarmaCars nouns. |
| 5 | Upload hardening | site + hub | `l/file-sniff.ts`, `f/uploads` | Take as is; rename CarmaCars nouns. |
| 5 | Signed file links | site + hub | `i/storage/sign.ts`, `app/d/[token]`, `app/files/[kind]/[key]`, `api/storage/[...key]` | Take as is; rename CarmaCars nouns. |
| 5 | Rate limits | site + hub | mig `0012_security`, `2670_r42_request_failures` | Take as is; rename CarmaCars nouns. Hub has it (0001 rate limits): extend, do not rebuild. |
| 5 | Bot shield + scraper guard + crawl scope | site + hub | `l/edge/{bot-shield,scraper-guard,crawl-scope}.ts`, mig `0324_crawler_guard_greeting`, `ch/10-30-bot-traffic.md`, `ch/11-03-crawl-scope.md` | Take as is; rename CarmaCars nouns. |
| 5 | Turnstile on forms | site + hub | `f/forms/Turnstile.tsx`, `i/turnstile` | Take as is; rename CarmaCars nouns. |
| 5 | Secrets server-side + vault | site + hub | `l/env.ts`, `l/public-env.ts`, `s/crypto.ts` | Take as is; rename CarmaCars nouns. |
| 5 | No personal data in logs/URLs | site + hub | `docs/engineering-rules.md` | Take as is; rename CarmaCars nouns. |
| 5 | Cookie notice and consent record | site + hub | `web/src/components/CookieBanner.tsx`, test `52_cookie_notice_site_health.sql` | Take as is; rename CarmaCars nouns. |
| 5 | Consents ("saved as you type") | site + hub | mig `0004_renters`, `0094_release_3` | Take as is; rename CarmaCars nouns. |
| 5 | Legal texts managed in DB | site + hub | mig `0051_legal_texts_fixes`, `0053_legal_review`, `2560_r41_privacy_marketing`, `f/legal`, `docs/source/website_terms_policies.md`, `/terms`, `/privacy` | Take as is; rename CarmaCars nouns. |
| 5 | CASL implied consent + one-click unsubscribe | site + hub | mig `2520_r41_marketing_everyone`, `2560_r41_privacy_marketing`, `api/unsubscribe`, `/unsubscribe`, `sa/unsubscribe.ts` | Take as is; rename CarmaCars nouns. |
| 5 | Visit summaries retention | site + hub | mig `0118_visitor_history`, `0121_retention_auto_services` | Take as is; rename CarmaCars nouns. |
| 6 | Email + password sign-in and sign-up | site + hub | `/sign-in`, `/create-account`, `/choose-portal`, `l/auth/`, `sa/auth.ts`, mig `0036_sign_in` | Take as is (hub SSO); rename CarmaCars nouns. Hub has it (0003 sessions, 0003 SSO codes): extend, do not rebuild. |
| 6 | Password links | site + hub | `/reset-password`, `/update-password`, `/link-expired`, `s/auth-links.ts`, email `account_password_reset` | Take as is; rename CarmaCars nouns. |
| 6 | Magic links | site + hub | email `account_sign_in_link`, `app/continue`, mig `0090_contact_capture` | Take as is; rename CarmaCars nouns. |
| 6 | One confirmation email per sign-up | site + hub | mig `0045_one_confirmation_email`, `scripts/deploy/auth-templates.mjs`, `/verify` | Take as is; rename CarmaCars nouns. |
| 6 | Google OAuth sign-in | site + hub | `s/oauth-sign-in.ts`, `l/auth/oauth.ts`, `app/auth/{oauth,callback}` | Take as is; rename CarmaCars nouns. |
| 6 | Phone sign-in by SMS code | site + hub | mig `0091_phone_sign_in`, `s/auth-sms.ts`, `api/webhooks/auth-sms`, `sa/phone-auth.ts` | Take as is; rename CarmaCars nouns. |
| 6 | Two-step sign-in (TOTP) | site + hub | `/two-step`, `/two-step/setup`, `l/auth/totp.ts`, `ch/10-21-passwords-cookies-health.md` | Take as is; rename CarmaCars nouns. Hub has it (0003 TOTP): extend, do not rebuild. |
| 6 | Sessions and edge refresh | site + hub | `l/auth/{session-cookie,edge-refresh,jwt-verify}.ts` | Take as is; rename CarmaCars nouns. Hub has it (0003 sessions): extend, do not rebuild. |
| 6 | Security notice emails | site + hub | emails `account_security_notice`, `owner_bank_details_changed` | Take as is; rename CarmaCars nouns. |
| 6 | Change own sign-in email | site + hub | mig `0742_r33h_change_own_email` | Take as is; rename CarmaCars nouns. |
| 6 | Self profile everywhere | site + hub | mig `0812_r34o_self_profile`, `s/self-profile.ts`, `/account/profile`, `/owner/profile`, `/staff/profile`, `/investor/profile`, `/admin/settings/profile` | Take as is; rename CarmaCars nouns. |
| 6 | Phone without SMS (abroad) | site + hub | mig `0843_hotfix_contact_phone` | Take as is; rename CarmaCars nouns. |
| 6 | After-sign-in routing | site + hub | `s/after-sign-in.ts`, `s/portals.ts`, `app/app` | Take as is; rename CarmaCars nouns. |
| 6 | Sign-in settings | site + hub | `s/sign-in-settings.ts` | Take as is; rename CarmaCars nouns. |
| 7 | Role matrix | hub | `docs/permissions.md`, mig `0012_security`, `0197_staff_portal`, `0970_r35z_roles_alerts` | Adapt: Almash Admin + per-business roles. Hub has it (0002 memberships): extend, do not rebuild. |
| 7 | One staff portal, role-based pages | hub | `web/src/app/staff/*` (~110 pages), `f/staff`, `f/shared-pages`, mig `0197_staff_portal`, `0500_consolidation`, `0620_staff_listing_link` | Take as is; rename CarmaCars nouns. Hub has it (portal pages): extend, do not rebuild. |
| 7 | Portal switcher | hub | `app/staff/switch`, `/choose-portal`, `f/access` | Take as is; rename CarmaCars nouns. Hub has it (portal): extend, do not rebuild. |
| 7 | No-access and read-only pages | hub | `/admin/no-access`, `/staff/no-access`, `/investor/no-access`, `/owner/not-an-owner`, `/read-only` | Take as is; rename CarmaCars nouns. |
| 8 | Shared UI kit + tokens | site + hub | `web/src/styles/{ui-kit,tokens}.css`, `web/src/components/ui/`, `docs/style-guide.md`, `/admin/style-guide` | Take as is (source of shared kit); rename CarmaCars nouns. |
| 8 | Portal UI parts | site + hub | `web/src/components/portal-ui/` | Take as is; rename CarmaCars nouns. |
| 8 | App shell and nav | site + hub | `f/app-shell`, `f/portal-nav`, `s/app-shell.ts` | Take as is; rename CarmaCars nouns. |
| 8 | Form guard | site + hub | `web/src/components/FormGuard.tsx`, `l/forms/`, `ch/11-12-r40-forms.md` | Take as is; rename CarmaCars nouns. |
| 8 | Address autofill | site + hub | `f/addresses`, `api/address`, `api/address/place`, `wf/addresses.yml`, `web/scripts/addresses/load.mjs`, mig `2120_r36x_ca_addresses` | Take as is; rename CarmaCars nouns. |
| 8 | Date/range pickers, quick ranges, clock | site + hub | `web/src/components/{DateInput,DateRangePicker,QuickRange}.tsx`, `l/{date-input,dates,clock}.ts`, mig `0189_interview_slots_dst`, `0282_text_quiet_end_clock` | Take as is; rename CarmaCars nouns. |
| 8 | Info tips | site + hub | `web/src/components/InfoTip.tsx`, `f/info`, `ch/11-01-info-tips.md` | Take as is; rename CarmaCars nouns. |
| 8 | Motion and toasts | site + hub | `l/motion.ts`, `f/motion`, `l/toast.ts`, `web/src/components/Skeleton.tsx`, `l/wait-words.ts`, mig `1055_r35s2_alert_pulse` | Take as is; rename CarmaCars nouns. |
| 8 | Accessibility | site + hub | `docs/style-guide.md`, `web/tests/e2e` | Take as is; rename CarmaCars nouns. |
| 8 | Phone-first rule + overflow tool | site + hub | `web/tests/tools/overflow.mjs` | Take as is; rename CarmaCars nouns. |
| 8 | Admin keeps scroll | site + hub | `ch/10-31-admin-keeps-scroll.md`, `l/nav/same-page.ts` | Take as is; rename CarmaCars nouns. |
| 8 | Brand kit | site + hub | `f/brand`, `app/brand/email/[surface]`, `web/scripts/{gen-app-icons,og-image,og-pages}.mjs` | Take as is; rename CarmaCars nouns. |
| 9 | Outbox pattern | site + hub | `supabase/functions/send-outbox`, mig `0018_notifications`, `0023_notification_wiring`, `0670_instant_notifications`, `0827_r34p_notify_speed`, `l/edge/notify-kick.ts` | Take as is; rename CarmaCars nouns. |
| 9 | Notification catalogue | site + hub | `emails/catalogue.json`, mig `0018_notifications`, `0026_reply_to_alignment` | Adapt: same engine, Almash nouns and rules. |
| 9 | Hand-built email templates | site + hub | `emails/{build,check,shots}.mjs`, `emails/src/*`, `web/tests/lint/emails-db.mjs` | Take as is; rename CarmaCars nouns. |
| 9 | Email providers + sender chain | site + hub | `l/{email-ses,email-mail,email-combine}.ts`, `s/email-send.ts`, `i/email`, `docs/email-providers.md`, mig `0222_cloudflare_email`, `0531_email_provider_budgets`, `1750_r35_email_cloudflare_first`, `2570_r41_ses`, `2600_r41_email_route` | Take as is (one SES account, per-brand sending domains); rename CarmaCars nouns. |
| 9 | Daily email cap + capacity | site + hub | mig `0043_email_cap`, `0530_hotfix_load_email_alerts`, `0900_r35v_fewer_repeats`, `1501_r35c_email_capacity` | Take as is (shared budget split per brand); rename CarmaCars nouns. |
| 9 | Bounces and complaints | site + hub | `api/ses/events`, `l/ses-sns.ts`, mig `2630_r42_ses_events` | Take as is; rename CarmaCars nouns. |
| 9 | Email status tracking | site + hub | `api/email-status`, `api/email/send` | Take as is; rename CarmaCars nouns. |
| 9 | Dedupe: one message per moment | site + hub | mig `0270_no_double_texts`, `0535_r27b_texts_emails`, `0900_r35v_fewer_repeats` | Take as is; rename CarmaCars nouns. |
| 9 | Quiet hours (customer texts) | site + hub | mig `0282_text_quiet_end_clock`, `1871_r35gaps4_renter_text_quiet` | Take as is; rename CarmaCars nouns. |
| 9 | Plain staff emails | site + hub | `ch/11-06-plain-staff-emails.md`, mig `0584_owner_debit_amounts` | Take as is; rename CarmaCars nouns. |
| 9 | In-app alerts bell | site + hub | `f/alerts`, `s/alerts.ts`, `api/alerts/{latest,snooze}`, mig `0460_lead_alerts`, `0462_staff_alert_rules`, `0464_r27_alert_wiring`, `0465_staff_alerts_wired`, `docs/alerts/matrix.md`, `/admin/alerts`, `/staff/alerts` | Take as is (cross-business bell); rename CarmaCars nouns. |
| 9 | Customer push topics | site + hub | mig `0463_customer_push_topics` | Take as is; rename CarmaCars nouns. |
| 10 | Quo webhook intake | hub | `api/webhooks/quo`, `f/phone/webhook.ts`, mig `0085_quo_phone`, `0270`, `0535` | Take as is (owns the line); rename CarmaCars nouns. Built at the hub on the one shared number (10b). Hub has it (`/internal/v1/comms/events`): extend, do not rebuild. Replace 0007 menu-digit guess with the database match. |
| 10 | Caller matching | hub | mig `0085_quo_phone` (`app.phone_match`), `0190_quo_contacts_visitor_names` | Take as is (cross-brand match); rename CarmaCars nouns. Built at the hub on the one shared number (10b). Replace 0007 menu-digit guess with the database match. |
| 10 | Caller pop-up (incoming call) | hub | `f/caller/{CallerPopup.tsx,model.ts,caller.css}`, `api/staff/phone`, mig `0800_r34n_caller_popup`, `0970_r35z_roles_alerts`, `ch/11-08-r34-caller-popup.md`, e2e `caller-popup.spec.ts` | Take as is (build: pop-up names the brand); rename CarmaCars nouns. Built at the hub on the one shared number (10b). Hub has it (0007 + pop-up component): extend, do not rebuild. Replace 0007 menu-digit guess with the database match. |
| 10 | Pop-up behaviour | hub | `f/caller/CallerPopup.tsx`, `ch/11-12-r43-call-helper.md` | Take as is; rename CarmaCars nouns. Built at the hub on the one shared number (10b). |
| 10 | Notes box (renter notes) | hub | `f/caller/RenterNotes.tsx`, mig `0800_r34n_caller_popup`, `2320_r37_cs_lead_hold`, `0850_r35r_activity_log` | Take as is (notes tagged with brand); rename CarmaCars nouns. Built at the hub on the one shared number (10b). Hub has it (0007 comms_note): extend, do not rebuild. |
| 10 | Call helper (scripts) | hub | `f/caller/CallHelper.tsx`, `/admin/settings/call-helper`, mig `2720_r43_call_helper`, `2721_r43_call_helper_guides` | Take as is (build: scripts per brand); rename CarmaCars nouns. Built at the hub on the one shared number (10b). Hub has it (0007 brand_script): extend, do not rebuild. |
| 10 | After-call summary | hub | mig `0085_quo_phone`, `1880_r35_call_recordings`, `s/twilio-call.ts`, `i/transcribe`, `api/staff/phone/recording` | Take as is; rename CarmaCars nouns. Built at the hub on the one shared number (10b). |
| 10 | Missed-call handling | hub | mig `0085_quo_phone`, `0950_r35y_sales_leads`, `2321_r37_calls_first`, `1061_r35k_clock_partners_unanswered`, `f/unanswered` | Take as is; rename CarmaCars nouns. Built at the hub on the one shared number (10b). |
| 10 | Texts inbox (Texts and calls) | hub | `f/phone/{PhoneInbox,InboxTabs,PhoneTimeline}.tsx`, `/admin/messages`, `/staff/messages`, mig `0085`, `0500_consolidation` | Take as is (shared inbox); rename CarmaCars nouns. Built at the hub on the one shared number (10b). Hub has it (0007 comms_event + Phone page): extend, do not rebuild. |
| 10 | Transactional texts | hub | mig `0085_quo_phone`, `0213_deposit_link_text`, `f/phone/templates.ts`, `scripts/deploy/quo.mjs` | Take as is; rename CarmaCars nouns. Built at the hub on the one shared number (10b). |
| 10 | Quo contacts sync | hub | `f/phone/quo-contacts.ts`, `api/jobs/phone`, mig `0190_quo_contacts_visitor_names` | Take as is; rename CarmaCars nouns. Built at the hub on the one shared number (10b). |
| 10 | Call and Text buttons via Quo | hub | `f/phone/{QuoButtons.tsx,quo-links.ts}`, mig `0500_consolidation` | Take as is; rename CarmaCars nouns. Built at the hub on the one shared number (10b). |
| 10 | Site Call button (Twilio bridge) | hub | `s/twilio-call.ts`, `f/phone/twilio.ts`, `api/webhooks/twilio/[leg]`, mig `0970_r35z_roles_alerts`, `1880_r35_call_recordings` | Take as is; rename CarmaCars nouns. Built at the hub on the one shared number (10b). |
| 10 | Caller's own mobile | hub | `f/phone/my-number.ts`, mig `2460_r40_caller_mobile`, `2461_r40_calls_guides` | Take as is; rename CarmaCars nouns. Built at the hub on the one shared number (10b). |
| 10 | Number masking for Sales | hub | mig `0970_r35z_roles_alerts` | Take as is; rename CarmaCars nouns. Built at the hub on the one shared number (10b). |
| 10 | Call lanes (Fleet vs CS) | hub | mig `0970_r35z_roles_alerts`, `/staff/fleet/calls` | Adapt: same engine, Almash nouns and rules. Built at the hub on the one shared number (10b). |
| 10 | Lead hold on a call | hub | mig `2320_r37_cs_lead_hold` | Take as is; rename CarmaCars nouns. Built at the hub on the one shared number (10b). |
| 10 | Calls first rule | hub | mig `2321_r37_calls_first` | Take as is; rename CarmaCars nouns. Built at the hub on the one shared number (10b). |
| 10 | Quiet hours on phone | hub | mig `1871`, `1872`, `0466`, `0282` | Take as is; rename CarmaCars nouns. Built at the hub on the one shared number (10b). |
| 12 | First-party beacon | site + hub | `l/track/{emit,shared}.ts`, `api/t`, mig `0060`, `0086`, `0103_live_visitors_heartbeat` | Take as is; rename CarmaCars nouns. |
| 12 | Live visitors | hub | `f/visitors`, `/admin/visitors`, `/staff/visitors`, `/admin/live`, mig `0060`, `0103`, `0190` | Take as is (all sites); rename CarmaCars nouns. |
| 12 | Lead capture from every form | site + hub | `f/capture`, `s/capture.ts`, `api/capture`, mig `0090`, `0344` | Take as is; rename CarmaCars nouns. |
| 12 | Auto leads | site + hub | mig `0741`, `0950`, `2670` | Take as is; rename CarmaCars nouns. |
| 12 | One Sales lead list | hub | `f/sales-leads`, `/admin/sales-leads`, `/staff/sales-leads`, mig `0950` | Take as is; rename CarmaCars nouns. |
| 12 | Unassigned lead alerts | hub | mig `1153` | Take as is; rename CarmaCars nouns. |
| 12 | Whole person on the lead | hub | mig `2411_r40_leads`, `0850_r35r_activity_log`, `f/activity` | Take as is (cross-brand person); rename CarmaCars nouns. |
| 13 | SEO foundation | site | `f/seo`, `web/src/components/{JsonLd,Faq,AnswerBlock,Crumbs}.tsx`, mig `0061_seo`, `docs/blueprint/14-seo.md` | Take as is; rename CarmaCars nouns. |
| 13 | Search terms x places (programmatic) | site | `f/places`, `/car-rental/[slug]/[place]`, mig `0095`, `0098`, `0115`, `0522`, `1102`, `2402` | Take as is (group brand pages); rename CarmaCars nouns. |
| 13 | Places gazetteer pipeline | site | `web/scripts/places/{build,load}.mjs`, `wf/places.yml`, `/place-data`, mig `0095`, `0108` | Take as is; rename CarmaCars nouns. |
| 13 | Region and scope switches | site | mig `2350_r37_seo_market`, `2402_r40_seo_scope`, `2403` | Take as is; rename CarmaCars nouns. |
| 13 | Sitemaps at scale | site | `app/sitemap*.xml`, `app/sitemap-*/*`, `app/sitemap-files/*`, mig `0107`, `0109`, `0110`, `0119`, `0124` | Take as is; rename CarmaCars nouns. |
| 13 | IndexNow + crawl speed | site | mig `0124`, `0220`, `1101` | Take as is; rename CarmaCars nouns. |
| 13 | Search Console API | site | `s/gsc/google.ts`, `api/google/search-console/*`, `api/jobs/gsc`, `web/scripts/gsc*.mjs`, `wf/gsc.yml`, `f/seo/{gsc-sync,actions-model,ActionsView}.ts*`, mig `1860`, `1103`, `2640`, email `staff_seo_digest` | Take as is; rename CarmaCars nouns. |
| 13 | Index coverage tracking | site | mig `0564`, `1103` | Take as is; rename CarmaCars nouns. |
| 13 | SEO admin page | site | `/admin/marketing/seo`, `/staff/marketing/seo`, `sa/seo.ts` | Take as is; rename CarmaCars nouns. |
| 13 | OG images | site | `web/scripts/{og-image,og-pages}.mjs` | Take as is; rename CarmaCars nouns. |
| 13 | llms.txt for AI search | site | `app/llms.txt`, `app/llms-full.txt`, `ch/10-23-ai-search.md` | Take as is; rename CarmaCars nouns. |
| 13 | Redirects | site | `/rent/[hub]`, `l/redirects.test.ts` | Take as is; rename CarmaCars nouns. |
| 13 | SEO audits | site | `web/tests/lint/{seo-audit,linkcheck}.mjs`, `scripts/check-seo-copy.mjs` | Take as is; rename CarmaCars nouns. |
| 13 | Writing kit | site | `f/kit`, `ch/10-24-writing-kit.md` | Take as is; rename CarmaCars nouns. |
| 13 | SEO batches doc | site | `docs/seo-batches.md`, `seo/batches` | Take as is; rename CarmaCars nouns. |
| 14 | Public pages set | site | `web/src/app/{about,how-it-works,faq,contact,requirements,cancellation-policy,...}`, `f/home`, mig `0027_web_app`, `0563_hero_fleet` | Take as is; rename CarmaCars nouns. |
| 14 | Site facts | site | mig `0027` (`public.site_facts`) | Take as is; rename CarmaCars nouns. |
| 14 | Exit intent | site | mig `0101` | Take as is; rename CarmaCars nouns. |
| 14 | Greeting by name | site | mig `0324`, `ch/11-06-greeting-name.md` | Take as is; rename CarmaCars nouns. |
| 14 | PWA manifest + install | site | `app/manifest.webmanifest`, `app/app` | Take as is; rename CarmaCars nouns. |
| 26 | To do (tasks) | hub | `/admin/tasks`, `/staff/tasks/[id]`, mig `0020`, `0235`, `0320`, `0325` | Take as is (combined To do); rename CarmaCars nouns. Hub has it (0006 jobs + To-dos page): extend, do not rebuild. |
| 26 | Unanswered | hub | `f/unanswered`, `/admin/unanswered`, mig `1061`, `2321` | Take as is; rename CarmaCars nouns. |
| 26 | Activity log | hub | `f/activity`, `api/staff/activity`, mig `0850` | Take as is; rename CarmaCars nouns. Hub has it (Activity page): extend, do not rebuild. |
| 26 | Admin logs | hub | `/admin/logs` | Take as is; rename CarmaCars nouns. |
| 26 | Bug reports | hub | `f/bug-report`, `api/bug-report`, `/admin/bug-reports`, `/staff/bug-reports`, mig `2340` | Take as is; rename CarmaCars nouns. |
| 28 | E2E (Playwright) | site + hub | `web/tests/e2e/`, `web/playwright.config.ts` | Take as is; rename CarmaCars nouns. |
| 28 | Crawl as every role | site + hub | `web/tests/lint/{crawl,crawl-roles}.mjs` | Take as is; rename CarmaCars nouns. |
| 28 | Unit tests (Vitest) | site + hub | `**/*.test.ts` | Take as is; rename CarmaCars nouns. |
| 28 | Lighthouse | site + hub | `web/tests/lint/lighthouse.mjs` | Take as is; rename CarmaCars nouns. |
| 28 | Link check, SEO audit, copy lint, email DB check | site + hub | `web/tests/lint/*` | Take as is; rename CarmaCars nouns. |
| 28 | Screenshot + overflow tools | site + hub | `web/tests/tools/{shots,overflow}.mjs` | Take as is; rename CarmaCars nouns. |
| 28 | Flaky = failure, no focused tests | site + hub | `docs/engineering-rules.md` | Take as is; rename CarmaCars nouns. |
| 28 | Test data rules | site + hub | `web/tests/fixtures/` | Take as is; rename CarmaCars nouns. |
| 29 | Tasks close themselves | hub | mig `0235` | Take as is; rename CarmaCars nouns. |
| 29 | Email provider fallback | hub | mig `2570`, `2600` | Take as is; rename CarmaCars nouns. |
| 29 | SES suppression | hub | mig `2630` | Take as is; rename CarmaCars nouns. |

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

| § | Inventory row | Where | Copy from CarmaCars | Change |
|---|---|---|---|---|
| 3 | Self-heal that learns | site + hub | `wf/self-heal.yml`, `.github/self-heal/{heal.mjs,runbook.json}`, `l/self-heal/decide.ts`, `docs/runbook-outage.md` | Take as is; rename CarmaCars nouns. |
| 3 | VPS health probe | site + hub | `wf/vps-health.yml`, `infra/vps/health/`, `infra/vps/bin/health-local` | Take as is; rename CarmaCars nouns. |
| 3 | In-database site health + uptime | site + hub | mig `0062_calendar_sync_recovery_uptime`, `0075_site_health_quiet`, `0104_audit3_fixes`; emails `staff_site_alert`, `staff_site_recovered`, `staff_job_failed` | Take as is; rename CarmaCars nouns. |
| 5 | View-as (read-only) | site + hub | `l/security/view-as-guard.ts`, `s/view-as.ts`, `api/view-as/{start,exit}`, mig `0036_sign_in`, `2425_r40_view_as_unonboarded_field`, `/read-only` | Take as is; rename CarmaCars nouns. |
| 5 | Forced acceptance of updated terms | site + hub | mig `0721_updated_terms_acceptance`, `f/terms`, `s/terms.ts`, `/admin/settings/terms` | Take as is; rename CarmaCars nouns. |
| 5 | Account deletion | site + hub | `sa/account-deletion.ts`, mig `0390_native_apps`, `0391_native_apps_guides` | Take as is; rename CarmaCars nouns. |
| 7 | Admin portal | hub | `web/src/app/admin/*` (~140 pages), `f/admin`, mig `0030_admin_portal`, `0157_admin_portal_design`, `0500_consolidation`, `ch/11-05-fewer-pages.md` | Take as is (combined portal); rename CarmaCars nouns. Hub has it (portal pages): extend, do not rebuild. |
| 7 | Partner portal (no sign-in key link) | hub | `/partners/portal/[id]/[key]`, `app/partner-widget/[partner]`, `app/partner-feed/[partner]`, `s/referral/portal.ts` | Adapt: same engine, Almash nouns and rules. |
| 7 | Portal design revamps | hub | `ch/11-06-portals-revamp.md`, `ch/11-07-simple-portals.md`, mig `0600_r31_simple_guides` | Take as is; rename CarmaCars nouns. |
| 8 | Site search (header) | site + hub | `f/search`, `api/search/{index,mine}`, mig `0561_site_search`, `/admin/search` | Take as is (cross-business); rename CarmaCars nouns. |
| 8 | XLSX/CSV/ZIP export | site + hub | `l/xlsx.ts`, `l/zip.ts`, `app/admin/reports/export`, `api/payments/export` | Take as is; rename CarmaCars nouns. |
| 8 | PDF generation | site + hub | `s/pdf-jobs.ts`, `api/jobs/pdf`, mig `0032_pipeline_documents` | Take as is; rename CarmaCars nouns. |
| 9 | Email volume pacing | site + hub | mig `0583_email_volume`, `ch/11-06-email-volume.md` | Take as is; rename CarmaCars nouns. |
| 9 | Limit-reached falls back to text | site + hub | mig `0212_email_limit_texts` | Take as is; rename CarmaCars nouns. |
| 9 | Inbound email | site + hub | `infra/cloudflare/email-forwarder/worker.js`, `l/platform/inbound-email.ts`, `api/inbound/{ask,turo}` | Take as is; rename CarmaCars nouns. |
| 9 | Email aliases and reply-to desks | site + hub | `docs/email-aliases.md`, mig `0026_reply_to_alignment` | Adapt: per-brand desks. |
| 9 | Text alerts (customer choice) | site + hub | mig `0096_text_alerts`, `sa/notify-channel.ts`, `/account/notifications`, `/owner/notifications` | Take as is; rename CarmaCars nouns. |
| 9 | Staff quiet hours + focus mode | site + hub | mig `0466_staff_alerts_features`, `1872_r35gaps4_staff_quiet_texts_emails` | Take as is; rename CarmaCars nouns. |
| 9 | Staff digests | site + hub | emails `staff_digest_*`, `staff_weekly_summary`, `emails/src/emails/_digest.mjs`, `f/notifications`, mig `0583_email_volume` | Take as is (cross-business digest); rename CarmaCars nouns. |
| 9 | Web push + native push | site + hub | `f/push`, `l/push/{webpush,fcm}.ts`, `s/push.ts`, `api/jobs/push`, mig `0300_push_notifications`, `0463_customer_push_topics`, `0523_alert_prompts_app_links`, `scripts/deploy/vapid.sh` | Take as is; rename CarmaCars nouns. |
| 9 | Reminders engine | site + hub | mig `0181_no_evening_reminder`, `0199_interview_reminder_text_only`, `2590_r41_reminders` | Take as is; rename CarmaCars nouns. |
| 9 | Calendar invites (ICS) | site + hub | `api/booking-ics/[token]`, `api/townhall-ics`, `api/ical/[token]` | Take as is; rename CarmaCars nouns. |
| 9 | Guide/guides links in emails | site + hub | mig `0681_licence_link_emails` | Take as is; rename CarmaCars nouns. |
| 10 | Email the customer from the portal | hub | `f/messages`, mig `0187_portal_emails_deposits`, emails `renter_staff_message`, `insurance_staff_message` | Take as is; rename CarmaCars nouns. Built at the hub on the one shared number (10b). |
| 12 | Visitor signals (29 rules) | hub | mig `0086_live_visitor_signals`, `/admin/live/signals` | Take as is; rename CarmaCars nouns. |
| 12 | Booking likelihood score | hub | mig `0086`, `0460` | Take as is; rename CarmaCars nouns. |
| 12 | Signal alerts on their own | hub | mig `0814_r34o_signal_alerts` | Take as is; rename CarmaCars nouns. |
| 12 | One-click visitor actions | hub | mig `0086` | Take as is; rename CarmaCars nouns. |
| 12 | Visitor history | hub | `/admin/live/history`, mig `0118`, `0121` | Take as is; rename CarmaCars nouns. |
| 12 | Live map | hub | `f/live-map`, `/admin/live-map`, `api/staff/live-map`, `web/scripts/live-map/`, mig `0242`, `0311`, `1064`, `1080` | Take as is (all brands on one map); rename CarmaCars nouns. |
| 12 | Claims with timers | hub | mig `0950`, `0177` | Take as is; rename CarmaCars nouns. |
| 12 | Open pool (no auto-assign) | hub | mig `1152`, `2428` | Take as is; rename CarmaCars nouns. |
| 12 | Bulk assignment | hub | mig `2411_r40_leads` | Take as is; rename CarmaCars nouns. |
| 12 | Outcomes + attribution | hub | mig `0950`, `0057` | Take as is; rename CarmaCars nouns. |
| 12 | Person signals timeline | hub | mig `2411_r40_leads` | Take as is; rename CarmaCars nouns. |
| 12 | Lead intent score | hub | mig `1506`, `1703`, `f/intent` | Take as is; rename CarmaCars nouns. |
| 12 | Lead alerts | hub | mig `0460`, `0461` | Take as is; rename CarmaCars nouns. |
| 12 | Risk-style flags (existing) | hub | `f/licence/LicenceChecks.tsx`, mig `2300`, `0230`, `0155`, `0040`, `0441` | Take as is (build one risk panel); rename CarmaCars nouns. |
| 12 | Sales dashboard + leaderboard | hub | `f/sales-leads/SalesDashboard.tsx`, `f/townhall/Townhall.tsx`, mig `0950`, `0970` | Take as is; rename CarmaCars nouns. |
| 12 | Sales work modes | hub | mig `0174`, `1106`, `1107`, `/staff/sales-start` | Take as is; rename CarmaCars nouns. |
| 12 | Sales tracking + first reply target | hub | mig `0057`, `0177`, `0184`, `api/staff/request-claim` | Take as is; rename CarmaCars nouns. |
| 12 | No credit for support | hub | mig `2330` | Take as is; rename CarmaCars nouns. |
| 12 | Staff gamification (what exists) | hub | see section 20 | Take as is (build points/challenges new); rename CarmaCars nouns. |
| 12 | Partner CRM sync | hub | `f/partner-crm`, `i/crm`, `api/jobs/partner-crm`, mig `0147` | Adapt: same engine, Almash nouns and rules. |
| 12 | Request-failure follow-up | hub | mig `2670`, `2671` | Take as is; rename CarmaCars nouns. |
| 26 | Guided actions | hub | `sa/guided.ts`, mig `0078`, `ch/10-21-guided-actions.md` | Take as is; rename CarmaCars nouns. |
| 26 | Approvals | hub | email `staff_approval_needed`, mig `0012` | Take as is; rename CarmaCars nouns. |
| 26 | "Stuck?" help | hub | `f/help`, `api/help`, mig `0510` | Take as is; rename CarmaCars nouns. |
| 26 | User guides that update themselves | hub | `f/guides`, `s/guides.ts`, `docs/guides/{content,src,pdf,portal-facts.md}`, `web/scripts/{guide-*,guides-pdf,seed-guides,portal-facts}.mjs`, `wf/guides.yml`, `guides-pdf.yml`, `api/jobs/guide-*`, `app/guide-pdf/[portal]`, `/admin/settings/guides`, mig `0044`, `0049`, `0050`, `0055`, `0059`, `0168` | Take as is; rename CarmaCars nouns. |
| 26 | View-as and portals list | hub | `/admin/portals` | Take as is; rename CarmaCars nouns. |
| 26 | Admin overview | hub | `/admin/overview` | Take as is; rename CarmaCars nouns. |
| 26 | New-request pulse | hub | mig `1055` | Take as is; rename CarmaCars nouns. |
| 29 | VPS health (5 min) | hub | `wf/vps-health.yml`, `infra/vps/health/` | Take as is; rename CarmaCars nouns. |
| 29 | In-DB site check + job failure email | hub | mig `0062`, `0075`, `0104` | Take as is; rename CarmaCars nouns. |
| 29 | Account merge | hub | mig `0955` | Take as is; rename CarmaCars nouns. |

## R3. People: hiring, academy, time, pay

**Goal.** Every VA and staff member across businesses is hired, trained, timed and paid in one place.

**Size.** L: about 10 hub migrations, 3 sessions.

**Build.**

- One careers hub with brand tags, scoring, interviews (Meet, AI), one-step hire, onboarding gate with staff agreements.
- Academy with a shared core path plus brand paths, guides on the site, townhall with reminders, schedules, clock and breaks, KPIs, payroll, commissions, staff points and challenges (new build), team messages.
- One staff app (Capacitor) for all brands.

**What changes for Almash.**

- Hiring exists in the hub (0002); extend it, do not rebuild it.

**Acceptance (each is a test or a command).**

- [ ] An applicant for a CleanGuys role is visible to CleanGuys Admin and the owner only.
- [ ] Payroll for a VA working two businesses splits hours by business and totals to the cent.
- [ ] One combined CI run is green (text, lint, types, migrations, schema marker, unit, DB, build, smoke, contract test, e2e 375/1440 with axe, audit); post-deploy live check green; release notes and change records written; knowledge base updated.

**Emails to copy.** `applicant_received`, `applicant_confirm`, `applicant_unconfirmed`, `applicant_invited`, `applicant_booked`, `applicant_reminder`, `applicant_new_times`, `applicant_no_show`, `applicant_cancelled`, `applicant_declined`, `applicant_hired`, `applicant_referred`, `applicant_ai_interview`, `applicant_ai_interview_sorry`, `staff_pay_statement`, `staff_team_group`, `staff_inactivity_warning`.

**Inventory rows.**

| § | Inventory row | Where | Copy from CarmaCars | Change |
|---|---|---|---|---|
| 6 | Native app links | site + hub | `api/app-links/{apple,android}` | Take as is; rename CarmaCars nouns. |
| 14 | Guides on the public site | site | `/guides`, `/guides/[slug]` | Take as is; rename CarmaCars nouns. |
| 20 | Daily checks | site + hub | `/staff/checks`, mig `0006` | Take as is; rename CarmaCars nouns. |
| 20 | Field shifts and picker | site + hub | `f/staff-schedule`, `/staff/field/shifts`, mig `0931`, `1770`, `2250` | Take as is; rename CarmaCars nouns. |
| 20 | Clock in/out with location | site + hub | `f/staff-clock`, mig `0881`, `1061` | Take as is; rename CarmaCars nouns. |
| 20 | Field pay and spending | site + hub | `f/field-pay`, `s/field-finance.ts`, `/admin/money/field-pay`, `/staff/field-spending`, mig `0151`, `0165` | Take as is; rename CarmaCars nouns. |
| 21 | Drive photo import | site + hub | `s/drive-import.ts`, `api/jobs/drive-import`, `/admin/vehicles/import-photos`, mig `0760` | Take as is; rename CarmaCars nouns. |
| 25 | Careers site + applications | hub | `/careers`, `/careers/[slug]/apply`, `f/careers`, `s/careers.ts`, mig `0173`, `0179`, `0180`, `0219`, `1067`, `docs/source/va_hiring_package.md` | Take as is (one hiring hub); rename CarmaCars nouns. Hub has it (0002 hiring + Hiring page): extend, do not rebuild. |
| 25 | Scoring and stages | hub | `/admin/hiring`, `sa/hiring.ts`, mig `0173`, `0226`, emails `applicant_*` | Take as is; rename CarmaCars nouns. |
| 25 | Interview booking | hub | `/careers/book/[token]`, `/careers/book/[token]/confirm`, mig `0179`, `0189`, `0199`, `0211`, `0229`, `1068`, `2590` | Take as is; rename CarmaCars nouns. |
| 25 | Google Meet interviews | hub | `f/meet`, `s/meet/google.ts`, `api/google/calendar/*`, `api/jobs/meet`, mig `2303` | Take as is; rename CarmaCars nouns. |
| 25 | AI interviews | hub | `/careers/interview/[token]`, `s/interviews.ts`, `api/jobs/interviews`, mig `0380`, `0585`, `2590`, `2672`, `2680`, `2695`, `ch/11-06-interview-microphone.md` | Take as is; rename CarmaCars nouns. |
| 25 | One-step Hire | hub | `s/hire.ts`, `s/invite.ts`, mig `0730`, `0970` | Take as is; rename CarmaCars nouns. |
| 25 | Staff onboarding gate | hub | `f/staff-onboarding`, `/staff/welcome`, `sa/welcome.ts`, mig `1060`, `1151`, `1154`, `2251`, `2373`, `2470`, email `staff_agreement_reminder` | Take as is; rename CarmaCars nouns. |
| 25 | Academy | hub | `f/academy`, `s/academy.ts`, `/admin/academy`, `/staff/academy`, `api/academy/video`, mig `0207`, `0208`, `0731`, `0802`, `0840`, `0842`, `2301`, `2151` | Take as is (core + brand paths); rename CarmaCars nouns. |
| 25 | Townhall | hub | `f/townhall`, `/admin/townhall`, `/staff/townhall`, `api/townhall-ics`, `api/townhall-join`, mig `1062`, `1068`, `1505`, `2590` | Take as is (group townhall, per-brand slides); rename CarmaCars nouns. |
| 25 | Schedules | hub | `f/staff-schedule`, `/admin/schedules`, `/staff/schedule`, mig `1502`, `2250` | Take as is; rename CarmaCars nouns. |
| 25 | Clock, breaks, inactivity | hub | `f/staff-clock`, `/admin/timesheet`, `/staff/timesheet`, `/staff/hours`, mig `1061`, `1800`, email `staff_inactivity_warning` | Take as is; rename CarmaCars nouns. |
| 25 | Role KPIs + scorecards | hub | `f/kpis`, `/admin/kpis`, `/staff/scorecard`, `/admin/staff/[id]/scorecard`, mig `1504` | Take as is; rename CarmaCars nouns. |
| 25 | Payroll | hub | `f/payroll`, `/staff/payroll`, `sa/staff-pay.ts`, mig `0931`, `1503`, email `staff_pay_statement` | Take as is (group payroll); rename CarmaCars nouns. |
| 25 | Commissions | hub | `/admin/money/commissions`, `/staff/my-sales`, mig `0058`, `0059`, `0340`, `1109`, `2330`, emails `staff_commission_*` | Take as is; rename CarmaCars nouns. |
| 25 | Staff gamification | hub | `f/sales-leads/SalesDashboard.tsx`, `f/kpis` | Take as is (add points/challenges); rename CarmaCars nouns. |
| 25 | Team group messages | hub | email `staff_team_group` | Take as is; rename CarmaCars nouns. |
| 25 | Staff list and per-person pages | hub | `/admin/staff`, `/admin/staff/[id]/sales` | Take as is; rename CarmaCars nouns. Hub has it (Staff and People pages): extend, do not rebuild. |
| 25 | Who has not signed | hub | `f/manual` | Take as is; rename CarmaCars nouns. |
| 27 | Store app (Capacitor) | hub | `apps/carmacars/`, `wf/apps.yml`, `docs/apps/`, `l/native/`, mig `0390` | Adapt: one staff app for all brands. |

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

| § | Inventory row | Where | Copy from CarmaCars | Change |
|---|---|---|---|---|
| 7 | Investor portal | hub | `web/src/app/investor/*`, `f/investor`, mig `0031_staff_investor_portals`, `0150_owner_investor_portal_design` | Take as is (group investors); rename CarmaCars nouns. |
| 13 | Investor search traction | site | mig `1507` | Take as is; rename CarmaCars nouns. |
| 14 | Referral/partner links | site | `app/r/[code]`, `app/p/[code]/[slug]` | Take as is; rename CarmaCars nouns. |
| 16 | Drafts (finish later) | site + hub | mig `0148` | Take as is; rename CarmaCars nouns. |
| 16 | Tax rules | site + hub | mig `0112`, `0175`, `0873`, `1105` | Take as is; rename CarmaCars nouns. |
| 16 | Secondary contact | site + hub | mig `1302` | Take as is; rename CarmaCars nouns. |
| 16 | Wallet + calendar link | site + hub | `f/wallet`, `s/wallet.ts`, `app/account/bookings/[number]/wallet`, mig `0215` | Take as is; rename CarmaCars nouns. |
| 17 | Stripe payments | site + hub | `i/payments/stripe.ts`, `s/pay-card.ts`, `/account/bookings/[number]/pay`, `s/stripe-events.ts`, `api/webhooks/stripe` | Take as is; rename CarmaCars nouns. |
| 17 | Pay links | site + hub | `/pay/[token]`, `s/{paylink,pay-token}.ts`, mig `0260` | Take as is; rename CarmaCars nouns. |
| 17 | One card charge | site + hub | mig `0680` | Take as is; rename CarmaCars nouns. |
| 17 | Sign and pay on one page | site + hub | mig `0185`, `0750` | Take as is; rename CarmaCars nouns. |
| 17 | Card payments outside + Stripe link | site + hub | mig `0201`, `1081` | Take as is; rename CarmaCars nouns. |
| 17 | Manual payments (cash, e-Transfer) | site + hub | mig `0044`, `0970`, `sa/manual-records.ts` | Take as is; rename CarmaCars nouns. |
| 17 | Payments view (Finance) | site + hub | `/admin/payments`, `/staff/payments`, `f/money`, `api/payments/export`, mig `0151` | Take as is; rename CarmaCars nouns. |
| 17 | Refunds and disputes | site + hub | mig `0005`, `0032`, `s/agreements/dispute-pack.ts`, email `renter_refund_issued`, `staff_dispute_opened` | Take as is; rename CarmaCars nouns. |
| 17 | Balance overdue chase | site + hub | email `renter_balance_overdue` | Take as is; rename CarmaCars nouns. |
| 17 | Dev fake payments | site + hub | `api/dev/fake-payments`, `i/payments/fake.ts` | Take as is; rename CarmaCars nouns. |
| 18 | In-house e-signature everywhere | site + hub | `f/signing`, `s/signing/{certified,content,prepare}.ts`, `api/sign/prepare`, mig `0154`, `0186`, `0193`, `0720`, `0790` | Take as is; rename CarmaCars nouns. |
| 18 | Sign links and sign-now | site + hub | `/sign/agreement/[token]`, `/sign/driver/[token]`, `/sign/owner/[token]`, `/admin/bookings/[number]/sign-now`, `s/sign-requests.ts` | Take as is; rename CarmaCars nouns. |
| 18 | Agreement generation, versions, wording per booking | site + hub | `s/agreements/{bundle,versions}.ts`, `s/agreement-auto.ts`, `api/jobs/agreements`, `api/agreement-version/[token]/[which]`, mig `0154`, `0178`, `0198`, `0542` | Take as is; rename CarmaCars nouns. |
| 18 | Staff agreements auto | site + hub | `f/person-agreements`, `s/staff-agreement-auto.ts`, `web/scripts/gen-person-agreements.mjs`, mig `1060`, `2470`, `docs/source/va_agreement.md` | Take as is; rename CarmaCars nouns. |
| 18 | Paper signature fallback (refused) | site + hub | mig `0044`, `0790` | Take as is; rename CarmaCars nouns. |
| 18 | Document store | site + hub | `f/documents`, `s/files.ts`, `app/*/documents/[id]`, mig `0001`, `0032`, emails `owner_document_due`, `staff_expiry_watch` | Take as is; rename CarmaCars nouns. |
| 18 | Government forms filler | site + hub | `f/official-forms`, `s/government-forms.ts`, `web/scripts/forms-*.mjs`, `wf/forms-fetch.yml`, `docs/forms/official-forms.json`, mig `0047`, `0122`, `0822`, `0870`, `1000` | Adapt: corporate filings. |
| 18 | Forms drafts | site + hub | mig `0022`, `0094` | Take as is; rename CarmaCars nouns. |
| 18 | Legal texts for lawyer | site + hub | mig `0051`, `0053` | Take as is; rename CarmaCars nouns. |
| 19 | ID/licence upload + read | site + hub | `f/licence`, `s/licence-read.ts`, `sa/driver-licence.ts`, `/account/bookings/[number]/verify`, mig `0602` | Adapt: hub KYC. |
| 19 | Identity review queue | site + hub | `/staff/verify/[number]`, mig `0162`, `0169`, `0780`, emails `renter_identity_*`, `staff_identity_review` | Adapt: same engine, Almash nouns and rules. |
| 22 | Company monthly statement | site + hub | `/admin/reports`, `/admin/money`, mig `0037`, `docs/source/owner_billing_spec.md` | Take as is; rename CarmaCars nouns. |
| 22 | Reconciliation | site + hub | `s/money-steps.ts`, `/admin/reconciliation`, `/staff/reconciliation` | Take as is; rename CarmaCars nouns. |
| 22 | Expenses | site + hub | `/admin/expenses` | Take as is; rename CarmaCars nouns. |
| 22 | Kickbacks and repair costs in profit | site + hub | `/admin/money/kickbacks`, `api/staff/profit-extras`, mig `0581` | Take as is; rename CarmaCars nouns. |
| 22 | Customer invoices | site + hub | `/admin/invoices/new`, mig `1108` | Take as is; rename CarmaCars nouns. |
| 22 | Partner invoices | site + hub | `f/partner-invoices`, `api/partner-invoice/[token]`, `api/staff/partner-invoice`, mig `0547`, email `partner_invoice` | Adapt: same engine, Almash nouns and rules. |
| 22 | Finance model sheets | site + hub | `f/finance-model`, `s/finance-model.ts`, `/admin/money/model`, `app/admin/money/model/excel`, mig `0420` | Take as is; rename CarmaCars nouns. |
| 23 | Investor register + contracts | hub | `/admin/investors`, mig `0010`, `0210`, `docs/source/v2_investment.md`, emails `investor_*` | Take as is; rename CarmaCars nouns. |
| 23 | Investor deck | hub | `f/deck`, `/investor/deck`, `/admin/investors/deck`, mig `0083`, `0851` | Take as is; rename CarmaCars nouns. |
| 23 | Live model sheets | hub | `f/investor-model`, `s/investor-model.ts`, `/investor/model`, mig `0420`, `1850` | Take as is; rename CarmaCars nouns. |
| 23 | Investor statements + docs + signing | hub | `/investor/statements`, `/investor/sign`, `app/investor/statements/year/[year]` | Take as is; rename CarmaCars nouns. |
| 23 | Investor updates | hub | `/investor/updates`, mig `0580` | Take as is; rename CarmaCars nouns. |
| 24 | Referral partners | site + hub | `f/referral`, `f/referral-agreement`, `/admin/referral-partners`, `app/admin/referral-partners/[id]/flyer`, `/partners/body-shops`, `/partners/tow-trucks`, mig `0164`, `2361`, `2424` | Take as is; rename CarmaCars nouns. |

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

| § | Inventory row | Where | Copy from CarmaCars | Change |
|---|---|---|---|---|
| 6 | OAuth server + MCP connector | site + hub | `api/oauth/*`, `/oauth/authorize`, `api/mcp`, `f/api-access`, mig `0562_api_access`, `0732_connector_admin_actions`, `0810_r34o_book_now_connector`, `1156_r35g_connector_admin_ops`, `1873_r35gaps4_connector_claim_files` | Take as is (hub connector across businesses); rename CarmaCars nouns. |
| 6 | API keys (bearer) | site + hub | mig `0562_api_access`, `sa/api-access.ts` | Take as is; rename CarmaCars nouns. |
| 9 | Comeback emails | site + hub | emails `renter_comeback_1w`, `renter_comeback_1m` | Take as is; rename CarmaCars nouns. |
| 10 | Live chat | hub | `f/chat`, `s/chat.ts`, `api/chat`, mig `0060_live_visitors_chat`, `0100_games3_chat_greeting`, `0370_live_chat_ai_autoclose`, email `renter_chat_transcript`, `staff_chat_waiting` | Take as is; rename CarmaCars nouns. Built at the hub on the one shared number (10b). |
| 10 | Meta messaging (Messenger, Instagram, WhatsApp) | hub | `i/meta-messaging.ts`, `api/webhooks/meta`, mig `2110_r36x_auto_replies` | Take as is; rename CarmaCars nouns. Built at the hub on the one shared number (10b). |
| 10 | AI auto-replies on all channels | hub | `f/auto-reply/{faq.ts,AutoReplies.tsx}`, `s/auto-reply.ts`, `api/inbound/ask`, mig `2110_r36x_auto_replies`, `2515_r40_go_live_settings` | Take as is; rename CarmaCars nouns. Built at the hub on the one shared number (10b). |
| 11 | LLM adapter (Workers AI) + fake | hub | `i/llm/{workers-ai,fake,index}.ts` | Take as is; rename CarmaCars nouns. |
| 11 | AI budget by feature | hub | mig `0133_ai_budget_and_assistant_tools`, `i/ai/{guard,paused}.ts` | Take as is; rename CarmaCars nouns. |
| 11 | Staff assistant (floating) | hub | `f/assistant`, `s/assistant.ts`, `api/staff/assistant`, mig `0080`, `0133`, `0810` | Take as is; rename CarmaCars nouns. |
| 11 | Claude connector (MCP) | hub | `api/mcp`, mig `0562`, `0732`, `0810`, `1156`, `1873` | Take as is; rename CarmaCars nouns. |
| 11 | AI chat answers | hub | `s/chat.ts`, mig `0370` | Take as is; rename CarmaCars nouns. |
| 11 | AI auto-replies | hub | `s/auto-reply.ts` | Take as is; rename CarmaCars nouns. |
| 11 | AI lead intent reading | hub | `s/intent-ai.ts`, mig `1506_r35c_lead_intent`, `1703_r35fix_intent_channels` | Take as is; rename CarmaCars nouns. |
| 11 | Call transcription + summaries | hub | `i/transcribe/workers-ai.ts`, mig `1880` | Take as is; rename CarmaCars nouns. |
| 11 | AI interview scoring | hub | `s/interviews.ts`, `api/careers/interview/[token]`, mig `0380`, `0585`, `2590`, `2672`, `2680`, `2695` | Take as is; rename CarmaCars nouns. |
| 11 | Vision: document/permit/licence reading | hub | `i/vision/{gemini,workers-ai}.ts`, `s/licence-read.ts`, `api/permit/read`, `api/vin/read`, `api/staff/vision`, mig `0290`, `0602`, `0042` | Take as is (ID read for hub KYC); rename CarmaCars nouns. |
| 11 | AI social video | hub | `f/social/video.ts`, `api/social/video`, mig `2210` | Take as is; rename CarmaCars nouns. |
| 11 | AI SEO writing queue | hub | `web/scripts/seo-queue.mjs`, `wf/seo-queue.yml`, `s/seo-job.ts`, mig `1860_r35g3_seo_loop` | Take as is; rename CarmaCars nouns. |
| 11 | AI guide rewrite | hub | `api/jobs/guide-rewrite` | Take as is; rename CarmaCars nouns. |
| 13 | Page families | site | `f/{events,airports,rent-vs-own}`, `/events`, `/airport-car-rental`, `/body-shop`, `/detailing`, mig `2003`, `0121`, `0123` | Adapt: same engine, Almash nouns and rules. |
| 13 | Longer pages from real data | site | mig `1100_r35m_seo_depth`, `2000_r36s_positive_copy_demand_steer` | Take as is; rename CarmaCars nouns. |
| 13 | Languages (18) | site | `/[lang]/*`, `f/i18n`, `web/scripts/seo-i18n.mjs`, `wf/seo-i18n.yml`, mig `2004`, `2302` | Take as is; rename CarmaCars nouns. |
| 13 | Reviews on SEO pages | site | mig `2002_r36s_reviews_everywhere`, `web/src/components/Reviews.tsx` | Take as is; rename CarmaCars nouns. |
| 14 | Discount games (customer) | site | `f/games`, `api/games`, mig `0069`, `0081`, `0100`, `0101`, `0170`, `0171`, `0172`, `0176`, `0353`, emails `renter_game_code*`, `/staff/game-leads` | Adapt: same engine, Almash nouns and rules. |
| 15 | Email campaigns | site | `f/marketing-emails`, `/admin/marketing/emails`, `/staff/marketing/emails`, mig `2520`, `2521`, emails `marketing_weekly`, `marketing_new_vehicle` | Take as is; rename CarmaCars nouns. |
| 15 | Social scheduler | site | `f/social/SocialQueue.tsx`, `/admin/marketing/social`, `/admin/settings/meta-publishing`, `i/meta.ts`, mig `2220` | Take as is; rename CarmaCars nouns. |
| 15 | Short social video | site | `f/social/ShortVideo.tsx`, mig `2210` | Take as is; rename CarmaCars nouns. |
| 15 | Advertising automation | site | `f/ads`, `s/ads.ts`, `api/jobs/ads`, `/admin/marketing/ads`, `/admin/marketing/recruit`, mig `0167`, email `owner_recruit_outreach` | Take as is; rename CarmaCars nouns. |
| 15 | "How did you hear about us?" | site | mig `0410`, `/admin/marketing/report` | Take as is; rename CarmaCars nouns. |
| 15 | Marketplace/directory sign-ups | site | `/admin/marketing/listings` | Adapt: same engine, Almash nouns and rules. |
| 15 | Promo codes + expiry | site | mig `0161`, emails `renter_promo_expiry_*` | Take as is; rename CarmaCars nouns. |
| 15 | My discounts | site | mig `2423`, `/account/rewards` | Take as is; rename CarmaCars nouns. |
| 15 | Rewards (loyalty) | site | `f/rewards`, `sa/rewards.ts`, `/admin/settings/rewards`, `app/account/rewards/follow/[platform]`, mig `0214`, `1305`, `2421`, email `renter_rewards_expiring` | Adapt: cross-brand points. |
| 15 | Reviews: requests | site | `f/reviews`, `api/jobs/reviews`, `/review/[token]`, mig `0146`, `1870`, emails `renter_review_*` | Take as is; rename CarmaCars nouns. |
| 15 | Reviews: Google sync + outside reviews | site | `s/reviews/google.ts`, `api/google/reviews/*`, `sa/outside-reviews.ts`, `api/review-photo`, mig `2002`, `/admin/reviews`, `/staff/reviews` | Take as is; rename CarmaCars nouns. |
| 15 | Review helper for staff | site | `sa/review-helper.ts`, `/staff/review-requests`, `/staff/review/[number]` | Take as is; rename CarmaCars nouns. |
| 15 | Event pages for marketing | site | `/admin/marketing/events` | Adapt: same engine, Almash nouns and rules. |
| 15 | Investor video | site | `web/scripts/investor-video/`, `wf/investor-video.yml`, `docs/investor-video/` | Take as is; rename CarmaCars nouns. |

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

| § | Inventory row | Where | Copy from CarmaCars | Change |
|---|---|---|---|---|
| 1 | Cloudflare Worker target (OpenNext) | site + hub | `web/custom-worker.ts`, `web/wrangler.jsonc`, `web/open-next.config.ts`, `scripts/deploy/{cloudflare.sh,wrangler-config.mjs,keep-assets.mjs,open-next/}` | Take as is; rename CarmaCars nouns. |
| 1 | Dual hosting switch | site + hub | `l/platform/runtime.ts`, `docs/hosting/off-cloudflare.md` | Take as is; rename CarmaCars nouns. |
| 1 | Worker rollback, tail and logs | site + hub | `wf/worker-rollback.yml`, `worker-tail.yml`, `cf-logs.yml`, `web/scripts/{cf-errors,cf-traffic,cf-analytics}.mjs` | Take as is; rename CarmaCars nouns. |
| 3 | Usage guard | site + hub | mig `0080_usage_guard_assistant`, `0221_usage_alert_texts`, `0320_owner_todo_usage_noise`, `0323_usage_alerts_in_app`, `f/usage`, `wf/usage.yml`, `web/scripts/cf-usage.mjs`, `api/jobs/usage`, `/admin/settings/usage` | Take as is; rename CarmaCars nouns. |
| 3 | Google Maps daily caps | site + hub | mig `0113_maps_daily_cap`, `i/maps/{budget,address-book}.ts` | Take as is; rename CarmaCars nouns. |
| 3 | Data health nightly | site + hub | mig `0441_data_health`, `0442_data_health_guides`, `ch/11-07-data-health.md` | Take as is; rename CarmaCars nouns. |
| 3 | Load guards (busy DB) | site + hub | mig `0106_gentle_imports`, `0111_anon_timeout_5s`, `0099_wrappers_evaluate_once`, `l/import-pace.ts`, `ch/10-22-stay-up-when-busy.md`, `ch/11-06-r27b-load-guard.md` | Take as is; rename CarmaCars nouns. |
| 3 | CPU and storage trimming | site + hub | mig `0076_cpu_and_storage`, `docs/sql/2026-10-21-audit-compaction.sql` | Take as is; rename CarmaCars nouns. |
| 4 | Data retention purge | site + hub | `api/jobs/purge`, mig `0071_coverage_proof`, `0121_retention_auto_services` | Take as is; rename CarmaCars nouns. |
| 5 | Security audit release | site + hub | mig `1600_r35sec_hardening`, `ch/11-11-r35-security-audit.md` | Take as is; rename CarmaCars nouns. |
| 29 | Self-heal runbook signatures | hub | `.github/self-heal/{runbook.json,heal.mjs}`, `l/self-heal/decide.ts`, `wf/self-heal.yml` | Take as is; rename CarmaCars nouns. |
| 29 | Data health nightly | hub | mig `0441` | Take as is; rename CarmaCars nouns. |
| 29 | Outbox stale + backlog release | hub | mig `0601`, `0530`, `0583` | Take as is; rename CarmaCars nouns. |
| 29 | Usage guard + degrade | hub | mig `0080`, `1860` | Take as is; rename CarmaCars nouns. |
| 29 | Client errors | hub | mig `0433`, `l/chunk-guard.ts` | Take as is; rename CarmaCars nouns. |
| 29 | Request failure retry | hub | mig `2670` | Take as is; rename CarmaCars nouns. |
| 29 | Photos stuck in processing | hub | mig `2372`, `2450` | Take as is; rename CarmaCars nouns. |
| 29 | Missed debit recovery | hub | mig `0871` | Take as is; rename CarmaCars nouns. |
| 29 | Expired holds fallback | hub | mig `2650` | Take as is; rename CarmaCars nouns. |
| 29 | Calendar feed recovery | hub | mig `0062` | Take as is; rename CarmaCars nouns. |
| 29 | Deploy self-check | hub | `web/scripts/verify-live.mjs`, `wf/worker-rollback.yml` | Take as is; rename CarmaCars nouns. |
| 29 | Backups restore-tested | hub | `wf/backup.yml`, `wf/vps-backup.yml` | Take as is; rename CarmaCars nouns. |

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
| 20 | Handover (check-out/check-in) | not needed for Almash |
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
