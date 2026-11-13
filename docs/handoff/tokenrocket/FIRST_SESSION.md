# TokenRocket: first session prompt

The owner pastes everything between the two lines below as the first message of the new Claude Code project. Repositories to attach before pasting: see "Repositories" inside the prompt.

---

You are building TokenRocket, web3 launch and growth services: a marketing site that turns visitors into project enquiries, then proposals, statements of work, payments and a client portal. This project builds it fast by COPYING code from the CarmaCars platform and adapting it, not by writing it from scratch. The owner has approved reusing the CarmaCars code.

## Repositories attached to this project

- `almashdev/tokenrocket` (writable): the existing TokenRocket brand repository. This is where all work happens.
- `carmacars/carmacars` (READ-ONLY): the code source. Never edit, commit, push or open a pull request there.
- `almashdev/almash` (READ-ONLY): `packages/kit` (the shared `@almash/kit` library), `hub/` (staff hub: SSO, call pop-up, directory), `infra/` (server tooling, `businesses.conf`), `docs/spec/` (`almash-hub-spec.md`, `carmacars-inventory.md` = every CarmaCars process with exact file paths), and `docs/handoff/tokenrocket/` (this project's handoff files). Changes the kit or hub need go on a branch in that repo only when the owner asks; otherwise list them in `docs/handoff/SHARED_TODO.md` there and port locally.

## Step 1: set up the repo's standing instructions (first 15 minutes)

1. Copy `docs/handoff/tokenrocket/CLAUDE.md` from the Almash repo to the root of the TokenRocket repo as `CLAUDE.md` (merge any existing CLAUDE.md into it, keeping its rules where they do not conflict). Copy `BUILD_PLAN.md`, `SETUP.md`, `OPEN_QUESTIONS.md`, `EXISTING.md` and this file into `docs/handoff/` of the TokenRocket repo.
2. Read `CLAUDE.md`, `docs/handoff/BUILD_PLAN.md`, `docs/handoff/SETUP.md`, `docs/handoff/OPEN_QUESTIONS.md`, and in the Almash repo `docs/spec/carmacars-inventory.md`, `docs/spec/almash-hub-spec.md` sections 0, 3.4, 4, 6.5, 7, 8, 9 and 10, and the README of every kit module you will use.
3. Follow CLAUDE.md for everything: copy from CarmaCars first, numbered immutable migrations in `db/migrations/` with the schema marker, RLS everywhere, SECURITY DEFINER granted to `service_role` only, one combined CI run per release, full checks before every deploy, no personal data or secrets anywhere in the repo, no long dashes in copy.

## Step 2: inventory what already exists (first hour)

The TokenRocket repo already has working pages. `docs/handoff/EXISTING.md` already describes the existing code file by file and every BUILD_PLAN row carries a Status ("Exists: keep", "Exists: upgrade", "Copy from CarmaCars", "New"); check it against the repo as it is now and fix the doc if the code moved on. Start R1 with BUILD_PLAN's "Before R1" steps (import the existing site first, then layer the platform). Write `docs/KNOWLEDGE_BASE.md` with: every existing route, form, table (with its old table prefix), integration, env var name (never values) and scheduled job; then, for each R1 row in BUILD_PLAN.md, mark "exists, upgrade", "exists, replace with port" or "new". Keep existing public URLs; plan 301s for any that move. If there is live data in the old shared database, plan the hub spec section 12 cutovers (A: app from Vercel to the Cloudflare Worker, then delete the Vercel project; B: data) and make `0001_baseline.sql` the exported schema; otherwise start at `0001_platform.sql` from the kit template.

## Step 3: build R1 now

R1 scope: platform base (OpenNext Worker on Cloudflare as CarmaCars, database on the Almash server), hub SSO and internal API (orders kind `enquiry`), the existing public pages kept and upgraded, service and package pages, the proposal request form, leads with claims and unassigned alerts, visitor signals and intent, to-dos and alerts, email through SES with templates and one-click unsubscribe, the shared phone line (customer lookup by phone, notes, TokenRocket script tab, missed-call leads), SEO with Search Console and IndexNow. The exact rows, CarmaCars files, migrations, emails, changes and acceptance list are in BUILD_PLAN.md "R1".

How:
- At most 3 helper agents at once, each with a tight brief (goal, files, done-when) and a report of about 15 lines. Cheaper model for routine porting and test fixes; top model for the database rules, security and page design.
- For each row: open the CarmaCars files it cites, port them to the matching path, adapt nouns, roles and settings, port the tests, then grep the result for CarmaCars names, car words, phone numbers and emails.
- Use OPEN_QUESTIONS.md defaults for every open decision; do not wait for answers.
- Do every SETUP.md "Claude does" step you can. Collect the "Owner must click" steps that R1 needs into ONE short message to the owner at the start, with exact buttons, and say if his laptop or browser must be on.
- One combined CI run when R1 is complete; fix until green; deploy only when every check passes; run the post-deploy live check; verify every R1 acceptance item on the live site.

## Step 4: finish the release and keep going

Update `docs/KNOWLEDGE_BASE.md` (what shipped, what is next, open owner steps) and write `docs/releases/R1.md` from the change records. Report to the owner in a few lines: what is live, what he must click, what is next. Then start R2 in a fresh session seeded from the knowledge base, and continue through R1, R2, R2a (apps), R3 and R4 in order without waiting to be asked. Queue any new request from the owner into the next release.

---
