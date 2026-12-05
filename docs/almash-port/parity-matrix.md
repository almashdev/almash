# Parity matrix: CarmaCars vs every Almash build (Dec 5, 2026)

Owner: REQ-068 ("just as nice if not nicer than the CarmaCars build in terms of features and processes and flows and interactive aspects and layout and pages and search-ability").

## How this was measured
Counts are the number of files on each repo's `main` (shallow clone Dec 5 14:40Z) that match the capability's keywords in `src/`, `db/migrations/` (or `supabase/migrations/`) and `.github/`. A count is a presence signal, not proof of quality: 0 means missing, 1 to 3 usually means a stub or a mention, 10 or more means a real feature. Every gap below gets a file-level check before its build starts (CLAUDE.md rule 5). CarmaCars figures are `web/`. Work still on open branches is not counted. Hub = hub.almash.ca (staff, shared line); Site = almash.ca.

## Matrix (file counts)

| Capability | CarmaCars | Site | Hub | CleanGuys | Zillions | Ajar | Boook | BuyBack | AdRunners | TokenRocket | PiggyBank |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Academy and guides | 83 | 17 | 4 | 37 | 42 | 47 | 37 | 40 | 33 | 25 | 34 |
| Guide me | 25 | 6 | 5 | 7 | 7 | 8 | 7 | 7 | 6 | 7 | 7 |
| Self-heal | 17 | 0 | 0 | 7 | 7 | 9 | 11 | 7 | 7 | 8 | 7 |
| Site errors | 4 | 0 | 0 | 2 | 2 | 1 | 2 | 1 | 1 | 2 | 2 |
| Rewards and stamps | 98 | 13 | 22 | 39 | 63 | 60 | 70 | 54 | 45 | 32 | 47 |
| Phone (Quo, Twilio) | 329 | 12 | 22 | 138 | 89 | 92 | 43 | 122 | 56 | 23 | 46 |
| E-sign | 347 | 7 | 20 | 38 | 90 | 25 | 50 | 47 | 42 | 28 | 33 |
| Careers and hiring | 60 | 44 | 8 | 25 | 25 | 8 | 18 | 9 | 5 | 12 | 21 |
| Staff schedule, clock, payroll | 146 | 2 | 2 | 11 | 7 | 4 | 25 | 7 | 2 | 2 | 0 |
| To-dos | 89 | 16 | 14 | 54 | 39 | 66 | 39 | 51 | 40 | 30 | 34 |
| Bug reports | 27 | 7 | 11 | 25 | 9 | 12 | 8 | 26 | 7 | 5 | 13 |
| Search Console sync | 56 | 4 | 0 | 18 | 32 | 41 | 9 | 26 | 23 | 27 | 3 |
| IndexNow | 17 | 0 | 0 | 5 | 27 | 11 | 7 | 10 | 10 | 17 | 7 |
| JSON-LD | 38 | 13 | 0 | 14 | 24 | 19 | 10 | 25 | 8 | 13 | 2 |
| llms.txt | 6 | 1 | 0 | 2 | 2 | 1 | 1 | 1 | 1 | 2 | 1 |
| Axe accessibility tests | 30 | 0 | 0 | 19 | 10 | 3 | 52 | 3 | 16 | 14 | 0 |
| Marketing email and unsubscribe | 38 | 17 | 0 | 21 | 14 | 27 | 15 | 32 | 17 | 19 | 15 |
| Referral | 114 | 1 | 0 | 5 | 31 | 0 | 28 | 23 | 0 | 2 | 43 |
| Reviews | 440 | 4 | 1 | 36 | 25 | 83 | 50 | 61 | 7 | 21 | 50 |
| Lead intent score | 5 | 0 | 0 | 1 | 19 | 1 | 0 | 8 | 0 | 6 | 1 |
| Unanswered and not-opened alerts | 15 | 2 | 1 | 14 | 0 | 2 | 25 | 7 | 1 | 11 | 7 |
| **Live chat (AI, hand-back)** | 61 | 0 | 0 | 0 | 0 | 1 | 4 | 6 | 0 | 0 | 2 |
| **Visitor map and pulse** | 45 | 0 | 2 | 0 | 0 | 0 | 0 | 16 | 0 | 10 | 2 |
| **On-site search** | 47 | 0 | 0 | 1 | 1 | 16 | 0 | 21 | 5 | 1 | 7 |
| **Store app shell (Capacitor)** | 21 | 0 | 0 | 0 | 10 | 11 | 12 | 11 | 0 | 3 | 2 |
| **Push (web and native)** | 14 | 0 | 1 | 0 | 4 | 6 | 3 | 7 | 2 | 1 | 4 |
| **Portal sounds** | 5 | 0 | 0 | 1 | 0 | 0 | 1 | 1 | 0 | 8 | 0 |
| **Local AI (Ollama) in code** | 14 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| **Social auto-post** | 63 | 0 | 0 | 3 | 7 | 2 | 3 | 22 | 2 | 0 | 5 |
| **Gift cards** | 37 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| **Wallet stamp card** | 9 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| **What's new feed** | 18 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| **Town hall / call deck** | 42 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| **Role agents** | 0 | 0 | 4 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| **Lighthouse in CI** | 4 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| i18n and hreflang | 20 | 0 | 0 | 0 | 0 | 0 | 0 | 4 | 0 | 0 | 0 |
| Airwallex | 0 on `main` (lives on the unmerged CarmaCars train branch) | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

Bold rows are the clear gaps. The CarmaCars column is its `main` (Dec 5 04:46Z); capabilities on its unmerged train branches (Airwallex, role agents, newest sounds) are not counted. Airwallex for Almash is REQ-064, owned by the port thread.

## What fits which business
- CleanGuys (cleaning, subscriptions): live chat, search, visitor map, push and app shell, gift cards, wallet stamp card, whats-new, social, Lighthouse.
- Zillions (print shop orders): live chat, search, visitor map, gift cards, wallet card, whats-new, unanswered alerts (0 today), social.
- Ajar (rentals marketplace): live chat, visitor map, referral (0 today), push done, gift cards, whats-new, social.
- Boook (bookings): live chat, search (0 today), visitor map, push, gift cards, whats-new, sounds.
- BuyBack (seller program): live chat done in part, visitor map and search done in part, wallet card, gift cards not needed, referral done, i18n started.
- AdRunners (ad requests): live chat, visitor map, app shell (0 today), push, search, referral, whats-new, unanswered alerts.
- TokenRocket (proposals): live chat, search, app shell, push, social, whats-new. No Quo by rule.
- PiggyBank (own rules, outside the hub): live chat started, search started, visitor map, push, Search Console sync, axe in CI, Lighthouse.
- Hub and Site: not customer shops. Site gets search, visitor beacon, axe, Lighthouse, llms.txt check. Hub gets whats-new and sounds.
- CarmaCars-only, never ported: insurer rentals, fleet and tolls, deposits, owner statements, dispute pack, car photo studio, VPS pool split.

## Owned by other threads (not rebuilt here)
- SEO pages per brand, heroes, games and animations, email and notification map, port rounds 6 and train 2, kit 0.3.0 re-vendor, deploys and domains, Airwallex (REQ-064), shared Quo and Twilio extensions (REQ-065), role agents (REQ-067).

## Build order (kit first, so every brand gets it in one step)
1. Kit modules, each copied from CarmaCars and re-skinned by brand tokens: local-AI live chat with hand-back and escalation, on-site search, visitor map and pulse, portal sounds, whats-new, push and app-shell checks, Lighthouse and axe CI template.
2. Per-brand wiring, one branch and PR per brand, `[skip ci]` commits, one full suite per brand before merge: CleanGuys first (reference), then Zillions, Ajar, Boook, BuyBack, AdRunners, TokenRocket, PiggyBank.
3. Brand-fit extras: gift cards, wallet stamp card, social auto-post, referral where 0.
4. Page-by-page check on phone and desktop for every brand (layout, forms, flows), fixes from that pass.

## Part 2: page and portal route walk (Dec 5, second pass)
Method: every `page.tsx` under `src/app` (route groups stripped) in CarmaCars `main` (438 routes: 68 admin, 70 staff, 8 account, 59 public segments) against each brand's `main`. Y = a route of that name exists; a missing name may exist under a business noun (for example "offers" as "quotes"), so each brand thread confirms before building. Hub and Site excluded (not shops).

### Admin and staff desks (CarmaCars segment; fits when marked)
| Desk | Clean | Zill | Ajar | Boook | BuyB | AdRun | TokenR | Piggy | Note |
|---|---|---|---|---|---|---|---|---|---|
| alerts | Y | . | Y | Y | Y | Y | Y | Y | Zillions missing |
| audit log | Y | Y | Y | . | . | . | Y | Y | |
| bug reports | Y | Y | Y | . | . | . | . | . | |
| unanswered / not opened | . | . | . | Y | . | . | . | . | all but Boook |
| live (now) | . | . | . | . | . | . | . | . | all |
| live map | . | . | . | . | Y | . | . | . | all but BuyBack |
| messages inbox | . | . | . | . | . | . | . | Y(chat) | all |
| sales-leads desk | . | . | . | . | . | . | . | . | all |
| tasks / To do desk | . | . | . | . | . | . | . | . | all (to-do data exists, no desk page) |
| timesheet, schedules, payroll | . | . | . | . | . | . | . | . | staff pay: where the brand has paid staff |
| reports / KPIs | . | . | Y | Y | Y | . | . | . | |
| money, payouts, reconciliation | partial | partial | partial | partial | partial | . | . | partial | reconciliation absent everywhere |
| invoices | Y | . | . | . | . | . | . | . | |
| reviews desk and review requests | . | . | . | Y | Y | . | . | Y | |
| referral partners | . | . | . | . | . | . | . | . | all |
| check-ins, incidents | . | . | . | . | . | . | . | . | fits Ajar, Boook, CleanGuys (job photos), AdRunners (proof) |
| deposit reviews | . | . | . | . | . | . | . | . | fits Ajar, Boook |
| company documents, government forms | . | . | . | . | . | . | . | . | company documents fit all; forms not applicable |
| search (desk-wide) | . | . | . | . | . | . | . | Y | all but PiggyBank |
| townhall (call deck) | . | . | . | . | . | . | . | . | Almash weekly deck lives in the hub |
| hiring desk | . | . | . | . | . | . | . | . | by rule centralised in the hub: not applicable per brand |

### Public pages
| Page | Clean | Zill | Ajar | Boook | BuyB | AdRun | TokenR | Piggy |
|---|---|---|---|---|---|---|---|---|
| how it works | . | . | Y | . | . | Y | . | Y |
| guides index | . | . | . | . | Y | . | . | . |
| gift cards | . | . | . | . | . | . | . | . |
| cancellation policy | . | . | . | . | . | . | . | . |
| review a job/stay page (/review) | . | . | . | . | . | . | . | . |
| link expired page | . | . | . | . | . | . | . | . |
| two-step page | . | . | . | . | . | . | . | . |
| create account, reset password | . | . | Y | . | . | Y(reset) | . | . |
| privacy, terms | Y | Y | Y | Y | Y | Y | Y | . (missing) |
| unsubscribe page | Y | Y | Y | Y | . | Y | Y | Y |
| on-site search page | . | . | Y | . | Y | . | . | Y |
| partners page | . | Y | . | Y | . | . | . | Y |

### Customer account area (CarmaCars: bookings, documents, gift cards, guide, incidents, notifications, profile, rewards)
Notifications page: Zillions, Ajar, Boook, AdRunners, TokenRocket have it; CleanGuys, BuyBack, PiggyBank do not. Profile page: Ajar, BuyBack, TokenRocket only. Rewards: Zillions, Boook, BuyBack, PiggyBank only. Account guide, documents and gift cards: none.

### What a route walk cannot see (each brand thread checks by using the page)
Behaviour inside shared pages: forms keep what was typed, live updates without reload, sort newest first, alerts routing, role menus (one place per job), empty states, 375px layout, sounds, push, keyboard use, and every email a flow sends. Brand threads walk each CarmaCars flow end to end (request, offer or quote, sign, pay, deliver, review, refund, support) and log each divergence as a gap row in their brand's `docs/almash-port/parity-gaps.md`.
