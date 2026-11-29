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

## Round 4 port (2026-11-25): staff meeting, calendar invites, in-site calls

| Item | State |
|---|---|
| Weekly staff meeting for all Almash staff | Done: `/meeting` (next meeting, Join, Add to calendar, this week's slides, own birthday), Admin schedule, skip a week, top incident, tech updates, attendance; migration 0017 |
| Deck slides (CarmaCars 4600, 4620) | Done: visitors trend (from the businesses' `visitors*` counts), top incident (or an Admin's pick), disputes and chargebacks (counts only), birthdays, a line per team member, bugs fixed with reporter shout-outs and the open count, tech updates |
| Calendar invites by email (5000) | Done: the weekly series to every team member (REQUEST, updates on any change, EXDATE for a skipped week, CANCEL when someone leaves); interview invites with the candidate's own call link, moves and cancels; `.ics` built by kit `calendar` |
| In-site calls (5010, 5011) | Built behind the kit provider seam, **off** until the shared LiveKit is configured; the outside link is the fallback. Build checked locally (`next build` passed) |

### Owner steps (round 4)

1. Server: start the shared LiveKit (`infra/livekit/README.md`): copy `livekit.yaml.tmpl` to `/opt/almash/env/livekit.yaml`, fill one secret per build, `docker compose -f infra/livekit/docker-compose.yml up -d`, open UDP 50000-60000 and TCP 7881.
2. Cloudflare: add `calls.almash.ca` A record to the server, **DNS only** (grey cloud).
3. Hub env (`/opt/almash/env/hub.env`): `CALLS_PROVIDER=livekit`, `LIVEKIT_URL=wss://calls.almash.ca`, `LIVEKIT_API_KEY=hub`, `LIVEKIT_API_SECRET=` the hub secret from step 1. Restart the hub.
4. In the hub, `/meeting`: check the day and time (default Monday 10:00 Toronto, 30 minutes). Invites go to every team member on the next minute tick.
