#!/usr/bin/env bash
# Test of strain_look and strain_watch (lib/ops.sh, REQ-160): a site near its limit is one alert that names it while it still
# answers; a calm server, a peak of a moment and a release are silent; the alert clears when it is over; the hub not reached means
# told again at the next look.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
W=$(mktemp -d /tmp/almash-strain.XXXXXX); trap 'rm -rf "$W"' EXIT
STATE="$W/state"; mkdir -p "$STATE/alerts" "$W/env"; : > "$W/sent"; HUB=up POOL=""
export STRAIN_WAIT=0 PG_CONTAINER=postgres
eval "$(sed -n '/^alert()/,/^}/p' "$ROOT/lib/common.sh")"
eval "$(sed -n '/^strain_look()/,/^}/p; /^strain_watch()/,/^}/p; /^alerts_clear_gone()/,/^}/p' "$ROOT/lib/ops.sh")"
# shellcheck disable=SC2329 # called by the functions under test
{
  say() { :; }
  reg_slugs() { printf '%s\n' ajar boook almash; }
  reg_get() { if [ "$1" = almash ]; then echo almash_site; else echo "$1"; fi; }
  web_color() { echo blue; }
  env_file() { echo "$1"; }
  env_get() { case "$2" in HUB_JOBS_SECRET) echo secret ;; DB_POOL) [ "$1" != ajar ] || echo "$POOL" ;; esac; }
  hub_call() { [ "$HUB" = up ] || return 1; jq -r '"\(.kind) \(.key)"' <<<"$2" >> "$W/sent"; }
  heal_witness() { echo "$1" >> "$W/witness"; }
  okay() { :; }
  fault() { faults+=("$1|$2"); }
  # the numbers of this look: db.1, db.2 when there, else the same for every look
  pg_super() {
    cat > /dev/null; local n; n=$(( $(cat "$W/n") + 1 )); echo "$n" > "$W/n"
    if [ -f "$W/db.$n" ]; then cat "$W/db.$n"; else cat "$W/db"; fi
  }
  docker() { case "$*" in logs*) if [ -n "${REFUSED:-}" ]; then echo 'FATAL:  too many connections for database "ajar"' >&2; fi ;; *ajar-web*) sleep "${SLOW:-0}"; [ -z "${DOWN:-}" ] ;; esac; }
}
n=0
is() { if [ "$2" = "$3" ]; then echo "ok    $1"; n=$((n + 1)); else echo "FAIL  $1: wanted '$3', got '$2'"; exit 1; fi; }
CALM='* 300 60 0 0 0 0
ajar 35 14 10 2 0 3
boook 30 12 8 1 1 1
almash_site 10 4 3 1 0 1'
with() { awk -v l="$1" 'BEGIN {split(l, a, " ")} {print ($1 == a[1] ? l : $0)}' <<<"$CALM"; }   # the calm server with one line changed
# one run of the check, as cmd_health does it; says what went to the hub
run() { # [the key of a fault found before]
  local k now f; keep="" faults=(${1:+"$1|x"}); echo 0 > "$W/n"; : > "$W/sent"
  strain_watch; now=" $keep"
  for f in "${faults[@]}"; do k="health-${f%%|*}"; now="$now$k "; alert "$k" fault "${f#*|}"; done
  alerts_clear_gone "$now"; paste -sd, "$W/sent"
}
said() { echo 0 > "$W/n"; strain_look 2m | grep -v '^?' || true; }

echo "$CALM" > "$W/db"
is "a calm server: silent" "$(run)" ""
run > /dev/null; is "and one look only" "$(cat "$W/n")" 1
with 'ajar 35 14 10 9 0 9' > "$W/db.1"
is "a peak of a moment: silent" "$(run)" ""; rm "$W/db.1"
with 'ajar 35 14 10 9 0 9' > "$W/db"
is "a website that uses up its connections: one alert, with its name" "$(run)" "fault health-strain-ajar"
is "what it was doing is kept" "$(cat "$W/witness")" "ajar"
is "while it lasts nothing is said again" "$(run)$(wc -l < "$W/witness")" "1"
echo "$CALM" > "$W/db"
is "and it clears when it is over" "$(run)$(ls "$STATE/alerts")" "clear health-strain-ajar"
is "the message says what is happening" "$(with 'ajar 35 14 10 9 5 9' > "$W/db"; said)" "ajar|9 of its 10 open database connections are busy at once; 5 of its database queries have run or waited for over 3 seconds"
with 'ajar 35 14 10 4 4 4' > "$W/db"; is "four slow queries at once" "$(run)" "fault health-strain-ajar"
with 'ajar 35 14 10 7 3 7' > "$W/db"; is "three slow ones and seven busy are not" "$(run)" "clear health-strain-ajar"
with 'almash_site 10 8 6 6 0 6' > "$W/db"; is "a smaller pool (6) that is used up" "$(said | cut -d'|' -f1)" "almash"
with 'ajar 35 24 12 12 0 12' > "$W/db"; POOL=20; is "a pool set to 20 has room at 12" "$(said)" ""
POOL=""; with 'boook 30 27 8 1 0 27' > "$W/db"; is "a database near its own limit" "$(said)" "boook|27 of the 30 connections its database may have are at work"
with 'boook 20 20 8 1 0 1' > "$W/db"; is "a full database of idle connections is healthy" "$(said)" ""
echo "$CALM" > "$W/db"; is "but not one that refuses a new one" "$(REFUSED=1 run)" "fault health-strain-ajar"; run > /dev/null
with '* 300 240 0 0 0' | sed 's/^ajar.*/ajar 35 35 20 20 9 20/' > "$W/db"; is "the whole server: one alert, not one for each business" "$(run)" "fault health-strain-server"
echo "$CALM" > "$W/db"; run > /dev/null
SLOW=3.2; is "a website that answers slowly" "$(said)" "ajar|its website takes 3 seconds to answer"; SLOW=0
with 'ajar 35 14 10 10 9 10' > "$W/db"
is "a website that does not answer has its own alert, no second one" "$(DOWN=1 run healthz-ajar)" "fault health-healthz-ajar"
exec 7> "$STATE/deploy-ajar.lock"; flock 7; is "a release is no strain" "$(said)" ""; exec 7>&-
echo "$CALM" > "$W/db"; run > /dev/null; with 'ajar 35 14 10 10 9 10' > "$W/db"
HUB=down; is "the hub does not answer" "$(run)" ""
HUB=up; is "so the next look tells it" "$(run)" "fault health-strain-ajar"
is "sent again every 30 minutes" "$(echo 1 > "$STATE/alerts/health-strain-ajar"; run)" "fault health-strain-ajar"
echo 1 > "$STATE/alerts/health-strain-ajar"; HUB=down; run > /dev/null; HUB=up; echo "$CALM" > "$W/db"
is "a repeat the hub did not hear, then over: it clears" "$(run)" "clear health-strain-ajar"
with 'ajar 35 14 10 10 9 10' > "$W/db"; run > /dev/null
: > "$W/db"; is "the database does not answer: an open alert stays" "$(run)$(ls "$STATE/alerts")" "health-strain-ajar"
echo "$CALM" > "$W/db"; is "nor is a website that stopped answering a recovery" "$(DOWN=1 run healthz-ajar)$(ls "$STATE/alerts" | paste -sd,)" "fault health-healthz-ajarhealth-healthz-ajar,health-strain-ajar"
is "both clear when it answers and is calm" "$(run)" "clear health-healthz-ajar,clear health-strain-ajar"
: > "$W/db"; is "with nothing open, a database that does not answer is no strain" "$(run)" ""
echo "strain: $n checks passed"
