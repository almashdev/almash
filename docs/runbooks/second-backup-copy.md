# Runbook: the second backup copy, on Google Drive

Every backup goes to one store, the bucket of `docs/server/RUNBOOK.md`. This is the second copy (REQ-001), on the company's own Google Drive, for the day the bucket cannot be reached. `infra/lib/drive.sh` makes it every night at 09:00 UTC (`almash-drive-backup.timer`), after the dumps and the files. No laptop is needed. Until Google is connected it says "not connected yet" and does nothing; the first backup never depends on it.

| In the Drive folder "Almash backups" | What | Kept |
|---|---|---|
| `database/<slug>/<stamp>/` | the newest dump of every business, the hub and almash.ca (`dump.age`; `manifest.json` goes up last, so a stamp without one was cut short and never counts) | the newest 7 days and 4 weeks |
| `files/<slug>/current/` | the uploaded files; only what changed goes up | as they are now |
| `files/<slug>/old/<day>/` | files replaced or removed that day | 14 days |
| `config/<stamp>.tar.gz.age` | the server's `env/`, `caddy/`, `compose/` | the newest 7 days and 4 weeks |

- **Encryption.** Everything is encrypted on the server before it leaves (rclone crypt: contents, file names and folder names), with the wal-g key as the password. The dumps and the config are age encrypted inside that as well. In Drive the folder looks like random letters. Neither key is on Drive: both are in the password manager and the `BACKUP_*` secrets.
- **Access.** The scope is `drive.file`: the server reaches only files it made itself. Never share the folder: the nightly run looks, and a shared folder is a fault.
- **Each night** it checks the free space on Drive and on the server, sends what is new, and fetches every new dump, the config and one uploaded file of each business back to compare them.
- **What it removes:** only its own older copies, to Drive's bin, where they count as used space for 30 more days. When no new copy arrives, none is removed.
- **Not in it:** the wal-g archive, so there is no restore to a minute from here, only to the last dump.
- **When something is wrong** (a refused sign-in, a full Drive, a missed night, a failed restore test) `almash health` reports a fault that names the cause, and the `server-health` workflow emails it. Details: `/opt/almash/log/drive-backup.log` on the server.
- **Restore test:** the workflow `restore-test`, job `second-copy`, every Sunday and by hand (choose a database in `drive_slug`, or leave it blank for a different one each week). The server fetches the copy, the runner opens it with the private key and restores it into a throwaway Postgres.

## Connect it (once)

Signed in to Google as the company's account:

1. [Google Cloud, new project](https://console.cloud.google.com/projectcreate): name `Almash backups`, **Create**, then select it.
2. [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com): **Enable**.
3. [Google Auth Platform](https://console.cloud.google.com/auth/overview): **Get started**, name `Almash backups`, the company's address, audience **Internal** when it is offered, else **External**, **Create**. With External also press Audience, **Publish app**: an app left in testing loses its sign-in after 7 days. This scope needs no review by Google.
4. [Clients](https://console.cloud.google.com/auth/clients): **Create client**, type **TVs and Limited Input devices**, **Create**. Keep the window with the client ID and secret open.
5. This repository, Settings, Secrets and variables, Actions, three secrets: `BACKUP_DRIVE_CLIENT_ID`, `BACKUP_DRIVE_CLIENT_SECRET`, and `BACKUP_DRIVE_ACCOUNT` (the address of that Google account; any other account is refused).
6. Actions, `backup-drive`, Run workflow, `connect`. The run's summary shows a code after about a minute. Open [google.com/device](https://www.google.com/device), type it, choose the company's account, press **Allow** (within 30 minutes).

The first copy starts at once. `backup-drive`, `status` shows when it is done. Then run `restore-test` once by hand.

After a "Google no longer accepts the sign-in" fault, only step 6 is needed again.

## Restore from Drive

**The server still runs, the bucket does not.** As root, with the age key in `/root/age.key` (see `restore.md`):

```sh
mkdir -m 700 /root/copy && almash backup drive fetch zillions | tar -C /root/copy -x
age -d -i /root/age.key -o /root/copy/dump.pgc /root/copy/dump.age
almash backup restore-test zillions --file /root/copy/dump.pgc --keep     # proves it, and leaves a scratch copy to take rows from
```

**The server and the bucket are both gone.** On any computer with [rclone](https://rclone.org) and age:

1. `rclone config`: a remote `gd` of type **drive**, scope **drive.file**, with the client ID and secret of step 4 above; sign in as the company's account. (Or download the folder "Almash backups" from Drive in the browser and use its local path in step 2.)
2. `rclone config`: a remote `dc` of type **crypt**, its remote `gd:Almash backups`, file names **standard**, folder names encrypted **true**, the password `BACKUP_WALG_KEY` (type in your own password), no second password.
3. `rclone lsf -R --files-only --include '/*/*/manifest.json' dc:database` lists the whole copies.
4. Build the new server (`restore.md`, "The whole server", step 1). The config: `rclone cat dc:config/<stamp>.tar.gz.age | age -d -i age.key | tar -xz -C /opt/almash`.
5. `almash up pg`. Then for each business (`<db>` and `<code>` are in `infra/businesses.conf`): fetch `dc:database/<slug>/<stamp>`, decrypt it as above, and

   ```sh
   almash db create <slug>                                      # makes its roles
   almash backup restore-test <slug> --file dump.pgc            # proves the dump
   sql() { docker exec -i -u postgres postgres "$@"; }
   printf 'drop database <db>;\ncreate database <db> owner <code>_owner template template0;\n' | sql psql -h /var/run/postgresql -U supabase_admin -d postgres
   sql pg_restore -h /var/run/postgresql -U supabase_admin -d <db> < dump.pgc
   almash db create <slug>                                      # rights and limits again
   ```
6. The files: `rclone copy dc:files/<slug>/current /opt/almash/data/storage/<slug>`. Go on with step 6 of "The whole server".

A new wal-g key makes the copies made before it unreadable to the nightly run (they stay on Drive and need the old key): keep the old key until they are 4 weeks old, then remove them by hand.
