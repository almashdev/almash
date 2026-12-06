# REQ-074 (CarmaCars REQ-785): Googlebot never meets a server error

Owner, Dec 6: "Monitoring google bigquery is very important so that u can make sure that the Google bots r never hitting server errors so that their bot traffic for our sites increases"

## Why not BigQuery alone
Search Console's bulk export to BigQuery holds only search performance (clicks, impressions, position), no crawl stats and no status codes, and the Crawl stats report has no API. Google lowers its crawl rate when a site answers 5xx or slowly, so the errors must be seen the same minute, from the server.

## How it differs from CarmaCars
CarmaCars counts inside its own Node server (`web/scripts/vps-server.mjs`). An Almash app runs Next's standalone `node server.js` with no server entry of ours, so the count moves to the edge every business shares: Caddy's access log. `almash heal` (every minute) reads the last 3 whole minutes (`infra/lib/crawl.sh`), keeps the lines of Googlebot and Bingbot whose address passes reverse and forward DNS, counts them per site and minute, and calls `app.heal_agent_crawl` in each business database. Answers Cloudflare served from its cache never reach Caddy and are not counted. CarmaCars' in-process "rewarm" is not ported: Almash apps keep no copy to warm.

## What a business gets (kit 0.4.11, `sql/crawl-watch.sql.tmpl`)
- `app.crawler_minute`: one row a minute and engine, 35 days.
- `app.heal_agent_crawl(minutes, now)`: stores the minutes (a minute read again never lowers its count) and returns the problems of the last 10 minutes; the agent adds them to its report so the self-healing engine opens incidents:
  - `crawler_down` (3 or more answers 502, 503 or 504): fix "Restart the website".
  - `crawler_slow` (5 or more answers of 5 s or more, or an average over 3 s on 20 pages): fix "End idle database connections".
  - `crawler_app_error` (1 or more other 5xx): no safe fix; escalated once with the pages (alert, To do, bug report).
- `app.heal_status` gains `crawlers` (patched in with `patch_fn`); the kit's Admin > Self-healing shows the card "Search engine crawlers (24 hours)".
- Minutes reach the database as a psql variable, and a logged path keeps URL-safe characters only.

## Owner's last clicks (BigQuery, to see the result)
Per Search Console property: a billing-enabled Google Cloud project, BigQuery API on, dataset "searchconsole", IAM for search-console-data-export@system.gserviceaccount.com (BigQuery Job User and Data Editor), then Search Console > Settings > Bulk data export. First export within 48 hours, no backfill.

## Tests
`packages/kit/src/sql/tests/20_crawl_watch.sql`, `infra/tests/crawl.test.sh`, `packages/kit/src/heal/heal.test.ts`.
