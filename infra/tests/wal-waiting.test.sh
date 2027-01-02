#!/usr/bin/env bash
# Test of the WAL lines of cmd_health (lib/ops.sh), many waiting files are counted and the run goes on, and of backup_wal_push.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
B=$(mktemp -d /tmp/almash-wal.XXXXXX); trap 'rm -rf "$B"' EXIT
mkdir "$B/wal-spool"
fault() { echo "FAULT $2"; }; okay() { echo "ok $1"; }
look() { eval "$(sed -n '/wal-spool" -maxdepth.*wc -l/,/okay "WAL pushed"/p' "$ROOT/lib/ops.sh")"; echo end; }
is() { [ "$2" = "$3" ] || { echo "FAIL $1: $2, expected $3"; exit 1; }; echo "ok $1"; }
is 'nothing waits' "$(look | tr '\n' ' ')" 'ok WAL pushed end '
(cd "$B/wal-spool" && seq -f '0000000100000001%08.0f' 3000 | xargs touch -d '-20 minutes')
is 'three thousand wait, and the run goes on' "$(look | tr '\n' ' ')" 'FAULT 3000 WAL files wait over 15 minutes for the backup end '
# the push takes every waiting file in one run, though the program it starts reads its input to the end, as docker run -i does
eval "$(sed -n '/^backup_wal_push()/,/^}/p' "$ROOT/lib/backup.sh")"
# shellcheck disable=SC2034 # read by the function under test
WALG_ENV="$B/walg.env" STATE="$B"; echo x > "$B/walg.env"
rm -rf "$B/wal-spool"; mkdir "$B/wal-spool"; touch "$B/wal-spool/"{1,2,3,4,5}
# shellcheck disable=SC2329 # called by the function under test
{
  walg() { cat > /dev/null; echo "$2" >> "$B/sent"; }
  alert() { :; }
}
backup_wal_push
is 'every waiting file leaves in one run, oldest first' "$(tr '\n' ' ' < "$B/sent")" '/wal-spool/1 /wal-spool/2 /wal-spool/3 /wal-spool/4 /wal-spool/5 '
is 'and none stays' "$(find "$B/wal-spool" -type f | wc -l)" 0
echo 'wal waiting test passed'
