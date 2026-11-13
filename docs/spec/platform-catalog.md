# Reusable platform catalog

What the rental platform (Next.js + Postgres/Supabase) already does that other businesses can reuse: a merch/print platform, a cleaning service, a property rental site, a P2P marketplace, a crypto card brand, a holding-company site.

Tags: **[generic]** reusable as-is, **[adapt]** reusable with business-specific changes, **[car-only]** specific to car rental (listed so nobody tries to port it).
Paths are relative to the repo root. `web/src/features/<x>` = `web/src/features/<x>/`. Migrations are in `supabase/migrations/`, DB tests in `supabase/tests/`, change records in `docs/changes/`, release notes in `docs/releases/`.

---

## 1. Architecture & hosting

- **One Next.js app, route groups per role** [generic]: public site plus every portal (renter, owner, admin, staff, field, investor, partner) in one responsive app, phone first, not native. `web/src/app/`, `web/README.md`, `docs/architecture.md`.
- **Database holds the rules** [generic]: business rules, status flows and role checks are SQL functions/triggers with DB tests; the UI only mirrors them. `docs/architecture.md` s1, `docs/data-model.md`, `supabase/tests/`.
- **Supabase (Postgres, Auth, pg_cron, Edge Functions, Storage)** [generic]: managed or self-hosted; standard Postgres with one seam for auth. `supabase/functions/` (calendar-sync, owner-debit, send-outbox), migrations `0015_scheduled_jobs`, `0194_self_hosted_usage_safeupdate`.
- **Self-hosted Supabase on a VPS** [generic]: full stack bootstrap, cloud-init, systemd units, helper CLIs (secrets, sql-load, fn-deploy, stack-up, auth-config, storage-backup), health probes. `infra/vps/` (`CUTOVER.md`, `bootstrap.sh`, `cloud-init.yaml`, `bin/`, `systemd/`, `health/`), workflows `vps-provision`, `vps-copy`, `vps-cutover`, `vps-ops`.
- **Fallback only (not used in production, owner rule 2026-11-13): website as a Node server in Docker behind Caddy** [generic]: `output: 'standalone'` build, Caddy for TLS/compression, in-process minute cron tick, GeoIP from a free file, self-fetch instead of service bindings. `docs/hosting/off-cloudflare.md`, `infra/vps/web/` (Dockerfile, `site.caddy`), `web/scripts/vps-server.mjs`, `web/src/lib/platform/` (`cron-plan.ts`, `runtime.ts`, `node-edge.ts`), `.github/workflows/deploy-vps.yml`.
- **Cloudflare Worker target (OpenNext), the production hosting for every Almash business** [generic]: the same app as a Worker with custom entry (headers, nonce CSP, guards), cron trigger, R2 files, rollback workflow. `web/custom-worker.ts`, `web/wrangler.jsonc`, `web/open-next.config.ts`, `scripts/deploy/`, `.github/workflows/worker-rollback.yml`, `worker-tail.yml`, `cf-logs.yml`.
- **Dual hosting switch (`HOSTING_TARGET`)** [generic]: kept so the off-Cloudflare fallback stays possible; one codebase builds for Worker or Node; adapters pick storage, AI, cache by env. `docs/hosting/off-cloudflare.md` s2, `web/src/lib/platform/runtime.ts`.
- **Cloudflare free tier in front** [generic]: proxied DNS, Turnstile bot check, Email Routing into the app through a tiny forwarder Worker. `infra/cloudflare/email-forwarder/`, `web/src/integrations/turnstile`, `web/src/features/forms/Turnstile.tsx`.
- **Integration adapters with fakes** [generic]: one folder per outside service with interface, real adapter, fake adapter, env selector; fakes load only by dynamic import. `web/src/integrations/README.md` (payments, storage, maps, email, turnstile, llm, vision, crm, tracker, phone, photos, transcribe, ai).
- **Migrations as source of truth** [generic]: numbered, immutable once on main, fix = new migration; CI guard on names/numbers; generated types fail CI on diff. `scripts/check-migrations.mjs`, `web/scripts/gen-types.mjs`, `web/src/lib/db/types.ts`, `docs/engineering-rules.md`.
- **Schema marker** [generic]: every response carries the migration number the site was built for (`x-carmacars-schema`); `/api/health` returns it so monitoring can tell "site older than DB" from "broken". `web/src/lib/schema-marker.ts` (+ test).
- **Single DB access seam** [generic]: `postgres` imported only through one repo module (lint-enforced); `door()` per-request cached reads; PostgREST/direct modes. `web/src/lib/db/repo.ts`, `web/src/server/door.ts`, migrations `0825_r34p_door`, `1309_r35a_door`.
- **CI/CD pipeline** [adapt]: fast job (text check, lint, types, unit), sliced DB-suite jobs merged by a gate job, 16 parallel e2e jobs, Lighthouse, post-deploy self-check; deploy only after gate jobs pass. `.github/workflows/ci.yml`, `scripts/test-merge.sh`, `docs/ci-minutes.md`.
- **Post-deploy live verification** [generic]: a browser check of the live site after each deploy; fails deploy on 5xx on key pages, alerts on empty sitemaps/noindex mistakes. `web/scripts/verify-live.mjs`, `.github/workflows/verify.yml`, `docs/releases/r39.md`.
- **Release notes generated from change records** [generic]: one change record per migration, release files list them; checker script. `docs/changes/`, `docs/releases/`, `scripts/gen-release-notes.mjs`, `scripts/check-release-notes.mjs`, `scripts/check-change-guides.mjs`, `docs/runbooks/release.md`.
- **Encrypted backups with nightly restore test** [generic]: encrypted dump to object storage, restore proof every night; WAL archiving (wal-g) with retention on the VPS. `docs/backups.md`, `scripts/backup/`, `.github/workflows/backup.yml`, `vps-backup.yml`, `infra/vps/bin/wal*`, `walg*`.
- **Self-heal that learns** [generic]: every 15 min, a runbook of failure signatures to safe actions with cooldowns, a ledger, issues for the unknown; never runs SQL. `.github/workflows/self-heal.yml`, `.github/self-heal/`, `web/src/lib/self-heal/decide.ts`, `docs/runbook-outage.md`.
- **Health probes and uptime** [generic]: 5-minute VPS health workflow plus in-DB site check. `.github/workflows/vps-health.yml`, `infra/vps/health/`, migration `0062_calendar_sync_recovery_uptime`.
- **Encrypted secrets in the repo** [generic]: deploy secrets stored encrypted (sops), opened with one key. `scripts/secrets/`, `docs/runbooks/sops-secrets.md`, `infra/vps/bin/secret`.
- **Usage guard** [generic]: hourly ledger of included server/AI usage, alerts before paid usage starts, tools degrade to "temporarily unavailable" rather than breaking. Migrations `0080_usage_guard_assistant`, `0221_usage_alert_texts`, `0323_usage_alerts_in_app`, `web/src/features/usage`, `.github/workflows/usage.yml`, `web/scripts/cf-usage.mjs`.
- **Worker size budget** [adapt]: bundle-size gate for the server bundle. `web/scripts/worker-size.mjs`.
- **Scheduled jobs framework** [generic]: pg_cron SQL jobs with job-run log, Edge Function jobs for outside calls, token-gated job endpoints. Migrations `0001_foundation` (job runs), `0015_scheduled_jobs`, `web/src/server/job-auth.ts`, `web/src/lib/edge/cron-gate.ts`.
- **Outage runbook and decision records** [generic]: `docs/runbook-outage.md`, `docs/decisions/`, `docs/setup.md` (accounts, env vars, secrets), `.env.example`.
- **Native app shell (iOS/Android)** [adapt]: one app around the site, native camera/push bridge, store listing drafts, build workflow. `apps/carmacars/`, `.github/workflows/apps.yml`, `docs/apps/`, `docs/decisions/0002-native-apps-plan.md`, `web/src/lib/native/`, migrations `0390_native_apps`.
- **Public read cache and last-good copies** [generic]: see Speed section. `web/src/lib/edge/page-cache.ts`.

## 2. Security

- **Row-level security on every table** [generic]: new table gets `admin_all` policy only; nothing for `anon`/`PUBLIC`; enforced by test. `supabase/tests/04_rls.sql`, `99_r35sec_security.sql`, `docs/permissions.md` s5, migration `0012_security`, `1600_r35sec_hardening`.
- **Limited views for partial-column access** [generic]: roles that may see a row but not all columns read a `security_barrier` view. `docs/permissions.md` s1.
- **Browser roles never delete; server does the writes** [generic]: renters/owners/investors change nothing directly; server actions validate and write. `docs/permissions.md` s1, `web/src/server/actions/`.
- **Guard triggers for approval limits** [adapt]: refund/release limits, admin-only approvals, own-approval-only, admin-only columns. Migrations `0012_security`, `0011_status_flows`.
- **Function execute grants** [generic]: SECURITY DEFINER with fixed `search_path`; revoke from `public, anon, authenticated`, grant `service_role`; the "door" allow-list is tested. `99_r35sec_security.sql`, `docs/engineering-rules.md`.
- **Role matrix** [adapt]: Admin, per-function staff roles (Finance, Fleet, Customer service, Sales), Field, Owner, Renter, Investor, Partner; "in window" access (staff see a customer's data only while a booking is active). `docs/permissions.md` s2, migration `0470_person_roles`, `0970_r35z_roles_alerts`.
- **Suspension kills access at once** [generic]: every check reads user status and staff active flag. `docs/permissions.md` s1.
- **Sign-in for every portal** [generic]: email + password, magic link, Google OAuth, phone (SMS) sign-in, SMS hook, own OAuth/MCP endpoints. `web/src/lib/auth/`, `web/src/server/oauth-sign-in.ts`, `auth-sms.ts`, `auth-links.ts`, migrations `0036_sign_in`, `0091_phone_sign_in`, `docs/changes/2026-10-14-sign-in.md`, `2026-10-21-phone-sign-in.md`.
- **Two-step sign-in (TOTP)** [generic]: `web/src/lib/auth/totp.ts`; mandatory for staff per `docs/changes/2026-10-21-passwords-cookies-health.md`.
- **Staff phone gate** [adapt]: staff must have a verified phone before working. Migrations `0280_phone_gate`, `0490_phone_gate_four_photos`, `web/src/features/phone-gate`.
- **Safe return paths** [generic]: `safeNext` relative-only redirects, fixed outside allow-list. `web/src/lib/nav/`, `docs/engineering-rules.md`.
- **Cross-site write guard** [generic]: every POST/PUT/PATCH/DELETE from another origin refused before the app runs; signed senders allow-listed. `web/src/lib/security/request-guard.ts` (+ test).
- **Security headers and nonce CSP** [generic]: CSP with per-response nonce, HSTS preload, frame-ancestors none, nosniff, referrer/permissions policy. `web/src/lib/security/csp.ts`.
- **Webhook signature checks** [generic]: raw-body signature, time tolerance, constant-time compare, fail closed (Stripe, Quo, Twilio, SMS hook, tracker). `web/src/server/stripe-events.ts`, `job-auth.ts`, per-provider tests.
- **Upload hardening** [generic]: size caps, type read from file bytes, server-built storage keys. `web/src/lib/file-sniff.ts`.
- **Rate limits** [generic]: DB-backed `app.public_rate_check` required on every visitor-callable writing function; per-IP hourly request limit. Migrations `0012_security`, `docs/engineering-rules.md`.
- **Scraper guard and crawler shield** [generic]: bot data, paced crawlers, scanner-path 404s, crawl scope. `web/src/lib/edge/scraper-guard.ts`, `bot-shield.ts`, `crawl-scope.ts`, migrations `0324_crawler_guard_greeting`, `docs/changes/2026-10-30-bot-traffic.md`.
- **Bot check on forms (Turnstile)** [generic]: `web/src/features/forms/Turnstile.tsx`, `web/src/integrations/turnstile`.
- **Audit log** [generic]: every sensitive change logged; per-person Activity log view. Migrations `0013_audit`, `0850_r35r_activity_log`, `web/src/features/activity`, `docs/audit/`.
- **View-as for staff with guard** [generic]: staff view a portal as another user, read-only guarded. `web/src/lib/security/view-as-guard.ts`, `web/src/server/view-as.ts`, `docs/changes/2026-11-06-staff-queue-and-view-as.md`.
- **Test accounts fenced off** [generic]: test/verification accounts never get real work or credit. Migrations `0343_test_accounts_never_credited`, `0440_test_accounts_fenced`.
- **Secrets stay server-side** [generic]: `server-only` imports, `NEXT_PUBLIC_*` only; vault for partner tokens. `docs/engineering-rules.md`, `web/src/lib/env.ts`, `public-env.ts`, `web/src/server/crypto.ts`.
- **No personal data in logs/URLs** [generic]: `maskPersonal`, lint on `console`. `docs/engineering-rules.md`.
- **Dependency audit and engineering rules table** [generic]: `docs/engineering-rules.md`, release 35 security audit `docs/changes/2026-11-11-r35-security-audit.md`.
- **Cookie consent and privacy** [adapt]: cookie banner with recorded choice. `web/src/components/CookieBanner.tsx`, migration `0052_cookie_notice_site_health`.
- **Client error capture** [generic]: browser errors reported, noise filtered, recoverable stale-chunk reload. `web/src/lib/client-error/`, `web/src/lib/chunk-guard.ts`, migration `0433_client_errors`.
- **Bug reports with version** [generic]: in-app bug report route. `web/src/features/bug-report`, migration `2340_r37_bug_reports`.
- **Data health nightly check** [generic]: database checks itself (stuck records, duplicates, orphans) and reports/fixes. Migrations `0441_data_health`, `web/src/features/` data-health, `docs/changes/2026-11-07-data-health.md`.
- **AI budget guard** [generic]: free daily AI allowance tracked; features stop when used. Migrations `0133_ai_budget_and_assistant_tools`, `docs/changes/2026-10-24-ai-budget-and-assistant-tools.md`.
- **Public API access / connector auth** [adapt]: bearer tokens, rate limits, what a partner never sees. `web/src/features/api-access`, `docs/channel-api.md`, migrations `0562_api_access`, `2304_r37_channel_api`.
- **Account merge** [generic]: merge duplicate accounts safely. Migration `0955_r35y_account_merge`, `docs/changes/2026-11-08-r35-account-merge.md`.

## 3. Speed & performance

- **Public read cache + last-good copy** [generic]: cached public pages, stale-while-error copy when the app fails; disk-based on Node. `web/src/lib/edge/page-cache.ts`, `global-store.ts`, `warm.ts`, migrations `0533_public_read_cache`, `0534_public_read_cache_safeupdate`.
- **Cache warm-up and tag invalidation** [generic]: `web/src/lib/edge/warm.ts`, `tag-cache-gen.ts`.
- **Image pipeline** [generic]: shrink on upload, HEIC to JPEG, resize, cut-out, local sharp steps (default) or CDN transforms. `web/src/lib/image-shrink.ts`, `web/src/lib/photo.ts`, `web/src/integrations/photos/`, `docs/changes/2026-10-30-photo-shrinking.md`, migration `2372_r38_photos_without_resize_service`.
- **Picture component / card photos** [generic]: responsive images. `web/src/components/Picture.tsx`, `web/src/lib/card-photos.ts`.
- **Bundle budget and chunk guard** [generic]: `web/scripts/worker-size.mjs`, `web/src/lib/chunk-guard.ts`; dynamic import for heavy libs.
- **Lists in one query, parallel page reads** [generic]: no N+1 rule. `docs/engineering-rules.md`.
- **Index on every join FK** [generic]: tested. `supabase/tests/99_r35sec_security.sql`, migration `2252_r36b_fk_indexes`.
- **Anon query timeout and CPU/storage trimming** [generic]: migrations `0111_anon_timeout_5s`, `0076_cpu_and_storage`, `0099_wrappers_evaluate_once`, `docs/changes/2026-10-21-cpu-and-storage.md`.
- **Sitemaps stored as files** [generic]: big sitemaps precomputed, index shape. Migrations `0107_sitemap_files_cache`, `0109_vehicle_sitemaps_stored`, `0110_sitemap_index_shape`.
- **Polling with backoff / live push channel** [generic]: `web/src/lib/poll/poll.ts`, `web/src/features/live`.
- **Skeletons and wait words** [generic]: `web/src/components/Skeleton.tsx`, `web/src/lib/wait-words.ts`.
- **Notify kick (fast outbox flush)** [generic]: `web/src/lib/edge/notify-kick.ts`, migration `0827_r34p_notify_speed`, `docs/changes/2026-11-07-r32-edge-cpu-notify.md`.
- **Lighthouse job** [generic]: `web/tests/lint/lighthouse.mjs`, `ci.yml` lighthouse job.
- **Import pacing** [generic]: gentle bulk imports. `web/src/lib/import-pace.ts`, migration `0106_gentle_imports`.

## 4. Usability & design system

- **Shared UI kit** [generic]: pill buttons, segmented tabs, page head, cards, tables (cards on phone), badges, chips, empty states, checklists; tokens file shared by public site and portals; CSS guard test fails on one-off button styles. `web/src/styles/ui-kit.css`, `tokens.css`, `ui-kit.test.ts`, `web/src/components/ui/`, `docs/style-guide.md`, live page `/admin/style-guide`.
- **Portal UI parts** [generic]: stat cards, money cards, progress ring, timeline items, document rows, hero, action tiles, animated numbers, charts. `web/src/components/portal-ui/`.
- **Page layouts per role** [adapt]: consistent head/lead/actions/tabs. `PageHeader`, `web/src/features/app-shell`, `portal-nav`, `docs/changes/2026-11-07-simple-portals.md`, `2026-11-06-portals-revamp.md`.
- **Form guard** [generic]: any form that cannot send lists what is missing beside the send button, outlines fields in red, focuses the first; keeps what was typed. `web/src/components/FormGuard.tsx`, `web/src/lib/forms/guard.ts`, `docs/changes/2026-11-12-r40-forms.md`, `web/tests/e2e/form-guard.spec.ts`.
- **Friendly database refusals** [generic]: DB errors translated to plain messages. `web/src/lib/db/friendly.ts`, `refusal.ts`.
- **Address autofill** [adapt]: Google or own Canadian address database, applied to every address field. `web/src/features/addresses`, `.github/workflows/addresses.yml`, migrations `2120_r36x_ca_addresses`, `docs/changes/2026-10-24-address-autofill-everywhere.md`.
- **Date inputs, range pickers, quick ranges** [generic]: `web/src/components/DateInput.tsx`, `DateRangePicker.tsx`, `QuickRange.tsx`, `web/src/lib/date-input.ts`.
- **Newest-first lists** [generic]: default sort with Sort options; urgency queues stay urgency-ordered. `docs/changes/2026-11-12-r41-newest-first.md`, `web/src/features/list-filters`.
- **Live updates without reload** [generic]: lists, detail pages and the alerts bell refresh in about 2 seconds; typing is protected. `docs/changes/2026-11-12-r41-live-updates.md`, `web/src/features/live`, `web/src/lib/poll/`.
- **Info tips and in-context help** [generic]: `web/src/components/InfoTip.tsx`, `web/src/features/info`, `help`, `docs/changes/2026-11-01-info-tips.md`.
- **Accessibility** [generic]: WCAG AA colour pairs, axe in e2e at two widths, never colour-only, reduced-motion rule. `docs/style-guide.md`, `web/src/lib/motion.ts`, `web/src/features/motion`.
- **Phone first (375px) rule + overflow tool** [generic]: `web/tests/tools/overflow.mjs`.
- **Dark mode / email dark pairs** [adapt]: emails shoot dark variants (`emails/shots.mjs --dark`); portals tokens-based.
- **Copy rules** [generic]: no em dashes, positive copy, plain words; text check script and copy lint. `scripts/check-text.sh`, `web/tests/lint/copylint.mjs`, `web/src/features/kit` (writing kit).
- **Toasts, busy buttons** [generic]: `web/src/lib/toast.ts`, `aria-busy` spinner button.
- **Internationalisation** [adapt]: `web/src/features/i18n`; public pages in 18 languages (`seo-i18n.yml`).
- **Search (site search)** [adapt]: `web/src/features/search`, migration `0561_site_search`.
- **Wallet / calendar add** [generic]: add-to-calendar and wallet pass. `web/src/features/wallet`, `calendar`, migration `0215_booking_calendar_wallet`.
- **Games / discount mini-games** [adapt]: five prize games for contact capture, with saved claim, replay, timing rules. `web/src/features/games`, migrations `0069_discount_games` to `0176_games_repop_play_again`, `0353_games_every_visit`.
- **Rewards / loyalty tiers** [adapt]: `web/src/features/rewards`, migrations `0214_rewards`, `2421_r40_reward_tiers`, `2423_r40_my_discounts`, `0161_promo_code_expiry`.
- **Cookie/consent banners, exit intent** [generic]: migration `0101_exit_intent_on`.
- **Guided "never hunt through menus" actions** [generic]: pre-filled pop-ups for recurring tasks. `docs/changes/2026-10-21-guided-actions.md`, `web/src/features/` (guided actions in admin).
- **Floating assistant (staff AI assistant)** [adapt]: answers from live data, proposes change cards that run only on Confirm under the user's permissions. `web/src/features/assistant`, `web/src/server/assistant.ts`, migrations `0080_usage_guard_assistant`, `0133_ai_budget_and_assistant_tools`.

## 5. Staff portals & roles

- **Admin portal** [adapt]: Today, queues, settings (Program settings for every price/threshold/wording), style guide. `web/src/features/admin`, `web/src/app/admin`, `docs/changes/0030_admin_portal.md`, `2026-10-25-admin-portal-design.md`.
- **Program settings** [generic]: any price, fee, limit or wording an Admin may change is a setting, never a constant. `docs/engineering-rules.md`, migration `0001_foundation`.
- **One staff portal, role-based pages** [generic]: staff function (Sales, Customer service, Fleet, Finance, Marketing, Field) decides the pages shown; Admin upgrades are mirrored to each relevant role. `web/src/features/staff`, `docs/changes/2026-10-30-one-staff-portal.md`, migration `0197_staff_portal`.
- **To-dos / task system** [generic]: auto-created tasks per person, close by themselves when the condition clears, queue hygiene. `web/src/features/` tasks, migrations `0235_tasks_close_themselves`, `0325_staff_queue_hygiene`, `docs/changes/2026-11-03-tasks-close-themselves.md`.
- **Alerts bell + alert rules** [generic]: in-app alerts with rules per role, pulse, push; staff alert matrix. `web/src/features/alerts`, `docs/alerts/matrix.md`, migrations `0462_staff_alert_rules`, `0465_staff_alerts_wired`, `1055_r35s2_alert_pulse`, `web/src/server/alerts.ts`.
- **Push notifications (web + native)** [generic]: `web/src/features/push`, `web/src/lib/push/` (FCM, Web Push), migrations `0300_push_notifications`, `0463_customer_push_topics`, `docs/changes/2026-11-05-push-alerts.md`.
- **Townhall** [generic]: scheduled all-hands with reminders (day before, morning, 1h, 15 min), join link, countdown card on every portal home, missed-townhall warning, deck. `web/src/features/townhall`, migrations `1062_r35k_townhall`, `1505_r35c_townhall_deck`, `docs/changes/2026-11-09-r35-townhall-field-calls.md`.
- **Academy and guides** [generic]: in-app training courses with gates (staff cannot work until done), videos, and user guides that update themselves when features change, with stored PDFs and screenshots. `web/src/features/academy`, `guides`, `web/src/server/academy.ts`, `guides.ts`, migrations `0207_academy`, `0055_guides_update_themselves`, `0802_r34n_academy_gate`, `2301_r37_academy_videos`, workflows `guides.yml`, `guides-pdf.yml`, `web/scripts/guide-*.mjs`, `docs/guides/portal-facts.md`.
- **Hiring with AI interviews** [adapt]: careers page, application, screening knockouts, AI voice/video interview with scoring, auto pass/decline emails, live-call booking with timezone-safe slots, reminders, microphone check, hire into academy. `web/src/features/careers`, `va`, `web/src/server/careers.ts`, `hire.ts`, `interviews.ts`, migrations `0173_careers_hiring`, `0179_va_screening`, `0380_ai_interviews`, `0585_ai_interview_video`, `0189_interview_slots_dst`, `1011_r35rr_academy`, `docs/changes/2026-11-07-ai-interviews.md`, `2026-11-12-r41-live-updates.md`.
- **Staff onboarding** [generic]: welcome checklist, agreement waiting-on list, self profile. `web/src/features/staff-onboarding`, migrations `1060_r35k_staff_onboarding`, `0812_r34o_self_profile`.
- **Staff agreements auto-generated** [adapt]: `web/src/server/staff-agreement-auto.ts`, `web/scripts/gen-person-agreements.mjs`.
- **Shifts, schedules, clock in/out, breaks, idle** [generic]: `web/src/features/staff-schedule`, `staff-clock`, migrations `1502_r35c_staff_schedules`, `1800_r35d_breaks_idle`, `1051_r35s2_shift_jobs`, `1770_r35sp_shift_picker`.
- **Payroll and role KPIs** [adapt]: pay classes, commissions, per-role KPI dashboards. `web/src/features/payroll`, `kpis`, `field-pay`, migrations `1503_r35c_payroll`, `1504_r35c_role_kpis`, `0058_staff_commissions`.
- **Unanswered tracker** [generic]: customer messages waiting for a reply. `web/src/features/unanswered`, migration `1061_r35k_clock_partners_unanswered`.
- **Field/job portal** [adapt]: large-tap job app with photos, checklists, pay, licence review, assignment gate. `web/src/features/field`, `field-portal`, migrations `0159_field_portal_design`, `0880_r35t_field_assign_gate`, `0930_r35x_field_work`.
- **VA portal** [generic]: portal for remote assistants. `web/src/features/va`, `docs/changes/2026-10-25-va-portal-design.md`.
- **Investor/stakeholder portal and deck** [adapt]: read-only portal, updates feed, live model sheets, narrated deck video workflow. `web/src/features/investor`, `investor-model`, `deck`, `finance-model`, migrations `0210_investor_create`, `0580_r29_investor_updates`, `0420_investor_model_live`, `.github/workflows/investor-video.yml`.
- **Partner portal / referral partners** [adapt]: see Ops tooling.

## 6. Sales & CRM

- **Leads** [generic]: lead capture from every form, unassigned-lead alerts, open pool, old-leads pool, lead hold, calls-first. `web/src/features/sales-leads`, `sales`, migrations `0950_r35y_sales_leads`, `1153_r35g_unassigned_lead_alerts`, `2411_r40_leads`, `2428_r40_old_leads_in_pool`, `2321_r37_calls_first`, `0460_lead_alerts`.
- **Lead assignment** [generic]: round-robin/open list, field-assign gate. Migrations `1152_r35g_leads_open_list`, `docs/changes/2026-11-09-r35-incident-card-staff-gate-leads.md`.
- **Signals / intent scoring** [generic]: browsing behaviour to buying-intent score and live alerts. `web/src/features/intent`, `web/src/server/intent-ai.ts`, migrations `0086_live_visitor_signals`, `1506_r35c_lead_intent`, `1703_r35fix_intent_channels`, `0814_r34o_signal_alerts`.
- **The whole person view** [generic]: one page per person with activity log (emails, texts, calls with summaries, chat, site usage) and roles. `web/src/features/activity`, migrations `0470_person_roles`, `0850_r35r_activity_log`, `docs/changes/2026-11-08-r35-activity-log.md`.
- **Contact capture** [generic]: migration `0090_contact_capture`, `web/src/features/capture`, `docs/changes/2026-10-21-contact-capture.md`.
- **Call helper / caller popup** [generic]: popup with caller identity and history on incoming calls; own-mobile bridge so customer numbers stay hidden. `web/src/features/caller`, `phone`, `web/src/server/phone.ts`, `twilio-call.ts`, migrations `0800_r34n_caller_popup`, `docs/changes/2026-11-12-r40-calls-caller-mobile.md`.
- **Quo phone/SMS integration** [generic]: calls, texts, contacts sync, call recordings, quiet hours. `web/src/integrations/phone`, migrations `0085_quo_phone`, `0190_quo_contacts_visitor_names`, `1880_r35_call_recordings`, `.github/workflows/quo-check.yml`.
- **Live chat with AI and auto-close** [generic]: site chat, guardrails, AI replies, handoff. `web/src/features/chat`, `web/src/server/chat.ts`, migrations `0060_live_visitors_chat`, `0370_live_chat_ai_autoclose`.
- **Visitors live map** [generic]: live visitors by place, clusters, team layer, speed tuning. `web/src/features/visitors`, `live-map`, `web/scripts/live-map/`, migrations `0242_live_map`, `0103_live_visitors_heartbeat`, `1080_r35l_live_map_speed`.
- **Auto-replies on all channels** [generic]: FAQ-driven answers across text, email, chat and social with quiet hours, daily limit, confidence floor. `web/src/features/auto-reply`, `web/src/server/auto-reply.ts`, migrations `2110_r36x_auto_replies`, `1871_r35gaps4_renter_text_quiet`.
- **Meta messaging (Messenger/Instagram) inbox** [adapt]: `web/src/integrations/meta-messaging.ts`, `meta.ts`.
- **Partner CRM sync (GoHighLevel)** [adapt]: `web/src/features/partner-crm`, `web/src/integrations/crm`, migration `0147_partner_crm_sync`.
- **Sales work modes and sales tracking** [adapt]: `web/src/features/sales`, migrations `0057_sales_tracking`, `0174_sales_work_modes`, `0184_sales_sees_pending_payment`.
- **Commissions** [generic]: per-staff commission rules, add-on commission. Migrations `0058_staff_commissions`, `1109_r35x_addon_commission`.
- **Request-failure follow-up** [generic]: failed/refused request becomes a To-do per person/car/day, closes itself. `docs/changes/2026-11-12-r42-request-failures.md`, migration `2430_*` series.

## 7. Marketing

- **Email campaigns** [generic]: audience, waiting/queued/sent, per-campaign switch and timing, volume auto-rises to free capacity. `web/src/features/marketing-emails`, `docs/changes/2026-11-12-r41-marketing-emails.md`, migrations `0583_email_volume`, `0510_marketing_team_and_stuck_help`.
- **One-click unsubscribe + CASL consent** [adapt]: List-Unsubscribe, implied-consent policy text, booking/safety emails always go. `docs/changes/2026-11-12-r41-privacy.md`, `web/src/features/legal`.
- **Weekly digests and new-item emails** [adapt]: `docs/changes/2026-11-12-r41-marketing-emails.md`.
- **SEO system** [generic]: page families, per-page copy queue with AI writing, landing pages for places and services, unique content checks, structured data (JSON-LD), FAQ blocks, answer blocks, crumbs, language versions, OG images. `web/src/features/seo`, `shared-pages`, `places`, `web/src/components/JsonLd.tsx`, `Faq.tsx`, `AnswerBlock.tsx`, `Crumbs.tsx`, migrations `0061_seo`, `0095_local_seo_places`, `1100_r35m_seo_depth`, `2003_r36s_page_families`, `2004_r36s_languages_sitemaps`, workflows `seo-queue.yml`, `seo-import.yml`, `seo-data.yml`, `seo-i18n.yml`, `places.yml`, `docs/seo-batches.md`.
- **Search Console + IndexNow** [generic]: daily search figures per page, rewrite of near-first-page or low-CTR pages, sitemap submitted daily, unindexed pages re-pinged, changed pages first, backoff. `web/src/server/gsc/`, `web/scripts/gsc*.mjs`, `.github/workflows/gsc.yml`, migrations `0124_crawl_speed`, `0220_indexnow_changed_pages_first`, `1101_r35m_indexnow_backoff`, `docs/changes/2026-11-12-r42-search-console.md`.
- **Service-name redirects and region switches** [adapt]: one page per service with "also searched as" and permanent redirects; regions on/off by setting. `docs/releases/r40.md`, migration `2402_r40_seo_scope`.
- **Reviews** [generic]: review requests after service, manual add with screenshot, reviews on every page with source. `web/src/features/reviews`, `web/src/components/Reviews.tsx`, migrations `0146_review_requests`, `2002_r36s_reviews_everywhere`.
- **Social scheduler and short videos** [generic]: scheduled posts, AI short video, missing-angle image generation. `web/src/features/social`, migrations `2210_r36b_social_video`, `2220_r36b_social_scheduler`, `2200_r36b_missing_angle`.
- **Advertising automation** [adapt]: per-channel listing text from the record, CASL-safe outreach. `web/src/features/ads`, migration `0167_advertising_automation`.
- **Marketplace kits (Facebook Marketplace)** [adapt]: ready-to-post text/photos ZIP, reply playbook. `web/src/features/marketplace`, `docs/runbooks/marketplace.md`, migration `0410_marketplace_kits`.
- **Channel API / OTA** [adapt]: JSON and XML feed for distribution partners. `docs/channel-api.md`, `web/src/features/channel`, `channels`.
- **Cover/flyer generation** [adapt]: first photo chosen: plain, show-photo, or flyer with live price, regenerated on price change. Migration `2100_r36x_listing_covers`, `web/src/features/marketing-photos`.
- **Landing-page families, events, airports** [car-only/adapt]: event, airport, renting-vs-owning pages with sourced data. `web/src/features/airports`, `events`, `rent-vs-own`, `catalog.yml`.
- **Share/OG images** [generic]: `web/scripts/og-image.mjs`, `og-pages.mjs`.
- **Writing kit (template copy from records)** [generic]: `web/src/features/kit`, `docs/changes/2026-10-24-writing-kit.md`.

## 8. Customer flows

- **Request / offer / booking** [adapt]: visitor requests, staff reply with one offer per request, offer expiry becomes lead, extend offers, instant book, book-now connector. `web/src/features/booking`, `offers`, `requests-page`, `booking-page`, `bookings-page`, migrations `0016_request_to_book`, `0129_offers_and_rentals`, `0177_one_offer_per_request`, `0480_extend_offers`, `1304_r35a_instant_book`, `docs/changes/2026-11-04-send-an-offer-one-flow.md`.
- **Drafts and request history** [generic]: `web/src/features/request-history`, migration `1300_r35a_request_history`.
- **Refusals explained** [generic]: every refused request/payment says exactly what to change and keeps input. `docs/changes/2026-11-12-r42-request-failures.md`, `2026-10-21-listing-no-roadblocks-coverage-motion.md`.
- **Stripe holds and payments** [generic]: card payments, deposit holds with fallback hold length, pay links that confirm, pay-again after refusal, one-card charge, card reader, saved card. `web/src/integrations/payments`, `web/src/server/pay-card.ts`, `pay-token.ts`, `paylink.ts`, `stripe-events.ts`, `deposit-auto.ts`, migrations `0541_deposit_holds_stay`, `0680_one_card_charge`, `0260_pay_link_confirms`, `0202_card_reader`, `docs/changes/2026-10-30-card-hold-no-extended-authorization.md`, `2026-11-12-r42-extended-auth.md`.
- **Agreements and e-sign** [adapt]: in-house signing (typed/drawn), sign requests, signature lines, amended agreements, updated-terms acceptance, no paper. `web/src/features/signing`, `agreement`, `agreements`, `forms`, `web/src/server/signing/`, `sign-requests.ts`, `signature-lines.ts`, migrations `0193_esign_everywhere`, `0720_no_paper_signatures`, `0721_updated_terms_acceptance`, `0185_paid_before_signing`, `1000_r35q_form_signing`.
- **Government/official forms filler** [adapt]: download, map fields, fill, edit, sign. `web/src/features/official-forms`, `web/scripts/forms-fetch.mjs`, `forms-xfa.mjs`, `.github/workflows/forms-fetch.yml`, migrations `0047_official_forms_drafts`, `0870_r35s_gov_forms_editable`.
- **Customer portal (renter)** [adapt]: trip status, payment, agreement, checklist update live; protection change; activity. `web/src/features/portal`, `renters-page`, migrations `0028_renter_portal`, `0152_renter_portal_design`.
- **Owner/supplier portal** [adapt]: see Ops tooling.
- **Notifications by email and text** [generic]: see Email/notifications section.
- **Add-ons and promo codes** [generic]: `web/src/features/addons`, migrations `0066_add_ons`, `0161_promo_code_expiry`, `0112_custom_price_tax`, `0175_tax_included_prices`.
- **Tax rules and tax-included prices** [adapt]: migrations `0175_tax_included_prices`, `0873_r35_no_hst_on_insurance`.
- **Lead-time and partner pricing, discounts** [adapt]: migrations `0360_lead_time_pricing`, `0361_partner_discount_kickback`, `1205_r35h_price_limits`.
- **Cancellation tiers and non-refundable windows** [adapt]: migrations `0003_pricing`, `0241_non_refundable_week_ahead`.
- **Booking moments (celebration, progress)** [generic]: migration `0430_booking_moments`.
- **Identity and licence capture/reading** [adapt]: licence photo read, face/ID handling, review queues. `web/src/features/licence`, `web/src/server/licence-read.ts`, migrations `0602_licence_reader`, `0162_field_licence_review`.
- **Customer-facing wait/unverified flows** [generic]: migration `2300_r37_unverified_requests`.
- **Driver/address capture for secondary contact** [generic]: migration `1302_r35a_secondary_contact`.
- **Calendar sync with external platforms** [car-only/adapt]: `supabase/functions/calendar-sync`, migration `0062_calendar_sync_recovery_uptime`, `0216_listing_channels`.
- **Car-specific**: VIN entry/reading, vehicle pages, handover, odometer/fuel, tolls, accident card, GPS tracker, deposits for cars, coverage proof, long rentals, delivery distance [car-only]: `web/src/features/vin`, `vehicle-page`, `vehicles`, `handover`, `tolls`, `accident-card`, `incident-cards`, `tracker-product`, `coverage`, `delivery`, `chauffeur`, `rideshare`, `turo`.

## 9. Finance

- **Invoices, statements, PDFs by email** [adapt]: statement engine, PDF without sign-in link, statement tie-out to invoices, periods. `web/src/server/statement-mail.ts`, `web/src/features/owner-billing`, `partner-invoices`, `money`, migrations `0007_owner_billing`, `0021_tolls_statements`, `0039_statement_pdf_without_sign_in`, `0281_statement_ties_owner_invoice_cars`, `1155_r35g_owner_statement_periods`, `0547_partner_invoices`.
- **Payouts and automatic debit** [adapt]: scheduled debit run, return checks, missed-debit statement, flat monthly pay, charges from payouts. `supabase/functions/owner-debit`, migrations `0037_owner_debit`, `0056_debit_return_checks`, `0196_flat_monthly_owner_pay`, `0238_owner_charges_from_payouts`, `0871_r35s_missed_debit_statement`.
- **Reconciliation and payment-step ledger** [generic]: `web/src/server/money-steps.ts`, `web/src/features/money`, migrations `0584_owner_debit_amounts`, `0201_card_payment_outside`.
- **Deposits** [generic]: deposit guard, review queue, pickup-day release rules, debit-card deposit, release limits by role. `web/src/server/deposit-guard.ts`, `deposit-auto.ts`, `web/src/features/deposit-review`, migrations `0155_deposit_guard`, `1010_r35rr_deposit_review`, `0262_debit_deposit`.
- **Refunds, chargebacks, claims** [adapt]: guarded approvals. Migrations `0008_incidents_claims`, `0012_security`.
- **Finance model sheets** [adapt]: live spreadsheet-style models and earnings calculator. `web/src/features/finance-model`, `investor-model`, migrations `0354_owner_calculator`, `0420_investor_model_live`.
- **Booking money tab** [adapt]: per-booking money view. `docs/changes/2026-11-06-booking-money-tab.md`, migration `1063_r35k_ended_trips_money`.
- **XLSX/ZIP export** [generic]: `web/src/lib/xlsx.ts`, `zip.ts`.
- **Field finance / staff pay** [adapt]: `web/src/server/field-finance.ts`, `web/src/features/field-pay`, migration `0151_field_finance_owner_mtd`.
- **Email-provider budgets** [generic]: daily caps per provider. Migrations `0531_email_provider_budgets`, `1501_r35c_email_capacity`.
- **Insurer rate sheets / insurer billing** [car-only]: migrations `0163_insurer_rate_sheet`, `0191_insurer_extra_fees`, `0234_insurer_adjusters`.

## 10. Ops tooling

- **Field jobs with photos and checklists** [adapt]: assign, do, photo evidence, report, review. `web/src/features/field`, `report photo takers` migration `0549_report_photo_takers`, `1050_r35s2_showroom_v2_photos`.
- **Photo capture and AI photo checks** [adapt]: plate/face/sign cover, quality gates, studio framing, showroom backgrounds, missing-angle generation with approve/reject. `web/src/integrations/vision`, `photos`, `web/src/features/listing`, migrations `0567_studio_framing_and_marks`, `0568_listing_photo_enhance`, `2400_r39_showroom_photos`, `2200_r36b_missing_angle`.
- **Document store** [generic]: documents, signatures, PDFs, document rows. `web/src/features/documents`, migrations `0001_foundation`, `0032_pipeline_documents`, `web/src/server/files.ts`, `pdf-jobs.ts`.
- **Google Drive import** [adapt]: `web/src/server/drive-import.ts`, migration `0760_r33_drive_import`.
- **Partners and referral program** [adapt]: referral partners with commission rates, referral links, partner invoices, partner portal, widget. `web/src/features/partner`, `partners-section`, `referral`, `referral-agreement`, migrations `0164_referral_partners`, `0543_owner_referral_links`, `2361_r38_partner_commission`.
- **Supplier pipeline (owner/supply pipeline)** [adapt]: applications, onboarding steps, agreements per item, preview, unfinished-application follow-up. `web/src/features/owner-pipeline`, `owner`, `supply`, `onboarding`, migrations `0217_owner_pipeline`, `0344_owner_unfinished_applications`, `0823_r34p_onboarding_steps`.
- **Per-supplier agreements and terms** [adapt]: `web/src/features/owner-agreement`, `terms`, migrations `0135_owner_terms_per_car`, `0205_flat_rate_owner_agreements`, `0640_owner_agreements_fleet_lease`.
- **Investors** [adapt]: add an investor, updates feed, deck. See Staff portals.
- **Maintenance tracker** [adapt]: `web/src/features/maintenance`, migration `0089_maintenance_tracker`.
- **Hardware tracker dashboard and ingest** [adapt]: device telemetry ingest, relay, dashboard. `docs/tracker-ingest.md`, `infra/vps/tracker-relay/`, `web/src/server/tracker.ts`, migration `0400_tracker_dashboard`.
- **Overdue returns / stuck work help** [adapt]: migrations `0532_overdue_returns`, `0511_marketing_stuck_guides`.
- **Photos-needed / data completeness prompts** [generic]: migration `0236_photos_needed`.
- **Fleet/listing order and trending** [car-only]: `web/src/features/fleet`, migrations `0126_fleet_order`, `0352_fleet_trending`.
- **Rental-marketplace email intake (Turo)** [car-only]: `web/src/features/turo`, `web/src/server/turo-ai.ts`, `scripts/turo-gmail.gs`, migrations `0088_turo_smart_matching`, `0063_turo_email_quiet_alerts`.

## 11. Email & notifications infrastructure

- **Outbox pattern** [generic]: the app only writes `notification_outbox`; `send-outbox` Edge Function sends; stale-outbox detection; instant sends. `supabase/functions/send-outbox`, migrations `0017_events_core`, `0018_notifications`, `0023_notification_wiring`, `0601_outbox_stale`, `0670_instant_notifications`, `docs/changes/0018_notifications.md`.
- **Notification catalogue** [generic]: every message is a catalogue row (channel, audience, trigger, template) generated from `emails/catalogue.json`. `supabase/seed/`, `emails/catalogue.json`.
- **Email templates (hand-written, table-based, inline CSS)** [adapt]: component set, layout, brand, links whitelist, variables with samples, plain-text twin, build checks (14), screenshots at 640/375 and dark. `emails/` (README, `src/`, `build.mjs`, `check.mjs`, `shots.mjs`), `web/tests/lint/emails-db.mjs`.
- **Providers with fallbacks** [generic]: Amazon SES, Resend, Cloudflare Email, sender chain with daily budgets and capacity; bounce/complaint suppression from SES events (SNS). `docs/email-providers.md`, `web/src/lib/email-ses.ts`, `ses-sns.ts`, `email-mail.ts`, `email-combine.ts`, `web/src/server/email-send.ts`, migrations `0583_email_volume`, `1750_r35_email_cloudflare_first`, `0222_cloudflare_email`, `docs/changes/2026-11-12-r41-ses.md`, `r42-ses-events.md`.
- **Email caps and limit texts** [generic]: daily cap, "limit reached" texts. Migrations `0043_email_cap`, `0212_email_limit_texts`.
- **One confirmation email / fewer repeats / no double texts** [generic]: dedupe rules. Migrations `0045_one_confirmation_email`, `0900_r35v_fewer_repeats`, `0270_no_double_texts`.
- **Quiet hours for texts** [generic]: 1 to 5 am, per-audience quiet windows with end clock. Migrations `0282_text_quiet_end_clock`, `1871_r35gaps4_renter_text_quiet`, `1872_r35gaps4_staff_quiet_texts_emails`.
- **Text alerts (SMS)** [generic]: `0096_text_alerts`; customer and staff texts through the phone provider.
- **Reply-to alignment and email aliases** [generic]: `docs/email-aliases.md`, `docs/changes/0026_reply_to_alignment.md`.
- **Inbound email handling** [generic]: inbound webhook parses and routes (questions to auto-answer, partner emails to importers). `web/src/lib/platform/inbound-email.ts`, `infra/cloudflare/email-forwarder/`, `docs/changes/2026-11-12-r41-email-route.md`.
- **Plain staff emails and digests** [generic]: `docs/changes/2026-11-06-plain-staff-emails.md`, `emails/src/emails/_digest.mjs`.
- **Email volume throttling** [generic]: marketing rises to free capacity after transactional. `docs/changes/2026-11-06-email-volume.md`.
- **Reminders** [generic]: `docs/changes/2026-11-12-r41-reminders.md`, `0181_no_evening_reminder`.
- **Push as a channel from the same outbox** [generic]: see Staff portals.
- **Inline help links in emails (licence link emails)** [adapt]: migration `0681_licence_link_emails`.

## 12. Testing & quality

- **DB test suite** [generic]: throwaway Postgres, every migration, ~50+ SQL test files with thousands of assertions, auth schema shim; sliced in CI. `scripts/test.sh`, `supabase/tests/`, `scripts/test-merge.sh`.
- **RLS and security tests** [generic]: `supabase/tests/04_rls.sql`, `99_r35sec_security.sql`.
- **Unit tests** [generic]: Vitest next to code (`*.test.ts`), including guards (ui-kit CSS guard, schema marker, request guard, deploy scripts).
- **E2E (Playwright) at 375 and 1440 with axe** [generic]: ~140 specs across public site, every portal and role. `web/tests/e2e/`, `web/tests/fixtures/`.
- **Crawl as every role** [generic]: broken-page and console-error crawl per role, Admin split in 6 parts. `web/tests/lint/crawl.mjs`, `crawl-roles.mjs`.
- **SEO audit** [generic]: titles, canonicals, duplicates, structured data. `web/tests/lint/seo-audit.mjs`, `scripts/check-seo-copy.mjs`, `docs/seo-batches.md`.
- **Copy lint and text check** [generic]: `web/tests/lint/copylint.mjs`, `scripts/check-text.sh`.
- **Link check** [generic]: `web/tests/lint/linkcheck.mjs`.
- **Email rendering checks** [generic]: `emails/check.mjs`, `web/tests/lint/emails-db.mjs`.
- **Lighthouse** [generic]: `web/tests/lint/lighthouse.mjs`.
- **Overflow and screenshot tools** [generic]: `web/tests/tools/overflow.mjs`, `shots.mjs`.
- **Flaky = failure policy, no focused tests** [generic]: `docs/engineering-rules.md`.
- **Self-QA checks** [generic]: `web/scripts/selfqa-checks.mjs`.
- **Audits as records** [generic]: `docs/audit/` (handover, launch, retests) as a template for independent audits.
- **Test data rules** [generic]: only `example.test` addresses, no real people; repo may be public.
- **Worker/Node smoke tests** [generic]: `web/scripts/worker-smoke.mjs`, `node-smoke.mjs`.
