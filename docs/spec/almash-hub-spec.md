# Almash platform: technical spec

Version 1, November 12, 2026. First commit of the private repository `almashdev/almash`.

This is the build plan for one Almash server that runs every wholly owned Almash business, each with its own
database, plus one Almash hub that gives a single staff sign-in and one combined admin and staff portal.

Every section ends with "Done when": checks a person or a script can run. A section is not finished until they pass.

## 0. Scope and fixed decisions

### In scope

| Slug | Business | What it is | Database |
|---|---|---|---|
| `almash` | Almash parent site | Public company site, contact leads | `almash_site` |
| `zillions` | Zillions | Custom merch platform, supplier logins, white label | `zillions` |
| `cleanguys` | CleanGuys | Exterior property maintenance | `cleanguys` |
| `adrunners` | AdRunners | Flyer and door-hanger ad slots | `adrunners` |
| `tokenrocket` | TokenRocket | Web3 brand | `tokenrocket` |
| `ajar` | Ajar | P2P rental marketplace | `ajar` |
| `boook` | Boook | Property rental | `boook` |
| `buyback` | BuyBack | Used Apple device buyback (sell for cash, bulk business sales) | `buyback` |
| `hub` | Almash hub | Staff sign-in, combined portal, customer directory | `hub` |

Eight Next.js apps, each a Cloudflare Worker built with OpenNext exactly as CarmaCars, plus the hub app (one Node container on the server): nine databases, one Postgres cluster.

### Out of scope

PiggyBank and CarmaCars are separate: separate servers, databases, staff accounts, repositories and secrets.
Nothing in this spec reads from them or writes to them, the hub has no membership for them, and no data, names or
figures from them appear in this repository. Only engineering patterns are reused.

### Decisions already made (not reopened here)

1. One VPS (OVH) for the databases and the hub only: Docker, self-hosted Postgres with the Supabase services each
   app needs, Caddy for TLS on `api.<domain>` and the hub. Every business web app is a Cloudflare Worker, hosted
   like CarmaCars. No Vercel (owner rule 2026-11-13).
2. One Postgres cluster, one database per business, one hub database.
3. Each business keeps its own admin and staff portals inside its own app.
4. The hub portal reads and acts on a business only through that business's internal API. No cross-database
   queries, no foreign data wrappers, no `dblink`, ever.
5. One staff sign-in (SSO) held in the hub, with one role per business.
6. A shared customer directory in the hub links per-business customer ids. Marketing consent stays in each
   business (CASL).
7. Shared services are built once: email (Amazon SES, free fallback), texts and calls (Quo), Stripe (one account
   per business), file storage, deploy tooling, Cloudflare.

### Decisions this spec adds

| # | Decision | Why |
|---|---|---|
| D1 | Each business app is a Next.js build with OpenNext, deployed as a Cloudflare Worker (`web/open-next.config.ts`, `web/wrangler.jsonc`, `npx opennextjs-cloudflare build/deploy`) with R2, KV, D1, Turnstile, the Email binding and Images as CarmaCars uses them, and Worker cron triggers for the minute tick. Deploys run from GitHub Actions modelled on CarmaCars `ci.yml` and `scripts/deploy/cloudflare.sh`. Not `output: 'standalone'`, not a container on the server, not Vercel. Only the hub app is a container on the server. | One hosting stack for every Almash business, the one already running CarmaCars. The server never builds or serves a business app; a rollback is the previous Worker version. |
| D2 | Each business gets a slim Supabase set pointed at its own database: Auth (GoTrue) and REST (PostgREST), plus Storage only if the app stores files, plus Realtime only if the app uses it. No Kong, no Studio, no Edge Functions runtime. Caddy routes `api.<domain>` paths straight to the services. | The apps already use the Supabase client libraries; this keeps them working with no code rewrite and costs about 0.4 GB of memory per business instead of about 2 GB for a full stack. |
| D3 | Table names keep their old prefix at cutover. Renaming is a later, optional migration per business. | Moving data and changing code on the same night doubles the risk. |
| D4 | Two cutovers per business, never one: first the app moves from Vercel to its Cloudflare Worker (still on the old database) and the Vercel project is deleted, then the data moves. | Each step has a one-click way back. |
| D5 | Staff sign in at the hub; customers and suppliers keep signing in at their own business (its own Auth). There is no customer SSO. | Brands stay separate for customers; consent stays per business. |
| D6 | The hub keeps its own copy of to-dos, alerts, activity and daily money figures, refreshed from each business every 30 seconds. The portal reads only the hub database. | The old shared dashboard timed out because it queried everything live. A slow business can never slow the portal. |
| D7 | The hub can read everything in the contract but can only do light actions (close, assign, note). Anything that moves money happens in the business's own portal, one click away through SSO. | Keeps money rules in one place per business. |
| D8 | A business keeps working if the hub is down: customers are unaffected, staff sessions last a grace period, and the owner has a break-glass sign-in per business. | The hub must not become the thing that takes every business down. |
| D9 | No scheduled GitHub workflows for health checks. Health runs on the server (systemd timer) and from a free outside uptime monitor. | Private repositories have a monthly Actions minute allowance; a 5-minute schedule would use it up. |

## 1. Server

### 1.1 Recommended size

| | Recommended | Floor (do not go below) |
|---|---|---|
| CPU | 8 vCPU | 6 vCPU |
| Memory | 24 GB | 16 GB |
| Disk | 200 GB NVMe | 160 GB NVMe |
| OS | Ubuntu 24.04 LTS | same |
| Place | Canada (data residency, close to customers) | same |
| Extras | One public IPv4, provider snapshot option off (backups are our own) | |

Confirm the price on the provider's order page at purchase; it is not written here on purpose.

### 1.2 Memory budget (24 GB)

| Piece | Count | Limit each | Typical each | Limit total |
|---|---|---|---|---|
| Postgres (one cluster) | 1 | 10 GB | 6 to 8 GB | 10 GB |
| Hub app | 1 | 768 MB | 300 MB | 0.8 GB |
| Auth (GoTrue) | 6 | 128 MB | 50 MB | 0.8 GB |
| REST (PostgREST) | 6 | 256 MB | 90 MB | 1.5 GB |
| Storage API | up to 6 | 384 MB | 150 MB | 2.3 GB |
| Caddy | 1 | 256 MB | 60 MB | 0.3 GB |
| Scratch Postgres for the nightly restore test | 1, about 20 minutes a night | 1 GB | | 1 GB |
| OS, Docker, page cache | | | | about 2 GB free |

Limits add up to about 17 GB; typical use is about 10 to 12 GB (the web apps run on Cloudflare, not here; keep the recommended size for Postgres cache headroom and revisit after phase 1). Swap: 4 GB, `vm.swappiness=10`. Every container has
`mem_limit` and `cpus` set in compose, so one business cannot starve the others. Almash site has no Auth or
Storage unless its inventory shows it needs them (it needs only a REST service, because its Worker reaches Postgres through the Supabase API, for contact leads).

### 1.3 Postgres settings (24 GB server)

```
shared_buffers = 6GB
effective_cache_size = 14GB
work_mem = 16MB
maintenance_work_mem = 512MB
max_connections = 250
wal_level = replica
archive_mode = on
archive_timeout = 300
idle_in_transaction_session_timeout = 30s
log_min_duration_statement = 1000
shared_preload_libraries = 'pg_stat_statements'
```

Postgres 17 (`supabase/postgres` 17 image, pinned by tag in `infra/compose/pg/.env`).

Per database limits, the guard against one business taking every connection (the fault behind the old timeouts):

```sql
alter database zillions connection limit 40;     -- largest business
alter database ajar connection limit 35;
alter database cleanguys connection limit 30;    -- same for adrunners, boook, buyback
alter database tokenrocket connection limit 20;
alter database almash_site connection limit 10;
alter database hub connection limit 25;
```

Pool sizes per business: REST 8, Auth 5, Storage 5, and 10 for direct connections from server-side tools (a Worker reaches the data through the Supabase API, not a pooled connection) (28 at most). No pooler at first. Add PgBouncer
(transaction mode, one container) when `select count(*) from pg_stat_activity` is above 180 for a day.

### 1.4 Where each piece runs

Business apps run as Cloudflare Workers, built with OpenNext and configured by `web/wrangler.jsonc`, the same as
CarmaCars. The Worker reaches its database through that business's Supabase API at `api.<domain>`
(`DATA_BACKEND=supabase`, as CarmaCars), served by the slim Supabase set on the server. Files and photos live in R2
buckets (Worker bindings), the page cache in R2 and KV with a D1 tag cache, and the minute tick is a Worker cron
trigger. The server runs only: Postgres, each business's slim Supabase services, Caddy (for `api.<domain>` and the
hub), the hub app (a `node:22-bookworm-slim` container, as user `node`, no published port), and the backup and health
timers. Containers give those pieces memory limits, a health check and a previous image to roll back to. CarmaCars
keeps a documented off-Cloudflare fallback (`docs/hosting/off-cloudflare.md`: the same app as a Node server in
Docker behind Caddy); each Almash repository keeps the same note, and the fallback is not used in production.

### 1.5 When to split

Measure weekly (`bin/almash report`). Split when any line holds for 7 days in a row:

| Signal | Threshold | First move |
|---|---|---|
| Memory in use, excluding page cache | above 75% | Move the largest business's database and slim Supabase set to a second server |
| Postgres CPU at business hours (p95) | above 60% of all cores | Move Postgres to its own server on the provider's private network |
| One database's share of total query time (`pg_stat_statements`) | above 50% | Move that business (database and Supabase services) to its own server |
| Disk used | above 70% | Move file storage to object storage (S3 API), then grow disk |
| p95 server response time for any app | above 800 ms with the cause being another business | Move the noisy business |

A split needs no design change: the internal API (section 7) is signed HTTP, so a business on another server is
called over HTTPS with the same signature, and its database moves by `pg_dump` and `pg_restore` of one database.

### Done when

- `bin/almash report` prints memory, CPU, disk, connections per database and the top 5 queries per database.
- `docker stats --no-stream` shows every container under its limit with the hub and every slim Supabase set running
  and a load test of 20 requests a second against each business's `api.<domain>` for 5 minutes; p95 under 500 ms; no
  container restart.

## 2. Layout on the server and in the repository

### 2.1 Server: `/opt/almash`

```
/opt/almash/
  bin/                       helper commands (section 2.3)
  compose/
    pg/docker-compose.yml        project almash-pg: postgres
    edge/docker-compose.yml      project almash-edge: caddy
    hub/docker-compose.yml       project almash-hub: hub-web
    biz/<slug>/docker-compose.yml  project almash-<slug>: <slug>-auth, <slug>-rest, <slug>-storage (no web container)
  caddy/
    Caddyfile                  global options, `import sites/*.caddy`
    sites/<slug>.caddy         one file per business: its `api.<domain>` block only, written by that business's deploy
  env/
    pg.env  hub.env  <slug>.env  <slug>-supabase.env      mode 0600, owner root
  data/
    pg/                        the Postgres data directory (one cluster)
    storage/<slug>/            Supabase Storage files, only for a business that uses Storage (files and photos are in R2)
    caddy/                     certificates
  backup/
    work/                      dumps before encryption (wiped after upload)
    walg.env  age-recipient.txt
  images/hub/                  the last 3 image archives of the hub app (rollback)
  log/                         deploy and backup logs (ids only, no personal data)
```

### 2.2 Docker networks (isolation)

One network per business, fixed subnets, and nothing shared between businesses:

| Network | Subnet | Members |
|---|---|---|
| `net-hub` | 172.30.0.0/24 | hub-web, postgres, caddy |
| `net-almash` | 172.30.1.0/24 | almash-rest, postgres, caddy, hub-web |
| `net-zillions` | 172.30.2.0/24 | zillions-auth, zillions-rest, zillions-storage, postgres, caddy, hub-web |
| `net-cleanguys` | 172.30.3.0/24 | same pattern |
| `net-adrunners` | 172.30.4.0/24 | same pattern |
| `net-tokenrocket` | 172.30.5.0/24 | same pattern |
| `net-ajar` | 172.30.6.0/24 | same pattern |
| `net-boook` | 172.30.7.0/24 | same pattern |
| `net-buyback` | 172.30.8.0/24 | same pattern |

A business's containers join only their own network. Postgres, Caddy and the hub join every network. So Zillions
cannot open a socket to CleanGuys' services, and it can reach Postgres only from its own subnet, where
`pg_hba.conf` lets it into only its own database (section 3.3). Only Caddy publishes ports (80, 443 TCP, 443 UDP).
Postgres publishes `127.0.0.1:5432` for SSH tunnels and nothing else.

### 2.3 Helper commands (`/opt/almash/bin`, source in `infra/bin`)

| Command | What it does |
|---|---|
| `almash up <project>` | `docker compose up -d` for one project, waits for healthy |
| `almash secret new <name>` | Makes a random secret, stores it in the right env file, never prints it |
| `almash db create <slug>` | Creates the database, roles, grants, `pg_hba` lines (section 3), idempotent |
| `almash db psql <slug>` | Opens `psql` as the migrator role |
| `almash migrate <slug> <dir>` | Applies numbered migrations (section 4) |
| `almash backup run [slug]`, `almash backup restore-test [slug]` | Section 5 |
| `almash deploy hub <image.tar.zst>`, `almash rollback hub` | The hub app only; business apps deploy to Cloudflare (section 8) |
| `almash report` | Section 1.5 |
| `almash health` | Checks every container, every `/healthz`, disk, backups' age; exits non-zero and alerts on a fault |

### 2.4 Repositories

| Repository | Holds |
|---|---|
| `almashdev/almash` (this one) | `docs/` (this spec, runbooks, decisions), `infra/` (bootstrap, compose, Caddy, bin, backup, migrate tooling), `hub/` (the hub app and `hub/db/migrations`), `site/` (the Almash public site and `site/db/migrations`), `packages/kit/` (the shared library, section 9) |
| `almashdev/zillions`, `cleanguys`, `adrunners`, `tokenrocket`, `ajar`, `boook`, `buyback` | That business's app, `web/wrangler.jsonc` and `web/open-next.config.ts`, `db/migrations`, `db/tests`, its `.github/workflows/ci.yml`, its `infra/site.caddy` (the `api.<domain>` block only) and `infra/compose.yml` (its slim Supabase set), `docs/hosting/` |

All private. GitHub is the source of truth for code and for every database's shape: a database object that is not
in a migration file does not exist as far as this platform is concerned (section 4).

`packages/kit` is used by each business as a git dependency pinned to a tag
(`"@almash/kit": "github:almashdev/almash#kit-v1.4.0"`, read with a deploy key). No package registry to run.

### Done when

- On the server, `docker exec zillions-rest sh -c 'nc -zw2 cleanguys-rest 3000'` fails (name does not resolve), and
  `docker exec zillions-rest sh -c 'nc -zw2 postgres 5432'` succeeds.
- `ss -ltnp` shows only 22, 80, 443 on public addresses.
- A fresh server reaches the same state by running `infra/bootstrap.sh` twice with no change the second time.

## 3. Postgres: databases, roles, grants

### 3.1 Roles

Roles are cluster-wide in Postgres, so login roles are named per business and tied to one database. The Supabase
group roles keep their standard names so existing policies (`to authenticated`) restore unchanged; they cannot
log in, so sharing the names gives no access.

Cluster-wide group roles, all `NOLOGIN`: `anon`, `authenticated`, `service_role`, `supabase_auth_admin`,
`supabase_storage_admin`.

Per business, shown for `zillions` (short code `zil`):

| Role | Login | Member of | Used by | May do |
|---|---|---|---|---|
| `zil_owner` | no | | owns the database and every object in it | everything in `zillions` |
| `zil_migrator` | yes | `zil_owner` | CI deploy only, through an SSH tunnel | DDL in `zillions` |
| `zil_app` | yes | `service_role` | direct connection for server-side tools; the Worker itself reaches the data through the Supabase API (service key kept as a Worker secret), as CarmaCars | read and write data, run functions; no DDL (`create` revoked on every schema) |
| `zil_authenticator` | yes, `NOINHERIT` | `anon`, `authenticated`, `service_role` | PostgREST | switch to the role named in the request's token |
| `zil_auth` | yes | `supabase_auth_admin` | GoTrue | schema `auth` only |
| `zil_storage` | yes | `supabase_storage_admin` | Storage API | schema `storage` only |
| `zil_backup` | yes | `pg_read_all_data` is NOT used; it gets `select` on all tables and sequences in `zillions` | `pg_dump` | read only |
| `zil_internal_ro` | yes | | the internal API's read endpoints (section 7) | `select` on the `internal_api` schema's views only |

Short codes: `alm`, `zil`, `cg`, `adr`, `tr`, `ajar`, `boook`, `bb`, `hub`. The hub has `hub_owner`, `hub_migrator`,
`hub_app`, `hub_backup` only (no Supabase services: the hub has its own sign-in).

The cluster superuser `postgres` has no network login (`pg_hba`: local socket only). `wal-g` and `almash db create`
use it through the socket inside the container.

### 3.2 Grants (run by `almash db create <slug>`, kept in `infra/pg/create-db.sql.tmpl`)

```sql
create database zillions owner zil_owner;
revoke all on database zillions from public;
grant connect on database zillions to zil_migrator, zil_app, zil_authenticator, zil_auth, zil_storage,
                                       zil_backup, zil_internal_ro;
-- inside zillions:
revoke create on schema public from public;
revoke all on schema public from public;
grant usage on schema public to anon, authenticated, service_role, zil_backup;
alter default privileges for role zil_owner in schema public revoke execute on functions from public;
alter role zil_app            set statement_timeout = '15s';
alter role zil_authenticator  set statement_timeout = '8s';
alter role anon               in database zillions set statement_timeout = '5s';
alter role zil_internal_ro    set statement_timeout = '3s';
alter role zil_backup         set statement_timeout = 0;
alter role zil_migrator       set lock_timeout = '10s';
```

Extensions are created by `postgres` at database creation from an allow-list (`pgcrypto`, `citext`, `pg_trgm`,
`uuid-ossp`, `pg_stat_statements`, plus what the business's inventory names). A migration may not create an
extension; it asks by adding the name to `db/extensions.txt`, which the deploy applies.

No `pg_cron`. Timed work runs from each app's own minute tick (the Worker cron trigger, every minute as CarmaCars, calls its token-gated
`/api/jobs/tick`, which calls SQL functions in its own database). One scheduler per business, no cross-database
scheduling.

### 3.3 `pg_hba.conf` (generated; the whole file)

```
local   all          postgres                               peer
host    zillions     zil_app,zil_authenticator,zil_auth,zil_storage,zil_internal_ro   172.30.2.0/24   scram-sha-256
host    zillions     zil_migrator,zil_backup                127.0.0.1/32      scram-sha-256
host    cleanguys    cg_app,cg_authenticator,cg_auth,cg_storage,cg_internal_ro        172.30.3.0/24   scram-sha-256
...     one pair of lines per business ...
host    hub          hub_app                                172.30.0.0/24     scram-sha-256
host    hub          hub_migrator,hub_backup                127.0.0.1/32      scram-sha-256
host    all          all                                    0.0.0.0/0         reject
```

The hub's app role has no line for any business database, and no business role has a line for `hub`.

### 3.4 Rules inside every business database (enforced by tests in each repo)

- Row-level security on every table in `public` and `app`. A new table gets an admin policy and nothing for `anon`.
- No policy for `PUBLIC`; no write policy that is a plain `true`.
- Every `SECURITY DEFINER` function sets `search_path`; execute is revoked from `public, anon, authenticated` and
  granted on purpose.
- Every visitor-callable function that writes calls the rate check (section 10.4).
- Every join-path foreign key has an index.
- Staff reads and writes from the server go through one function, `app.door(p_staff uuid, p_aal text, p_call
  text, p_name text, p jsonb)`, which sets the acting staff member, refuses without the second factor, checks the
  role, and dispatches to an allow-listed function. `p_call` is one of `admin_read`, `admin_do`, `staff_read`,
  `staff_do`, `ops_read`, `ops_do`. The allow-list is asserted by a test, so adding a name is a visible decision.
- The database driver is imported in one module only (`src/lib/db/repo.ts`, lint-enforced).

### Done when

- `psql "host=127.0.0.1 dbname=cleanguys user=zil_app"` is refused (no `pg_hba` line), from the host and from the
  `zillions-rest` container.
- As `zil_app`: `create table public.x()` fails; as `anon` in `zillions`: `select` on any base table returns
  permission denied or zero rows.
- `infra/pg/test-isolation.sh` runs both checks for every pair of businesses (42 pairs plus the hub) and passes.
- The slim Supabase set is proven in rehearsal: with the roles above and no Kong, `supabase-js` in a test script
  signs up, signs in, reads a row under RLS and uploads a file against `api.<staging host>`. If GoTrue or Storage
  refuses to start under a per-business login role, the fallback is to grant that login role membership in the
  matching Supabase group role with `INHERIT` and re-test; record the result in `docs/decisions/0002`.

## 4. Migrations (per repository)

- Files: `db/migrations/NNNN_lower_snake.sql`, four digits, one number per file, applied in number order.
- `0001_baseline.sql` is the schema exactly as exported from the old shared project for that business (section 12),
  with prefixes intact. Everything after is a numbered change.
- History is fixed: once on `main`, a migration is never edited, renamed or removed. A fix is a new migration.
  `scripts/check-migrations.mjs` (from the kit) fails the check run on a bad name, a reused number, or a changed or
  missing file compared with `origin/main`.
- Applied state: table `app.schema_migrations(number int primary key, name text, sha256 text, applied_at
  timestamptz, applied_by text)`. `almash migrate` runs each pending file in one transaction as `<code>_migrator`
  after `set role <code>_owner`, records it, and stops with an error if an applied file's hash differs from the
  repository's.
- Nobody changes a live database by hand. `almash db psql` is for reading. A hand change found by the drift check
  (below) is either written up as a migration the same day or reverted.
- Drift check: each deploy dumps the live schema (`pg_dump --schema-only`, normalised) and compares it with the
  schema a throwaway Postgres gets from applying every migration. A difference fails the deploy before the new
  Worker version is deployed.
- Schema marker: `src/lib/schema-marker.ts` exports `SCHEMA_MARKER = 'NNNN'`, the highest migration number the app
  was built for. A unit test fails until it equals the highest file number. Every response carries
  `x-almash-schema: NNNN`; `GET /api/health` returns `{"ok", "biz", "version", "schema", "db_schema"}` where
  `db_schema` is `max(number)` from the table. `schema < db_schema` means "site older than database, waiting for
  its deploy"; `schema > db_schema` means a failed migration and fails the deploy.
- Types: `src/lib/db/types.ts` is generated from the migrated throwaway database; the check run regenerates it and
  fails on a difference.
- DB tests: `db/tests/*.sql` run against a throwaway Postgres with every migration applied. Minimum set in every
  repo: `01_rls.sql`, `02_security.sql` (section 3.4), `03_internal_api.sql` (the contract's views return the
  documented columns), plus one test file per business rule.

### Done when

- Editing an old migration on a branch fails the check run with the file named.
- `curl -sI https://<domain>/ | grep x-almash-schema` shows the number of the newest migration after a deploy.
- A table created by hand on the server makes the next deploy stop at "drift" and name the table.

## 5. Backups

### 5.1 What runs

| Layer | What | When | Kept | Where |
|---|---|---|---|---|
| Per database dump | `pg_dump -Fc` as `<code>_backup`, one file per database, with a manifest (tables, row counts read in the same snapshot, sizes, checksums, migration number) | Nightly, 07:10 UTC, databases 4 minutes apart | 7 nights, 4 Sundays, 3 firsts of the month | Offsite bucket, `dumps/<slug>/<stamp>/` |
| Cluster point in time | `wal-g`: base backup weekly (Sunday 08:30 UTC), WAL pushed every 5 minutes (`archive_timeout = 300`) | Continuous | 2 base backups and the WAL between them | Offsite bucket, `walg/` |
| Files | `rclone sync` of `/opt/almash/data/storage/<slug>` with the bucket's versioning on | Nightly 08:00 UTC | 30 days of old versions | Offsite bucket, `files/<slug>/` |
| Config | `/opt/almash/env`, `caddy/`, `compose/` as one age-encrypted tar | On every deploy and nightly | 14 | Offsite bucket, `config/` |

The worst case data loss is 5 minutes (WAL). Dumps exist so one business can be restored, moved or inspected alone;
point-in-time restore is cluster-wide (restore the cluster to a scratch server, then dump the one database wanted).

Offsite means a different company from the server's provider. Start: one private Cloudflare R2 bucket
`almash-backups` (free allowance; confirm the current free size at setup). `almash backup report` prints bucket use;
at 80% of the free size, either lower WAL retention to 1 base backup or move to a paid S3 bucket. The tooling
speaks S3, so the move is two env values.

Encryption: age. The server holds only the public key (`backup/age-recipient.txt`), so a break-in on the server
cannot read old backups. The private key lives in the owner's password manager and as a GitHub Actions secret
(`BACKUP_AGE_IDENTITY`) in `almashdev/almash` for the weekly restore test. `wal-g` uses its own libsodium key, stored
the same two places.

### 5.2 Restore tests

| Test | Where | When | Passes when |
|---|---|---|---|
| Nightly restore | On the server, in a throwaway Postgres container (1 GB, `nice`), from each fresh dump before it is encrypted | Every night, per database | `pg_restore` exits clean, every table exists, every row count equals the manifest, `max(number)` in `app.schema_migrations` equals the manifest's |
| Weekly offsite restore | GitHub Actions in `almashdev/almash`, workflow `restore-test` | Sundays 10:00 UTC, all 8 databases in one job | Downloads the newest encrypted dump of each database from the bucket, checks SHA-256, decrypts, restores, compares counts |
| Monthly point in time | By hand from the runbook, on a scratch VM or locally | First Monday | `wal-g backup-fetch` plus WAL replay to "10 minutes ago" starts, and one named table's newest row is younger than 15 minutes |

Results are written to `hub.job_runs` (`backup-dump`, `backup-restore-test`, `backup-offsite-test`, `backup-pitr`)
by a small signed call. A failed or missing row raises a hub alert to the owner (text and email). "Missing" counts:
no successful dump row for a database in 26 hours is an alert.

### 5.3 Restoring for real (runbook `docs/runbooks/restore.md`)

- A few rows: restore the dump to a scratch database with `almash backup restore-test <slug> --keep`, copy rows
  across by hand, write an audit note.
- One database: stop that business's containers, `almash backup restore <slug> <stamp>` (creates
  `<slug>_restored`, verifies, then swaps names in one transaction), start containers, check `/api/health`.
- The whole server: new VPS, `bootstrap.sh`, config tar, `wal-g backup-fetch LATEST`, replay, start. Target: under
  2 hours, rehearsed once before the first business goes live.

### Done when

- Deleting a test row at 12:00 and restoring to 11:55 on a scratch machine brings it back.
- Corrupting one byte of a dump in `backup/work` makes the nightly test fail and an alert arrive.
- The owner has confirmed the age private key and the wal-g key are in the password manager (a checkbox in phase 0).

## 6. The hub

### 6.1 What it is

One Next.js app, `hub.almash.ca`, in `almashdev/almash/hub`, with its own database `hub`. It does four things:

1. Staff identity: sign-in with a mandatory second factor, sessions, SSO to every business.
2. Memberships: which staff member holds which role in which business.
3. The combined portal: to-dos, alerts, activity, leads, orders and bookings, money, staff, across businesses.
4. The customer directory: one person record linked to that person's customer id in each business.

The hub stores no card data, no Stripe keys, no customer passwords, and no marketing consent.

### 6.2 Schema (`hub/db/migrations/0001_foundation.sql` to `0006`)

Schemas: `hub` (tables), `app` (functions, rate limits). RLS is on for every table with no policy for any browser
role; only `hub_app` (the server) reads and writes, through functions in `app`.

```sql
-- 0001 businesses and keys
create table hub.business (
  slug            text primary key check (slug ~ '^[a-z]{3,12}$'),
  name            text not null,
  internal_url    text not null,          -- https://<domain> (the business Worker; the hub calls it over HTTPS)
  public_url      text not null,          -- https://<domain>
  sso_redirect    text not null,          -- https://<domain>/staff/sso/callback (exact match only)
  contract        text not null default 'v1',
  status          text not null default 'setup' check (status in ('setup','live','paused')),
  sort            int  not null default 100
);
create table hub.service_key (            -- signing keys for calls between the hub and a business (section 7.1)
  key_id          text primary key,       -- e.g. 'hub-to-zillions-2026a'
  business        text not null references hub.business,
  direction       text not null check (direction in ('hub_to_biz','biz_to_hub')),
  secret_enc      bytea not null,         -- encrypted with HUB_KEY_ENC (env), never in a dump in the clear
  created_at      timestamptz not null default now(),
  retired_at      timestamptz
);
create table hub.signing_key (            -- SSO token keys
  kid             text primary key,
  alg             text not null default 'EdDSA',
  public_jwk      jsonb not null,
  private_enc     bytea not null,
  created_at      timestamptz not null default now(),
  retired_at      timestamptz             -- kept in the published key set for 24 hours after retiring
);

-- 0002 staff and memberships
create table hub.staff (
  id              uuid primary key default gen_random_uuid(),
  email           citext not null unique,
  name            text not null,
  phone_e164      text,
  password_hash   text not null,          -- scrypt, N=2^15, per-user salt
  status          text not null default 'invited' check (status in ('invited','active','suspended','ended')),
  is_owner        boolean not null default false,     -- the company owner: every business, every role
  totp_secret_enc bytea,
  totp_confirmed_at timestamptz,
  failed_count    int not null default 0,
  locked_until    timestamptz,
  password_set_at timestamptz,
  created_at      timestamptz not null default now(),
  ended_at        timestamptz
);
create table hub.staff_recovery_code (
  staff_id uuid not null references hub.staff on delete cascade,
  code_hash text not null, used_at timestamptz, primary key (staff_id, code_hash)
);
create table hub.role_catalog (           -- synced from each business's GET /internal/v1/meta
  business text not null references hub.business, role text not null,
  label text not null, description text not null default '', is_admin boolean not null default false,
  primary key (business, role)
);
create table hub.membership (
  staff_id   uuid not null references hub.staff,
  business   text not null references hub.business,
  role       text not null,
  functions  text[] not null default '{}',            -- finer grain inside a role, the business defines them
  status     text not null default 'active' check (status in ('active','ended')),
  version    int  not null default 1,                 -- raised on every change; carried in tokens as "mv"
  granted_by uuid references hub.staff, granted_at timestamptz not null default now(), ended_at timestamptz,
  primary key (staff_id, business),
  foreign key (business, role) references hub.role_catalog
);

-- 0003 sessions and SSO
create table hub.session (
  id          uuid primary key default gen_random_uuid(),    -- "sid"
  staff_id    uuid not null references hub.staff,
  aal         text not null check (aal in ('aal1','aal2')),
  second_factor_at timestamptz,
  created_at  timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at  timestamptz not null,                          -- 12 hours after sign-in, 30 minutes idle
  ip_hash     text, user_agent text,
  revoked_at  timestamptz, revoke_reason text
);
create index on hub.session (staff_id) where revoked_at is null;
create table hub.sso_code (
  code_hash   text primary key,                              -- SHA-256 of a 32-byte random code
  sid         uuid not null references hub.session,
  business    text not null references hub.business,
  nonce       text not null,
  expires_at  timestamptz not null,                          -- 60 seconds
  used_at     timestamptz
);

-- 0004 customer directory
create table hub.person (
  id uuid primary key default gen_random_uuid(),
  display_name text, created_at timestamptz not null default now(),
  merged_into uuid references hub.person
);
create table hub.person_key (
  person_id uuid not null references hub.person, kind text not null check (kind in ('email','phone')),
  value_norm text not null,                -- email lowercased and trimmed; phone in E.164
  verified boolean not null default false, -- the business confirmed it (clicked link, code)
  primary key (kind, value_norm)
);
create index on hub.person_key (person_id);
create table hub.person_link (
  person_id uuid not null references hub.person,
  business text not null references hub.business,
  customer_id text not null,               -- the business's own id, opaque to the hub
  kind text not null default 'customer' check (kind in ('customer','supplier','lead')),
  linked_by text not null check (linked_by in ('auto_email','staff')),
  linked_staff uuid references hub.staff,
  first_seen timestamptz not null default now(), last_seen timestamptz not null default now(),
  primary key (business, customer_id)
);
create index on hub.person_link (person_id);
create table hub.person_link_suggestion (  -- phone-only or name matches wait for a person to confirm
  id bigserial primary key, person_id uuid not null references hub.person,
  business text not null, customer_id text not null, reason text not null,
  decided text check (decided in ('linked','rejected')), decided_by uuid references hub.staff, decided_at timestamptz,
  unique (person_id, business, customer_id)
);

-- 0005 the portal's own copies (D6)
create table hub.todo (
  business text not null references hub.business, ext_id text not null,
  kind text not null, title text not null, detail text,
  priority smallint not null default 2 check (priority between 1 and 3),   -- 1 is urgent
  due_at timestamptz, role text, assignee uuid references hub.staff,
  status text not null check (status in ('open','snoozed','done')),
  url text not null,                        -- deep link into the business's portal
  opened_at timestamptz not null, closed_at timestamptz, synced_at timestamptz not null default now(),
  primary key (business, ext_id)
);
create index on hub.todo (assignee, status, due_at);
create index on hub.todo (business, status, priority, opened_at desc);
create table hub.alert (
  business text not null references hub.business, ext_id text not null,
  severity text not null check (severity in ('info','warn','urgent')),
  title text not null, detail text, role text, url text not null,
  raised_at timestamptz not null, cleared_at timestamptz, synced_at timestamptz not null default now(),
  primary key (business, ext_id)
);
create table hub.alert_seen (staff_id uuid not null references hub.staff, business text not null, ext_id text not null,
  seen_at timestamptz not null default now(), primary key (staff_id, business, ext_id));
create table hub.activity (
  id bigserial primary key,
  business text not null references hub.business, ext_id text not null,
  at timestamptz not null, actor_staff uuid references hub.staff, actor_label text not null,
  verb text not null, object_kind text not null, object_id text not null,
  summary text not null,                    -- plain sentence, no email, phone or message body
  url text, unique (business, ext_id)
);
create index on hub.activity (at desc);
create index on hub.activity (business, at desc);
create table hub.money_day (
  business text not null references hub.business, day date not null, currency char(3) not null,
  gross_cents bigint not null, refunds_cents bigint not null, fees_cents bigint not null,
  net_cents bigint not null, payouts_cents bigint not null, outstanding_cents bigint not null,
  orders_count int not null, synced_at timestamptz not null default now(),
  primary key (business, day, currency)
);
create table hub.count_now (                -- tiles: open leads, open orders, unanswered messages ...
  business text not null references hub.business, metric text not null, value bigint not null,
  synced_at timestamptz not null default now(), primary key (business, metric)
);
create table hub.sync_state (
  business text not null references hub.business, stream text not null,   -- todos, alerts, activity, money, counts, customers, meta
  cursor text, last_ok_at timestamptz, last_error text, fail_count int not null default 0,
  primary key (business, stream)
);

-- 0006 audit, jobs, settings, rate limits
create table hub.audit_log (
  id bigserial primary key, at timestamptz not null default now(),
  actor_staff uuid, sid uuid, business text,
  action text not null,                     -- e.g. sign_in, sign_in_failed, second_factor_reset, membership_grant,
                                            -- membership_end, staff_suspend, sso_issue, action_sent, person_link, key_rotate
  target_kind text, target_id text, ip_hash text,
  detail jsonb not null default '{}',       -- ids and before/after values; never secrets, never message bodies
  prev_hash text not null, hash text not null   -- hash = sha256(prev_hash || row as canonical json)
);
revoke update, delete, truncate on hub.audit_log from hub_app;        -- insert and select only
create table hub.job_runs (id bigserial primary key, job text not null, business text, started_at timestamptz not null,
  finished_at timestamptz, ok boolean, note text);
create table hub.setting (key text primary key, value jsonb not null, updated_by uuid, updated_at timestamptz not null default now());
create table app.rate_limit_hits (key text not null, window_start timestamptz not null, hits int not null default 1,
  primary key (key, window_start));
```

Every table above except the logs gets a trigger that writes its before and after rows to `hub.audit_log`
(`app.attach_audit()`, called at the end of each migration; a test fails if a new table has no trigger).

### 6.3 Sign-in at the hub

1. Email and password (scrypt). 5 wrong passwords in 15 minutes locks the account for 15 minutes
   (`locked_until`), and each one is an audit row.
2. Second factor, always: TOTP (RFC 6238, 30 second step, one step of drift allowed, a used code cannot be reused).
   First sign-in forces enrolment and shows 10 one-time recovery codes (stored hashed). There is no "skip" and no
   setting that turns it off. A lost device is reset only by the owner (`second_factor_reset`, audited, and the
   staff member gets an email).
3. Session cookie `__Host-almash_hub`: HttpOnly, Secure, SameSite=Lax, value is the random session id signed with
   HMAC. Lifetime 12 hours, idle 30 minutes.
4. Suspending or ending a staff member sets `revoked_at` on every session in the same transaction and pushes the
   revoke to each business (section 6.5).

Passkeys (WebAuthn) are a later addition as a second-factor option; TOTP stays as the baseline.

### 6.4 SSO token: format

The hub issues one short-lived signed assertion per business sign-in. It is a JWT (compact JWS):

```
header:  { "alg": "EdDSA", "typ": "almash-sso+jwt", "kid": "hub-2026-11" }
payload: {
  "iss": "https://hub.almash.ca",
  "aud": "zillions",                       // one business slug, never a list
  "sub": "5d0c...-uuid",                   // hub.staff.id
  "sid": "9a41...-uuid",                   // hub.session.id
  "email": "name@example.test",
  "name": "First Last",
  "role": "finance",                       // from hub.membership for this business
  "functions": ["refunds"],
  "owner": false,
  "aal": "aal2",
  "sfa": 1794500000,                       // when the second factor was last passed (seconds)
  "mv": 7,                                 // membership version
  "nonce": "<the nonce the business sent>",
  "iat": 1794500100, "exp": 1794500400,    // 5 minutes
  "jti": "random 16 bytes, base64url"
}
```

Signature: Ed25519. Public keys are published at `https://hub.almash.ca/.well-known/jwks.json` (businesses run on Cloudflare, so they fetch it over HTTPS, cached with the key id). Rotation every 90 days: the new key is published 24 hours
before it signs, the old one stays published 24 hours after it stops.

### 6.5 SSO flow, and how a business app verifies

```
1. Staff opens https://<biz>/staff with no business session.
2. Business sets a cookie with a random state and nonce, redirects to
   https://hub.almash.ca/sso/authorize?biz=zillions&state=...&nonce=...
3. Hub: no hub session -> sign-in (6.3). Then checks an active membership for that business.
   None -> a plain "You do not have access to Zillions" page; audit row.
4. Hub makes a one-time code (60 seconds, single use), redirects to the business's registered
   sso_redirect (exact match from hub.business, never from the request) with ?code=...&state=...
5. Business server checks state against its cookie, then calls the hub from the server:
   POST https://hub.almash.ca/internal/v1/sso/exchange  { "code": "..." }   (signed, section 7.1)
   -> { "assertion": "<JWT above>" }
6. Business verifies the assertion (list below), upserts the staff member into its own app.staff
   table, sets its own session cookie, redirects to the page first asked for (relative paths only).
```

Verification, in `@almash/kit/sso` `verifyAssertion()`, all of it required:

1. `alg` is exactly `EdDSA`, `typ` is `almash-sso+jwt`; anything else is refused before any key lookup.
2. `kid` is in the hub's key set (cached 10 minutes; one refetch on an unknown `kid`; the set is fetched only from
   the fixed internal address in env `HUB_INTERNAL_URL`, never from a URL in the token).
3. Signature valid.
4. `iss` equals `https://hub.almash.ca`; `aud` equals this app's own slug (env `ALMASH_BIZ`).
5. `exp` in the future, `iat` not more than 5 minutes old, clock skew allowance 30 seconds.
6. `nonce` equals the nonce in this browser's cookie.
7. `jti` not seen before (table `app.sso_jti`, rows deleted after 10 minutes).
8. `aal` is `aal2`. A staff assertion without the second factor is refused.
9. `role` is one this business knows (its own role list); unknown role means no access, not a default role.

The business session: cookie `__Host-<biz>_staff`, HttpOnly, Secure, SameSite=Lax, signed with the app's own secret,
holding `{sid, staff_id, role, functions, aal, sfa, mv, checked_at, exp}`. Lifetime 12 hours.

Keeping it honest after sign-in:

- Every 5 minutes of use the business calls `POST /internal/v1/sso/check {sid, biz}` on the hub and gets
  `{active, role, functions, mv, sfa}`. `active: false` ends the session at once; a changed `mv` replaces the role.
- The hub also pushes: on suspend, end, role change or sign-out it calls `POST /internal/v1/staff/revoke` on every
  business where that person has a membership. The business stores the `sid` in `app.revoked_sessions` and checks
  it on every request. So access ends in under 5 seconds when the push lands and in at most 5 minutes when not.
- Hub unreachable: the session keeps working for a grace of 30 minutes past its last good check, read-only for
  money (any `*_do` call tagged "money" is refused with "Sign-in service is unavailable; try again shortly").
  After 30 minutes the session ends.
- Step-up: a call tagged "money" needs `sfa` within the last 15 minutes; otherwise the business redirects to
  `https://hub.almash.ca/sso/step-up?...` which asks for a fresh TOTP code and returns a new assertion.
- Role checks stay in the business's database: `app.door()` receives the staff id and `aal`, reads the role from
  `app.staff` (written at sign-in and at each check), and decides. The token carries the role to the business;
  it is the business's database that enforces it.
- Sign-out at the hub ends every business session (push). Sign-out at a business ends only that one.

Break-glass (D8): each business has one local owner account in `app.local_admin` (password and TOTP of its own),
enabled only while env `BREAK_GLASS=1`, set by running that repo's deploy with input `break_glass: on`. Every use
is audited and raises an alert when the hub is back.

Customer and supplier sign-in is untouched by all of this: each business's own Auth, own users, own tokens.

### 6.6 Combined portal

Pages (phone first, 375 px; tables become cards):

| Page | Reads | Notes |
|---|---|---|
| Today | `hub.todo`, `hub.alert`, `hub.count_now`, `hub.money_day` | One column per business the viewer has a membership in; "updated N seconds ago" per business from `hub.sync_state`; a business that failed its last 3 syncs shows an amber "not updating" chip, never an error page |
| To-dos | `hub.todo` | Filter by business, role, assignee; urgency order; Close, Assign, Snooze call the business (section 7.5) |
| Alerts | `hub.alert`, `hub.alert_seen` | Bell with unseen count; urgent alerts also text the owner inside allowed hours |
| Activity | `hub.activity` | Newest first, filter by business and person |
| Leads | live call to each business, 30 second cache | Paged; Assign and Note actions |
| Orders and bookings | live call, 30 second cache | Read only; each row links into the business's portal |
| Money | `hub.money_day`, live summary for "today" | Per business and total; owner and roles flagged `is_admin` in finance only |
| People | `hub.person*`, live `customers/lookup` | Section 6.7 |
| Staff | `hub.staff`, `hub.membership`, `hub.session` | Owner only: invite, grant, end, suspend, reset second factor, sessions list |
| Businesses | `hub.business`, `hub.sync_state`, `/health` of each | Owner only: status, contract version, schema marker, last backup, key rotation |
| Audit | `hub.audit_log` | Owner only; chain check button |

Visibility rule, enforced in SQL (`app.portal_*` functions take the staff id and return only rows for businesses
where that person has an active membership; role-tagged rows only for a matching role or an admin role). The owner
(`is_owner`) sees all.

Sync worker: the hub's Node entry runs a tick every 30 seconds. Per business, in parallel, with a 3 second timeout
each: `GET /internal/v1/changes?cursor=...` (to-dos, alerts, activity, counts in one response), and every 10
minutes `GET /internal/v1/money/days?from=<today minus 3>`. Three failures in a row: back off to every 2 minutes
and raise a hub alert; first success clears it. Stale rows are kept and shown with their age.

### 6.7 Customer directory and CASL

What the hub holds: a person id, normalised email and phone as match keys, a display name, and links to
`(business, customer_id)`. Nothing else about the customer is stored in the hub; the People page fetches the
rest live from each linked business and shows it side by side.

Linking rules:

- Automatic: only on an exact match of an email that both businesses mark as verified.
- Suggested, never automatic: phone-only match, or unverified email. A staff member confirms or rejects.
- Each business sends `customers/changes` (id, email, phone, verified flags, name, kind); the hub upserts keys and
  links. Deleting or anonymising a customer in a business removes its link and, if it was the last, the person.
- Unlink and merge are staff actions, audited.

Consent rules (tested):

1. Consent lives in each business's own database: per customer and channel (email, text), status (`express`,
   `implied`, `none`, `withdrawn`), source, captured time, expiry for implied consent, and the proof (form
   wording, IP hash).
2. A link in the directory is not consent. Being a Zillions customer gives CleanGuys no right to message that
   person.
3. The hub has no endpoint that returns contact details in bulk, no export on the People page, and no marketing
   send feature. A test asserts there is no route in the hub that returns more than 50 person keys in one call.
4. The internal API shows consent status read-only (so staff can see it) and has no action that changes it. An
   unsubscribe in one business changes only that business.
5. Each business's marketing sender checks its own consent table in SQL at send time, carries its own
   identification, mailing address and working unsubscribe, and honours it within 10 business days (target:
   at once).
6. Each brand's privacy policy says customer service is provided by Almash staff who may see that the person is
   also a customer of another Almash brand. Have a privacy lawyer confirm that wording and rule 2 before the
   directory goes live (phase 6).

### Done when

- A staff member with memberships in two businesses signs in once and opens both portals with no second password
  prompt; a third business answers "You do not have access".
- Suspending that person in the hub ends their open session in both businesses within 5 seconds (push on) and
  within 5 minutes with the push blocked by a test flag.
- A token for `aud: cleanguys` presented to Zillions is refused; so is one with `alg: HS256`, a replayed `jti`, an
  expired `exp`, a wrong nonce, and `aal1`. These are unit tests in the kit (`sso.test.ts`).
- With the Zillions Worker unreachable, the hub's Today page loads in under 1 second and shows Zillions as "not updating".
- With `hub-web` stopped, a signed-in Zillions staff member keeps working for 30 minutes, cannot refund, and a
  customer can still buy.
- `select app.audit_chain_ok()` returns true; changing one old row by hand as `postgres` makes it false.

## 7. The business API contract (v1)

Every business app serves these routes under `/internal/v1/`. The hub is the only caller. The kit ships the
route handlers' shared parts (signature check, envelope, paging, schemas) and a conformance test.

### 7.1 Auth between services

Requests travel over HTTPS between the hub (`https://hub.almash.ca/internal/v1/...`) and each business Worker
(`https://<domain>/internal/v1/...`). A Cloudflare rule on each zone lets `/internal/*` through only from the server's
address (hub to business) and the business Worker answers `/internal/*` with 404 to anyone else; Caddy does the same
on the hub for everything but business calls. Being allowed in is not enough; every request is signed:

```
x-almash-key:        hub-to-zillions-2026a
x-almash-timestamp:  1794500100
x-almash-signature:  v1=<hex HMAC-SHA256(secret, timestamp + "\n" + METHOD + "\n" + path-and-query + "\n" + sha256hex(body))>
x-almash-actor:      <optional: a 60 second hub-signed JWT, typ almash-actor+jwt, with sub (staff id), role, aud (slug), sid>
x-almash-request-id: <uuid>
```

- One secret per direction per business (`hub_to_biz`, `biz_to_hub`), 32 random bytes, made on the server by
  `almash secret new`. A leaked Zillions secret cannot call CleanGuys or pose as the hub to anyone else.
- The receiver refuses a timestamp more than 300 seconds off, compares in constant time, fails closed when its
  secret is missing, and accepts two key ids at once during a rotation.
- Reads done for a page a person is looking at, and every action, carry `x-almash-actor`. The business checks that
  person's role in its own database before answering. The background sync carries no actor and gets only the
  sync streams.
- Read handlers read as `<code>_internal_ro` (a restricted role reached through the business's Supabase API, never the service key), which can select only from views in schema `internal_api`. The
  views are the contract's data shape; a business's tables can change freely behind them.
- Rate limit: 600 requests a minute per key id, 429 with `retry-after` beyond that.
- The same scheme signs calls from a business to the hub (`/internal/v1/sso/exchange`, `/sso/check`,
  `/comms/*`, `/job-runs`).

### 7.2 Conventions

- JSON. Envelope: `{"data": ..., "next_cursor": "..." | null, "as_of": "<ISO time>"}`. Errors:
  `{"error": {"code": "snake_case", "message": "plain sentence"}}` with 400, 401, 403, 404, 409, 422, 429, 503.
- Times: ISO 8601, UTC. Money: integer cents plus `currency` (ISO 4217). Ids: strings, opaque.
- Paging: `?limit=` (default 50, max 200) and `?cursor=`. Lists are newest first unless stated.
- Every response sets `x-almash-schema` and `x-almash-contract: v1`.
- Each endpoint answers in under 500 ms at p95 on production data, one query per list (no query per row). The hub
  gives up at 3 seconds.
- No message bodies, card data, ID documents or passwords in any response. `summary` and `title` fields are plain
  sentences without email addresses or phone numbers.
- Additive changes (new optional fields, new endpoints) stay in v1. Anything else is `/internal/v2/` beside v1.

### 7.3 Read endpoints

| Method and path | Returns |
|---|---|
| `GET /health` | `{ok, biz, version, schema, db_schema, contract, time}`. No actor needed. |
| `GET /meta` | `{biz, name, roles: [{role, label, description, is_admin, functions: []}], order_kinds: [], lead_statuses: [], order_statuses: [], actions: [{action, target_kind, roles: [], money: false}], metrics: []}` |
| `GET /changes?cursor=` | Everything the sync needs in one call: `{todos: [...], alerts: [...], activity: [...], counts: {open_todos, open_leads, open_orders, unanswered, ...}}`, each list holding rows changed since the cursor (closed and cleared ones included). First call with no cursor returns all open rows. |
| `GET /todos?status=open&assignee=&role=` | `{id, kind, title, detail, priority, due_at, role, assignee_staff_id, status, url, opened_at, closed_at}` |
| `GET /alerts?open=1` | `{id, severity, title, detail, role, url, raised_at, cleared_at}` |
| `GET /activity?cursor=` | `{id, at, actor_staff_id, actor_label, verb, object_kind, object_id, summary, url}` |
| `GET /leads?status=&assignee=&q=&from=&to=` | `{id, created_at, status, source, name, has_email, has_phone, assignee_staff_id, last_contact_at, next_step, value_cents, currency, customer_id, url}` |
| `GET /leads/{id}` | The row above plus `email`, `phone`, `notes: [{at, staff_id, text}]`. Needs an actor whose role may read leads. |
| `GET /orders?status=&from=&to=&q=&customer_id=` | The business's main work item in one shape: `{id, kind, number, status, status_group, placed_at, starts_at, ends_at, customer_id, customer_name, total_cents, paid_cents, balance_cents, currency, assignee_staff_id, url}`. `kind` per business: Zillions `order`; CleanGuys `job`; AdRunners `slot_booking`; Ajar `rental`; Boook `booking`; TokenRocket `enquiry`; BuyBack `sale`; Almash `enquiry`. `status_group` is one of `new`, `active`, `waiting`, `done`, `cancelled`, so the hub can count across businesses without knowing each status. |
| `GET /orders/{id}` | The row plus `lines: [{label, qty, amount_cents}]`, `payments: [{at, amount_cents, method, status}]`, `timeline: [{at, label}]` |
| `GET /money/summary?from=&to=` | `{currency, gross_cents, refunds_cents, fees_cents, net_cents, payouts_cents, outstanding_cents, orders_count, average_order_cents, by_method: {card, etransfer, cash, other}}`, from the business's own payment ledger, not from live Stripe calls. Admin or finance actor only. |
| `GET /money/days?from=&to=` | One row per day with the same fields (max 400 days). Used by the sync, no actor, but the hub shows it only to finance and admin roles. |
| `GET /customers/changes?cursor=` | `{id, kind, name, email, email_verified, phone, phone_verified, updated_at, deleted}` for the directory sync. The only endpoint that returns contact details in a list; max 200 per page. |
| `GET /customers/lookup?id=` or `?email=` or `?phone=` | One customer: `{id, kind, name, since, orders_count, lifetime_cents, currency, last_order_at, open_orders, consent: {email: status, text: status}, flags: [], url}`. Needs an actor. |
| `GET /staff` | `{staff_id, role, functions, last_active_at, open_todos, on_shift}` for the Staff page |

### 7.4 Calls the hub makes that change staff state

| Method and path | Body | Effect |
|---|---|---|
| `POST /staff/sync` | `{staff_id, email, name, role, functions, mv, status}` | Upsert into `app.staff`. `status: ended` removes access and reassigns nothing (open to-dos stay, flagged unassigned). |
| `POST /staff/revoke` | `{sid}` or `{staff_id}` | Ends that session or all of that person's sessions now. Idempotent. |

### 7.5 Staff actions

`POST /actions` with header `Idempotency-Key: <uuid>` and an actor. Body:
`{"action": "todo.close", "target": {"kind": "todo", "id": "..."}, "params": {...}, "reason": "optional text"}`.
Answer: `{"ok": true, "result": {...}, "audit_id": "..."}`. The same key replayed within 24 hours returns the first
answer and does nothing.

Required in v1 for every business (a business with no leads answers 404 `not_supported` for lead actions and
leaves them out of `/meta`):

| Action | Params | Rule |
|---|---|---|
| `todo.close` | `note?` | Refused (409) if the to-do closes itself from a condition that still holds |
| `todo.assign` | `staff_id` | Target staff must hold a role in this business |
| `todo.snooze` | `until` | At most 7 days |
| `lead.assign` | `staff_id` | |
| `lead.note` | `text` (max 2,000 characters) | |
| `lead.status` | `status` (one of `/meta` `lead_statuses`) | |
| `order.note` | `text` | Internal note, never shown to the customer |

Each action runs through `app.door(staff_id, aal, 'ops_do', '<name>', params)`, so the business's own role rules
decide, and writes the business's audit log with `via: 'hub'` and the request id. The hub writes its own
`action_sent` audit row with the returned `audit_id`. No v1 action moves money, changes a price, messages a
customer or changes consent (D7); those open the business's portal by link.

### 7.6 What each business implements behind the contract

- Schema `internal_api` with views `todos`, `alerts`, `activity`, `leads`, `orders`, `money_days`, `customers`,
  `staff`, each returning exactly the columns above, and `changes_since(cursor)`.
- Tables `app.todo`, `app.alert`, `app.activity` if it does not have equivalents (the kit ships a migration
  template). To-dos open and close from conditions in SQL (a to-do closes itself when its condition clears).
- `app.staff`, `app.revoked_sessions`, `app.sso_jti`, `app.local_admin`, `app.audit_log`, `app.rate_limit_hits`.

### Done when

- `npx almash-contract-test http://localhost:3000` (in the kit; part of every repo's check run) passes: every
  endpoint present, every field typed as documented, paging works, an unsigned request gets 401, a 6-minute-old
  timestamp gets 401, a signed request from another business's key gets 401, an actor with a role that may not read
  money gets 403 on `/money/summary`.
- `curl -i https://<domain>/internal/v1/health` from the internet returns 404.
- Each list endpoint's query plan on a production-size copy uses an index and returns in under 500 ms (checked by
  `db/tests/03_internal_api.sql` with row counts seeded to 10 times today's).

## 8. CI/CD (per repository)

One workflow file, `.github/workflows/ci.yml`, modelled on CarmaCars' `ci.yml` (fast job, database slices, end to end,
Worker smoke check in workerd, deploy job). One combined check run per release; no separate helper runs, no
scheduled runs. Below, `check` is the fast job, the database slices and the full suite as one gate; the business repos
may keep them as separate jobs as CarmaCars does, as long as `deploy` needs all of them.

### 8.1 Job `check`

Runs on a pull request, on a push to `main`, and at the start of every deploy. One runner (`ubuntu-24.04`), target
under 15 minutes, steps in this order so cheap failures come first:

1. Text check (no long dashes, no focused tests, no secrets: `gitleaks` on the diff).
2. `npm ci`, lint, type check.
3. Migration guard (`check-migrations.mjs`), schema marker test.
4. Unit tests (Vitest).
5. DB suite: throwaway Postgres 17 service, every migration, `db/tests/*.sql`, generated types compared.
6. OpenNext Worker build (`npx opennextjs-cloudflare build`, the same build the deploy ships; kept as an artifact for
   the deploy job), then the Worker size budget.
7. Worker smoke check in workerd (`web/scripts/worker-smoke.mjs`): start the built Worker against the throwaway
   database; health, home page, sign-in page, security headers, the contract test (section 7).
8. End to end (Playwright, 375 and 1440 wide): the business's core path (place an order or booking, pay with
   Stripe's test adapter, see it in the staff portal), staff SSO against a fake hub from the kit, and an axe pass.
9. `npm audit --omit=dev`: no high or critical finding.

A test that passed only on retry is reported and counts as a failure to fix.

### 8.2 Job `deploy`

`needs: check`. Starts only from `workflow_dispatch` on `main` (inputs: `action` = `deploy`, `rollback`,
`switch`; `break_glass` = `keep`, `on`, `off`) or from a tag `rNN`. Uses the GitHub environment `production`
(its secrets are readable only by this job). `concurrency: deploy-<slug>`, never cancelled midway. The only
deploy secrets are `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` (plus the Supabase connection, and `QUO_API_KEY`
at the hub); everything else is read from settings at deploy time, as CarmaCars does.

1. Build the Worker (`npx opennextjs-cloudflare build`) from the `check` job's artifact; `keep-assets.mjs` keeps the
   previous build's files for 8 days.
2. `scripts/deploy/cloudflare.sh`: create or update the Worker's resources (R2 buckets, KV, the D1 tag cache, the
   Email binding, Turnstile, custom domains) and put the Worker secrets from the deploy-time settings. It uploads
   nothing to the server. The SSH user `deploy-<slug>` exists only for the database side: its key may run only
   `almash migrate <slug> ...` (forced command in `authorized_keys`), so the Zillions repository cannot touch
   CleanGuys.
3. Config backup, then a fresh dump of this database (`almash backup run <slug>`), so every release has a restore
   point.
4. Drift check, then `almash migrate <slug>`. A failure stops here with the old Worker version still serving.
5. Upload the new Worker version and deploy it (`wrangler`, with the version id in `CF_VERSION_METADATA`).
6. Verify live: `/api/health` on the public hostname shows the new version and `schema == db_schema`; five key
   pages return 200 with the security headers; a signed `GET /internal/v1/health` from the hub succeeds. Any failure
   rolls back to the previous Worker version (`worker-rollback.yml`) and fails the job.
7. Record the deploy in `hub.job_runs`.

Migrations must be backward compatible with the previous Worker version (add first, remove one release later),
because the rollback puts the old version back against the new schema.

The `almashdev/almash` repository has the same two jobs twice: the hub (deployed to the server as an image by
`almash deploy hub`) and the site (a Worker like every other business), plus `infra` (runs `bootstrap.sh` and
`almash up` over SSH as `deploy-infra`) and `restore-test` (section 5.2, the only scheduled workflow, weekly).

### 8.3 Minutes

Private repositories draw on the account's monthly Actions allowance (confirm the current figure under GitHub >
Settings > Billing). Budget: a release is one `check` (15 minutes) plus one `deploy` (8 minutes). Pull requests
batch changes so a release is one run, not one per change. If the allowance runs short, move `check` to a
self-hosted runner in a CPU-limited container on a separate small machine, not on the production server.

### Done when

- A commit with a failing unit test cannot be deployed (the deploy job is skipped).
- A deploy whose new Worker version fails its health check is rolled back to the previous version and the job is red.
- `action: rollback` restores the previous Worker version in under 2 minutes, shown by `/api/health` `version`.
- The Zillions deploy key, used by hand, cannot run `almash migrate cleanguys`.

## 9. Shared services (built once, in `packages/kit`)

| Service | Module | How it is shared | Isolation |
|---|---|---|---|
| Staff SSO | `kit/sso` | Section 6 | Per-business audience and keys |
| Internal API | `kit/internal` | Signature, envelope, schemas, conformance test | Per-business secrets |
| Email | `kit/email` | Outbox pattern: the app only inserts into its own `app.notification_outbox`; the app's minute tick sends. Sender chain: Amazon SES first, then the fallback. | One AWS account; per business a verified domain identity (DKIM, custom MAIL FROM), a configuration set, and an IAM user whose policy allows `ses:SendEmail` only from that business's domain. Bounces and complaints come by SNS to that business's `/api/webhooks/ses` (signature checked) and suppress the address in that business only. |
| Email fallback | `kit/email` | Resend's free plan (the apps already have Resend). Used only when SES refuses or is down; daily cap per business stored as a setting; transactional mail only on the fallback (confirm Resend's current free limits at setup). | One Resend API key per business domain |
| Texts and calls | `kit/comms` and the hub's comms gateway | Quo is one workspace, so its API key lives only in the hub. A business sends by a signed call: `POST hub/internal/v1/comms/text {from_number_id, to, body, idempotency_key}`. The hub checks the number belongs to that business (`hub.comms_number`), applies quiet hours (no texts 21:00 to 09:00 recipient local time unless tagged urgent-service) and sends. Quo webhooks (inbound text, call ended) arrive at the hub, are signature-checked, and are forwarded to the owning business by number. | A business can send only from its own numbers. If the hub is down the business's outbox retries for 24 hours. |
| Payments | `kit/payments` | Adapter with a fake for tests. One Stripe account per business; restricted keys; each app has its own webhook endpoint and signing secret. | The hub holds no Stripe key. Money figures reach the hub only through section 7. |
| File storage | `kit/storage` | Cloudflare R2 buckets through Worker bindings (private buckets, short-lived signed links), as CarmaCars; Supabase Storage on disk (`data/storage/<slug>`) only for a business that needs it. Upload rules in one place: size cap, type read from the file's bytes, server-built keys. | One set of R2 buckets (named `<slug>-prod-...`) per business |
| Security | `kit/security` | Nonce CSP, HSTS, frame rules, cross-site write guard, `safeNext`, rate check, `maskPersonal` | |
| Platform | `kit/platform` | Worker entry (`custom-worker.ts`: headers, nonce CSP, guards, cron-trigger minute tick, last good copy of public pages), schema marker, health route, deploy scripts (`scripts/deploy/cloudflare.sh`), migration tools | |
| Cloudflare | `infra/cloudflare` | One account (the owner's, shared with CarmaCars), one zone per domain: Worker custom domains for `@` and `www`, proxied A record for `api` (and `hub`), SSL mode Full (strict), Turnstile widgets per site, one rate limiting rule on sign-in paths, the `/internal/*` rule, Workers paid plan. Scripted through the API with one token (`scripts/deploy/cloudflare.sh`). | Caddy (on the server) trusts Cloudflare's headers only from Cloudflare's published ranges (read at deploy time) |
| White label (Zillions) | `infra/cloudflare` | Customer domains are added as Cloudflare for SaaS custom hostnames on the Zillions zone, and only when `GET https://<zillions domain>/internal/tls-allowed?domain=` (signed) answers 200 | A domain not registered to a Zillions account never gets a certificate |

Each outside service has an interface, a real adapter, a fake adapter and an env selector. Fakes load only by dynamic
`import()` and never ship in a production path.

### Done when

- An email sent with the Zillions IAM user from a CleanGuys address is refused by SES.
- With SES credentials removed in staging, a password reset email still arrives through the fallback and the outbox
  row records which provider sent it.
- A signed `comms/text` call from CleanGuys naming a Zillions number gets 403.
- Stripe's "send test webhook" to each business is accepted, and the same body with a wrong signature gets 400.

## 10. Security

### 10.1 Server

Ubuntu 24.04; unattended security upgrades (no automatic reboot); SSH keys only, no root login, no passwords;
`ufw` default deny in, allow 22 (rate limited), 80, 443 TCP and 443 UDP (Caddy for `api.<domain>` and the hub); fail2ban on SSH; Docker log rotation. SSH is open to the
internet only for the deploy users with forced commands and one admin user with a hardware-backed key.

### 10.2 Secrets

| Kind | Made by | Lives in | Never in |
|---|---|---|---|
| Database passwords, JWT secrets, session secrets, internal API secrets, hub encryption key | The server (`almash secret new`) | `/opt/almash/env/*.env` (0600 root) and the encrypted config backup | GitHub, chat, email, logs |
| Third-party keys (Stripe, AWS, Resend, Quo, Cloudflare, Turnstile, Google OAuth) | The provider; pasted once by the owner | The deploy-time settings (and GitHub environment secrets of the one repository that needs them: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, the Supabase connection), then the Worker's secrets or the server env file | Any other repository |
| Backup keys (age, wal-g) | `almash backup configure` | Public half on the server; private half in the owner's password manager and one GitHub secret | The server (private half) |
| Recovery copy of server-made secrets | `sops` with an age key | `infra/secrets/*.enc.yaml` in this repository | Readable without the owner's key |

Rules: server modules import `server-only`; only `NEXT_PUBLIC_*` reaches a browser and none is a secret; `gitleaks`
runs in every check; a secret is rotated by `almash secret rotate <name>`, which restarts only the containers
that read it and queues a Worker secret update at the next deploy. Internal API secrets and SSO signing keys rotate every 90 days by a hub job with overlap (section
6.4, 7.1). Test data uses `example.test` addresses and made-up names only.

### 10.3 Isolation summary

| Boundary | Enforced by | Test |
|---|---|---|
| Business A's services cannot reach B's | Separate Docker networks (services); separate Workers, R2 buckets and secrets | Section 2 |
| A's database roles cannot enter B's database | `revoke connect from public`, `pg_hba` by database, role and subnet | Section 3 |
| A cannot run out the cluster's connections | Per-database connection limits, role statement timeouts | Open 60 connections to `zillions`; `cleanguys` still answers |
| The hub cannot query a business database | No `pg_hba` line, no role | `hub_app` to `zillions` refused |
| A's repository cannot deploy B | Per-repository SSH user with a forced command for migrations; Worker names and bindings per business | Section 8 |
| A cannot send email or texts as B | Per-business IAM policy; the hub's number ownership check | Section 9 |
| Internal API is not public | Cloudflare rule and Worker 404 on `/internal/*` except from the server, plus signatures | Section 7 |

### 10.4 Rate limits

One SQL function per database, `app.rate_check(p_key text, p_limit int, p_window interval) returns boolean`,
backed by `app.rate_limit_hits`, cleaned by the minute tick. Keys use a salted hash of the address, never the
address itself.

| What | Limit |
|---|---|
| Hub sign-in, per email | 5 failures in 15 minutes, then locked 15 minutes |
| Hub sign-in, per address | 20 attempts an hour |
| TOTP check, per session | 5 failures, then the session ends |
| SSO authorize, per session | 30 a minute |
| Customer sign-in and sign-up (each business's Auth) | Auth's own limits set to 30 an hour per address for sign-up and 10 per 5 minutes for sign-in, plus Turnstile on the forms |
| Any visitor-callable function that writes (contact form, quote request, booking request) | 10 an hour per address per function, enforced in SQL; a test fails if a new one lacks the call |
| Internal API, per key | 600 a minute |
| Per address, all requests to one app | 600 a minute in the Worker entry; crawlers paced at 60 pages a minute |
| Cloudflare free rule | Sign-in paths, 10 requests per 10 seconds per address, block for 10 seconds |

### 10.5 Staff second factor

Mandatory at the hub for every staff member (section 6.3). A business refuses a staff assertion without `aal2` and
its `app.door()` refuses staff calls without `p_aal = 'aal2'`, so the rule holds in two places. Money actions need
a second factor within 15 minutes. Recovery codes are single use. Customer-side second factor is each business's
own choice and out of this spec.

### 10.6 App rules (each a lint rule, test or review item in every repo)

Cross-site write guard (every POST, PUT, PATCH, DELETE from another origin is refused; signed senders are
allow-listed and verify their own signature); webhook signatures on the raw body with a time tolerance, failing
closed; nonce CSP, HSTS, `frame-ancestors 'none'` (the Zillions white-label embed is the one listed exception),
`nosniff`; uploads capped and sniffed; `safeNext` for return paths; no personal data in URLs or logs; no string run
as code; prices, limits and wording that an admin may change are settings rows, not constants.

### 10.7 Audit log

Every database has `app.audit_log` (the hub's is `hub.audit_log`): who (`staff_id` or `system`), when, table or
action, row id, before and after, request id, `via` (`portal`, `hub`, `job`, `break_glass`). Attached by trigger
to every table except logs and high-volume telemetry; tables holding tokens or bank details are logged without
values. Append only for the app role. The hub's log is hash-chained and checked nightly; a broken chain is an
urgent alert. Kept 7 years for money tables, 2 years otherwise (a setting).

### Done when

- Every test named in the tables of this section exists in `infra/tests/security.sh` or the kit and passes on the
  live server after phase 1.
- A scan from outside (`nmap -Pn` on the server's address) shows only 22, 80, 443.
- `gitleaks detect` on every repository's full history is clean before its first deploy.

## 11. Monitoring

- On the server: `almash-health.timer` every 2 minutes runs `almash health` (containers, each `/healthz`,
  Postgres accepting connections per database, disk under 80%, newest WAL push under 15 minutes old, newest dump
  under 26 hours old, certificate expiry over 14 days). A fault texts and emails the owner once, then again when
  it clears, with a 30 minute repeat limit.
- From outside: a free uptime monitor (5 minute checks) on each public `/api/health` and on `hub.almash.ca`, with
  its own alert to the owner's phone, so a dead server is still noticed.
- Workers: the outside monitor on each public `/api/health` catches a dead Worker; Worker errors, traffic and logs come from CarmaCars' `cf-errors`, `cf-traffic`, `worker-tail` and `cf-logs` workflows (manual).
- In the hub: the Businesses page shows per business: status, version, schema marker against database, last sync,
  last backup, last restore test, open urgent alerts.
- Slow queries: `pg_stat_statements` per database; `almash report` lists any statement averaging over 500 ms.

Done when: stopping any one container produces a text within 5 minutes and a "recovered" text after it restarts.

## 12. Migration off the old shared Supabase project

The old project stays untouched and running until the last business has left and 14 clean days have passed.

### 12.1 Order

Lowest risk first, largest last: `almash`, `buyback`, `tokenrocket`, `adrunners`, `boook`, `cleanguys`, `ajar`, `zillions`.
Zillions is rehearsed early (week 2) because it is the largest and has supplier logins and white label, but it
cuts over last.

### 12.2 Step 0, once: inventory (`infra/migrate/inventory.mjs`, read-only against the old project)

Writes `docs/migration/inventory.md` and one `docs/migration/<slug>.md` with, per business:

- Tables by prefix: row count, size, primary key, sequences, triggers, policies, indexes.
- Functions, views, types, enums it uses; extensions.
- Foreign keys that cross a prefix or point at a shared table. Each one needs a written decision: copy the
  referenced rows, or drop the constraint and keep the id.
- Shared (unprefixed) tables, with which apps read and write each (from a search of every repository for the
  table name). Rule: a shared table is copied into every business that reads it; where rows can be attributed to
  a business they are filtered, otherwise copied whole and trimmed later.
- Auth: which `auth.users` belong to the business (any row in its profile, customer, supplier or staff tables,
  plus identities, MFA factors). A person who used two businesses is copied to both and becomes two separate
  accounts from then on.
- Storage buckets and object counts by bucket and path prefix.
- Scheduled jobs (`cron.job`), database webhooks, Edge Functions, Realtime channels used (search for `.channel(`),
  and Vercel features in use (Cron, Blob, KV, Analytics, Image Optimization, Edge routes).

Done when: every table, function, bucket and job in the old project is assigned to exactly one business, to
"copied to several", or to "retired", with no row left "unknown".

### 12.3 Cutover A, per business: the app moves from Vercel to its Cloudflare Worker (database unchanged)

1. In the repository: add the OpenNext build (`web/open-next.config.ts`, `web/wrangler.jsonc`, `custom-worker.ts`), the
   CarmaCars-style `ci.yml` and `scripts/deploy/cloudflare.sh`, the health route and schema marker. Replace each
   Vercel-only feature found in the inventory: Vercel Cron becomes a Worker cron trigger (the minute tick); Blob
   becomes R2; KV becomes Cloudflare KV or Postgres; Vercel Analytics and Speed Insights become the first-party
   beacon; image optimisation uses Cloudflare Images. Remove every `@vercel/*` package and `vercel.json`.
2. Deploy to the Worker on a temporary custom hostname `new.<domain>` (the domain must already be on Cloudflare), env
   still pointing at the old Supabase project. Run the end-to-end suite against it.
3. Switch: make `@` and `www` the Worker's custom domains (Cloudflare replaces the DNS records). Stripe and other
   webhooks keep the same URLs.
4. Verify: `/api/health` version is the Worker's build; place a test order; receive its email; Stripe test webhook
   accepted.
5. Way back: re-point the records at Vercel (the Vercel project stays deployed until cutover A has run clean for 7
   days).
6. After those 7 clean days: delete the Vercel project (and its domains, env and integrations). Nothing else ever
   runs on Vercel.

### 12.4 Cutover B, per business: the data moves

Rehearsal (at least once, timed, on real data, days before):

1. `almash db create <slug>`.
2. Schema: `pg_dump --schema-only` of the business's tables, functions and types from the old project, cleaned of
   Supabase-owned objects, committed as `db/migrations/0001_baseline.sql`. A throwaway database built from the
   file must equal the dump (the drift check).
3. Data: `pg_dump --data-only -Fc` of the listed tables; restore into `<slug>`; copy the `auth` rows for the
   business's users (users, identities, factors; sessions and refresh tokens are not copied); copy `storage`
   rows for its buckets; `rclone` its files into `data/storage/<slug>`; set every sequence to
   `max(id) + 1` (`infra/migrate/sequences.sql`).
4. Start the slim Supabase set with new, business-only JWT secret and keys; point a staging build at it; run the
   full check suite and the verification below.
5. Record how long steps 3 and 4 took. The cutover window is that time times two, rounded up to 15 minutes.

The night itself (a quiet hour, announced on the site a day ahead):

| # | Step | Check before moving on |
|---|---|---|
| 1 | Turn on maintenance mode in the app (setting `maintenance=on`): pages show "Back in a few minutes", writes and webhooks answer 503 (Stripe retries for days; nothing is lost) | A test POST gets 503 |
| 2 | Final file sync (`rclone`, only the difference) | Zero differences on a second run |
| 3 | Final data export and restore (rehearsal steps 3) | `pg_restore` exit 0 |
| 4 | Verify (12.5) | Report all green |
| 5 | In the old project, rename the business's tables: `alter table public.zil_orders rename to zz_moved_zil_orders` (script, one transaction) | Any code still writing to the old database now fails loudly instead of silently |
| 6 | Run the deploy with the new env (Worker vars and secrets: `SUPABASE_URL=https://api.<domain>`, new keys) | `/api/health`: `db_schema` equals the baseline number |
| 7 | Maintenance off; smoke test: customer sign-in (everyone signs in again once, because the token secret is new), place and pay a test order, staff portal loads, upload a file, Stripe test webhook 200, an email arrives | All pass |
| 8 | Watch errors for 60 minutes | Error rate not above the night before |

Way back, only before step 7 ends: maintenance on, rename the old tables back, redeploy the previous env. After
customers have written to the new database, the way is forward only: fix in place, with the pre-cutover dump and
the WAL as the safety net.

After 14 clean days per business: final encrypted dump of its `zz_moved_*` tables to the backup bucket, then drop
them. When all eight are done: one last full dump of the old project, kept 12 months, then the owner pauses and
later deletes the old project (the Vercel projects are already gone, deleted after each cutover A).

Sign-in providers: for a business using Google sign-in, the new callback
`https://api.<domain>/auth/v1/callback` is added in Google's console before the night (owner click or done for him
in his browser).

### 12.5 Verification report (`infra/migrate/verify.mjs`, must be all green)

1. Every table: row count equal in old and new.
2. Every table: `md5` of `string_agg(primary key || coalesce(updated_at::text, ''), ',' order by primary key)`
   equal in old and new.
3. Money: sum of each amount column in the payment, order and payout tables equal to the cent.
4. Every sequence's next value is above the table's maximum id.
5. Every foreign key validates (`alter table ... validate constraint`); no orphan rows.
6. RLS on for every table; policy count per table equal to the old project's.
7. Auth: user count for the business matches the inventory; three test accounts sign in with their old passwords.
8. Files: object count and total bytes per bucket equal; 20 random files' SHA-256 equal.
9. The contract test (section 7) passes against the new database.
10. The repo's DB test suite passes against a copy of the restored database.

## 13. Phased rollout

Each phase ships as one release (one check run, one deploy). "Owner clicks" is everything the owner must do by
hand; all else is done for him. Anything needing his laptop or browser is marked (browser).

| Phase | What ships | Exit test | Owner clicks |
|---|---|---|---|
| 0. Foundations | This repository; `infra/` (bootstrap, compose, Caddy, bin, backup, health); the kit skeleton; inventory of the old project | Inventory has no "unknown" row; `bootstrap.sh` passes on a throwaway VM in CI | 1. Create the GitHub organisation repositories' deploy access (approve the Claude GitHub app for `almashdev`). 2. Order the server (section 1.1 size, Canada, Ubuntu 24.04) and paste its IP address and the root password or initial key once. 3. Create the Cloudflare API token (Workers Scripts edit, Workers KV edit, D1 edit, R2 edit, Zone DNS edit, Zone settings edit, Turnstile edit, Email edit, Account Settings read) and paste it as the secret `CLOUDFLARE_API_TOKEN`, with the account id as `CLOUDFLARE_ACCOUNT_ID` (the only deploy secrets; skip if CarmaCars' are reused). Switch on the Workers paid plan if it is not already on (browser). 4. Save the two backup keys shown once into the password manager and tick the box. |
| 1. Server live, empty | Postgres cluster, networks, Caddy for `api.<domain>` and the hub, health timer, backups with nightly restore test, outside uptime monitor, security test script | Sections 1, 2, 3, 5, 10, 11 "Done when" on the live server; full server restore rehearsed once | 1. Add DNS A record `hub.almash.ca` to the server, proxied (done by API if the token allows; otherwise one click). 2. Sign up for the free uptime monitor (browser), paste its API key. |
| 2. Hub sign-in | Hub app: staff, memberships, TOTP, sessions, audit log, SSO endpoints, key rotation; the kit's `sso`, `internal`, `security`, `platform` | Section 6 sign-in and token tests; the owner signs in with a second factor | 1. Open `hub.almash.ca`, set a password, scan the QR code with an authenticator app, save the recovery codes (browser). |
| 3. First business end to end (`almash` site, then `tokenrocket`) | Cutover A (Vercel to Worker, Vercel project deleted) and B for both; their `/internal/v1`; hub sync and Today, To-dos, Alerts, Activity pages; email through SES with the fallback | Sections 4, 7, 8, 9 (email) and 12.5 for both; hub shows their to-dos | 1. AWS: create the account or an IAM admin key and paste it (used once to make per-business users, then deleted); request SES production access (browser, one form). 2. Per domain: nothing if DNS is on Cloudflare (records are made by API); otherwise change the domain's nameservers to Cloudflare at the registrar (browser). 3. Paste each business's Stripe restricted key and webhook secret, and its Resend key. |
| 4. Texts and calls; `adrunners`, `boook` | Hub comms gateway (Quo), quiet hours; cutovers A and B for both; hub Leads, Orders, Money pages | Section 9 (comms) tests; 12.5 for both | 1. Paste the Quo API key and confirm which number belongs to which business (a short list to tick). 2. For any business with Google sign-in: add the new callback address in Google's console (browser). |
| 5. `cleanguys`, `ajar` | Cutovers A and B; staff SSO replaces each app's old staff sign-in; break-glass accounts made | 12.5 for both; SSO and suspension tests against both | 1. Approve each cutover night (date and hour). 2. Set the two break-glass passwords and second factors (browser). |
| 6. `zillions`; customer directory | Cutovers A and B for Zillions, with supplier logins and white-label domains (Cloudflare for SaaS custom hostnames); directory sync, People page, link suggestions | 12.5 for Zillions; three white-label domains load with valid certificates through Cloudflare; directory and consent tests in section 6.7 | 1. Approve the Zillions cutover night. 2. Confirm the privacy wording after the lawyer's review and approve publishing it on each site. |
| 7. Close out | Old tables dropped per business after 14 clean days; last dump of the old project; no Vercel project left; split thresholds report scheduled weekly | No app env names the old project (`grep` across all repositories is empty); old project has zero connections for 7 days | 1. Pause, then delete, the old Supabase project (browser). 2. Confirm no Vercel project remains and cancel or downgrade the Vercel plan (browser). |

Rules for every phase:

- A phase starts only when the phase before it has passed its exit test on the live server.
- Every cutover night has a written start time, a named way back, and a stop rule: if verification is not green
  by the end of the window, roll back and reschedule.
- Each business's admin portal change is mirrored to its staff roles' pages and to the hub's matching page in the
  same release.
- PiggyBank and CarmaCars are touched in no phase.

## 14. Open items to settle before phase 3

1. Domains: the public hostname of each business (this spec writes `<domain>`), and which are already on Cloudflare.
2. Role list per business for `hub.role_catalog` (start: `admin`, `sales`, `service`, `finance`, `field`; each
   business may add its own in `/meta`).
3. Which businesses use Realtime, Edge Functions or database webhooks today (from the inventory): each one found
   adds a small porting task to that business's cutover A (Edge Functions are ported into the minute tick as D2 says, Realtime stays on the slim Supabase set; Vercel features move as in 12.3).
4. Whether TokenRocket and the Almash site have customers at all, or only enquiries; if only enquiries they skip
   Auth and Storage (REST stays, because the Worker reaches Postgres through it) and save about 0.3 GB each.
5. Legal entity per brand, for the SES mailing address in each footer and the privacy wording in section 6.7.
