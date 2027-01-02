# Update of the shared server images: database, Caddy, Node (REQ-150)

`almash update` (`infra/lib/update.sh`) and the workflow `server-update`. The reference platform did the same update on Jan 2 2027. No version is changed here, and nothing has run on the server.

## Versions (read from Docker Hub on Jan 2 2027)

| Image | Pinned | Newest of the line | Security fixes in between |
|---|---|---|---|
| Database, `supabase/postgres` | 17.6.1.136 | **17.12.0.013** (Dec 23) | Postgres 17.7 to 17.12. [17.12](https://www.postgresql.org/about/news/postgresql-1871712161615201425-19-rc-2-3442/): a batch of 52, 32 of them rated 8.8, most let a signed-in database user run code. [17.11](https://www.postgresql.org/docs/17/release-17-11.html): 26. [17.10](https://www.postgresql.org/docs/release/17.10/): 10. [17.8](https://www.postgresql.org/docs/release/17.8/): 4. [17.7](https://www.postgresql.org/about/news/postgresql-181177161115151420-1323-3171/): 2. 17.9 was not read |
| Web server, `caddy` | 2.10.2 | **2.11.9** (Dec 11) | [2.11.1](https://newreleases.io/project/github/caddyserver/caddy/release/v2.11.1): 6, among them two ways around a path or host rule. [2.11.5 and 2.11.9](https://computingforgeeks.com/caddy-2-11-5-security-release/), [2.11.6](https://newreleases.io/project/github/caddyserver/caddy/release/v2.11.6) (a request with `forward_auth`, which we use, could take the wrong connection), [2.11.8](https://newreleases.io/project/github/caddyserver/caddy/release/v2.11.8) |
| `almash-hosts` and the data jobs, `node` | 22-bookworm-slim, a moving tag: the server has the version of the day it was fetched | **22.24.0** (Dec 19) | [December 2026](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases): 4 high, among them a crash from outside over HTTP/2. Earlier ones depend on the version the server has |

Also in `infra/compose`, not part of this tool: each has its own container for each business, so it goes out with a change of its tag and `almash up <slug>`.

| Image | Pinned | Newest | Note |
|---|---|---|---|
| `supabase/gotrue` | v2.197.0 | v2.201.0 (Dec 29) | [patched libraries and tighter sessions](https://releases.sh/supabase/supabase-auth.md); changes its tables |
| `postgrest/postgrest` | v14.18 | v14.18 | nothing to do |
| `supabase/storage-api` | v1.81.0 | v1.112.57 (Dec 31) | a long way; its security notes were not found. Try it on one business first |
| `livekit/livekit-server` (`infra/livekit`) | v1.8.4 | v1.14.1 (Dec 16) | [a flaw in its gRPC library](https://security.snyk.io/vuln/SNYK-MINIMOSLATEST-LIVEKITSERVER-15755832) was mended about 1.9.12. No deploy starts it today |

The websites and the agents are built from `node:22` images. Each website gets the newest at its next release. `infra/server/agents.sh` builds without `--pull`, so the agents keep the Node the server has.

What the new Caddy does differently for us: request headers over 16 KB are refused (431), a connection that is silent for a minute is closed, and headers with a dot in their name are dropped. The repository's Caddy tests pass with the real 2.11.9.

## Steps

0. Once: this change is on `main` and the `infra` workflow ran with `deploy` on and `up` off. That installs the command and restarts nothing.
1. `server-update`, action `rehearse`, part `db`, version `17.12.0.013`. Any time, on the same day as step 2. It restores the last backup into a container without a network, opens it with the new version, compares every table's rows, reads every index, then opens it with today's version again (the way back) and throws it away. Then it restores a fresh dump of every business into an empty server of the new version. The live database is only read.
2. `server-update`, action `live`, part `db`, confirm `UPDATE`, between 3 and 5 am Toronto. It takes exactly the version that passed in the last 24 hours. Order: the timers of the backups, the health check and the repairs stop (they start again when the command ends, however it ends), fresh backup, no release, migration, `infra` deploy or backup running, still before 5 am, every site works, the switch, every site works again, same tables, indexes and functions, the change log is archived. Then it rebuilds the indexes that the release notes name and makes a backup on the new version. An `infra` deploy or `almash up` that starts meanwhile waits up to ten minutes, then says so and ends.
3. **Right after it, merge the new value** in `infra/compose/pg/.env`: `PG_IMAGE='supabase/postgres:17.12.0.013'`. An `infra` deploy does not change the version of the database or Caddy on a server that has one, with `up` on or off and whichever value is merged: only this tool does. The value in the repository is for a new server and for the nightly restore test, which use the old version until it is merged.
4. The same three steps for `caddy` with `2.11.9` (the value is in `infra/compose/edge/docker-compose.yml`), then `node` with `22.24.0` (no value to merge: the tag stays).

One part at a time. Nothing starts this by itself: no timer, no schedule, no deploy.

## How long the sites are down

- Database: the time of one restart, in the order of seconds to half a minute. Pages that read the database fail or wait meanwhile. The rehearsal prints the seconds on the copy, the live run prints the real ones.
- Caddy: a few seconds, every site at once. The printed number is higher, because it includes the wait for the health check.
- Node: no site is down. A new customer domain waits a moment.

## When it fails

- The rehearsal fails: nothing changed on the live server. The run says which check said no. Live stays refused.
- The live update fails a check: it puts the version of before back by itself, checks every site again, and the run ends red. The data folder is the same one, so no row is lost. The database is down for a second restart.
- The update is good but an index was not rebuilt: the new version stays, the backup is made and the run ends red. Run the same `reindex index concurrently` by hand, and drop an index that ends in `_ccnew` and is not valid first. The names are in `state/update.log`.
- It looks well and turns out wrong later: action `back`, same part, confirm `UPDATE`, at any hour.
- The way back fails too: the run says "act by hand". On the server: `state/update.log`, then `docs/runbooks/restore.md` with the backup made minutes before.
- The connection or the run is cut: the server finishes the step. Its answer is in `/opt/almash/state/update.out`.

The run's log is public and holds yes, no and counts. The words of errors are in `/opt/almash/state/update.log` on the server.

## Also mended: the point in time restore test

`almash backup pitr-test`, which the rehearsal uses, could not have finished. Postgres stops a recovery that has fewer connections than the live server had (30 against 300) unless `hot_standby` is off; tried on a real Postgres. It also ran wal-g inside the database image, which is Alpine, with a wal-g built for Ubuntu. The change log is now fetched first, where wal-g already runs, and the copy has no network and no keys.

## Checked

`infra/tests/server-update.test.sh`: a real Postgres for the live server and the copy, a pretend docker. Refusals, failed rehearsals, a good update, the way back by itself and by hand. Not checked: the real images together with real data. The rehearsal is that check.
