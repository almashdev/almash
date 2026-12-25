# Go-live on the Almash server

Server: OVH Rise-LE-3, Beauharnois (BHS), Ryzen 7 5800X 8c/16t, 32 GB ECC, 2 x 960 GB NVMe software RAID1, Ubuntu 24.04.
It runs the hub (hub.almash.ca), almash.ca and seven brands: zillions.ink, cleanguys.ca, adrunners.ca, tokenrocket.ca,
ajar.rent, boook.ca and buybackprogram.ca. Domains come from `infra/businesses.conf`, names from `infra/server/dns.conf`.
How it works: [RUNBOOK.md](RUNBOOK.md).

Owner clicks are marked **(the owner)**. Everything else runs from GitHub Actions in `almashdev/almash`.

## Before delivery (once, any day)

| # | Who | What |
|---|---|---|
| 1 | Claude | Merge `almash-rebuild` into `main` in `almashdev/almash`. Workflows can only be started from the default branch. Do the same in each brand repository once its release is approved; deploys run from `main` |
| 2 | **the owner** | GitHub, `almashdev/almash`, Settings, Actions, General, **Access**: choose "Accessible from repositories in the almashdev organization". This lets the brands call `deploy-brand.yml` |
| 3 | **the owner** | GitHub, your settings, Developer settings, Fine-grained tokens, **Generate**. Resource owner `almashdev`; repositories: almash, zillions, cleanguys, adrunners, ajar, boook.ca, buybackprogram.ca, tokenrocket.ca. Permissions: Environments, Secrets and Variables, each **Read and write**. Expiry 30 days. Paste it as the secret `ALMASH_ADMIN_TOKEN` of `almashdev/almash` |
| 4 | **the owner** | Actions, **server-key**, Run workflow. Copy the `ssh-ed25519 ...` line from the run summary. In the OVH Control Panel, Bare Metal Cloud, SSH keys: add it as `almash-install` |
| 5 | Claude, then **the owner** | Cloudflare: one API token for the 8 zones with Zone DNS Edit, Zone Settings Edit, Transform Rules Edit and SSL and Certificates Edit. Create the R2 bucket and an R2 token limited to it. Claude generates the wal-g key and the age key pair on request; the owner saves both in the password manager and pastes the secrets below |

### Secrets and variables by repository

`almashdev/almash`, **repository** secrets (Settings, Secrets and variables, Actions). Repository level, because
`restore-test` has no environment:

| Name | What | Source |
|---|---|---|
| `ALMASH_ADMIN_TOKEN` | the token of step 3 | the owner |
| `ALMASH_SSH_KEY` | private half of the install key (environment `production`) | made by `server-key` |
| `CLOUDFLARE_API_TOKEN` | DNS Edit, Zone Settings Edit, Transform Rules Edit, SSL and Certificates Edit on the 8 zones. Used only on the runner | step 5 |
| `CLOUDFLARE_API_TOKEN_2` | Optional. Same permissions, for zones that live in a second Cloudflare account (adrunners.ca, boook.ca, buybackprogram.ca, tokenrocket.ca). Each zone uses whichever token can see it | step 5 |
| `BACKUP_S3_ENDPOINT` | `https://<account>.r2.cloudflarestorage.com` | step 5 |
| `BACKUP_S3_BUCKET` | the R2 bucket. Everything goes under `almash/<slug>/` | step 5 |
| `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY` | R2 token limited to that bucket | step 5 |
| `BACKUP_WALG_KEY` | `openssl rand -hex 32`, also in the password manager | step 5 |
| `BACKUP_AGE_IDENTITY` | `age-keygen` private key, also in the password manager | step 5 |
| `AWS_SES_ACCESS_KEY_ID`, `AWS_SES_SECRET_ACCESS_KEY` | send server-health's alerts from `alerts@almash.ca` through Amazon SES (variable `AWS_SES_REGION`, default ca-central-1) | the owner (AWS IAM user allowed ses:SendEmail) |

Optional variables: `ALERT_TO` (default `info@almash.ca`), `ALERT_FROM` (default `Almash Server <alerts@almash.ca>`),
`BACKUP_S3_PREFIX` (default `almash`).

`server-provision` sets the rest itself through `ALMASH_ADMIN_TOKEN`. Nobody types these:

| Repository | Environment `production` | Set by provision |
|---|---|---|
| almashdev/almash | `SERVER_HOST`, `SERVER_KNOWN_HOSTS` (repository secrets, never variables: the logs are public); `DEPLOY_INFRA_SSH_KEY`, `DEPLOY_SSH_KEY_HUB`, `DEPLOY_SSH_KEY_ALMASH` (secrets); repository variable `SERVER_HEALTH=on` | yes |
| zillions, cleanguys, adrunners, tokenrocket.ca, ajar, boook.ca, buybackprogram.ca | `DEPLOY_HOST`, `DEPLOY_KNOWN_HOSTS` (secrets, never variables: the logs are public), `PUBLIC_HOST`; `DEPLOY_SSH_KEY` (secret) | yes |
| each brand | `APP_SECRETS`: one `KEY='value'` line per third-party setting in that repository's `docs/almash-port/GO_LIVE.example.md`, such as Stripe, SES, Resend, Turnstile and the hub keys. The deploy merges them into the server's env file. Server-made keys are never replaced | no: per brand, as its accounts exist. A deploy works without it; those features stay on their fakes |

Without `ALMASH_ADMIN_TOKEN`, the provision summary lists the variables to set by hand. The deploy keys then cannot be delivered.

## Delivery day (target: live within the hour)

| Minute | Who | Step |
|---|---|---|
| 0 | **the owner** | OVH panel, the server, **Install** (or Reinstall): Ubuntu Server 24.04, default software RAID1 partitioning, SSH key `almash-install`. OVH installs in about 10 to 15 minutes. Send Claude the IPv4 address |
| 0 | Claude | Actions, **server-provision**, `ip` = the address, steps `all`. It waits for SSH by itself, so it can start while OVH installs |
| ~15 to 35 | (automatic) | Host key pinned. Deploy keys made. Bootstrap: ufw 22/80/443, fail2ban, SSH keys only, unattended upgrades, Docker, 4 GB swap, sysctl, wal-g. Postgres 17, Caddy, the AI container. 9 databases with their roles. Per-app secrets. 7 Supabase sets. 8 Origin CA certificates. Backups. GitHub settings of all 8 repositories. Health. Host, known_hosts and public keys committed |
| ~35 | Claude | Read the summary. Every section should be green; a failed one names what to fix. Re-run with `steps: <that step>` |
| ~35 | Claude | Deploy, in parallel: `almashdev/almash` ci (Run workflow, app `almash`, then app `hub`), and `ci` (action `deploy`) on `main` in each brand. Each one builds the image on GitHub, then dump, migrate, start, switch, verify. About 10 minutes |
| ~45 | Claude | **server-dns**, app `all`, action `check`: the server answers for every name. Then action `apply` (all, or app by app). Each app is switched, then checked through Cloudflare, and rolled back by itself if that fails |
| ~50 | Claude | **server-health**, Run workflow: green. From now on it runs every 15 minutes and emails info@almash.ca on trouble |
| ~55 | Claude | Smoke in a browser on each domain (home, sign-in, a form). Post the update |

### If something fails

- A provision step: fix what its summary names, then run again with that step. Every step can be repeated safely.
- A deploy: the server keeps the old container if the new one is not healthy. The live check rolls back by itself. Fix and deploy again.
- A DNS switch: `apply` rolls back by itself when the health check through Cloudflare fails. By hand: **server-dns**, the app, action `rollback`, and `apply_run` = the run id of the apply.
- The whole day: nothing outside DNS ever changes. Until `server-dns apply`, every domain still points at its old host.
