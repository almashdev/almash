# Runbook: deploy

Spec 8. One workflow per repository, `.github/workflows/ci.yml`: job `check`, then job `deploy` (from
`workflow_dispatch` on `main` with `action: deploy`, or a tag `rNN`; environment `production`;
`concurrency: deploy-<slug>`, never cancelled).

## What the deploy job does

On GitHub's runner, `infra/ci/deploy-app.sh deploy <slug>` (copied from this repository through the kit):

1. Builds the final image stage from the check job's standalone build (`infra/Dockerfile`, template
   `infra/docker/app.Dockerfile`), tagged `almash/<slug>-web:<commit>` (12 characters).
2. Uploads a bundle (`db/migrations`, `db/extensions.txt`, `infra/site.caddy`, `infra/pages.txt`, and `env.add` built
   from the environment's third-party secrets) and the image (`docker save | zstd`) over SSH as `deploy-<slug>`.
   The key's forced command is `almash-ssh-gate <slug>`: it accepts only uploads named `<slug>-<commit>...`, and
   `deploy|migrate|rollback <slug>` for its own slug.
3. Runs `almash deploy <slug> <slug>-<commit>.tar.zst` on the server, which:
   - loads the image; merges `env.add` into `env/<slug>.env` (server-made keys are never replaced);
   - takes a config backup and a fresh dump of the database with its restore test (`almash backup run <slug>`), so
     every release has a restore point;
   - drift check (`almash db drift`): the live schema against a scratch database built from the applied migrations;
     a difference stops the deploy with the objects named, before anything changes;
   - applies pending migrations (`almash migrate`), each in one transaction; a failure stops here, old app serving;
   - starts the new image as the other colour (`<slug>-web-blue` / `-green`, both answer to `<slug>-web`), waits
     for `/healthz` healthy (60 s at most), then stops the old colour; Caddy's requests wait up to 30 s meanwhile;
   - installs `site.caddy` as `caddy/sites/<slug>.caddy` after `caddy validate`, reloads (a refused file is put back);
   - verifies: `/api/health` shows the new version and `schema == db_schema`; each path in `pages.txt` answers 200
     with `x-content-type-options` and `content-security-policy`; a signed `GET /internal/v1/health` succeeds when
     the hub's key for this business exists. Any failure rolls back by itself and fails the job;
   - keeps the newest three image archives and their images; records the deploy in `log/jobs.jsonl` (and
     `hub.job_runs` once the hub is up).

Migrations must work with the previous image too (add first, remove one release later): a rollback restarts the old
image against the new schema.

## By hand (on the server, as the admin)

```sh
sudo almash deploy zillions /opt/almash/images/zillions/zillions-0123456789ab.tar.zst
sudo almash migrate zillions /opt/almash/images/zillions/zillions-0123456789ab.bundle/db
sudo almash db drift zillions /opt/almash/images/zillions/zillions-0123456789ab.bundle/db
cat /opt/almash/state/web-zillions.{tag,previous,color}
tail -n 20 /opt/almash/log/jobs.jsonl
```

## The hub and the Almash site

The same, with slug `hub` (compose project `almash-hub`, `hub.almash.ca`, `infra/caddy/sites/hub.caddy.tmpl`) and
`almash` (no Auth, REST or Storage: the site's `api.` block is left out).

## Server tooling (`infra/`)

The `infra` workflow: `check` (syntax, shellcheck, the database smoke test, `bootstrap.sh` twice on a fresh VM),
then by hand `deploy: true` sends `infra/` as `deploy-infra` and runs `bootstrap.sh` (plus `almash up pg` and
`almash up edge` with `up: true`).

## Done when (spec 8)

- A failing unit test: `check` fails, `deploy` is skipped (`needs: check`).
- A new image that fails its health check: `web_start` removes it, the old colour keeps serving, the job is red.
- `action: rollback`: under 2 minutes (one container start), `/api/health` `version` shows the previous commit.
- The Zillions key by hand: `ssh deploy-zillions@<server> deploy cleanguys x.tar.zst` is refused by the gate (and
  logged in `/opt/almash/log/gate.log`).
