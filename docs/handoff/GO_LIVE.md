# Almash hub go-live

What it takes to put hub.almash.ca and almash.ca live. Checked 2026-11-20 against branch `almash-rebuild` (hub schema 0012). Nothing has been deployed and no money spent. Owner clicks: `docs/handoff/OWNER_STEPS.md` (rows 1 to 19 as before, 20 to 23 from the R48 port).

## Check status

| Check | Where | Status |
|---|---|---|
| Hub database suite (14 files, 310 assertions) | local scratch Postgres | Run locally; see NEXT.md for any failure left |
| Hub unit tests (67) and TypeScript | local | Pass |
| Production build, smoke, end to end | CI (draft PR almash-rebuild to main) | Waits for CI; never run on the small machine |
| Security audit, 20-point checklist | Opus session | Pending |

## What the port added

| Port item | State |
|---|---|
| Skeletons, motion tokens | Done: portal `loading.tsx`, skeleton and motion block in `hub.css`, reduced motion honoured |
| Notification preferences for every user type | Done for hub staff (`/preferences`: topics by email, digest instant, daily or weekly; locked kinds stay on); `digest_due` honours it |
| Business cards | Done: owner-only Cards page, one card per brand (PiggyBank bearer key, TokenRocket signed contract, CarmaCars read-only key). Rules: https only, no redirects, 3 s timeout, 64 KB limit, scalar values only; keys sealed with AAD per brand and never shown again |
| Turnstile | Site key read at run time. Forms send the token and the server verifies it, fail closed in production. Client IP from `CF-Connecting-IP` only |
| Ledger | Not ported: the hub does not handle money (no payments, invoices or payouts) |
| Tips, fee evidence, rewards, data checks, social calendar | Not applicable at the hub; they live in each brand |
| Hiring and onboarding | Existing careers, applicants, hire flow. Not done: agreement before academy, academy nudges, WhatsApp group links, suspension emails (NEXT.md) |
| Native app | Not applicable: hub staff use the responsive web portal |
| Branded mail | SPF, DKIM, DMARC with the server; BIMI logo and certificate pending (row 23) |
| Security audit | Pending (Opus) |
