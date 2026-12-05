# Parity gaps: hub (hub.almash.ca) and site (almash.ca), REQ-068

Walked Dec 5 against CarmaCars `main`. The matrix file counts overstated some gaps: the hub already had these under other names. Status is for this branch `claude/parity-hub-site`.

| Area | CarmaCars | Hub or site today | Fix | Status |
|---|---|---|---|---|
| To-do desk | `/admin/todos` | Hub `/todos` (close, take, snooze, filters) | none needed, matrix said missing by name only | exists |
| Messages inbox | staff messages | Hub `/phone` (shared line threads, replies) and `/inbox` | none | exists |
| Live (now) | live desk | Hub `/visitors` (live per business), `/meeting/live`, phone pop-up | none | exists |
| Alerts, audit, bug reports, activity | desks | Hub `/alerts`, `/audit`, `/bug-reports`, `/activity` | none | exists |
| Unanswered and not opened | `/admin/unanswered` | none | Hub `/unanswered`: texts and missed calls, approvals, unseen alerts, untaken To-dos, limits in setting `unanswered.minutes` (hub 0020) | done |
| Desk-wide search | admin search | only a customer search | Hub `/search` over customers, To-dos, alerts, approvals, phone threads (0020) | done |
| What's new feed | what's new page | tech updates only in the weekly deck | Hub `/whats-new` reads `hub.tech_update` (0020) | done |
| Reports and KPIs | reports desk | Earnings only | Hub `/reports`: counts now and by day per business (0020) | done |
| Sales leads desk | leads | Hub `/leads` | none | exists |
| Hiring desk | hiring | Hub `/hiring` (hub is the one place) | none | exists |
| Town hall deck | call deck | Hub `/meeting` | none | exists |
| Role agents | agents | Hub `/agents` (PR 40, REQ-067) | owned by REQ-067 | exists |
| Beacon, visitors map (site) | visitor beacon | Site `Beacon.tsx`, `/api/t`, `/staff/visitors` | none | exists |
| llms.txt, sitemap, JSON-LD (site) | yes | Site routes exist | none | exists |
| On-site search (site) | site search | none | kit search 0.4.1: `/api/search/index`, dialog ("/" and Ctrl+K) in the public and staff headers, unit test (site PR) | done |
| Portal sounds (hub) | sounds | none | kit module, not tagged yet | waiting on kit |
| Live chat (site) | AI chat with hand-back | none | kit chat 0.4.0: site migration 0023, `/api/chat`, `/api/staff/chat`, widget on public pages, `/staff/chat` inbox, auto-close job in the tick, 26 DB tests, smoke checks (site PR) | done |
| Axe in e2e (hub, site) | 30 files | no e2e at all in hub or site | kit axe and Lighthouse CI template, not tagged yet | waiting on kit |
| Lighthouse in CI | yes | none | same kit template | waiting on kit |
| Gift cards, wallet card, referral, rewards (hub) | customer features | Hub has no customers | not applicable: the hub is staff-only | n/a |
| Store app shell (hub) | Capacitor app | none | owned by the apps release (R2b) | other thread |
| Customer account area (site) | bookings, profile, rewards | Site has no customer accounts (CLAUDE.md) | not applicable | n/a |
| Phone notice, dedicated number | CarmaCars dedicated line | shared line by rule | not applicable by owner rule | n/a |

Live chat needs `LLM_URL` (and optionally `LLM_MODEL`) in the site env file: without it the assistant hands every chat to a person. A waiting chat is also a site alert the hub reads (site 0024, `chat_waiting`, urgent), so hub staff see it on the hub Alerts and Unanswered pages.

Browser check Dec 5 at 375px and 1440px (Playwright, built apps on a test database): hub Unanswered, Search, What's new and Reports and site home, search dialog and chat widget render with no horizontal overflow; the site header was fixed for phones (search button beside the wordmark, links on their own row). Not browser-checked: the staff chat inbox and staff header (they need hub SSO). Kit notes for the parity-kit thread: the search footer says "Signed in, your own records too" even without `mineUrl`; the first Esc in the search box only clears the text; the chat panel is empty until the first message (no greeting shown).
