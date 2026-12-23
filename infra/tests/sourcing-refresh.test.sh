#!/usr/bin/env bash
# Test of the job sourcing-refresh (lib/jobs.sh, REQ-105) with a pretend container: a new release is remembered, the next run
# passes it on, an unchanged or switched off run remembers nothing new, a failure alerts and changes nothing.
#   infra/tests/sourcing-refresh.test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
export STATE="$W/state"; mkdir -p "$STATE" "$W/src/scripts/sourcing"; echo x > "$W/src/scripts/sourcing/overture.mjs"
# shellcheck source=../lib/jobs.sh
. "$ROOT/lib/jobs.sh"
reg_check() { :; }
die() { echo "die: $*" >> "$W/log"; exit 1; }
job_run() { echo "job_run $3" >> "$W/log"; }
alert() { echo "alert $2" >> "$W/log"; }
job_run_node() { [ -f "$2/scripts/sourcing/overture.mjs" ] || return 9; grep -o "LAST_RELEASE='[^']*'" <<<"$3" >> "$W/log"; echo "npm noise"; echo "$ANSWER"; return "${RC:-0}"; }
run() { : > "$W/log"; ( cmd_job ajar sourcing-refresh "$W/src" ) > "$W/out" 2>&1 || true; }
is() { [ "$2" = "$3" ] || { echo "FAILED: $1: got '$2', want '$3'"; exit 1; }; echo "ok: $1"; }
ANSWER='{"release":"2026-12-16.0","live_now":355}' run
is "the first run imports and remembers the release" "$(cat "$STATE/overture-ajar.release") $(tr '\n' ' ' < "$W/log")" "2026-12-16.0 LAST_RELEASE='' job_run ok alert clear "
ANSWER='{"release":"2026-12-16.0","unchanged":true}' run
is "the next run passes it on" "$(head -n 1 "$W/log")" "LAST_RELEASE='2026-12-16.0'"
ANSWER='{"off":true}' run
is "switched off: the release stays remembered" "$(cat "$STATE/overture-ajar.release") $(sed -n 2p "$W/log")" "2026-12-16.0 job_run ok"
ANSWER='Error: broken' RC=1 run
is "a failure alerts" "$(sed -n '2,3p' "$W/log" | tr '\n' ' ')" "job_run failed alert fault "
is "a failure keeps the old release" "$(cat "$STATE/overture-ajar.release")" "2026-12-16.0"
is "the installed copy is untouched" "$(find "$W/src" -type f | wc -l)" "1"
