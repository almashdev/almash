#!/usr/bin/env bash
# Test of the Boook import jobs (lib/jobs.sh, REQ-119) with a pretend container: the timer's job gets its script and the kit's
# reader, remembers a release, alerts on a failure; the jobs run by hand each pass their own step.
#   infra/tests/supply-refresh.test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
export STATE="$W/state"; mkdir -p "$STATE" "$W/src/scripts/supply" "$W/src/packages/kit/src/supply"
echo x > "$W/src/scripts/supply/run.mjs"; echo x > "$W/src/packages/kit/src/supply/overture.ts"
# shellcheck source=../lib/jobs.sh
. "$ROOT/lib/jobs.sh"
reg_check() { :; }
die() { echo "die: $*" >> "$W/log"; exit 1; }
job_run() { echo "job_run $1 $3" >> "$W/log"; }
alert() { echo "alert $1 $2" >> "$W/log"; }
job_run_node() { [ -f "$2/scripts/supply/run.mjs" ] && [ -f "$2/packages/kit/src/supply/overture.ts" ] || return 9; grep -o "LAST_RELEASE='[^']*'" <<<"$3" >> "$W/log" || true; grep -o 'run.mjs .*' <<<"$3" >> "$W/log"; echo "$ANSWER"; return "${RC:-0}"; }
run() { : > "$W/log"; ( cmd_job boook "$1" "$W/src" ) > "$W/out" 2>&1 || true; }
is() { [ "$2" = "$3" ] || { echo "FAILED: $1: got '$2', want '$3'"; exit 1; }; echo "ok: $1"; }
ANSWER='{"release":"2026-12-16.0","live_now":9}' run supply-refresh
is "the timer's run has its files and remembers the release" "$(cat "$STATE/overture-boook.release") $(tr '\n' ' ' < "$W/log")" "2026-12-16.0 LAST_RELEASE='' run.mjs refresh job_run supply-refresh ok alert supply-boook clear "
ANSWER='broken' RC=1 run supply-refresh
is "a failure alerts and keeps the release" "$(cat "$STATE/overture-boook.release") $(tail -n 3 "$W/log" | head -n 2 | tr '\n' ' ')" "2026-12-16.0 job_run supply-refresh failed alert supply-boook fault "
mv "$W/src/packages" "$W/away"
ANSWER='{}' run supply-refresh; mv "$W/away" "$W/src/packages"
is "a missing file alerts too" "$(tail -n 3 "$W/log" | head -n 2 | tr '\n' ' ')" "job_run supply-refresh failed alert supply-boook fault "
for step in gta on ca sites counts; do ANSWER='{}' run "supply-$step"; is "supply-$step runs its own step" "$(cat "$W/log")" "run.mjs $step"; done
