#!/usr/bin/env bash
# Test of lib/invites-compare.sh (REQ-105) with pretend databases: both are made stricter before either gets its new list, anything that is
# not a hash or a day stops it, a failure alerts and stops, and a site without the functions changes nothing.
#   infra/tests/invites-compare.test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
# shellcheck source=../lib/invites-compare.sh
. "$ROOT/lib/invites-compare.sh"
A=$(printf 'a%.0s' {1..64}); B=$(printf 'b%.0s' {1..64})
reg_get() { echo "$1_db"; }
mask_run() { "$@"; }
die() { echo "die" >> "$W/log"; exit 1; }
job_run() { echo "job_run $3" >> "$W/log"; }
alert() { echo "alert $2" >> "$W/log"; }
pg_super() {
  local sql; sql=$(cat)
  case "$sql" in
    *to_regprocedure*) echo "${READY:-t}" ;;
    *'app.invite_domains()') if [ "$1" = ajar_db ]; then echo "{\"$A\": null}"; else echo "${OTHER:-{\"$B\": \"2026-12-01\"\}}"; fi ;;
    # words || jsonb asks Postgres to read the words as JSON, and it refused: the answer is made text first (Dec 26)
    *) [[ "$sql" == *"')::text" ]] || { echo "ERROR: the answer is not text" >&2; return 3; }
       echo "$1 $(grep -oE "tighten|replace" <<<"$sql" | tail -n 1)" >> "$W/log"
       [ "$1 $(grep -oE "tighten|replace" <<<"$sql" | tail -n 1)" != "${FAIL:-}" ] || { echo "ERROR" >&2; return 3; } ;;
  esac
}
run() { : > "$W/log"; ( invites_compare ) > "$W/out" 2>&1 || true; tr '\n' ' ' < "$W/log"; }
is() { [ "$2" = "$3" ] || { echo "FAILED: $1: got '$2', want '$3'"; exit 1; }; echo "ok: $1"; }
is "stricter on both, then the new lists" "$(run)" "ajar_db tighten boook_db tighten ajar_db replace boook_db replace job_run ok alert clear "
is "nothing of a list is printed" "$(grep -cE 'a{64}|b{64}' "$W/out" || true)" "0"
is "a failed first step gives neither site a new list" "$(FAIL='boook_db tighten' run)" "ajar_db tighten boook_db tighten job_run failed alert fault die "
is "a failure half way alerts" "$(FAIL='ajar_db replace' run)" "ajar_db tighten boook_db tighten ajar_db replace job_run failed alert fault die "
is "anything but hashes and days stops it" "$(OTHER="{\"x'); drop table y; --\": null}" run)" "job_run failed alert fault die "
is "an empty list stops it" "$(OTHER='{}' run)" "job_run failed alert fault die "
is "a site without the functions: nothing changes" "$(READY=f run)" ""
is "a database that does not answer alerts" "$(READY=' ' run)" "job_run failed alert fault die "
