# Hosting almash.ca and the hub

Owner rule, November 13, 2026: no Vercel and no Cloudflare Workers. Both apps run on the Almash server.

| Piece | How |
|---|---|
| Website | `next build` with `output: 'standalone'`, one container per app behind Caddy (`site/infra/Dockerfile`, `infra/docker/app.Dockerfile` for the hub). The site's build root is the repository, so its server is `.next/standalone/site/server.js` |
| Database | Postgres on the same server: `almash_site` (roles `alm_*`) and `hub`. Numbered migrations, schema marker, row-level security on every table |
| Scheduled jobs | The minute tick inside each Node process (`site/src/instrumentation.ts`); `POST /api/tick` with `TICK_SECRET` runs it on demand |
| Email | Amazon SES for transactional and staff email; Resend for marketing only (and, when the setting is on, as the fallback for replies). Bounces and complaints arrive at `/api/webhooks/ses` |
| Files | None on the site in R1 (no uploads). Later uploads use the kit `storage` module on the server |
| Analytics | The first-party beacon `/api/t`. No third-party script |
| Cloudflare | DNS, proxy and cache only, plus Turnstile on forms |
| Deploy | GitHub Actions `ci.yml`: `check`, then `deploy` over SSH with the app's own key (`infra/ci/deploy-app.sh`), then the live health check |
| Health | `/healthz` (container), `/api/health` (database and schema marker). `/internal/*` is 404 from the internet in Caddy and signed anyway |

Moving the existing site: it runs on Vercel with a shared Supabase project today. The new site replaces it at the DNS switch; the old relay routes (`/api/contact`, `/api/notify`, `/api/blogs`) keep answering on the new site so the brand sites do not break. Then the Vercel project is deleted.
