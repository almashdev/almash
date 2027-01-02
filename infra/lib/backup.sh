# shellcheck shell=bash
# almash backup ... (spec section 5). Sourced by bin/almash.
#
# Offsite bucket (S3 API; Cloudflare R2), everything under one prefix (BACKUP_PREFIX in walg.env, default `almash`;
# docs/server/RUNBOOK.md), one folder per business:
#   almash/<slug>/dumps/<stamp>/dump.age, manifest.json   nightly and pre-deploy pg_dump -Fc of that database only,
#                                                          age-encrypted: the per-business restore point
#   almash/<slug>/files/current/, files/old/<day>/        its uploaded files (rclone sync; old versions kept 30 days)
#   almash/_cluster/walg/                                  wal-g base backups and WAL of the one Postgres cluster
#                                                          (physical: wal-g cannot split a cluster by database; a
#                                                          point-in-time restore of one business replays the cluster
#                                                          into a scratch server and dumps that database from it)
#   almash/_server/config/<stamp>.tar.gz.age               env/, caddy/, compose/ (14 kept)
# Settings: $A/backup/walg.env (bucket, keys, wal-g key; written by `almash backup configure`) and
# $A/backup/age-recipient.txt (the age public key; the private key never touches the server).
# The second copy, on Google Drive: lib/drive.sh.

B="$A/backup"
WALG_ENV="$B/walg.env"
AGE_RECIPIENT="$B/age-recipient.txt"
RCLONE_IMAGE="${ALMASH_RCLONE_IMAGE:-rclone/rclone:1.68.2}"
WALG_RUN_IMAGE="${ALMASH_WALG_RUN_IMAGE:-ubuntu:24.04}"

backup_configured() { [ -s "$WALG_ENV" ] && [ -s "$AGE_RECIPIENT" ]; }
bucket_name() { local p; p=$(env_get "$WALG_ENV" WALG_S3_PREFIX); p="${p#s3://}"; echo "${p%%/*}"; }
# bk <path>: r2:<bucket>/<prefix>/<path>
bk() { local p; p=$(env_get "$WALG_ENV" BACKUP_PREFIX); echo "r2:$(bucket_name)/${p:-almash}/$1"; }

# rcl <rclone args>: rclone in a throwaway container, the bucket as remote `r2:`; settings by environment only
rcl() {
  backup_configured || die "the backup bucket is not configured (almash backup configure)"
  local endpoint provider=Other
  endpoint=$(env_get "$WALG_ENV" AWS_ENDPOINT)
  [[ "$endpoint" == *r2.cloudflarestorage.com* ]] && provider=Cloudflare
  docker run --rm -i -v "$A:$A" \
    -e RCLONE_CONFIG_R2_TYPE=s3 -e RCLONE_CONFIG_R2_PROVIDER="$provider" -e RCLONE_CONFIG_R2_ENDPOINT="$endpoint" \
    -e RCLONE_CONFIG_R2_REGION="$(env_get "$WALG_ENV" AWS_REGION)" \
    -e RCLONE_CONFIG_R2_ACCESS_KEY_ID="$(env_get "$WALG_ENV" AWS_ACCESS_KEY_ID)" \
    -e RCLONE_CONFIG_R2_SECRET_ACCESS_KEY="$(env_get "$WALG_ENV" AWS_SECRET_ACCESS_KEY)" \
    -e RCLONE_CONFIG_R2_NO_CHECK_BUCKET=true \
    "$RCLONE_IMAGE" "$@"
}

# bk_work <name>: BK_WORK is a new private folder under $B, the only part of this server rclone's container sees besides the
# rest of $A (a folder in /tmp does not exist for it). Never call it in $(...): the exit cleanup must know the folder.
bk_work() {
  install -d -m 700 "$B/work" && BK_WORK=$(mktemp -d "$B/work/$1.XXXXXX") && CLEANUP_DIRS+=("$BK_WORK")
}

# ---------------------------------------------------------------- retention (7 nights, 4 Sundays, 3 firsts)
# dump_keep <stamp YYYY-MM-DDTHHMMZ> <now epoch>: exit 0 to keep. A name that is not a stamp is never deleted.
dump_keep() {
  local stamp="$1" now="$2" day t age
  [[ "$stamp" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{4}Z$ ]] || return 0
  day="${stamp:0:10}"
  t=$(date -u -d "$day ${stamp:11:2}:${stamp:13:2}" +%s 2>/dev/null) || return 0
  age=$(( now - t ))
  [ "$age" -lt $(( 7 * 86400 )) ] && return 0
  [ "$(date -u -d "$day" +%u)" = 7 ] && [ "$age" -lt $(( 28 * 86400 )) ] && return 0
  if [ "${day:8:2}" = 01 ]; then
    # the first of the month: kept for the three newest months
    local months=$(( ( $(date -u -d "@$now" +%Y) * 12 + 10#$(date -u -d "@$now" +%m) ) - ( 10#${day:0:4} * 12 + 10#${day:5:2} ) ))
    [ "$months" -lt 3 ] && return 0
  fi
  return 1
}

# ---------------------------------------------------------------- the dump, in one snapshot with its counts
COUNT_SQL="select coalesce(json_agg(json_build_object('schema', n.nspname, 'table', c.relname, 'rows',
    (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', n.nspname, c.relname), false, true, '')))[1]::text::bigint)
    order by n.nspname, c.relname), '[]'::json)
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where c.relkind in ('r', 'p') and n.nspname not in ('pg_catalog', 'information_schema', 'extensions', 'pg_toast')
   and n.nspname not like 'pg\\_temp%' and not c.relispartition"
MIGRATION_SQL="select coalesce((select max(number) from app.schema_migrations), 0)"

# dump_one <slug> <dir>: writes <dir>/dump.pgc and <dir>/manifest.json
dump_one() {
  local s="$1" w="$2" db code snap counts mig t0 ver
  db=$(reg_get "$s" db); code=$(reg_get "$s" code); t0=$(date +%s)
  install -d -m 700 "$w"
  mig_grant_backup "$s"  # the dump role needs USAGE on the business schemas (lib/migrate.sh)
  # One repeatable-read transaction exports its snapshot; pg_dump uses the same snapshot, and the row counts are
  # read in it, so they are exact for the dump (spec 5.1).
  coproc SNAP { pg_as "$s" backup psql -At 2>&1; }
  printf '%s\n' "begin isolation level repeatable read read only;" "select pg_export_snapshot();" >&"${SNAP[1]}"
  read -r -t 60 snap <&"${SNAP[0]}" || die "$s: no snapshot from Postgres"
  [[ "$snap" =~ ^[0-9A-F-]+$ ]] || die "$s: no snapshot from Postgres: $snap"
  printf '%s;\n' "$COUNT_SQL" >&"${SNAP[1]}"
  read -r -t 3600 counts <&"${SNAP[0]}" || die "$s: row counts were not read"
  printf '%s;\n' "$MIGRATION_SQL" >&"${SNAP[1]}"
  read -r -t 60 mig <&"${SNAP[0]}" || die "$s: migration number was not read"
  printf '%s;\n' "show server_version" >&"${SNAP[1]}"
  read -r -t 60 ver <&"${SNAP[0]}" || true
  jq -e 'type == "array"' <<<"$counts" > /dev/null || die "$s: row counts are not JSON: ${counts:0:200}"
  [[ "$mig" =~ ^[0-9]+$ ]] || die "$s: migration number is not a number: $mig"
  if ! pg_as "$s" backup pg_dump -Fc -Z 6 --snapshot="$snap" > "$w/dump.pgc"; then
    printf 'rollback;\n\\q\n' >&"${SNAP[1]}" || true
    rm -rf "$w"
    die "$s: pg_dump failed"
  fi
  printf 'commit;\n\\q\n' >&"${SNAP[1]}"
  wait "$SNAP_PID" 2>/dev/null || true
  jq -n --arg biz "$s" --arg db "$db" --arg stamp "$(basename "$w")" --arg ver "$ver" --argjson mig "$mig" \
    --argjson tables "$counts" --arg sha "$(sha256sum "$w/dump.pgc" | cut -d' ' -f1)" \
    --argjson bytes "$(stat -c %s "$w/dump.pgc")" --argjson secs "$(( $(date +%s) - t0 ))" \
    '{biz: $biz, db: $db, stamp: $stamp, server_version: $ver, migration: $mig, seconds: $secs,
      tables: $tables, table_count: ($tables | length), row_count: ([$tables[].rows] | add // 0),
      dump: {file: "dump.pgc", format: "custom", bytes: $bytes, sha256: $sha}}' > "$w/manifest.json"
}

# restore_check <slug> <dump> <manifest> [keep]: pg_restore into a scratch server, then every table and row count
# and the migration number against the manifest (spec 5.2). Leaves the JSON report in RC_REPORT (never call it in
# a $(...) subshell: the scratch server must be stopped by this shell); returns 1 on any difference.
restore_check() {
  local s="$1" dump="$2" man="$3" keep="${4:-}" db code got mig report vars=() t0
  db=$(reg_get "$s" db); code=$(reg_get "$s" code); t0=$(date +%s)
  RC_REPORT='{"ok":false,"error":"not run"}'
  if [ "$(sha256sum "$dump" | cut -d' ' -f1)" != "$(jq -r .dump.sha256 "$man")" ]; then
    RC_REPORT='{"ok":false,"error":"the dump does not match the checksum in its manifest"}'; return 1
  fi
  scratch_start "restore-$s"
  mapfile -t vars < <(db_role_vars "$s" random)
  db_render_roles "$s" | scratch_psql postgres "${vars[@]}" > /dev/null
  printf 'create database %s owner %s_owner template template0;\n' "$db" "$code" | scratch_psql postgres > /dev/null
  if ! scratch_tool pg_restore -d "$db" < "$dump" > "$WORK_LOG" 2>&1; then
    RC_REPORT="{\"ok\":false,\"error\":\"pg_restore did not exit clean\",\"detail\":$({ grep "ERROR" "$WORK_LOG" | sort | uniq -c | sort -rn | head -n 5; tail -n 1 "$WORK_LOG"; } | cut -c1-300 | jq -Rs .)}"
    scratch_stop; return 1
  fi
  got=$(printf '%s;\n' "$COUNT_SQL" | scratch_psql "$db" -At)
  mig=$(printf '%s;\n' "$MIGRATION_SQL" | scratch_psql "$db" -At 2>/dev/null || echo 0)
  report=$(jq -n --argjson want "$(jq .tables "$man")" --argjson got "$got" --argjson wm "$(jq .migration "$man")" \
    --argjson gm "${mig:-0}" --argjson secs "$(( $(date +%s) - t0 ))" '
    ($got | map({key: "\(.schema).\(.table)", value: .rows}) | from_entries) as $g
    | [$want[] | select($g["\(.schema).\(.table)"] != .rows)
       | {table: "\(.schema).\(.table)", manifest: .rows, restored: $g["\(.schema).\(.table)"]}] as $diff
    | {ok: (($diff | length) == 0 and $wm == $gm), tables: ($want | length), rows: ([$want[].rows] | add // 0),
       migration_manifest: $wm, migration_restored: $gm, differences: $diff[:20], seconds: $secs}')
  RC_REPORT="$report"
  if [ "$keep" = keep ]; then
    say "scratch copy kept: $(scratch_address) dbname=$db (remove: docker rm -f $SCRATCH_NAME)"
    SCRATCH_NAME=""   # the exit trap leaves it running
  else
    scratch_stop
  fi
  jq -e .ok <<<"$report" > /dev/null
}

# backup_one <slug>: dump, restore test, encrypt, upload, wipe (or keep locally when no bucket is configured)
backup_one() {
  local s="$1" stamp w report status=ok enc_sha
  stamp=$(now_stamp); w="$B/work/$s/$stamp"
  WORK_LOG="$w.restore.log"
  dump_one "$s" "$w"
  restore_check "$s" "$w/dump.pgc" "$w/manifest.json" || status=failed
  report="$RC_REPORT"
  job_run backup-restore-test "$s" "$status" "$report"
  if [ "$status" != ok ]; then
    alert "backup-restore-test-$s" fault "$s: nightly restore test failed: $(jq -c '.error // .differences' <<<"$report" | cut -c1-200)"
    say "$s: restore test FAILED; the dump stays in $w for inspection"
    return 1
  fi
  alert "backup-restore-test-$s" clear "$s: restore test passes again"
  local summary; summary=$(jq -c '{stamp, migration, table_count, row_count, bytes: .dump.bytes, seconds}' "$w/manifest.json")
  if backup_configured; then
    age -R "$AGE_RECIPIENT" -o "$w/dump.age" "$w/dump.pgc"
    enc_sha=$(sha256sum "$w/dump.age" | cut -d' ' -f1)
    jq --arg sha "$enc_sha" --argjson bytes "$(stat -c %s "$w/dump.age")" --argjson rt "$report" \
      '.encrypted = {file: "dump.age", bytes: $bytes, sha256: $sha} | .restore_test = $rt' "$w/manifest.json" > "$w/manifest.json.new"
    mv "$w/manifest.json.new" "$w/manifest.json"
    rm -f "$w/dump.pgc"
    rcl copy "$w" "$(bk "$s/dumps/$stamp")" --include 'dump.age' --include 'manifest.json' --s3-no-check-bucket -q
    rm -rf "$w" "$WORK_LOG"
  else
    # no bucket yet: the newest three dumps stay on this server, unencrypted, root only
    install -d -m 700 "$B/local/$s"
    mv "$w" "$B/local/$s/$stamp"; rm -f "$WORK_LOG"
    find "$B/local/$s" -mindepth 1 -maxdepth 1 -type d | sort | head -n -3 | xargs -r rm -rf
    say "$s: WARNING: no backup bucket configured; the dump is kept on this server only ($B/local/$s/$stamp)"
  fi
  job_run backup-dump "$s" ok "$summary"
  date -u +%FT%TZ > "$STATE/backup-$s.last"
  say "$s: dump $stamp done"
}

backup_prune() {
  local s stamp now; now=$(date +%s)
  backup_configured || return 0
  for s in $(reg_slugs); do
    for stamp in $(rcl lsf --dirs-only "$(bk "$s/dumps/")" 2>/dev/null | tr -d /); do
      dump_keep "$stamp" "$now" || { rcl purge "$(bk "$s/dumps/$stamp")" -q && say "pruned $s/dumps/$stamp"; }
    done
  done
  for stamp in $(rcl lsf "$(bk _server/config/)" 2>/dev/null | sort -r | tail -n +15); do
    rcl deletefile "$(bk "_server/config/$stamp")" -q
  done
}

# ---------------------------------------------------------------- config backup (on every deploy and nightly)
backup_config() {
  local stamp w
  backup_configured || { say "config backup skipped: no bucket configured"; return 0; }
  stamp=$(now_stamp); bk_work config || return 1; w="$BK_WORK"
  # every step is checked here: the callers' own `||` turns errexit off
  if { tar -C "$A" -czf "$w/config.tar.gz" env caddy compose 2>/dev/null || tar -C "$A" -czf "$w/config.tar.gz" env; } &&
    age -R "$AGE_RECIPIENT" -o "$w/$stamp.tar.gz.age" "$w/config.tar.gz" &&
    rcl copy "$w/$stamp.tar.gz.age" "$(bk _server/config/)" --s3-no-check-bucket -q; then
    rm -rf "$w"; alert backup-config clear "the server config backup works again"
    say "config backup $stamp uploaded"
  else
    rm -rf "$w"; alert backup-config fault "the server config backup was not uploaded"
    return 1
  fi
}

# ---------------------------------------------------------------- uploaded files (nightly 08:00 UTC)
backup_files() {
  local s d day age fails=0; day=$(date -u +%F)
  backup_configured || { say "files backup skipped: no bucket configured"; return 0; }
  for s in $(reg_slugs biz); do
    [ -d "$A/data/storage/$s" ] || continue
    rcl sync "$A/data/storage/$s" "$(bk "$s/files/current")" --backup-dir "$(bk "$s/files/old/$day")" \
      --s3-no-check-bucket --fast-list -q < /dev/null || { alert "backup-files-$s" fault "$s: file backup failed"; fails=$((fails + 1)); continue; }
    alert "backup-files-$s" clear "$s: file backup works again"
    # old versions: 30 days. No old folder yet, or one that cannot be removed, never stops the sites after this one
    for d in $(rcl lsf --dirs-only "$(bk "$s/files/old/")" 2>/dev/null < /dev/null | tr -d / || true); do
      [[ "$d" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] || continue
      age=$(( ($(date +%s) - $(date -u -d "$d" +%s)) / 86400 ))
      if [ "$age" -gt 30 ]; then rcl purge "$(bk "$s/files/old/$d")" -q < /dev/null || say "$s: the old files of $d stay one more day"; fi
    done
    date -u +%FT%TZ > "$STATE/files-$s.last"
    job_run backup-files "$s" ok '{}'
  done
  [ "$fails" = 0 ]
}

# ---------------------------------------------------------------- wal-g (cluster point in time)
# wal-g runs in a throwaway container that shares the postgres container's network and socket, as the postgres
# user's uid (peer authentication through the socket: the superuser has no network login), and sees the data
# directory at Postgres' own path, read only. `walg bash -c ...` runs a line of shell there, with wal-g in its path.
walg() {
  [ -s "$WALG_ENV" ] || die "wal-g is not configured (almash backup configure)"
  local uid gid pw envs=() v run=(/usr/local/bin/wal-g "$@")
  [ "${1:-}" != bash ] || run=("$@")
  uid=$(docker exec "$PG_CONTAINER" id -u postgres)
  gid=$(docker exec "$PG_CONTAINER" id -g postgres)
  # the throwaway image does not know the postgres uid (wal-g stops with "unknown userid"): give it a passwd line
  pw=$(mktemp "$B/passwd.XXXXXX")
  printf 'root:x:0:0:root:/root:/usr/sbin/nologin\npostgres:x:%s:%s:postgres:/var/lib/postgresql:/usr/sbin/nologin\n' "$uid" "$gid" > "$pw"
  chmod 644 "$pw"
  for v in $(grep -oE '^[A-Z_][A-Z0-9_]*=' "$WALG_ENV" | tr -d '='); do envs+=(-e "$v=$(env_get "$WALG_ENV" "$v")"); done
  local rc=0
  docker run --rm -i --network "container:$PG_CONTAINER" --user "$uid" "${envs[@]}" \
    -e PGHOST=/var/run/postgresql -e PGUSER="$PG_SUPERUSER" -e PGDATABASE=postgres -e PGDATA=/var/lib/postgresql/data \
    -v "$A/data/pg:/var/lib/postgresql/data:ro" -v "$A/run/pg-socket:/var/run/postgresql" -v "$A/backup/wal-spool:/wal-spool" \
    -v "$A/bin/wal-g:/usr/local/bin/wal-g:ro" -v /etc/ssl/certs:/etc/ssl/certs:ro -v "$B/pitr:$B/pitr" \
    -v "$pw:/etc/passwd:ro" "$WALG_RUN_IMAGE" "${run[@]}" || rc=$?
  rm -f "$pw"
  return "$rc"
}

# push the spooled WAL files, oldest first (almash-wal-push.timer, every minute)
backup_wal_push() {
  local f n=0
  [ -s "$WALG_ENV" ] || return 0
  exec 9> "$STATE/wal-push.lock"; flock -n 9 || return 0
  while IFS= read -r f; do
    # its own input: "docker run -i" read the rest of this list, so one file left a minute and a busy morning piled up (Jan 2)
    if walg wal-push "/wal-spool/$f" < /dev/null > /dev/null 2> "$STATE/wal-push.err"; then rm -f "$B/wal-spool/$f"; n=$((n + 1))
    else
      alert wal-push fault "WAL push failed: $(tail -n 2 "$STATE/wal-push.err" | tr '\n' ' ' | cut -c1-200)"
      return 1
    fi
  done < <(find "$B/wal-spool" -maxdepth 1 -type f ! -name '.*' -printf '%f\n' | sort)
  if [ "$n" -gt 0 ]; then date -u +%FT%TZ > "$STATE/wal-push.last"; alert wal-push clear "WAL push works again"; fi
  return 0
}

# weekly base backup, keeping 2 and the WAL between them (almash-walg-base.timer, Sunday 08:30 UTC)
backup_base() {
  [ -s "$WALG_ENV" ] || { say "wal-g not configured: no base backup"; return 0; }
  exec 9> "$STATE/walg-base.lock"; flock -n 9 || die "a base backup is already running"
  local t0; t0=$(date +%s)
  if walg backup-push /var/lib/postgresql/data && walg delete retain FULL 2 --confirm; then
    date -u +%FT%TZ > "$STATE/walg-base.last"
    job_run backup-base cluster ok "{\"seconds\":$(( $(date +%s) - t0 ))}"
    alert walg-base clear "base backup works again"
  else
    job_run backup-base cluster failed '{}'
    alert walg-base fault "weekly base backup failed"
    return 1
  fi
}

# The restored copy of the cluster ($B/pitr/data) in a throwaway container with no network, for pitr-test and for the
# rehearsal of a software update (lib/update.sh). It starts with the settings of compose/pg, smaller, and never archives.
PITR_NAME=almash-pitr-test
pitr_start() { # pitr_start <image> [postgres args]
  local img="$1"; shift
  # hot_standby off: with fewer connections than the live server Postgres refuses to replay its change log otherwise
  docker run -d --name "$PITR_NAME" --network none --memory 1g --cpus 2 --shm-size 256m -e POSTGRES_PASSWORD=unused \
    -v "$B/pitr/data:/var/lib/postgresql/data" -v "$A/data/pg-conf:/etc/almash:ro" -v almash-pg_pg-config:/etc/postgresql-custom:ro \
    "$img" postgres -c config_file=/etc/postgresql/postgresql.conf -c hba_file=/etc/almash/pg_hba.conf -c ident_file=/etc/almash/pg_ident.conf \
    -c unix_socket_directories=/var/run/postgresql -c shared_buffers=512MB -c max_connections=30 -c hot_standby=off -c archive_mode=off \
    -c restore_command=false -c recovery_target_action=promote "$@" > /dev/null
}
pitr_psql() { local db="$1"; shift; docker exec -i -u postgres "$PITR_NAME" psql -XAtq -h /var/run/postgresql -U "$PG_SUPERUSER" -d "$db" "$@"; }
pitr_ready() { # pitr_ready <seconds>: it answers and has finished its recovery
  local i
  for i in $(seq 1 "$1"); do
    [ "$(pitr_psql postgres -c 'select not pg_is_in_recovery()' 2>/dev/null)" != t ] || return 0
    sleep 1
  done
  echo "not ready after $i seconds" >&2; docker logs --tail 30 "$PITR_NAME" >&2; return 1
}
pitr_remove() { docker rm -f "$PITR_NAME" > /dev/null 2>&1 || true; rm -rf "$B/pitr"; }

# pitr_first: the change log file that the newest base backup starts with
pitr_first() {
  local f; f=$(walg backup-list --json --detail 2>/dev/null | jq -r 'sort_by(.start_time) | last | .wal_file_name') || return 1
  [[ "$f" =~ ^[0-9A-F]{24}$ ]] && echo "$f"
}
# every change log file from the one a base backup starts with, until the archive has no next one (runs where wal-g runs)
# shellcheck disable=SC2016 # expanded there
PITR_FETCH='f=$0; to=$1; mkdir -p "$to"; tli=${f:0:8}; log=$((16#${f:8:8})); seg=$((16#${f:16:8})); miss=0
  while [ "$miss" -lt 2 ]; do
    f=$(printf "%s%08X%08X" "$tli" "$log" "$seg")
    if wal-g wal-fetch "$f" "$to/$f" > /dev/null 2>&1; then miss=0; else miss=$((miss + 1)); fi
    seg=$((seg + 1)); if [ "$seg" -gt 255 ]; then seg=0; log=$((log + 1)); fi
  done'

# Point-in-time test (spec 5.2, monthly, by hand): the newest base backup plus every archived WAL file into a
# scratch data directory, replayed in a throwaway container with no network, to the end of the archive or to
# --target "YYYY-MM-DD HH:MM:SS+00". Prints the tables and rows of each database in the copy; --keep leaves it up.
backup_pitr_test() {
  local target="" keep="" w="$B/pitr" first uid rc=()
  while [ $# -gt 0 ]; do case "$1" in --target) target="$2"; shift 2 ;; --keep) keep=1; shift ;; *) die "pitr-test: unknown $1" ;; esac; done
  pitr_remove; install -d -m 700 "$w"
  uid=$(docker exec "$PG_CONTAINER" id -u postgres); chown "$uid" "$w"
  pg_super postgres -Atc 'select pg_switch_wal()' > /dev/null; sleep 5; backup_wal_push
  walg backup-fetch "$w/data" LATEST
  first=$(pitr_first) || die "no base backup is listed"
  walg bash -c "$PITR_FETCH" "$first" "$w/data/pg_wal"
  touch "$w/data/recovery.signal"; chown -R "$uid" "$w/data"; chmod 700 "$w/data"
  [ -z "$target" ] || rc=(-c "recovery_target_time=$target")
  pitr_start "$(docker inspect -f '{{.Config.Image}}' "$PG_CONTAINER")" "${rc[@]}"
  pitr_ready 900 || die "recovery did not finish in 15 minutes"
  local s db
  for s in $(reg_slugs); do
    db=$(reg_get "$s" db)
    printf '%s;\n' "$COUNT_SQL" | pitr_psql "$db" 2>/dev/null |
      jq -c --arg db "$db" '{db: $db, tables: length, rows: ([.[].rows] | add // 0)}' || echo "{\"db\":\"$db\",\"missing\":true}"
  done
  if [ -n "$keep" ]; then say "kept: docker exec -it -u postgres $PITR_NAME psql -h /var/run/postgresql -U $PG_SUPERUSER (remove: docker rm -f $PITR_NAME; rm -rf $w)"
  else pitr_remove; fi
  job_run backup-pitr cluster ok "{\"target\":\"${target:-end}\"}"
}

# ---------------------------------------------------------------- configure (once; again to change keys)
# Reads JSON on stdin: endpoint, region (auto for R2), bucket, prefix (default almash), access_key_id,
# secret_access_key, and the saved keys: walg_key (hex) and age_recipient (the public key: `age-keygen -y` of the
# saved identity). The server-provision workflow always sends both, so nothing secret is ever printed there.
# Makes the age key pair and the wal-g key when they do not exist yet and prints the two private keys ONCE (the
# owner saves them in the password manager); the server keeps only the age public key and the wal-g key.
backup_configure() {
  local in v endpoint key ident=""
  in=$(cat); v() { jq -r --arg k "$1" '.[$k] // empty' <<<"$in"; }
  endpoint=$(v endpoint); [[ "$endpoint" == http* ]] || endpoint="https://$endpoint"; endpoint="${endpoint%/}"
  [[ "$endpoint" =~ ^https://[A-Za-z0-9.-]+(:[0-9]+)?$ ]] || die "configure: endpoint must be https://host"
  [[ "$(v bucket)" =~ ^[a-z0-9][a-z0-9.-]+$ ]] || die "configure: bucket"
  local prefix; prefix=$(v prefix); prefix="${prefix:-almash}"
  [[ "$prefix" =~ ^[a-z0-9][a-z0-9_-]*$ ]] || die "configure: prefix (letters, digits, - and _)"
  [ -n "$(v access_key_id)" ] && [ -n "$(v secret_access_key)" ] || die "configure: access_key_id and secret_access_key"
  install -d -m 700 "$B" "$B/work"
  install -d -m 755 "$B/flag"
  key=$(v walg_key); [ -n "$key" ] || key=$(env_get "$WALG_ENV" WALG_LIBSODIUM_KEY)
  [ -z "$key" ] || [[ "$key" =~ ^[0-9a-f]{64}$ ]] || die "configure: walg_key must be 64 hex characters"
  if [ -z "$key" ]; then key=$(rand_hex 32); ident=new; fi
  if [[ "$(v age_recipient)" =~ ^age1[0-9a-z]{58}$ ]]; then v age_recipient > "$AGE_RECIPIENT"; chmod 644 "$AGE_RECIPIENT"; fi
  local f; f=$(mktemp "$B/walg.env.XXXXXX")
  {
    echo "# wal-g and bucket settings (almash backup configure). Secret."
    echo "WALG_S3_PREFIX='s3://$(v bucket)/$prefix/_cluster/walg'"
    echo "BACKUP_PREFIX='$prefix'"
    echo "AWS_ENDPOINT='$endpoint'"
    echo "AWS_REGION='$(v region | sed 's/^$/auto/')'"
    echo "AWS_S3_FORCE_PATH_STYLE='true'"
    echo "AWS_ACCESS_KEY_ID='$(v access_key_id)'"
    echo "AWS_SECRET_ACCESS_KEY='$(v secret_access_key)'"
    echo "WALG_LIBSODIUM_KEY='$key'"
    echo "WALG_LIBSODIUM_KEY_TRANSFORM='hex'"
    echo "WALG_COMPRESSION_METHOD='zstd'"
    echo "WALG_UPLOAD_CONCURRENCY='4'"
    echo "BACKUP_FREE_BYTES='$(v free_bytes | sed 's/^$/10737418240/')'"
  } > "$f"
  chmod 600 "$f"; mv "$f" "$WALG_ENV"
  if [ ! -s "$AGE_RECIPIENT" ]; then
    local kp; kp=$(age-keygen 2>/dev/null)
    grep -o 'age1[0-9a-z]*' <<<"$kp" | head -n 1 > "$AGE_RECIPIENT"; chmod 644 "$AGE_RECIPIENT"
    echo "================ SAVE THESE TWO KEYS IN THE PASSWORD MANAGER NOW (shown once) ================"
    echo "BACKUP_AGE_IDENTITY (also the GitHub secret of the same name in almashdev/almash):"
    grep '^AGE-SECRET-KEY-' <<<"$kp"
    [ "$ident" = new ] && { echo "BACKUP_WALG_KEY (wal-g's libsodium key, hex):"; echo "$key"; }
    echo "==============================================================================================="
  elif [ "$ident" = new ]; then
    echo "BACKUP_WALG_KEY (new; save it in the password manager): $key"
  fi
  rcl lsd "r2:$(bucket_name)" > /dev/null || die "the bucket did not answer with these settings"
  date -u +%FT%TZ > "$B/flag/enabled"; chmod 644 "$B/flag/enabled"
  pg_super postgres -Atc 'select pg_switch_wal()' > /dev/null 2>&1 || true
  walg backup-list 2>/dev/null | grep -q base_ || backup_base
  say "backups configured: bucket $(bucket_name)"
}

backup_report() {
  local used free
  used=$(rcl size "r2:$(bucket_name)" --json | jq .bytes)
  free=$(env_get "$WALG_ENV" BACKUP_FREE_BYTES); free="${free:-10737418240}"
  for p in $(reg_slugs) _cluster _server; do printf '%-12s %s\n' "$p" "$(rcl size "$(bk "$p")" --json 2>/dev/null | jq -r '.bytes')"; done
  echo "total    $used of $free ($(( used * 100 / free ))%)"
  [ $(( used * 100 / free )) -lt 80 ] || { alert backup-bucket-size fault "backup bucket at $(( used * 100 / free ))% of its free size"; return 1; }
}

# ---------------------------------------------------------------- restore for real (spec 5.3, one database)
backup_restore() {
  local s="${1:-}" stamp="${2:-}" ident="" yes="" w db code report old
  shift 2 || true
  while [ $# -gt 0 ]; do case "$1" in --identity) ident="$2"; shift 2 ;; --yes) yes=1; shift ;; *) die "restore: unknown $1" ;; esac; done
  reg_check "$s"; [[ "$stamp" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{4}Z$ ]] || die "usage: almash backup restore <slug> <stamp> --identity <file> --yes"
  [ -f "$ident" ] || die "--identity: the age private key file (paste it into a 0600 file; delete it afterwards)"
  db=$(reg_get "$s" db); code=$(reg_get "$s" code)
  bk_work restore; w="$BK_WORK"
  rcl copy "$(bk "$s/dumps/$stamp")" "$w" -q
  [ "$(sha256sum "$w/dump.age" | cut -d' ' -f1)" = "$(jq -r .encrypted.sha256 "$w/manifest.json")" ] || die "dump.age does not match its manifest"
  age -d -i "$ident" -o "$w/dump.pgc" "$w/dump.age"
  [ "$(sha256sum "$w/dump.pgc" | cut -d' ' -f1)" = "$(jq -r .dump.sha256 "$w/manifest.json")" ] || die "the decrypted dump does not match its manifest"
  # first proven in a scratch server, then restored beside the live database
  WORK_LOG="$w/restore.log"
  restore_check "$s" "$w/dump.pgc" "$w/manifest.json" || die "the dump does not restore cleanly: $RC_REPORT"
  report="$RC_REPORT"
  say "verified in a scratch server: $(jq -c '{tables, rows, migration_restored}' <<<"$report")"
  [ -n "$yes" ] || die "add --yes to replace the live database $db (its containers stop for the swap)"
  printf 'drop database if exists %s_restored;\ncreate database %s_restored owner %s_owner template template0;\n' "$db" "$db" "$code" | pg_super postgres > /dev/null
  pg_super_tool pg_restore "${db}_restored" < "$w/dump.pgc" > "$w/restore-live.log" 2>&1 || die "pg_restore into ${db}_restored failed: $(tail -n 3 "$w/restore-live.log")"
  # stop the business, swap names in one transaction, re-apply settings and grants, start again
  compose_project "$s" stop || true
  old="${db}_before_$(date -u +%Y%m%d%H%M)"
  pg_super postgres -Atc "select pg_terminate_backend(pid) from pg_stat_activity where datname in ('$db', '${db}_restored') and pid <> pg_backend_pid()" > /dev/null
  printf 'begin;\nalter database %s rename to %s;\nalter database %s_restored rename to %s;\ncommit;\n' "$db" "$old" "$db" "$db" | pg_super postgres > /dev/null
  cmd_db_create "$s"
  pg_super postgres -Atc "alter database $old connection limit 0" > /dev/null
  compose_project "$s" start || true
  job_run backup-restore "$s" ok "{\"stamp\":\"$stamp\",\"kept_as\":\"$old\"}"
  say "$db restored from $stamp; the replaced database is kept as $old (drop it once the business is checked)"
}

# ---------------------------------------------------------------- entry
cmd_backup() {
  local sub="${1:-}"; shift || true
  install -d -m 700 "$B" "$B/work" "$STATE"
  case "$sub" in
    run)
      local slugs=() spread="" s fails=0 first=1
      for a in "$@"; do case "$a" in --spread) spread=1 ;; *) reg_check "$a"; slugs+=("$a") ;; esac; done
      if [ "${#slugs[@]}" = 0 ]; then
        # every database made so far (a business before its cutover has none yet: nothing to dump, no alert)
        for s in $(reg_slugs); do [ -n "$(role_password "$s" backup)" ] && slugs+=("$s"); done
      fi
      for s in "${slugs[@]}"; do
        [ -z "$first" ] && [ -n "$spread" ] && sleep 240
        first=""
        # in a subshell (one database's failure must not stop the others), with its own cleanup
        if ! (trap cleanup_all EXIT; backup_one "$s"); then
          fails=$((fails + 1)); job_run backup-dump "$s" failed '{}'
          find "$B/work/$s" -mindepth 1 -maxdepth 1 -type d -empty -delete 2>/dev/null || true
          alert "backup-dump-$s" fault "$s: nightly dump failed"
        else
          alert "backup-dump-$s" clear "$s: nightly dump works again"
        fi
      done
      backup_config || fails=$((fails + 1))
      [ "${#slugs[@]}" -gt 1 ] && { backup_prune || true; }
      [ "$fails" = 0 ] ;;
    restore-test)
      local s="${1:-}" keep="" file="" man="" stamp w; reg_check "$s"; shift
      while [ $# -gt 0 ]; do case "$1" in --keep) keep=keep; shift ;; --file) file="$2"; shift 2 ;; --manifest) man="$2"; shift 2 ;; *) die "unknown $1" ;; esac; done
      if [ -z "$file" ]; then
        stamp=$(now_stamp); w="$B/work/$s/$stamp-test"; dump_one "$s" "$w"; file="$w/dump.pgc"; man="$w/manifest.json"
        [ -z "$keep" ] && CLEANUP_DIRS+=("$w")
      fi
      [ -f "$man" ] || man="$(dirname "$file")/manifest.json"
      WORK_LOG=$(mktemp); CLEANUP_DIRS+=("$WORK_LOG")
      local r st=ok; restore_check "$s" "$file" "$man" "$keep" || st=failed
      r="$RC_REPORT"; echo "$r"
      job_run backup-restore-test "$s" "$st" "$r"
      [ "$st" = ok ] || { alert "backup-restore-test-$s" fault "$s: restore test failed"; return 1; } ;;
    restore) backup_restore "$@" ;;
    configure) backup_configure ;;
    files) backup_files ;;
    config) backup_config ;;
    wal-push) backup_wal_push ;;
    base) backup_base ;;
    pitr-test) backup_pitr_test "$@" ;;
    report) backup_report ;;
    drive) cmd_drive "$@" ;;
    keep) local now; now=$(date -u -d "${2:-now}" +%s); for st in $1; do if dump_keep "$st" "$now"; then echo "keep $st"; else echo "drop $st"; fi; done ;;
    *) die "usage: almash backup run|restore-test|restore|configure|files|config|wal-push|base|pitr-test|report|drive" ;;
  esac
}
