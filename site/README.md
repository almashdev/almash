# almash.ca (`site/`)

The parent company site on the Almash platform: public pages, the enquiry form, the central careers pages, the staff portal (hub sign-in), the internal API the hub reads, and the old relay routes the brand sites still call.

```
npm ci
bash scripts/db.sh dev          # fresh database almash_site_dev on SITE_PGURL (a superuser URL)
npm run build && npm run smoke  # the built site on port 3101 with the kit's fake hub
npm run check                   # lint, types, unit, database suite, build, smoke
```

Env names are in `.env.example`. Guides: `docs/guides/site-staff.md`. Hosting: `docs/hosting/site.md`.
