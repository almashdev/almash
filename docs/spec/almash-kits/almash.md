# Almash plan (parent company site, combined portal and hub)

## What it does
The parent company site, plus the combined admin and staff portal and the hub. The hub gives staff one sign-in (single sign-on) across all businesses, and the Almash portal reads each business's internal API to show one view of leads, To-dos, alerts and key numbers.

## Release 1 on the new platform (base layer)
- Own database on the Almash server (check against repo for what the hub and shared backend already hold).
- Hub SSO: the identity provider for every business. Staff sign in once, two-step sign-in required. Issues role claims per business.
- Roles: Almash Admin, per-business Admin, per-business staff functions. Row-level security on every table. Suspension removes access across all businesses at once.
- Audit log and per-person activity view, including hub sign-ins and cross-business actions.
- Design system: the shared UI kit and tokens that the other businesses reuse.
- Live updates without reload.
- Leads and signals: parent-site enquiries; unified lead inbox across businesses (read from each internal API).
- To-dos and alerts: combined To-dos and alerts bell across businesses, with a business filter.
- Email and texts: outbox for the parent site; consent kept per business, one-click unsubscribe.
- SEO including Search Console for the parent site.
- CI and test suite: one combined run per release, post-deploy live check; contract tests for the internal API every business must expose.
- Hub contract definition: the internal API shape (leads, To-dos, alerts, key totals, health + schema marker), bearer token, rate limits, versioning.

## Release 2+ (catalog items to adapt)
- One staff portal with role-based pages -> combined staff portal: pages shown by business and function.
- Admin portal, Program settings -> cross-business overview and per-business settings view.
- Health probes, uptime, self-heal, usage guard -> one health board for every business's schema marker and uptime.
- Backups with restore test -> backup status per business database.
- Self-hosted Supabase on a VPS (database and hub services only), encrypted secrets -> the shared Almash server runbook (check against repo). The deploy pipeline is the Cloudflare Worker one (OpenNext, `scripts/deploy/cloudflare.sh`), as CarmaCars.
- Townhall -> company-wide meetings with reminders.
- Academy and guides -> shared training and guides.
- Staff onboarding, shifts, clock in/out, payroll and role KPIs -> cross-business staff onboarding and VA time tracking.
- VA portal -> portal for remote assistants working across businesses.
- Hiring with AI interviews -> shared hiring pipeline.
- Floating assistant -> staff assistant that answers from the internal APIs and proposes changes that run only on Confirm.
- Marketing consent -> consent ledger per business with unsubscribe handling.
- Public API access / connector auth -> token management for every internal API.
- Document store -> shared company documents (private; kept out of other businesses' repos).
- Not ported: anything tagged car-only.
