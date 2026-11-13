# Handoff: one Claude Code project per business

Each Almash business is built in its own Claude Code project, fast, by copying code from the CarmaCars platform and adapting it. This folder holds one handoff set per business plus the cross-business pieces:

| Folder or file | What |
|---|---|
| `<slug>/CLAUDE.md` | The project's standing instructions (copied to the business repo's root) |
| `<slug>/FIRST_SESSION.md` | The exact prompt the owner pastes to start the project |
| `<slug>/BUILD_PLAN.md` | Ordered releases; every inventory row for the business placed in a release |
| `<slug>/SETUP.md` | Accounts, keys, DNS: "owner must click" vs "Claude does" |
| `<slug>/OPEN_QUESTIONS.md` | At most 5 blocking decisions, each with a default so work never waits |
| `<slug>/SEO_PAGES.md` | Programmatic SEO pages: families and counts, serving, quality gate, CarmaCars files to copy, releases (placed in BUILD_PLAN.md) |
| `SEO_STRATEGY.md` | Shared programmatic SEO approach: the one place set in `@almash/kit/places`, the shared generator, cross-site linking rules, totals per business |
| `SHARED_TODO.md` | What the kit, hub or infra still lacks that two or more businesses need, with the CarmaCars files to port |

Businesses: `almash`, `zillions`, `cleanguys`, `adrunners` (handoff batch A), `tokenrocket`, `ajar`, `boook`, `piggybank` (batch B), `buyback` (batch C). PiggyBank is a standalone build outside the Almash platform.

## How the owner launches a project (about 5 minutes, once per business)

1. In Claude Code, create a new project named after the business.
2. Attach the repositories:
   - the business repo, writable (`almashdev/<slug>`; for PiggyBank its own repo in its own account);
   - `carmacars/carmacars`, read-only (never written to);
   - `almashdev/almash`, read-only (kit, hub, infra, specs, these handoff files).
3. Open `docs/handoff/<slug>/FIRST_SESSION.md`, copy the text between the two lines, paste it as the first message.
4. Answer the one "owner must click" message Claude sends at the start of R1 (Stripe, nameservers, the Cloudflare token and account id, Search Console and the like). Everything else runs on defaults.

Until the `almashdev` organisation exists, projects cannot start; the handoff files wait here.

## Hosting (owner rule 2026-11-13)

No Vercel. Every Almash business hosts exactly like CarmaCars: Next.js built with OpenNext and deployed as a Cloudflare Worker (`web/open-next.config.ts`, `web/wrangler.jsonc`), with R2, KV, D1, Turnstile, the Email binding and Images as CarmaCars uses them, Worker cron triggers for the minute tick, the first-party beacon for analytics, self-hosted Supabase/Postgres for the data, and GitHub Actions modelled on CarmaCars `ci.yml` (deploy by `scripts/deploy/cloudflare.sh`). The only deploy secrets are `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. The Almash server (OVH) runs only the databases, the slim Supabase services and the hub services, as CarmaCars' server does. Existing Vercel sites move to their Worker and then the Vercel project is deleted. Each pack's `CLAUDE.md` has the same section; PiggyBank uses its own Cloudflare account and database server.

## Build order across businesses

| # | Project | Starts when | Why this place |
|---|---|---|---|
| 0 | Hub (this repo, phases 0 to 2) | Now | Every business needs SSO, the internal API client, the comms gateway and the server before its R1 can deploy. |
| 1 | `almash` | Hub phase 2 passed | Smallest site, no customers: proves the kit, the deploy path and the hub contract end to end (spec phase 3). |
| 2 | `buyback` | `almash` R1 live | Quote and enquiry only at R1 (the estimator becomes a real quote, then a lead; no payments yet), so it carries the same low risk as TokenRocket and proves the quote-to-lead path with real customers early. Payouts, ID checks and inspection come in R2, after the hub comms gateway exists. |
| 3 | `tokenrocket` | `buyback` R1 live | Enquiry-only at R1 (no bookings, no deposits, no supply side): the lowest-risk real business; first to prove email through SES, leads, signals and the phone lookup with customers. Spec 12.1 puts it second. |
| 4 | `adrunners` | `tokenrocket` R1 live | Batch A plan; spec 12.1 order. |
| 5 | `boook` | Hub comms gateway (phase 4) live | Single-sided inventory that maps almost one to one onto the CarmaCars booking engine (request, offer, sign, pay, deposit, handover, owners, statements), so it reuses the most code with the fewest changes. Its R2 builds the shared payments holds and e-sign pieces that Ajar then reuses. |
| 6 | `cleanguys` | `boook` R1 live | Batch A plan; spec 12.1 order. |
| 7 | `ajar` | `boook` R2 live | Two-sided marketplace: needs everything Boook proved plus Stripe Connect payouts, contact masking and trust and safety. Starting after Boook R2 means holds, e-sign, iCal and photo pipeline are already ported once. |
| 8 | `zillions` | `ajar` R1 live | Largest (suppliers, white label, on-demand TLS); spec 12.1 cuts it over last. Batch A plan. |
| 9 | `piggybank` | All Almash R1s live | Lowest priority and standalone: own Cloudflare account, database server, accounts and sign-in, so nothing it needs comes from the hub. It copies the finished kit and infra, so starting last gets the most mature copies. |

Projects 2 onward can overlap: a project starts when its "starts when" is met, not when the one before it is finished. Keep at most two projects in active release at once to respect the per-project helper and CI limits.

## What the hub and kit must have before each business starts

| Business | Must exist before its R1 deploys | Can be ported locally if missing (then listed in SHARED_TODO) |
|---|---|---|
| buyback | Hub phase 2 (sign-in, SSO endpoints, JWKS), server slot `buyback`, kit tag with `sso`, `internal`, `security`, `platform`, `email`, `track`, `alerts`, `seo`, `ui`, `storage` and the SQL templates; SES account (phase 3). R2 payouts need the hub comms gateway (phase 4) for texts | Email template builder, settings/events/status-flow SQL, lead pipeline extras, e-sign and PDF (bill of sale), identity review queue |
| tokenrocket | Hub phase 2 (sign-in, SSO endpoints, JWKS), server slot `tokenrocket`, kit tag with `sso`, `internal`, `security`, `platform`, `email`, `track`, `alerts`, `seo`, `ui` and the SQL templates; SES account (phase 3) | Email template builder, settings/events/status-flow SQL, lead pipeline extras, cookie and unsubscribe pages |
| boook | All of the above, plus hub comms gateway (phase 4: Quo webhooks, `comms/text`, caller lookup fan-out) and the hub `app.brand` row | Payments holds and pay links, e-sign and PDF, iCal sync job, places gazetteer, image pipeline |
| ajar | All of the above, plus the Boook ports of payments holds, e-sign, iCal and image pipeline moved into the kit (or copied from the Boook repo) | Stripe Connect payouts, contact masking, ID read and review queue, risk panel |
| piggybank | Nothing from the hub. A kit tag to vendor and the `infra/` folder to copy | Everything; it vendors and copies |

Phone rule for every Almash business except PiggyBank: the hub owns the one shared Quo number; a business never holds a Quo key, answers `customers/lookup?phone=`, and sends texts through `POST hub/internal/v1/comms/text` (inventory section 10b).

## How projects share code (one page)

**Three repositories per project.** The business repo is the only one written to. The CarmaCars repo is attached read-only as the code source. The Almash repo is attached read-only for the kit, the hub, the infra templates and the specs.

**The map.** `docs/spec/carmacars-inventory.md` lists every CarmaCars process with its exact files, migrations and emails, and marks each business Y (take as is), A (adapt, with the reason) or N. Each `BUILD_PLAN.md` walks its business's column row by row and places every row in a release.

**Copy, then adapt. For every row:**
1. Check the kit first. If `@almash/kit` already has the piece (SSO, internal API, security headers and guards, rate limits, Turnstile, SES outbox, SNS, Stripe Checkout, storage, tracking, live updates, alerts, SEO, sort, guides, forms, UI shell), import it from the kit and port only what is missing.
2. Open the cited CarmaCars files and their tests, emails and migrations.
3. Copy the code to the same place in the business repo: `web/src/X` becomes `src/X`; `supabase/migrations/NNNN_x.sql` is re-written as the business's next number in `db/migrations/` with `-- ported from carmacars NNNN_x.sql`; `supabase/functions/*` become minute-tick jobs (no Edge runtime on the server); `supabase/tests` become `db/tests`.
4. Adapt: nouns (no car, vehicle, renter, fleet, VIN, plate words), roles from `/meta`, settings instead of constants, the shared phone line instead of a dedicated number, hub SSO instead of staff passwords, this brand's design tokens.
5. Port the tests and make them pass; grep for CarmaCars names, car words, numbers and emails before committing.

**Kit first, then local, then kit again.** When two businesses need something the kit lacks, the first business ports it locally (`src/lib/<module>-local/`) and adds a line to `SHARED_TODO.md`. A kit release absorbs it; later businesses import it; the first business switches at its next release. Nobody forks kit code.

**Pinning.** Businesses depend on `"@almash/kit": "github:almashdev/almash#kit-vX.Y.Z"`. Upgrading the kit tag is a normal change inside a release, never a separate deploy.

**Never.** No writes, branches or pull requests to the CarmaCars repo. No CarmaCars names, data, prices or wording in a business repo. No business reads another business's database; everything crosses through the hub contract. No personal data or secrets in any repo.

**PiggyBank** follows the same copy rules but vendors kit source into its own repo and copies `infra/`; it never imports from or connects to the Almash platform.

## Settled across businesses (not repeated per business)

- Legal entity and mailing address in email footers and privacy pages: per brand, from settings (spec 14.5). Default until the owner says otherwise: the parent company's legal name and mailing address as shown on the Almash site.
- Template note: `docs/spec/almash-kits/CLAUDE.md.template` says `supabase/migrations/`; spec section 4 and the kit's `check-migrations` use `db/migrations/`. The handoff CLAUDE.md files use `db/migrations/` (SHARED_TODO item 12).

## Email branding

Every business sends every email in its own brand (name, logo, colours, voice, sender on its own domain, footer). The kit's email module takes a per-business theme; no business ever sends as another. See each pack's CLAUDE.md.

## Apps (owner rule 2026-11-13)

Every Almash business ships real iOS and Android apps, not only a website. Each one copies CarmaCars' store app rather than writing its own: the Capacitor shell in `apps/carmacars/` (asset, native-setup and `check-app` scripts, store listing drafts), `.github/workflows/apps.yml` (manual builds to TestFlight and Play Internal testing), `docs/apps/` (publish steps, store listing), `web/src/lib/native/` (bridge, shell, camera), `web/src/features/app-shell/`, `web/src/server/app-shell.ts`, `web/src/app/app/route.ts`, `web/src/lib/push/fcm.ts`, `api/app-links/` and migrations `0390_native_apps`, `0391_native_apps_guides` (inventory section 27 "Store app (Capacitor)", plus "Native app links", "Web push + native push", "Account deletion").

- One app per business for every role in it (customers, suppliers or crews, staff); the Almash app is the hub staff app across brands. The shell opens the business's own `/app`, so every web release reaches the app with no new store build.
- Each app is in its business's own brand: name, icon, splash, colours, alert channel, deep links on its own domain, push through Firebase Cloud Messaging, store listing copy and screenshots. No CarmaCars or other-brand name, icon or colour.
- Each BUILD_PLAN has an apps release (usually `R2b`, right after the first web release with accounts) and each CLAUDE.md an "Apps (owner rule)" section.
- Store accounts: one Apple Developer team and one Google Play organisation under Almash Corp for every Almash business (one app record each); the owner enrols once (D-U-N-S, fees, agreements), Claude does the rest (SETUP.md in each pack).
- PiggyBank is separate: its own developer accounts and its own copy of the shell, never under Almash Corp.
- The shell is ported once into the kit as a template (SHARED_TODO), so the second business onward copies it from there.

## Central careers

almash.ca/careers lists every role across the businesses; each business's /careers syncs from the hub (its own roles, its branding, central application). Almash hires the shared Executive Assistant / Customer Service / Operations role (US$500/month, full time) and Sales (commission only). PiggyBank stays separate.
