# Runbook: rollback

## A business app (the usual case, under 2 minutes)

From GitHub: run the repository's `ci.yml` with `action: rollback`, or CarmaCars' `worker-rollback.yml`, which puts
the previous Worker version back. By hand: `npx wrangler rollback` for the Worker `<slug>-prod`, or the Versions
page of the Cloudflare dashboard. Nothing is rebuilt and nothing is downloaded; Cloudflare keeps the previous
versions.

The database is not rolled back: migrations are backward compatible by rule (add first, remove one release later),
so the previous Worker version runs on the new schema. `/api/health` then shows `schema < db_schema`, which is
expected ("site older than database").

A deploy that fails its own verification rolls back by itself (runbook deploy).

## The hub (on the server)

```sh
sudo almash rollback hub
```

It starts the image recorded in `/opt/almash/state/web-hub.previous` as the other colour, waits for it to be healthy,
stops the current one, and swaps the two records (so a second rollback goes forward again). Nothing is rebuilt: the
last three images stay on the server. If the previous image does not become healthy either, the current one keeps
serving and the command fails.

## A migration that went wrong

Never by hand. Write the fix as the next migration and deploy it. If data was damaged, restore it (runbook restore,
"A few rows lost" or "One database"); the deploy's own pre-deploy dump is the newest restore point
(`dumps/<slug>/<stamp>/`, the stamp just before the deploy in `log/jobs.jsonl`).

## Caddy's site file (`api.<domain>` and the hub)

A file Caddy refuses is never kept (the previous one is put back). To go back to an earlier site file, deploy the
previous commit (its bundle carries its `site.caddy`).

## The server's tooling

Run the `infra` workflow's deploy on the previous commit of `main`. `bootstrap.sh` only applies differences, and
`almash up <project>` recreates only containers whose settings changed.

## A cutover (spec 12)

Cutover A (app from Vercel to the Cloudflare Worker): re-point the DNS records at Vercel while the Vercel project still
exists (it is deleted only after 7 clean days). Cutover B (data): only before step 7 of the night ends: maintenance on,
rename the old project's tables back, redeploy the previous env. After customers have written to the new database
the way is forward only (spec 12.4).
