# 0002: Every business hosts like CarmaCars (no Vercel)

November 13, 2026. Owner rule. Supersedes spec D1 as first written (Next.js `output: 'standalone'` in a Docker
container per app behind Caddy) and the Vercel-to-server wording of D4 and section 12.3.

| # | Choice | Why |
|---|---|---|
| 1 | Every business web app is a Next.js build with OpenNext, deployed as a Cloudflare Worker (`web/open-next.config.ts`, `web/wrangler.jsonc`, `npx opennextjs-cloudflare build/deploy`), copied from CarmaCars. | One hosting stack for the whole company, the one already running CarmaCars. |
| 2 | Cloudflare resources as CarmaCars uses them: R2 (files, photos, OpenNext cache), KV page cache, D1 tag cache, Turnstile on forms, the Email Service binding in the sender chain, Images. Domains are on the owner's Cloudflare account. | Same resources, same deploy script (`scripts/deploy/cloudflare.sh`). |
| 3 | Data stays on self-hosted Supabase/Postgres on the Almash server (OVH): numbered migrations, schema marker, generated types, RLS. The Worker reaches it through the business's Supabase API at `api.<domain>`, so every business with a Worker has at least a REST service (the Almash site included). Never Vercel Postgres, KV, Blob or Edge Config. | CarmaCars' `DATA_BACKEND=supabase` path. A Worker cannot sit on the server's Docker network. |
| 4 | The server runs only the databases, the slim Supabase services, Caddy (`api.<domain>`, hub) and the hub app. The per-business web container, blue/green swap and image rollback remain for the hub only. | Same split as CarmaCars. |
| 5 | Cron is a Worker cron trigger (every minute) calling `/api/jobs/tick`. Analytics is the first-party beacon. No `vercel.json`, no `@vercel/*` packages. | Matches CarmaCars; no third-party trackers. |
| 6 | CI/CD is GitHub Actions modelled on CarmaCars `ci.yml` (fast job, database slices, end to end, workerd smoke, deploy). The only deploy secrets are `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` (plus the Supabase connection, and `QUO_API_KEY` at the hub). Workers paid plan on, as CarmaCars (30 s CPU limit). | Fewest secrets; everything else is read from settings at deploy time. |
| 7 | Each repository keeps a `docs/hosting/` note like CarmaCars', including the off-Cloudflare fallback (the same app as a Node server in Docker behind Caddy). The fallback is not used in production. | A documented way out if Cloudflare ever has to be left. |
| 8 | Existing Vercel sites: move from Vercel to the Cloudflare Worker, then delete the Vercel project (spec 12.3). | One cutover step, one way back until the project is deleted. |

Follow-ups outside these documents (code, not touched here): the `kit/platform` Node entry and `kit/ci` template become
a Worker entry and a CarmaCars-style workflow; `infra/` loses the per-business web container, `almash deploy <slug>` and
the app compose files (see `docs/handoff/SHARED_TODO.md` rows 24 to 26).
