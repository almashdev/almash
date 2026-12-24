#!/usr/bin/env bash
# The server config backup (lib/backup.sh, backup_config) and the folder a restore downloads into, with a pretend docker that,
# like the real one, sees only the folders it is given. Dec 24: the archive was made in /tmp, so no upload ever worked, and
# the log still said "uploaded".
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
is() { [ "$2" = "$3" ] || { echo "FAILED: $1: got '$2', want '$3'"; exit 1; }; echo "ok: $1"; }
export A="$W/almash" LOG="$W/calls" BUCKET="$W/bucket" CLEANUP_DIRS=()
mkdir -p "$A/env" "$A/caddy" "$A/compose" "$A/backup" "$BUCKET"; echo X=1 > "$A/env/pg.env"
echo "WALG_S3_PREFIX=s3://b/almash" > "$A/backup/walg.env"; echo age1test > "$A/backup/age-recipient.txt"
say() { echo "$*" >> "$LOG"; }
die() { echo "die: $*" >> "$LOG"; exit 1; }
alert() { echo "alert $1 $2" >> "$LOG"; }
env_get() { sed -n "s/^$2=//p" "$1"; }
now_stamp() { echo 2026-01-02T0304Z; }
age() { cp "$5" "$4"; }
docker() { # run --rm -i -v <src>:<dst> -e ... <image> copy <file> <remote> ...
  local a src="" from=""
  for a in "$@"; do case "$a" in "$A:$A") src="$A" ;; "$A"/*|/tmp/*) from="$a" ;; esac; done
  [ -z "${DOWN:-}" ] && [ -n "$src" ] && [[ "$from" == "$src"/* ]] && [ -f "$from" ] || { echo "directory not found" >&2; return 1; }
  cp "$from" "$BUCKET/"
}
# shellcheck source=../lib/backup.sh
. "$ROOT/lib/backup.sh"

ret=0; backup_config || ret=$?
is "the archive reaches the bucket" "$ret $(tar -tzf "$BUCKET/2026-01-02T0304Z.tar.gz.age" | grep -c 'env/pg.env')" "0 1"
is "it says so, and nothing is left on the server" "$(paste -sd'|' "$LOG") $(find "$A/backup/work" -mindepth 1 | wc -l)" "alert backup-config clear|config backup 2026-01-02T0304Z uploaded 0"
: > "$LOG"; ret=0; DOWN=1 backup_config 2> /dev/null || ret=$?
is "a failed upload fails, alerts and never says uploaded" "$ret $(paste -sd'|' "$LOG") $(find "$A/backup/work" -mindepth 1 | wc -l)" "1 alert backup-config fault 0"
bk_work restore
is "a restore downloads where rclone can write, and the exit cleanup knows the folder" "${BK_WORK%.*} ${CLEANUP_DIRS[*]: -1}" "$A/backup/work/restore $BK_WORK"
