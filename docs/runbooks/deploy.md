# Runbook: deploy

Spec 8 and D1 (owner rule 2026-11-13: every business hosts like CarmaCars, no Vercel). One workflow per repository,
`.github/workflows/ci.yml`, modelled on CarmaCars' `ci.yml`: the fast job, the database slices, the end-to-end suite
and the Worker smoke check in workerd, then the deploy job (from `workflow_dispatch` on `main` with `action: deploy`,
or a tag `rNN`; environment `production`; `concurrency: deploy-<slug>`, never cancelled).

## What the deploy job does (a business)

On GitHub's runner, with the two deploy secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` (plus the Supabase
connection; everything else is read from settings at deploy time):

1. Builds the Worker (`npx opennextjs-cloudflare build`, then the Worker size budget) and keeps the previous build's
   static files for 8 days (`keep-assets.mjs`).
2. `scripts/deploy/cloudflare.sh` creates or updates the Worker `<slug>-prod`'s resources (R2 buckets, KV, the D1 tag
   cache, the Email binding, Turnstile, custom domains from `wrangler.jsonc`) and sets the Worker secrets.
3. Takes a config backup and a fresh dump of the database with its restore test (`almash backup run <slug>`, over the
   SSH user `deploy-<slug>`, whose forced command is `almash-ssh-gate <slug>`: it accepts only `migrate|backup <slug>`
   for its own slug), so every release has a restore point.
4. Drift check (`almash db drift`): the live schema against a scratch database built from the applied migrations; a
   difference stops the deploy with the objects named, before anything changes.
5. Applies pending migrations (`almash migrate`), each in one transaction; a failure stops here, the old Worker
   version still serving.
6. Uploads and deploys the new Worker version.
7. Verifies: `/api/health` shows the new version and `schema == db_schema`; each path in `pages.txt` answers 200 with
   `x-content-type-options` and `content-security-policy`; a signed `GET /internal/v1/health` succeeds when the hub's
   key for this business exists. Any failure rolls back to the previous Worker version and fails the job.
8. Records the deploy in `hub.job_runs`.

Migrations must work with the previous Worker version too (add first, remove one release later): a rollback puts the
old version back against the new schema.

## Existing sites: moving from Vercel

Cutover A (spec 12.3) is "move from Vercel to the Cloudflare Worker, then delete the Vercel project": deploy to a
temporary hostname, run the end-to-end suite, make `@` and `www` the Worker's custom domains, verify, and delete the
Vercel project after 7 clean days.

## The hub (on the server)

The hub is the one app that still runs on the server, as a container (slug `hub`, compose project `almash-hub`,
`hub.almash.ca`, `infra/caddy/sites/hub.caddy.tmpl`). Its deploy is the old image path: the runner builds the image
and sends it over SSH as `deploy-hub`, which runs `almash deploy hub <image.tar.zst>` (config backup, dump, drift
check, migrate, new colour beside the old one, `/healthz` healthy within 60 s, old colour stopped, Caddy file
validated and reloaded, verify, keep three images). By hand on the server, as the admin:

```sh
sudo almash deploy hub /opt/almash/images/hub/hub-0123456789ab.tar.zst
sudo almash migrate zillions /opt/almash/images/zillions/zillions-0123456789ab.bundle/db
sudo almash db drift zillions /opt/almash/images/zillions/zillions-0123456789ab.bundle/db
cat /opt/almash/state/web-hub.{tag,previous,color}
tail -n 20 /opt/almash/log/jobs.jsonl
```

For a business, the server side of a deploy is only `almash migrate <slug>` and `almash db drift <slug>` (sent as a
bundle of `db/migrations` and `db/extensions.txt`), plus the business's `infra/site.caddy` (its `api.<domain>` block
only) and `infra/compose.yml` (its slim Supabase set) when they changed. The Almash site is a Worker like the rest,
with a REST service only (no Auth or Storage).

## Server tooling (`infra/`)

The `infra` workflow: `check` (syntax, shellcheck, the database smoke test, `bootstrap.sh` twice on a fresh VM),
then by hand `deploy: true` sends `infra/` as `deploy-infra` and runs `bootstrap.sh` (plus `almash up pg` and
`almash up edge` with `up: true`).

## Done when (spec 8)

- A failing unit test: `check` fails, `deploy` is skipped (`needs: check`).
- A new Worker version that fails its health check: it is rolled back to the previous version, the job is red.
- `action: rollback`: under 2 minutes, `/api/health` `version` shows the previous commit.
- The Zillions key by hand: `ssh deploy-zillions@<server> migrate cleanguys x.bundle` is refused by the gate (and
  logged in `/opt/almash/log/gate.log`).
