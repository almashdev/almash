# Runbook: restore

Backups (spec 5.1; bucket layout in docs/server/RUNBOOK.md): a nightly `pg_dump` per database (07:10 UTC, 4 minutes
apart, age-encrypted, under `almash/<slug>/dumps/<stamp>/`; also one before every deploy), wal-g for the whole cluster
(weekly base backup, WAL every 5 minutes, `almash/_cluster/walg/`), uploaded files nightly (`almash/<slug>/files/`),
and the server's config (`almash/_server/config/`). Each nightly dump is restored into a scratch
Postgres before it is encrypted (spec 5.2); a failure alerts the owner.

When the bucket cannot be reached, restore from the second copy on Google Drive: `second-backup-copy.md`.

The age private key is needed for anything restored from the bucket. It is in the owner's password manager (and the
`BACKUP_AGE_IDENTITY` secret). Paste it into a file only for the restore and delete the file afterwards:

```sh
install -m 600 /dev/null /root/age.key && nano /root/age.key   # paste, save
...
shred -u /root/age.key
```

## A few rows lost

```sh
sudo almash backup restore-test zillions --keep
```

This dumps the database now and restores it into a scratch server it leaves running (the command prints how to
reach it). For rows from an older night, restore that night into a scratch database instead (next section without
`--yes` stops after the scratch check), then copy the rows across by hand as a migration or through the business's
portal, and write an audit note. Remove the scratch container afterwards (`docker rm -f almash-scratch-restore-zillions`).

## One database

```sh
sudo almash backup restore zillions 2026-11-12T0710Z --identity /root/age.key          # proves it in a scratch server
sudo almash backup restore zillions 2026-11-12T0710Z --identity /root/age.key --yes    # then replaces the live one
```

With `--yes` it restores into `zillions_restored`, checks every table's row count against the manifest, stops the
business's containers, swaps the names in one transaction (the old database is kept as `zillions_before_<time>`
with connections off), re-applies roles, grants and limits (`almash db create`), starts the containers. Check
`https://<domain>/api/health` (`db_schema`), then drop the kept database when the business is confirmed fine:

```sh
sudo almash db psql zillions -c 'select 1'    # reachable
echo 'drop database zillions_before_202611121530;' | docker exec -i -u postgres postgres psql -U supabase_admin -d postgres
```

Stamps in the bucket: `docker run --rm ... rclone lsf r2:<bucket>/almash/zillions/dumps/`, or `almash backup report`.

## Point in time (the whole cluster)

Point-in-time recovery is cluster-wide: restore to a scratch container, then take the one database you need.

```sh
sudo almash backup pitr-test --target "2026-11-12 11:55:00+00" --keep
docker exec -u postgres almash-pitr-test pg_dump -h /var/run/postgresql -U supabase_admin -Fc -d zillions > /root/zillions-1155.pgc
```

Then restore that file as in "A few rows lost" or "One database". Monthly drill (spec 5.2, first Monday): the same
command without `--target`; it must finish and list every database with rows; delete a test row at 12:00 and
restore to 11:55 to see it back.

## The whole server (target under 2 hours)

1. New server; the `server-provision` workflow with `steps: bootstrap` (docs/server/GO-LIVE.md), or `bootstrap.sh`
   (runbook bootstrap, step 1) without `--up`.
2. The config: download the newest `almash/_server/config/<stamp>.tar.gz.age`, `age -d -i /root/age.key ... | tar -xz -C /opt/almash`
   (restores `env/`, `caddy/`, `compose/`).
3. Backups with the saved keys, so wal-g can read the old backups and new dumps use the same age key:
   `echo '{"endpoint":"...","region":"auto","bucket":"<bucket>","prefix":"almash","access_key_id":"...","secret_access_key":"...",
   "walg_key":"<BACKUP_WALG_KEY>","age_recipient":"'"$(age-keygen -y /root/age.key)"'"}' | almash backup configure`
4. Data directory: `almash backup pitr-test --keep` restores the newest base backup plus all WAL into
   `backup/pitr/data`; stop that container, move `backup/pitr/data` to `data/pg` (owner: the container's postgres
   uid), `almash up pg`.
5. Files: `rclone copy r2:<bucket>/almash/<slug>/files/current /opt/almash/data/storage/<slug>` per business.
6. `almash up edge`, `almash up ai`, `almash up <slug>` for each business, `almash up hub`; the `server-provision`
   workflow with `steps: certs` (new Origin CA pairs if the config did not bring them); `server-dns` apply for each app.
7. `almash health` all ok; `/api/health` of each site.

Rehearse this once before the first business goes live (phase 1 exit test) and record the time here.
