# Kit 0.121.19: an alert that opens nothing stops the release (REQ-156)

- `bin/alert-links.mjs` (`almash-alert-links`), run by `almash-check-notification-registry`, so every business has it in its checks: it reads the database functions as they run in the end, takes every address they put on an alert, a To do, a phone notice or an email, and looks for its page in `src/app` or a redirect in `next.config`. No page: the check fails and names the address and the line.
- It also fails on a date or time people read written "Jan 02 14:05", in any migration after the one that put the older ones right.
- `docs/notifications/links.json` in the business: `under` (a beginning that a helper puts before a path), `ignore` (a path that is no link, with the reason in words) and `datesAfter` (the number of that migration). A reason that is no longer needed fails too.
- What it found on its first run over the eight businesses, each fixed in `NNNN_alerts_clear.sql`: 6 addresses with no page (Boook 2, AdRunners 2, BuyBack 1, the almash.ca site 1).
- A business takes the tag and writes its `links.json`. No migration.
- The almash repo's own checks run it for the hub and the almash.ca site.
- It reads addresses in SQL only. Whether the person who gets an alert may open the page is not checked here.
