#!/usr/bin/env bash
# almash update (lib/update.sh, REQ-150) and the restored copy it works on (lib/backup.sh, backup_pitr_test), with a real Postgres for
# the live server and for the copy, and a pretend docker around them. An "image" is only a tag here: 17.97.1 loses a row, 17.96.1 lacks a function, 17.98.1
# opens the copy and not the live data, 17.99.1 opens nothing. Run as root with Postgres server binaries (PG_BIN) and a `postgres` user.
# shellcheck disable=SC2034,SC2317,SC2329 # read and called by the sourced files
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PG_BIN="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -n 1)}"; export PATH="$PG_BIN:$PATH"
W=$(mktemp -d /tmp/almash-update.XXXXXX); chmod 755 "$W"; PORT=$(( 30000 + RANDOM % 20000 ))
export ALMASH_HOME="$W/opt" ALMASH_SHARE="$ROOT" ALMASH_REGISTRY="$W/businesses.conf"
for f in common backup deploy ops update; do
  # shellcheck source=/dev/null
  . "$ROOT/lib/$f.sh"
done
LIVE="$A/data/pg" COPY="$B/pitr/data" SOCK="$W/sock"
as_pg() { runuser -u postgres -- "$@"; }
# shellcheck disable=SC2154 # set by its own loop
trap 'for d in "$LIVE" "$COPY"; do [ ! -d "$d" ] || as_pg pg_ctl -s -D "$d" -m immediate stop > /dev/null 2>&1 || true; done; rm -rf "$W"' EXIT
is() { [ "$2" = "$3" ] || { echo "FAILED: $1: got '$2', want '$3'"; tail -n 30 "$STATE/update.log"; exit 1; }; echo "ok: $1"; }
has() { [[ "$2" == *"$3"* ]] || { echo "FAILED: $1: '$2' does not say '$3'"; tail -n 30 "$STATE/update.log"; exit 1; }; echo "ok: $1"; }

# ---- the pretend server
# a real container does not inherit the locks of who started it: 4 to 30 are closed
start_pg() { ( for n in $(seq 4 30); do exec {n}>&-; done; as_pg pg_ctl -s -w -t 30 -D "$1" -l "$W/$2.log" -o "-p $3 -k $SOCK -c listen_addresses='' $4" start > /dev/null 2>&1 < /dev/null ); }
live_start() { start_pg "$LIVE" live "$PORT" "-c max_connections=60 -c wal_level=replica -c archive_mode=on -c archive_command='cp %p $B/wal-spool/%f'"; }
stop_pg() { [ ! -f "$1/postmaster.pid" ] || as_pg pg_ctl -s -w -D "$1" -m fast stop > /dev/null; }
walg_fake() { # wal-g with a folder as the bucket
  case "$1" in
    backup-push) rm -rf "$W/base"; pg_basebackup -h "$SOCK" -p "$PORT" -U supabase_admin -D "$W/base" -X none -c fast 2> /dev/null; echo pushed >> "$W/calls"; [ ! -e "$W/slow" ] || touch "$W/day" ;;
    backup-fetch) cp -R "$W/base" "$2" ;;
    backup-list) jq -n --arg f "$(grep -oE 'file [0-9A-F]{24}' "$W/base/backup_label" | cut -d' ' -f2)" '[{start_time: "2027-01-02T08:00:00Z", wal_file_name: $f}]' ;;
    wal-push) cp "$B$2" "$W/bucket/" ;;
    wal-fetch) cp "$W/bucket/$2" "$3" 2> /dev/null ;;
    bash) shift; wal-g() { walg_fake "$@"; }; export -f wal-g walg_fake; export W B; command bash "$@" ;;
  esac
}
docker_exec() {
  local c; while [[ "$1" == -* ]]; do case "$1" in -u | -e) shift 2 ;; *) shift ;; esac; done; c="$1"; shift
  case "$c:$1" in
    postgres:psql | almash-pitr-test:psql)
      local a=() p="$PORT"; [ "$c" = postgres ] || p=$((PORT + 1))
      while [ $# -gt 0 ]; do if [ "$1" = -h ]; then a+=(-h "$SOCK" -p "$p"); shift 2; else a+=("$1"); shift; fi; done; "${a[@]}" ;;
    postgres:id | postgres:sh) "$@" ;;
    caddy:printenv) echo made-up ;;
    caddy:wget) [ ! -e "$W/site-down" ] && [ "$(pg_super postgres -Atc 'select 1' < /dev/null)" = 1 ] && echo '{"ok":true,"db_schema":"0007"}' ;;
    almash-hosts:node) cat "$W/node" ;;
    almash-update-try:*) return 0 ;;
    *) echo "exec $c $*" >&2; return 1 ;;
  esac
}
docker() {
  local v; echo "docker $*" >> "$W/docker.log"
  case "$1" in
    exec) shift; docker_exec "$@" ;;
    pull | logs | tag) echo "$*" >> "$W/calls" ;;
    image) [ "$3" != caddy:2.0.0 ] ;;
    stop) [ ! -e "$W/stuck" ] && stop_pg "$COPY" ;;
    rm) [[ "$*" != *-f* ]] || [ ! -d "$COPY" ] || stop_pg "$COPY" ;;
    inspect) case "$*" in *State*) echo running/healthy ;; *postgres) cat "$W/pg-image" ;; *caddy) cat "$W/caddy-image" ;; *) echo sha256:old ;; esac ;;
    run) case "$*" in
      *"--entrypoint sh"*) shift 5; sh "$@" ;;
      *"$WALG_RUN_IMAGE"*) while [ "$1" != "$WALG_RUN_IMAGE" ]; do shift; done; shift; [ "$1" = bash ] || shift; walg_fake "$@" ;;
      *almash-pitr-test*) v=$(grep -oE 'postgres:17[0-9.]+' <<<"$*"); echo "copy $v" >> "$W/calls"
        [ "$v" != postgres:17.99.1 ] || return 0
        start_pg "$COPY" copy $((PORT + 1)) "-c restore_command=false -c recovery_target_action=promote $(grep -oE -- '-c (max_connections|hot_standby|archive_mode)=[a-z0-9]+' <<<"$*" | tr '\n' ' ')" || return 1
        [ "$v" != postgres:17.96.1 ] || { pitr_ready 20; pitr_psql zillions -c "update pg_proc set prosrc = 'gone' where proname = 'similarity'" < /dev/null; }
        [ "$v" != postgres:17.97.1 ] || { pitr_ready 20; pitr_psql zillions -c 'delete from orders where id = 1' < /dev/null; } ;;
      *validate*) [[ "$*" != *caddy:2.99.9* ]] ;;
    esac ;;
    compose) case "$*" in
      *postgres) v=$(env_get "$A/compose/pg/.env" PG_IMAGE); echo "live $v" >> "$W/calls"; stop_pg "$LIVE"; echo "$v" > "$W/pg-image"
        [[ "$v" == *:17.98.1 ]] || live_start ;;
      *caddy) v=$(sed -n 's/^    image: \(caddy:.*\)/\1/p' "$A/compose/edge/docker-compose.yml"); echo "live $v" >> "$W/calls"; echo "$v" > "$W/caddy-image"
        if [ "$v" = caddy:2.98.0 ]; then touch "$W/site-down"; else rm -f "$W/site-down"; fi ;;
      *almash-hosts) echo "live node" >> "$W/calls"; echo 22.24.0 > "$W/node" ;;
    esac ;;
  esac
}
systemctl() { case "$1" in stop | start) echo "timers $1" >> "$W/calls"; echo "${*:2}" > "$W/timers-$1"; return 0 ;; esac; cat "$W/busy" 2> /dev/null || echo inactive; }
curl() { return 0; }
df() { if [ -e "$W/tight" ]; then echo $(( $(du -sk "$LIVE" | cut -f1) * 2 + 1024 )); else command df "$@"; fi; } # room for the copy, not for its change log
psql_real=$(type -P psql)
psql() { case "$*" in *"$(cat "$W/no-sql" 2> /dev/null || echo nothing-refused)"*) echo "refused" >&2; return 1 ;; esac; "$psql_real" "$@"; }
sleep() { command sleep 0.1; }
update_hour() { [ ! -e "$W/day" ]; }
dump_one() { echo "dump $1" >> "$W/calls"; }
restore_check() { echo "restore $1 into $(pg_image)" >> "$W/calls"; }
UPDATE_LOOKS=3
# a failed command must end it, as in bin/almash: never behind || here
run() { : > "$W/calls"; set +e; out=$(set -e; trap cleanup_all EXIT; cmd_update "$@" 2> "$W/err"); rc=$?; set -e; }

touch "$W/live.log" "$W/copy.log"; chown postgres "$W/live.log" "$W/copy.log"
mkdir -p "$LIVE" "$SOCK" "$W/bucket" "$B/wal-spool" "$STATE" "$A/env" "$A/compose/pg" "$A/compose/edge" "$A/caddy/sites" "$LOG_DIR"
chmod 755 "$A" "$A/data" "$B"; chmod 777 "$SOCK" "$B/wal-spool"; chown postgres "$LIVE"; chmod 700 "$LIVE"
printf 'hub hub hub 0 25 - hub almash.example.test\nzillions zil zillions 2 40 auth biz zillions.example.test\n' > "$ALMASH_REGISTRY"
printf "ZIL_BACKUP_PASSWORD='x'\n" > "$A/env/pg.env"; echo "WALG_S3_PREFIX='s3://b/almash'" > "$WALG_ENV"
cp "$ROOT"/compose/edge/docker-compose.yml "$A/compose/edge/"; cp "$ROOT/compose/pg/docker-compose.yml" "$A/compose/pg/"
echo "PG_IMAGE='supabase/postgres:17.6.1.136'" > "$A/compose/pg/.env"; echo supabase/postgres:17.6.1.136 > "$W/pg-image"
sed -i -E 's/^(    image: caddy:).*/\12.10.2/' "$A/compose/edge/docker-compose.yml"; echo caddy:2.10.2 > "$W/caddy-image"; echo 22.21.0 > "$W/node"
echo blue > "$STATE/web-hub.color"; echo blue > "$STATE/web-zillions.color"
as_pg initdb --no-instructions -A trust -U supabase_admin -D "$LIVE" > /dev/null; live_start
psql -XAtq -h "$SOCK" -p "$PORT" -U supabase_admin -d postgres -c 'create database zillions' -c 'create database hub'
psql -XAtq -h "$SOCK" -p "$PORT" -U supabase_admin -d zillions -c 'create extension pg_trgm' -c 'create table orders (id int primary key, name text)' \
  -c "insert into orders select n, 'order ' || n from generate_series(1, 500) n" -c 'create index orders_name on orders using gist (name gist_trgm_ops)'
( backup_base ) > /dev/null 2>&1
# written after the base backup: it is in the copy only when the change log is replayed
psql -XAtq -h "$SOCK" -p "$PORT" -U supabase_admin -d zillions -c "insert into orders values (501, 'late')"

# ---- the restored copy by itself
out=$(backup_pitr_test 2> "$W/err") || { cat "$W/err"; tail "$W/copy.log"; exit 1; }
has "a point in time restore has what came after the base backup" "$out" '{"db":"zillions","tables":1,"rows":501}'
is "and leaves nothing on the server" "$([ -e "$B/pitr" ] && echo left || echo clean)" clean

# ---- refused
run live db; is "live without the word is refused" "$rc $out" "1 NOT DONE: this changes the live server: add --confirm UPDATE"
run live db --confirm yes; is "and with another word" "$rc $(cat "$W/calls")" "1 "
run live db --confirm UPDATE; is "and without a rehearsal" "$rc $out" "1 NOT DONE: no rehearsal passed in the last 24 hours"
for v in 18.1.0 17.6.1.136 17.5.1 latest '17.12.0;id'; do run rehearse db "$v"; is "version $v is refused" "$rc $(grep -c pull "$W/calls" || true)" "1 0"; done

# ---- rehearsals that fail
run rehearse db 17.99.1; has "a version that does not open the copy fails" "$rc $out" "NOT DONE: the next version does not open the copy"
run rehearse db 17.97.1; has "so does one that reads other rows" "$rc $out" "NOT DONE: the next version reads other rows"
is "neither counts as a pass, nothing is left, the live one was not touched" "$([ -e "$STATE/update-db.ok" ] && echo pass) $([ -e "$B/pitr" ] && echo left) $(grep -c '^live' "$W/calls" || true)" "  0"

run rehearse db 17.96.1; has "so does one that lacks a function we have" "$rc $out" "1 last backup restored"; has "and it is counted" "$out" "indexes or functions that fail: 1"
touch "$W/stuck"; run rehearse db 17.12.0.013; rm "$W/stuck"; has "a copy that does not stop is no pass" "$rc $out" "NOT DONE: the next version does not open the copy"
touch "$W/tight"; run rehearse db 17.12.0.013; rm "$W/tight"; has "the change log since the backup needs room too" "$rc $out" "1 NOT DONE: too little free disk"

# ---- a good one
run rehearse db 17.12.0.013
has "the rehearsal passes" "$rc $out" "REHEARSAL PASSED"; has "three databases" "$out" "last backup restored: 3 databases"
has "the way back was tried" "$out" "the way back: "; has "one index needs its rebuild" "$out" "indexes to rebuild right after the update: 1"
is "the copy ran on today's version, the next, and today's again" "$(grep '^copy' "$W/calls" | cut -d: -f2 | paste -sd' ')" "17.6.1.136 17.12.0.013 17.6.1.136"
has "a dump is restored into an empty server of the next version" "$(cat "$W/calls")" "restore zillions into supabase/postgres:17.12.0.013"
is "the live one still runs as before, no copy is left" "$(cat "$W/pg-image") $([ -e "$B/pitr" ] && echo left)" "supabase/postgres:17.6.1.136 "
touch "$W/day"; run live db --confirm UPDATE; has "not by day" "$rc $out" "only between 3 and 5 am Toronto"; rm "$W/day"
echo active > "$W/busy"; run live db --confirm UPDATE; has "not during a backup" "$rc $out" "is running: try again"; rm "$W/busy"
exec 20> "$STATE/deploy-zillions.lock"; "$(type -P flock)" 20; run live db --confirm UPDATE 20>&-; has "not during a release" "$rc $out" "a release or a long job is running"; exec 20>&-
exec 20> "$STATE/migrate-zillions.lock"; "$(type -P flock)" 20; run live db --confirm UPDATE 20>&-; has "not during a migration" "$rc $out" "(migrate-zillions)"; exec 20>&-
exec 20> "$STATE/stack.lock"; "$(type -P flock)" 20; run live db --confirm UPDATE 20>&-; has "not during an infra deploy" "$rc $out" "an infra deploy or almash up is running"
# the other way around: both wait for the lock that the update holds. The wait is cut short here, bootstrap.sh ends before its first step
flock() { [ "$1" != -w ] || { command flock -n "$3"; return; }; command flock "$@"; }; export -f flock
up=$( ( cmd_up pg ) 2>&1 20>&- ) && rc=0 || rc=$?; has "almash up waits for an update" "$rc $up" "an update of a shared image"
sed -e "s#^A=/opt/almash#A=$A#" -e '/^# -* 1\. clock/,$d' "$ROOT/bootstrap.sh" > "$W/bootstrap.sh"
up=$(bash "$W/bootstrap.sh" 2>&1 20>&-) && rc=0 || rc=$?; has "so does bootstrap.sh" "$rc $up" "1 an update of a shared image"
unset -f flock; exec 20>&-
touch "$W/slow"; run live db --confirm UPDATE; rm -f "$W/slow" "$W/day"; has "not when the fresh backup took until after 5 am" "$rc $out" "1 fresh backup: yes
NOT DONE: the fresh backup took until"
is "the timers start again after a refusal too" "$(grep '^timers' "$W/calls" | paste -sd' ')" "timers stop timers start"
is "none of these touched it" "$(grep -c '^live' "$W/calls" || true) $(cat "$W/pg-image")" "0 supabase/postgres:17.6.1.136"
run live db --confirm UPDATE
is "the timers stand still from before the first backup until the end" "$(grep -E '^(timers|pushed|live)' "$W/calls" | paste -sd' ')" "timers stop pushed live supabase/postgres:17.12.0.013 pushed timers start"
is "the same ones, backups and health check among them" "$(cmp "$W/timers-stop" "$W/timers-start" && grep -oE 'almash-(backup|walg-base|health)[.]timer' "$W/timers-stop" | paste -sd' ')" "almash-backup.timer almash-walg-base.timer almash-health.timer"
has "the live update works" "$rc $out" "updated: yes"; has "the index is rebuilt" "$out" "indexes rebuilt: 1"; is "a backup before and after" "$(grep -c '^pushed' "$W/calls")" 2
is "the setting names the new version, readable as before" "$(cat "$A/compose/pg/.env") $(stat -c %a "$A/compose/pg/.env")" "PG_IMAGE='supabase/postgres:17.12.0.013' 644"
# bootstrap.sh's own lines, with the version of before in infra/ and then with one that nobody rehearsed
deploy_infra() { # <database version> <caddy version>
  local SRC="$W/infra"; mkdir -p "$SRC/compose/pg" "$SRC/compose/edge"; printf "PG_IMAGE='supabase/postgres:%s'\nPG_CPUS='9'\n" "$1" > "$SRC/compose/pg/.env"
  sed -E "s/^(    image: caddy:).*/\1$2/" "$ROOT/compose/edge/docker-compose.yml" > "$SRC/compose/edge/docker-compose.yml"
  ( changed() { :; }; eval "$(sed -n '/^put() {/,/^}/p; /^keep_image() {/,/^}/p; /^merge_env() {/,/^}/p; /^merge_env "/p; /^put .*compose\/edge\/docker-compose/p' "$ROOT/bootstrap.sh")" ) 2> /dev/null
  echo "$(paste -sd' ' "$A/compose/pg/.env") $(grep -o 'caddy:[0-9].*' "$A/compose/edge/docker-compose.yml")"
}
is "an infra deploy keeps the version of the server" "$(deploy_infra 17.6.1.136 2.9.0)" "PG_IMAGE='supabase/postgres:17.12.0.013' PG_CPUS='9' caddy:2.10.2"
is "also when infra/ names a newer one" "$(deploy_infra 17.99.1 2.99.9)" "PG_IMAGE='supabase/postgres:17.12.0.013' PG_CPUS='9' caddy:2.10.2"
run live db --confirm UPDATE; has "a rehearsal is good for one update" "$rc $out" "no rehearsal passed"
run back db --confirm UPDATE; has "back by hand" "$rc $out" "every site works: yes"; is "to the version of before" "$(cat "$W/pg-image")" supabase/postgres:17.6.1.136

# ---- goes back by itself
run rehearse db 17.98.1; is "a version that only fails on the live data passes the rehearsal" "$rc" 0
run live db --confirm UPDATE
has "then the update goes back by itself and fails" "$rc $out" "1 fresh backup: yes"; has "and says so" "$out" "going back
back on the version of before"
is "the old version runs with every row" "$(cat "$W/pg-image") $(pg_super zillions -Atc 'select count(*) from orders')" "supabase/postgres:17.6.1.136 501"
# a full disk: the log of the jobs cannot be written
echo "17.6.1.136 17.98.1" > "$STATE/update-db.ok"; mv "$LOG_DIR" "$LOG_DIR.kept"; touch "$LOG_DIR"; run live db --confirm UPDATE
has "a log that cannot be written does not stop the way back" "$rc $(cat "$W/pg-image") $out" "1 supabase/postgres:17.6.1.136"; has "and every site is looked at" "$out" "every site works: yes"
rm "$LOG_DIR"; mv "$LOG_DIR.kept" "$LOG_DIR"

# ---- good, but the indexes are not
again() { echo "17.6.1.136 17.12.0.013" > "$STATE/update-db.ok"; run live db --confirm UPDATE; echo supabase/postgres:17.6.1.136 > "$W/pg-image"; }
echo 'reindex index concurrently public' > "$W/no-sql"; again; has "an index that is not rebuilt ends it red, after the backup" "$rc $(grep -c '^pushed' "$W/calls") $out" "1 2 "; has "and it is said" "$out" "one index of zillions was NOT rebuilt"
echo 'gist_trgm_ops' > "$W/no-sql"; again; has "so does a list that cannot be read" "$rc $(grep -c '^pushed' "$W/calls") $out" "1 2 "; has "and it is said" "$out" "the indexes of zillions could NOT be listed"; rm "$W/no-sql"
pg_super zillions -c 'create index orders_name_ccnew on orders (name)' -c "update pg_index set indisvalid = false where indexrelid = 'orders_name_ccnew'::regclass"
again; has "a half built index is told" "$rc $out" "half built indexes (_ccnew) to drop by hand in zillions: 1"; is "with a red end" "$rc" 1; pg_super zillions -c 'drop index orders_name_ccnew'
again; is "and without any of these it ends well" "$rc" 0
run rehearse caddy 2.99.9; has "a Caddy that refuses our settings fails" "$rc $out" "does not accept our settings"
run rehearse caddy 2.98.0; is "one that accepts them passes" "$rc" 0
run live caddy --confirm UPDATE; has "a site that no longer answers brings the old Caddy back" "$rc $out" "every site works: yes"
is "both moves were made" "$(grep '^live' "$W/calls" | paste -sd' ') $(grep -c 'image: caddy:2.10.2$' "$A/compose/edge/docker-compose.yml")" "live caddy:2.98.0 live caddy:2.10.2 1"
run rehearse caddy 2.11.9; run live caddy --confirm UPDATE; has "a good Caddy goes live" "$rc $(cat "$W/caddy-image") $out" "0 caddy:2.11.9 updated: yes"
run rehearse node 22.24.0; run live node --confirm UPDATE; has "Node goes live" "$rc $out" "0 updated: yes"
has "the old Node is kept for the way back" "$(cat "$W/calls")" "tag sha256:old node:almash-before"

# ---- never by itself
is "no timer, install or deploy calls it, and its workflow has no schedule" \
  "$(grep -rlE '^[^#]*(almash"? update|cmd_update)' "$ROOT/systemd" "$ROOT/bootstrap.sh" "$ROOT/ci" "$ROOT/lib" | xargs -rn1 basename | paste -sd' ') $(grep -cE '^ +(schedule|push|pull_request|workflow_run):' "$ROOT/../.github/workflows/server-update.yml" || true)" "update.sh 0"
echo "server update test passed"
