# Runbook: bootstrap the server

> Delivery day uses the `server-provision` workflow, which runs every step below over SSH (docs/server/GO-LIVE.md).
> This page is the by-hand version and the reference for what each step does.

From an ordered VPS (spec 1.1: 8 vCPU, 24 GB, 200 GB NVMe, Ubuntu 24.04, Canada) to Postgres and Caddy running with
backups on. Everything below runs from GitHub Actions or as root on the server; the owner only pastes keys.

## 0. Before the first run (once)

1. Commit each deploy user's public key as `infra/keys/deploy-<slug>.pub` (`infra`, `hub`, `almash`, `zillions`,
   `cleanguys`, `adrunners`, `tokenrocket`, `ajar`, `boook`, `buyback`). The private halves are the `DEPLOY_SSH_KEY` secret of
   each repository's `production` environment (`DEPLOY_INFRA_SSH_KEY` in this one). Public keys only in git.
2. Pin the server's host key: `ssh-keyscan -t ed25519 <ip>` into the secret `DEPLOY_KNOWN_HOSTS`; `DEPLOY_HOST` is
   the IP address.

## 1. First run (by hand, as the provider's initial user)

```sh
git clone <this repository> /root/almash   # or scp a tarball of infra/
sudo ALMASH_ADMIN_KEY="$(cat owner-hardware-key.pub)" bash /root/almash/infra/bootstrap.sh --up
```

What it does, in order: UTC clock, packages, unattended security upgrades (no automatic reboot); the admin user
`almash` (sudo, key only) and `deploy-<slug>` users whose key can only run `almash-ssh-gate <slug>`; SSH keys only,
no root login; `ufw` (22 limited, 80, 443 TCP, 443 UDP) and fail2ban; 4 GB swap and kernel settings; Docker with log
rotation; wal-g (pinned, checksum checked); `/opt/almash` (spec 2.1); the systemd timers. `--up` then runs
`almash up pg` (networks, `pg_hba.conf`, Postgres 17) and `almash up edge` (Caddy with Cloudflare's ranges).

It refuses to lock SSH down when the admin has no key. Check from a second terminal that `ssh almash@<ip>` works
before closing the first session.

After that, every run comes from the `infra` workflow (`deploy: true`, `up: true` when the compose files changed),
as `deploy-infra` through the gate.

## 2. Idempotence check (spec 2 "Done when")

Run it a second time: the last line must be `[bootstrap] done: 0 changes`. The `infra` workflow's check job does
exactly this on a fresh runner VM for every change to `infra/`.

## 3. Backups on (once; spec 5)

Create the R2 bucket `almash-backups` and an R2 API token limited to it (Cloudflare, by API with the account token,
or one owner click). Then on the server:

```sh
echo '{"endpoint":"https://<account>.r2.cloudflarestorage.com","region":"auto","bucket":"almash-backups",
       "access_key_id":"...","secret_access_key":"..."}' | sudo almash backup configure
```

It prints the age private key and the wal-g key **once**. The owner saves both in the password manager and ticks the
phase 0 box; the age key is also the GitHub secret `BACKUP_AGE_IDENTITY` of this repository (weekly offsite
restore test). The server keeps only the age public key (`backup/age-recipient.txt`) and the wal-g key (symmetric:
wal-g cannot work without it). It takes the first base backup at once.

## 4. Each business's database

```sh
sudo almash db create zillions        # roles, grants, pg_hba lines; safe to run again
sudo almash up zillions --domain zillions.example   # Auth, REST, Storage (whatever businesses.conf lists)
sudo /opt/almash/share/pg/test-isolation.sh          # every pair refused, own database reached
```

## 5. Checks of spec 1, 2, 3, 10, 11 on the live server

| Check | Command |
|---|---|
| Only 22, 80, 443 public | `ss -ltnp` (Postgres on 127.0.0.1:5432 only); from outside `nmap -Pn <ip>` |
| Networks isolated | `docker exec zillions-web-$(cat /opt/almash/state/web-zillions.color) sh -c 'nc -zw2 cleanguys-web 3000'` fails; `... nc -zw2 postgres 5432` works |
| Database isolation | `/opt/almash/share/pg/test-isolation.sh` |
| Limits | `docker stats --no-stream`; `almash report` |
| Health | `almash health` (also every 2 minutes by `almash-health.timer`) |

## Upkeep

- Docker packages are held back from unattended upgrades (they restart every container): upgrade them by hand in a
  quiet hour, `apt-get install --only-upgrade docker-ce docker-ce-cli containerd.io docker-compose-plugin`.
- A pending reboot shows in `almash health`; reboot in a quiet hour (containers restart by themselves).
- Postgres and Caddy image updates: `almash update` (docs/changes/server-update.md). An infra deploy keeps the version the server has.
