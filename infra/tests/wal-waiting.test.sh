#!/usr/bin/env bash
# Test of the WAL lines of cmd_health (lib/ops.sh): many waiting files are counted and the health run goes on.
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
echo 'wal waiting test passed'
