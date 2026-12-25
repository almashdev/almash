# Kit 0.58.0: files on the server, forms without a bot check key (REQ-078)

- `@almash/kit/storage` has `supabaseStore`: a site keeps its private files on its own storage on the server (in the nightly backup). Before, a site with no `STORAGE_*` keys had nowhere to keep a signed document.
- `@almash/kit/security` has `fromOwnPage` (from Zillions): while a site has no Turnstile key, its public forms accept a browser on the site's own page and nothing else.
- Server job `storage-check`: writes, reads and removes one test file through a site's storage and prints yes or no.

No data changed: a brand gets it with the version bump.
