# Almash server runbook

One dedicated server runs every Almash app except PiggyBank and CarmaCars, which have their own infrastructure. That is
the hub, almash.ca and seven brands. This page explains how it fits together and what to do when something goes wrong.
Delivery-day order and secrets: [GO-LIVE.md](GO-LIVE.md). Older by-hand runbooks: `docs/runbooks/`
(bootstrap, deploy, restore, rollback).

## How it fits together

```
visitor ──> Cloudflare (proxy, SSL Full strict) ──> Caddy :443 (Origin CA cert per domain) ─┬─> <slug>-web (blue|green)
                                                                                          └─> api.<domain>: <slug>-auth / -rest / -storage
<slug>-web, <slug>-auth/rest/storage ── net-<slug> (172.30.N.0/24, one per app) ──> postgres (database <db>, roles <code>_*)
GitHub Actions ── SSH ──> deploy-<slug> (forced command: the gate, own slug only)   server-provision / -health: the admin user
WAL ──> spool ──> wal-g ──> R2 almash/_cluster/walg     nightly + pre-deploy dumps ──> R2 almash/<slug>/dumps
```

- **Isolation.** Each app has its own database, its own login roles (`<code>_app`, `_migrator`, `_backup`, `_auth`,
  `_authenticator`, `_storage`, `_internal_ro`) and its own Docker network. `pg_hba.conf` lets each role in from its
  own subnet and its own database only. The cluster's superuser has no network login. `infra/pg/test-isolation.sh`
  proves no cross-brand access (run in the infra CI smoke test).
- **Supabase, slim.** Each brand that uses it (`services` in `infra/businesses.conf`) runs GoTrue, PostgREST and
  Storage on its own database at `api.<domain>`, routed by Caddy. There is no Kong and no Studio. JWT secret, anon and
  service keys are per brand, made on the server and never printed.
- **Nothing is built on the server.** Images are built on GitHub's runner and sent over SSH.
- **Where things are:** `/opt/almash/` holds `bin/almash` (the helper, `almash --help`), `share/` (this repository's
  `infra/`), `compose/{pg,edge,ai,hub,biz/<slug>}`, `env/*.env` (secrets, root only), `caddy/sites/<slug>.caddy`,
  `caddy/certs/<domain>/`, `data/`, `backup/`, `state/` and `log/`.

## Uploaded files

A site keeps uploads in `/data/files` of its web container (`LOCAL_FILES_DIR`, and the same folder as `STORAGE_DIR`), which is `/opt/almash/data/storage/<slug>/site` here and in the nightly file backup. Every release and restart copies what still stands inside the old container, writes a small file through it, and opens that file in the new container before it takes over. When that fails the old container keeps serving and the release fails. An old container that is not healthy never blocks the release that mends it. The copy offsite runs every night at 08:00 UTC; `almash health` reports a fault when a site's newest copy is over 26 hours old.

## Memory (64 GB)

| Container | Cap | Note |
|---|---|---|
| postgres | 11 GiB, 8 CPUs | `shared_buffers` 8 GB, `effective_cache_size` 16 GB, 300 connections (`infra/compose/pg/.env`) |
| 8 web apps (almash, 7 brands) | 1.5 GiB each, 12 GiB total | Node heap 1152 MB. During a deploy one app briefly runs two. Raised from 512 MiB on Dec 24: Boook stood at its cap under a crawl while 57 GB of the machine was free |
| hub web app | 512 MiB | Node heap 384 MB |
| 7 Supabase sets | Auth 64, REST 192, Storage 192 MiB: 3.1 GiB total | |
| caddy | 256 MiB | |
| **Total caps** | **about 27 GiB** | the rest is left for the kernel, page cache, wal-g and backups. 4 GB swap |

`sudo almash report` shows real use per container and per database, and a "split" signal when memory stays above 75%.

## Deploy and rollback

Each repository's `ci.yml` runs its check. Then the deploy job calls `almashdev/almash/.github/workflows/deploy-brand.yml`
(the almash repository's own ci.yml uses `infra/ci/deploy-app.sh`, the same steps):

1. The image `almash/<slug>-web:<commit>` is built on the runner from the check's standalone build.
2. It is sent with the bundle (migrations, `extensions.txt`, `infra/site.caddy`, `pages.txt`, `APP_SECRETS`) as `deploy-<slug>`.
3. On the server (`almash deploy`):
   1. A dump of that database.
   2. A drift check: the live schema against its migrations.
   3. Its migrations, one transaction each.
   4. The new colour starts beside the old one and must be healthy within 60 seconds.
   5. The switch.
   6. Caddy's site file, with `__DOMAIN__` filled in and the Origin CA `tls` line added. Caddy validates it, and a refused file is put back.
   7. `/api/health` must give the right version and `schema = db_schema`. If not, it rolls back by itself.
4. From the runner: the same check by name at the server. A failure rolls back.

**Rollback:** run that repository's ci workflow with action `rollback`. It returns to the previous image in under a
minute. Migrations stay; by rule they are backward compatible. By hand: `sudo almash rollback <slug>`.

## DNS

Use the `server-dns` workflow, which runs `infra/server/dns.sh` with the Cloudflare token on the runner.

- `check` asks the server directly for every name in `dns.conf`.
- `apply` saves the current A, AAAA and CNAME records and the SSL mode to the run's artifact `dns-records`, kept 90 days. It then sets one proxied A record per name and SSL Full (strict), and checks `/api/health` through Cloudflare. A failure restores the saved records.
- `rollback`, with `apply_run` = the apply's run id, puts the old records back.
- `location` turns on Cloudflare's managed transform "Add visitor location headers", which gives the live map its city and position. App `all` means every app in `infra/server/live`. It reads first, changes a zone only when it is off, and prints yes or no per domain. `apply` does the same for its own domain. The token needs Zone > Transform Rules > Edit; without it the run fails and names the domain, and nothing else changes.

Every name must stay proxied: the Origin CA certificate is trusted only by Cloudflare. The one exception is a name marked `:dns-only` in `dns.conf`, the target of customers' own domains. MX and TXT records are never touched.

## Certificates

Each domain gets a Cloudflare Origin CA certificate for the domain and `*.domain`, valid 15 years. It is made on
the runner (`server-provision`, step `certs`) and installed by `almash cert install`, which checks that the pair
matches and covers the names. Every site file then gets its `tls` line.

- `sudo almash cert status` lists them.
- Re-running the `certs` step replaces any certificate within 30 days of its end.
- A host no certificate covers keeps Let's Encrypt. Customers' own domains work this way: Caddy asks `almash-hosts`, which asks every business (docs/kit/plans.md).
- A new `infra/caddy/Caddyfile` goes live with `almash up edge`, never by copying it: that command checks it with every installed site file first.

## Backups and restore

The bucket is the `BACKUP_S3_BUCKET` secret, prefix `almash` (`BACKUP_S3_PREFIX`):

| Path | What | When | Kept |
|---|---|---|---|
| `almash/<slug>/dumps/<stamp>/dump.age` + `manifest.json` | `pg_dump -Fc` of that database only, age-encrypted. Each dump is restored into a scratch Postgres and every table count is checked before upload | 07:10 UTC nightly, and before every deploy | 7 nights, 4 Sundays, 3 month-firsts |
| `almash/<slug>/files/current`, `files/old/<day>` | Storage uploads (rclone) | nightly | old versions 30 days |
| `almash/_cluster/walg/` | wal-g base backups and WAL of the cluster, libsodium-encrypted | WAL within 5 minutes; base weekly | 2 base backups and the WAL between |
| `almash/_server/config/` | `env/`, `caddy/`, `compose/`, age-encrypted | nightly and every deploy | 14 |

wal-g is physical, so it covers the whole cluster; it cannot split it by database. Per-brand restore points are the
per-brand dumps. A point-in-time restore of one brand replays the cluster into a scratch container, then that
one database is dumped from it.

- **One brand, from a dump:** `sudo almash backup restore <slug> <stamp> --identity /root/age.key --yes`. The dump is verified in a scratch server first. The swap is one transaction. The old database is kept as `<db>_before_<time>`.
- **One brand, to a minute:**
  1. `sudo almash backup pitr-test --target "2026-12-01 11:55:00+00" --keep`
  2. `docker exec -u postgres almash-pitr-test pg_dump -h /var/run/postgresql -U supabase_admin -Fc -d <db> > /root/<db>.pgc`
  3. Restore that file as in `docs/runbooks/restore.md`, "One database".
- **The whole server:** `docs/runbooks/restore.md`, "The whole server".
- **Checks:** `restore-test` restores every brand's newest dump on a runner every Sunday. Run `sudo almash backup pitr-test` once a month.

- **The second copy:** every night the newest dumps, the uploaded files and the config also go, encrypted, to the company's Google Drive: `docs/runbooks/second-backup-copy.md`.

The age private key and the wal-g key are only in the password manager and in the `BACKUP_*` secrets. Without them
nothing in the bucket can be read.

## Health and alerts

- On the server, `almash-health.timer` runs every 2 minutes and alerts through the hub (fallback `ALERT_WEBHOOK_URL`). It checks containers, each `/healthz`, each database, sites near their limit (Strain, below), disk, WAL archiving, dump age and certificates.
- From GitHub, `server-health` runs every 15 minutes once `SERVER_HEALTH=on`. It runs `almash health` over SSH, plus `/api/health` through Cloudflare for each app in `infra/server/live`. It emails the `ALERT_TO` address (the company info inbox by default) once when trouble starts, about every 3 hours while it lasts, and once when it is over. Before it reports, it looks again (three looks in 90 seconds), and a site older than its database gets about 8 minutes, because a release updates the database first.
- Cost: on private repositories this is about 8,600 Actions minutes a month. To use fewer, change its cron to `*/15`; the server's own timer still checks every 2 minutes.

- **Who is told (REQ-160):** the hub emails the owner and sends a phone alert, one message for each business with its worst fault first, at most once in two hours and once more when it gets worse: a site near its limit at once, any other fault when it is still there after 4 minutes.

### Strain

An alert "... is close to its limit" means the site still answers. It needs two looks ten seconds apart, and a release does not count.

| What | Limit | Why |
|---|---|---|
| The whole server | 80% of `max_connections` (240 of 300) | past 300 every site shows errors |
| Busy connections of one website | 80% of the open ones, and 6 or more (80% of `DB_POOL` where the env file sets it) | a site has a pool of 10 (almash.ca 6); when all are busy, pages wait |
| Slow queries of one website | 4 at once over 3 seconds | 4 of 10 connections are stuck; server jobs use 2 at most |
| Connections of one database | 90% of its limit in `businesses.conf` at work, or a new one refused | idle ones do not count: the pools of a site together may hold more than a small limit (TokenRocket: 20) |
| `/healthz` | over 3 seconds | it reads no data, so the website's own process is held up |

What to do:

1. Nothing, when it clears by itself within 10 minutes.
2. Load or a bug: run `server-job`, slug `<slug>`, job `app-stats`. It prints the visits, the slow minutes of the database and what the site was doing when the alert came. Many visits: load. Few visits and the same slow query each time: a bug in that page or job.
3. `sudo almash report` lists the slowest queries and the connections of each database.

## Live map street files

The staff live map draws its streets from two files this server makes itself (REQ-112). No map service is involved.

- `/opt/almash/tiles/ontario.pmtiles`: southern Ontario, zoom 0 to 14, from Geofabrik's OpenStreetMap extract. Its licence (ODbL) asks the map to say "OpenStreetMap contributors".
- `/opt/almash/tiles/world.pmtiles`: the world, zoom 0 to 6, about 4 MB, from Natural Earth (public domain) with `infra/jobs/hub/live-map-world.yml`. It has the layers water, boundary and place, named as in the Ontario file.
- `/opt/almash/tiles/status.json`: the time and size of each.

Caddy serves the three names, read only, at `/live-map/tiles/` on every site that imports `almash_common` (`infra/caddy/Caddyfile`). A missing file is a 404 and the map draws its built-in outline.

- **First build, or a rebuild now:** workflow `server-job`, slug `hub`, job `live-map-tiles`. The world takes about a minute, Ontario an hour or two and about 10 GB of disk. Run it off peak. It does not start with under 5 GB of memory or 15 GB of disk free, or when the load is above the CPU count.
- **After that:** `almash-map-tiles.timer` looks every Tuesday and rebuilds Ontario when it is over 25 days old, and the world only when its recipe changed. It never makes the first files.
- **A failure** keeps the old file, raises the alert `live-map-tiles` and is tried again the next week. The build log is `/opt/almash/log/live-map-tiles.log`.
- **New street data:** nothing to deploy. A new Planetiler version is the pinned `MAP_IMAGE` in `infra/lib/tiles.sh`.

## Local AI

The server no longer runs a language model (REQ-086, Dec 11). Every business reaches the paid API through the kit adapter (`/opt/almash/state/ai.env`). `almash down ai` removes the old container, its data, the image and the LLM_URL lines in app env files; bootstrap runs it once when it finds the old state.

## Upkeep

- **Reboots:** security updates install by themselves, with no automatic reboot. `almash health` notes a pending reboot. Do it in a quiet hour with `sudo reboot`; every container comes back by itself.
- **Server tooling changes:** use the `infra` workflow with `deploy: true`. It runs `bootstrap.sh`, which is idempotent; add `up: true` when compose files changed. Or re-run `server-provision` with steps `bootstrap` then `stack`.
- **The database, Caddy and Node versions:** the `server-update` workflow, by hand: rehearse, then live with a confirm. Steps in `docs/changes/server-update.md`. Merge a new image value only after the live step.
- **A new app:** add a line to `businesses.conf`, `dns.conf` and `repos.conf`, then run `server-provision` (steps `github`, then `stack`, then `certs`).
- **By hand:** SSH in as the admin user, then:
  - `sudo almash health`
  - `sudo almash report`
  - `sudo docker logs --tail 100 <slug>-web-blue`
  - `sudo almash db psql <slug>` (read only)
