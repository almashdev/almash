#!/usr/bin/env bash
# Test of the heal agent's restart (lib/heal.sh): a site that still answers is replaced without a gap, a dead one is
# restarted, nothing happens during a release, and a container in its first minute is no fault.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
W=$(mktemp -d /tmp/almash-heal.XXXXXX); trap 'rm -rf "$W"' EXIT
export A="$W" CERT_DIR="$W/certs"; STATE="$W/state"; LOG="$W/log"; mkdir -p "$STATE"; echo t1 > "$STATE/web-ajar.tag"
# shellcheck source=/dev/null
. "$ROOT/lib/heal.sh"
ANSWERS=1 HEALTH=healthy START=0
# shellcheck disable=SC2317,SC2329 # called by the functions under test
{
  web_color() { echo blue; }
  reg_get() { [ "$2" != db ] || echo ajar_db; }
  in_net() { [ -n "$ANSWERS" ]; }
  web_start() { echo "start $*" >> "$LOG"; return "$START"; }
  pg_super() { echo "idle ClientRead: 8"; }
  compose_project() { echo "${*:2}" >> "$LOG"; }
  docker() { case "$*" in *Health*) echo "$HEALTH" ;; *) echo true ;; esac; }
}
is() { [ "$2" = "$3" ] || { echo "FAIL: $1: $2"; exit 1; }; echo "ok   $1"; }
did() { : > "$LOG"; heal_run ajar restart_web > "$W/said" && echo "ok $(cat "$LOG")" || echo "fail $(cat "$LOG")"; }
is 'a site that answers is replaced, not stopped' "$(did)" "ok start ajar t1"
is 'what it was doing is kept first' "$(grep -c '^== \|^database sessions: idle' "$STATE/standstill-ajar.log")" "2"
while :; do :; done & b=$!; x=$(heal_threads $b | cut -d' ' -f3); sleep 1; y=$(heal_threads $b | cut -d' ' -f3); kill $b
is 'the processor time of a busy thread grows' "$([ "$y" -gt "$x" ] && echo yes)" "yes"
# shellcheck disable=SC2317,SC2329 # called by heal_witness
(app_requests() { exit 3; }; app_bad_minutes() { : "${NOT_THERE?}"; }; reg_get() { echo x.test; }; did) > "$W/out"; is 'a note that breaks does not stop the repair' "$(cat "$W/out")" "ok start ajar t1"
START=1; is 'a replacement that fails leaves the old one and is told' "$(did)" "fail start ajar t1"
ANSWERS=""; is 'a site that answers nothing is restarted' "$(did)" "ok restart -t 25 web-blue"
exec 9> "$STATE/deploy-ajar.lock"; flock 9; is 'nothing during a release' "$(did)" "ok "; exec 9>&-
problems() { heal_state ajar | jq -r '[.problems[].key] | join(",")'; }
HEALTH=starting; is 'the first minute of a container is no fault' "$(problems)" ""
HEALTH=unhealthy; is 'an unhealthy one is' "$(problems)" "web_unhealthy"
HEALTH=missing; is 'so is a missing one' "$(problems)" "web_unhealthy"
# psql puts a variable into a script, never into -c: this repair failed with a syntax error each time it was needed
pg_super() { case " $* " in *' -c '*) return 1 ;; esac; grep -c "datname = :'db'"; }
is 'idle connections are ended' "$(heal_run ajar reset_db_connections)" "1 idle connections ended"
