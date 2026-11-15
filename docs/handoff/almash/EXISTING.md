# Almash: the existing code

What the current almash.ca repository does (v0-built Next.js app, snapshot `b6fc024`), read file by file, so the new `site/` and hub build on it and lose nothing. It is more than a parent site: today it is also the **central CRM, email relay and blog feed for five brands** (CleanGuys, Almash Auto, AdRunners, BuyBack Program, Zillions). Statuses per inventory row are in `BUILD_PLAN.md`; features with no inventory row are in its "Existing site: rows not in the inventory" table.

## Stack and versions

- Next.js 16.1 (App Router), React 19.2, TypeScript 5.7, Tailwind 4, shadcn/ui (57 components), Vercel hosting with `@vercel/analytics`.
- Supabase `supabase-js` 2.100 against the shared Almash project (which also holds the Zillions tables); one Supabase Edge Function `almash-scheduler` deployed by `.github/workflows/deploy-edge-functions.yml`.
- Resend 6 with one API key per brand; recharts for admin charts.
- `next.config.mjs`: `typescript.ignoreBuildErrors: true`, images unoptimized. No tests, no CI beyond the Edge Function deploy.

## Pages and routes

| Route | What it does |
|---|---|
| `/` | Parent site: hero, business grid (8 brands), story, timeline 2016 to 2026, philosophy, footer |
| `/[slug]` | One page per brand: header bar and the brand's site in an iframe (or through `/api/proxy`) |
| `/confirm` | "Email confirmed" / "Link expired" page that every brand's auth callback redirects to |
| `/admin/login` | Password form |
| `/admin` | Overview: contacts by brand and status, emails today and this week, recent contacts, goals and fulfilment cards; brand filter `?brand=` across all admin pages |
| `/admin/contacts`, `/admin/contacts/[id]` | Contacts list (add, filter by brand and status), contact detail with status, payment amount and email history |
| `/admin/leads` | Prospect list (`scrape_leads`): company, website, outreach method, status `new > contacted > responded > qualified > converted / disqualified` |
| `/admin/fulfillment` | Won contacts waiting on delivery (status updates) |
| `/admin/goals` | Targets (leads, closed won, revenue, emails sent, prospects, custom) per brand and period with live current value |
| `/admin/calendar` | Events calendar |
| `/admin/financial` | Income and expense records per brand |
| `/admin/emails` | Email log |
| `/admin/templates` | Edit the per-brand email templates in the database |
| `/admin/blogs` | Blog posts per brand (title, slug, HTML, SEO fields, publish) |
| `/admin/tools` | Software tools list with monthly cost |
| `/admin/dashboards` | Links and iframe previews of each brand's site and admin |
| `robots.ts`, `sitemap.ts` | Sitemap: home + 8 brand pages |

API routes: public `contact` (POST, CORS for the brand domains and any `*.vercel.app`), `notify` (POST, bearer `NOTIFY_SECRET`), `blogs` (GET, published posts per brand), `proxy` (GET any URL); admin `login`, `logout`, `stats`, `contacts` (+`[id]`), `leads`, `fulfillment`, `goals`, `calendar`, `financial`, `emails`, `templates`, `blogs` (+`[id]`), `tools`. Admin routes accept the session cookie or an `X-Admin-Key` header (for an external bot).

## Forms and where submissions go

| Form or caller | Goes to |
|---|---|
| Brand quote and contact forms (CleanGuys, Zillions and the other brand sites) | `POST /api/contact` → `contacts` (source = brand) → branded Resend confirmation → `email_log` |
| Brand apps' status events (orders, jobs, campaigns, buyback, bookings) | `POST /api/notify` → customer email in that brand's theme + admin copy to the brand inbox → `email_log` |
| Supabase sign-up in any brand | DB trigger `handle_auth_signup_to_contacts` adds the person to `contacts` (default source `zillions`) |
| Hourly scheduler | 12-hour follow-up, 3/7/14-day follow-ups, 60-day marketing email, and every 21 days "cross-brand enrollment" (copies the contact into another brand's list) |
| Admin screens | Their API routes with the service key |

## Data and backends

Almash tables (`005`, `009` to `015`): `contacts` (enum `brand_source`, lead status, follow-up and marketing timestamps, cross-brand index, payment amount, form data), `email_log`, `email_templates` (per brand and type, seeded in `009`), `blog_posts`, `goals`, `scrape_leads`, `calendar_events`, `financial_records`, `tools`. The same project holds the Zillions tables (`001` to `004`, `006` to `008`: tenants, products, orders, quotes, design uploads, canvas renders, storage policies), which belong to the Zillions project, not here.

Env var names: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY_CLEANGUYS`, `RESEND_API_KEY_ALMASHAUTO`, `RESEND_API_KEY_ADRUNNERS`, `RESEND_API_KEY_BUYBACKPROGRAM`, `RESEND_API_KEY_ZILLIONS`, `NOTIFY_SECRET`, `ADMIN_PASSWORD`, `OPENCLAW_API_KEY`, `SUPABASE_ACCESS_TOKEN` (workflow secret), `DB_PASSWORD` (migration script prompt).

## Integrations

Resend (five brand accounts), Supabase (DB, Auth trigger, Edge Function cron), Vercel Analytics, WhatsApp link, an external bot through `X-Admin-Key`.

## Content worth keeping

- Parent site copy: hero, the business list with one-line descriptions, the story, the timeline (2016 to 2026, every brand's origin), philosophy section; Pacifico wordmark in red `#C0392B` on black and cream `#F5F0EB`, DM Sans.
- `lib/email-templates.ts` (1,444 lines): per-brand email themes (colours, label, tagline) and copy for about 60 event types across five brands, plus the subject lines in `/api/notify`. Each business copies its own part into its kit email theme; nothing goes out from Almash in another brand's name after cutover.
- `email_templates` seed (`009`): follow-up and marketing copy per brand.
- CRM data (contacts, email log, prospects, goals, financial records, blog posts, tools list): export once into the hub (contacts become leads at the owning business; consent is not carried over unless it was recorded).
- Admin ideas worth keeping in the hub: brand filter on every page, goals with live values, prospect list with outreach method, tools and monthly cost list, financial records per brand, calendar.

## Quality notes

Security (fix in R1):

1. Admin session cookie holds the admin password itself (`admin_session = ADMIN_PASSWORD`), valid 30 days; one shared password, no second factor. Replace with hub SSO.
2. `/api/proxy` fetches any URL for anyone and returns it with frame protection stripped: an open proxy and SSRF hole. Remove it (and the iframe brand pages that depend on it).
3. `/api/contact` puts the visitor's text into the HTML email unescaped, logs the full request body (personal data) and returns database error details; CORS allows any `*.vercel.app` origin; no rate limit or bot check.
4. Consent: the scheduler sends follow-ups and 60-day marketing with "reply to unsubscribe" only (no one-click link), and "cross-brand enrollment" adds people to other brands' lists without their consent; the sign-up trigger adds every account holder to the marketing list. This breaks the hub rule "one business's consent never covers another" and Canada's anti-spam law. Turn both off at cutover; do not port them.
5. The Supabase project ref is hard-coded in the workflow and scripts (not a secret, but tie it to settings). No secret values found in the repo.

Bugs and gaps: build ignores type errors; most brand sites refuse iframes, so `/[slug]` pages often show "could not be loaded"; sitemap and brand pages are thin (no JSON-LD, one-line descriptions); v0 leftovers (`README.md` v0 text, unused shadcn components, `styles/globals.css` duplicate); brand lists hard-coded in four places; follow-up timings and sender addresses are constants.

## Keep or replace

| Keep (port, then adapt) | Replace |
|---|---|
| Parent site pages and copy, timeline and brand list, brand tokens, `/confirm` page idea (each business gets its own on its domain), per-brand email copy (handed to each business), CRM data export, admin ideas listed above | Admin cookie (hub SSO), `/api/proxy` and iframe pages (brand pages with real content and links out), the email relay (`/api/contact`, `/api/notify`) once every brand has its own outbox, the Edge Function scheduler (hub minute tick; follow-ups per business with consent), cross-brand enrollment and the sign-up trigger (removed), the shared Supabase project (own databases per business) |

Cutover order matters: CleanGuys, Zillions and the other brand sites still call `almash.ca/api/contact`, `/api/notify` and `/api/blogs`. Keep those three routes answering (behind rate limits, with the open proxy removed) until the last brand has moved its forms and emails to its own app, then retire them.

## Side branch platform

Read 2026-11-15. `platform` (57 commits, 12 to 13 November 2026, last `d7c636c3` "Kit: Ontario places module") is the earlier home of the shared kit (`packages/kit`), the hub, `infra` and the handoff packs; it never touched the almash.ca site code, so the inventory above is unchanged. Checked against `almash-rebuild` file by file:

| Item on the branch | Decision |
|---|---|
| Kit 0.1.0 to 0.1.2 (jsonb fix, email routed by category, payments, Connect, e-sign, booking core), the Ontario places module and `places.sql.tmpl`, the fail-closed SQL templates | Already in almash-rebuild: every file of the branch is present there, at kit 0.1.7 (newer versions of the same files). |
| Hub (careers, texts, digests, browser calls) | Already in almash-rebuild (R1 and R2 of the hub, newer). |
| Handoff packs for every business (build plans, existing-code audits, SEO pages, owner steps, shared to do) | Already in almash-rebuild under `docs/handoff`, newer. The branch's reverted "every business hosts like CarmaCars" commit stays reverted (hosting is the Almash server, no Vercel). |
| Anything only on the branch | None: no file of the branch is missing from almash-rebuild. Nothing to port. |
