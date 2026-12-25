# Handoff: how the businesses share this platform

Each business has its own repo with its own pack in `docs/handoff/` (build plan, open questions, SEO pages, setup). The first copies that stood here are gone since Dec 25, 2026 (REQ-128): the business repo is the one place. The old text is in git history (`git show c6e354306:docs/handoff/<slug>/BUILD_PLAN.md`).

| File | What |
|---|---|
| `almash/` | The pack of this repo: almash.ca and the hub |
| `SEO_STRATEGY.md` | Shared programmatic SEO approach: the one place set in `@almash/kit/places`, the shared generator, cross-site linking rules, totals per business |
| `SHARED_TODO.md` | What the kit, hub or infra still lacks that two or more businesses need, with the CarmaCars files to port |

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

almash.ca/careers lists every role across the businesses; each business's /careers syncs from the hub (its own roles, its branding, central application). Almash hires the shared Executive Assistant / Customer Service / Operations role (full time; pay is typed in hub Hiring, never in the repository) and Sales (commission only). PiggyBank stays separate.
