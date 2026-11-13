# 0001: Server tooling choices made while building `infra/`

November 12, 2026. Choices inside spec sections 1 to 5 and 8 that the spec leaves open, or where the built thing
differs from the spec's wording. Each is small; each is visible in the code it names.

| # | Choice | Why |
|---|---|---|
| 1 | The superuser is `supabase_admin` (the `supabase/postgres` image's), reachable only through the socket: `local all postgres,supabase_admin peer map=almash_admin`. | In that image `postgres` is not a superuser. Same rule as spec 3.3: no network login. |
| 2 | `<code>_backup` has `BYPASSRLS`. | Found by the smoke test: without it `pg_dump` refuses tables with row-level security, and the manifest's row counts would be silently short. It still reaches only its own database (connect grant, pg_hba). |
| 3 | `<code>_migrator` is `NOINHERIT`; `almash db psql` starts as `<code>_owner`, read only. | The migrator can change the schema only after `set role <code>_owner`, as the spec says, and a reading session cannot change anything by accident. |
| 4 | Migrations, dumps and drift dumps run inside the `postgres` container over `127.0.0.1` (pg_hba 3.3). The published `127.0.0.1:5432` stays, but a host-side SSH tunnel arrives from the Docker gateway address, which pg_hba refuses. | Matches pg_hba 3.3 exactly. CI never needs a tunnel: it runs `almash migrate` through the gate. People read with `almash db psql`. |
| 5 | The app container (now the hub only, see decision 0002) is `<slug>-web-blue` or `<slug>-web-green`, with the network alias `<slug>-web`. | Blue/green with no Caddy reload. Business apps no longer run on the server; the isolation test uses the `<slug>-rest` containers. |
| 6 | `shared_preload_libraries` is left as the image sets it (it includes `pg_stat_statements`). | The image's init scripts need its own list (pgsodium, vault); overriding it can break the first start. `almash report` reads `pg_stat_statements`. |
| 7 | The first Postgres start runs with the image's own `pg_hba.conf`; `almash up pg` then switches to ours. | The image's init scripts connect in ways that vary by tag; ours is in force before any business container exists. |
| 8 | Nothing is granted to `anon` or `authenticated` by default; the data role (`service_role`, or `hub_app`) gets read and write on new tables, sequences and functions in `public` and `app`. | Spec 3.4: a new table gets an admin policy and nothing for `anon`. A migration grants what a policy needs, on purpose. |
| 9 | Files backup: `rclone sync` with `--backup-dir files/<slug>/old/<day>`, old days removed after 30. | R2 has no object versioning; this keeps 30 days of replaced and deleted files the same way. |
| 10 | wal-g's libsodium key is on the server (in `backup/walg.env`). | It is a symmetric key; wal-g cannot encrypt without it. A break-in could read WAL backups (not the age-encrypted dumps). If that matters later: `WALG_PGP_KEY` with only the public key on the server. |
| 11 | Until `almash backup configure` runs, nightly dumps stay on the server (`backup/local/<slug>/`, newest 3, root only, unencrypted), and `almash health` reports "backups not configured". | A deploy always has a restore point, even before the bucket exists. |
| 12 | `almash backup run` without a slug dumps only databases already created. | Businesses before their cutover have no database; no false alerts. |
| 13 | Uploads to the server (migration bundles, and the hub image) go through the gate's `upload` (stdin), not `scp`. | A forced command blocks `scp`/`sftp`; the gate checks every file name against the key's slug. |
| 14 | Health and job results go to the hub's signed endpoints when `env/ops.env` has `HUB_INTERNAL_URL` and `OPS_TO_HUB_SECRET`; `ALERT_WEBHOOK_URL` there is the fallback; everything is also in `log/jobs.jsonl`. | The hub does not exist yet (phase 2); alerts must work before it. |

Open, to settle in rehearsal (spec 3 "Done when"): GoTrue and Storage under per-business login roles. Built as:
schema `auth` owned by `supabase_auth_admin`, schema `storage` by `supabase_storage_admin`, `<code>_auth` and
`<code>_storage` members of those group roles (inheriting), `<code>_storage` also a member of `anon`,
`authenticated` and `service_role` (it switches to the token's role), `DB_INSTALL_ROLES=false` for Storage. The
result goes in `docs/decisions/0002`.
