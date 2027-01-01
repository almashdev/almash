# Kit 0.121.12: one refused sitemap read no longer fails a deploy's last check (REQ-112)

- Found in the Zillions deploy of Jan 1: the site was live and right, and "live-overflow" ended with "no pages found in the sitemaps". The reader asked once, a minute after the site had started, and hid the reason.
- `bin/sitemap-urls.mjs` asks up to three times, 5 and 10 seconds apart, and prints why a file was refused. A sitemap that stays refused still fails the check.
- A brand's steps: take the tag. No migration.
