#!/usr/bin/env bash
# Test of Ajar's sourcing jobs (lib/jobs.sh, REQ-105, REQ-031) with a pretend container: the weekly run does the shops and
# then what they rent, a failure alerts and stops, the areas reach the script, and the kit modules shipped beside the
# scripts are the kit's own.
#   infra/tests/sourcing-refresh.test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
export STATE="$W/state"; mkdir -p "$STATE" "$W/src"; cp -R "$ROOT/jobs/ajar/scripts" "$ROOT/jobs/ajar/kit-supply" "$W/src/"
before=$(cd "$W/src" && find . -type f -exec sha256sum {} + | sort | sha256sum)
# shellcheck source=../lib/jobs.sh
. "$ROOT/lib/jobs.sh"
reg_check() { :; }
die() { echo "die: $*" >> "$W/log"; exit 1; }
job_run() { echo "job_run $3" >> "$W/log"; }
alert() { echo "alert $2" >> "$W/log"; }
job_run_node() {
  [ -f "$2/kit-supply/guarded-fetch.ts" ] || return 9
  grep -oE "AREAS='[^']*'|sourcing/[a-z]+\.mjs$" <<<"$3" >> "$W/log"; echo "npm noise"
  if [[ "$3" == *"${FAIL:-none}.mjs" ]]; then echo "Error: broken"; return 1; fi
  echo '{"live_now":355}'
}
run() { : > "$W/log"; ( cmd_job ajar "$1" "$W/src" "${2:-}" ) > "$W/out" 2>&1 || true; tr '\n' ' ' < "$W/log"; }
is() { [ "$2" = "$3" ] || { echo "FAILED: $1: got '$2', want '$3'"; exit 1; }; echo "ok: $1"; }
is "the weekly run does shops, then items" "$(run sourcing-refresh)" "AREAS='' sourcing/overture.mjs job_run ok AREAS='' sourcing/items.mjs job_run ok alert clear "
is "a failed import alerts and stops" "$(FAIL=overture run sourcing-refresh)" "AREAS='' sourcing/overture.mjs job_run failed alert fault die: sourcing-refresh failed at overture.mjs "
is "a failed reading alerts" "$(FAIL=items run sourcing-refresh)" "AREAS='' sourcing/overture.mjs job_run ok AREAS='' sourcing/items.mjs job_run failed alert fault die: sourcing-refresh failed at items.mjs "
is "the areas reach the script" "$(run sourcing-items ON,QC)" "AREAS='ON,QC' sourcing/items.mjs "
is "anything else as an area is refused" "$(run sourcing-items "ON'; id")" "die: areas are province codes, such as ON,QC, or all "
is "the installed copy is untouched" "$(cd "$W/src" && find . -type f -exec sha256sum {} + | sort | sha256sum)" "$before"
for f in "$ROOT"/jobs/ajar/kit-supply/*.ts; do cmp "$f" "$ROOT/../packages/kit/src/supply/$(basename "$f")" || { echo "FAILED: copy packages/kit/src/supply/$(basename "$f") to infra/jobs/ajar/kit-supply"; exit 1; }; done
echo "ok: the kit modules beside the job are the kit's own"
