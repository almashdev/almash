# Kit 0.121.12: no site turns Brave away, and an alert when Google stops reading one (REQ-155)

- `security/bot-shield.ts`, `seo/crawlers.ts`: BraveSearchBot (Brave's crawler since December 2026), the older Bravebot, SeznamBot, MojeekBot and Qwantbot count as search crawlers, so a limit made for scrapers does not meet them.
- `bin/sitemap-check.mjs`: an address in a sitemap that robots.txt closes is a fault. It found one on Boook, where `/owner` also closed `/owners/guide`.
- `sql/crawl-watch.sql.tmpl`: a new problem `crawler_gone` when Google read under a fifth of the best of the three weeks before (and that week had 700 pages or more). It has no automatic fix: it opens one alert and closes when the numbers are back, or after the better weeks are older than 28 days.
- A brand's steps: take the tag, and one migration that adds the same lines to `app.heal_agent_crawl` (Boook, Ajar, CleanGuys and Zillions have it).
