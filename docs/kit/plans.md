# Free and paid white-label tiers (REQ-041, REQ-115)

Three parts, each used alone or together:

| Part | Where | Guide |
|---|---|---|
| Plans: free and paid, renewals, limits, "Powered by" | `@almash/kit/plans` | packages/kit/src/plans/README.md |
| Personal pages for sales staff and owners | `@almash/kit/personal-page` | packages/kit/src/personal-page/README.md |
| Host router: which business serves a customer's domain | infra/hosts, infra/caddy/Caddyfile | below |

## The host router

Caddy allows one certificate question and one `https://` block per server. Both now belong to the server, not to Zillions.

- `almash-hosts` (infra/hosts/server.mjs, one small container beside Caddy, never public) asks every business
  `http://<slug>-web:3000/internal/tls-allowed?domain=<host>`. A yes is status 200 with the body `ok`.
- Two businesses claim the same name: the one that already had it keeps it. A business proves its customer's domain by a TXT record with the
  tenant's own token, not only by where the name points: every customer domain points at the same server, whichever business it is for.
- A name under a business's own domain is asked of that business alone.
- Nobody claims it: no certificate, and 404 on a name that already has one. Two claim a new one: refused, and a `host_conflict` line in
  `docker logs almash-hosts`.
- A business that is down never blocks another. Its own known domains keep their answer for 10 minutes, then get 503.
- A yes is kept 60 seconds and a no 20 seconds, so a domain that was just switched on works within half a minute.

What a business adds:

1. `/internal/tls-allowed` that answers as above and 5xx (not 404) when its database fails, so an outage is not read as a no.
   Ajar and CleanGuys answer 404 today: change that when they adopt.
2. For free names under its own domain, in infra/site.caddy: `*.example.com {` `import almash_white_label` `}`. They use the Cloudflare Origin
   certificate already on the server. (Zillions already serves `*.zillions.ink` itself and needs no change.)
3. The app reads the host from `X-Forwarded-Host`, as today.

## Order of the switch

1. Merge. The server keeps the files that worked before in `/opt/almash/caddy-before`. Run the `infra` workflow with `deploy` and `up`. `almash up edge` starts almash-hosts, checks the new Caddyfile with
   the installed site files in a staging folder, leaves out the `https://` block of an app's own site file, then reloads. A refused set changes
   nothing. Without `up` the live Caddyfile stays as it is, and the run says so.
2. Zillions deploys as before. Its old site.caddy keeps working: each deploy leaves its `https://` block out. Remove the block from the
   repository at any time after step 1, never before.
3. `server-dns` workflow, `apply` for zillions, cleanguys and ajar: adds the `*` names and one DNS-only name for customers' CNAME
   (`stores.zillions.ink`, `sites.cleanguys.ca`, `stores.ajar.rent`).
4. CleanGuys and Ajar deploy with their `*.` block. Before step 1 the old Caddy refuses that file and keeps the previous one.

To go back (a forward fix is safer): first deploy CleanGuys and Ajar without their `*.` block, because the old Caddyfile does not know
`almash_white_label` and Caddy would not start with it. Then deploy the earlier infra commit, run `docker restart caddy`, and deploy Zillions, which
puts its own `https://` block back. Until that last step customers' own domains do not answer.

## Checked by

- `packages/kit/src/sql/tests/30_plans.sql`, `31_personal_page.sql`; `packages/kit/src/plans/plans.pg.test.ts` (two ticks at once, a crash after the
  charge and before the record, a lost answer, a refusal and its retry)
- `infra/hosts/server.test.mjs`; `infra/tests/white-label.sh` (the real Caddy 2.10.2, the switch from the old files, conflicts, a business
  that is down, headers a caller made up)
- Not run: Let's Encrypt itself, Cloudflare in front, and Docker on the server. The first own domain after the switch proves them.
