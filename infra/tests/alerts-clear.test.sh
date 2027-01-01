#!/usr/bin/env bash
# Test of alert (lib/common.sh) and alerts_clear_gone (lib/ops.sh): an alert of the health check closes in the hub when its
# fault is gone, also one raised before Jan 1 2027, whose file had a wrong name.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
W=$(mktemp -d /tmp/almash-alerts.XXXXXX); trap 'rm -rf "$W"' EXIT
STATE="$W"; HUB=up; mkdir -p "$STATE/alerts"; : > "$W/sent"
eval "$(sed -n '/^alert()/,/^}/p' "$ROOT/lib/common.sh")"
eval "$(sed -n '/^alerts_clear_gone()/,/^}/p' "$ROOT/lib/ops.sh")"
# shellcheck disable=SC2329 # called by the functions under test
{
  say() { :; }
  env_file() { echo "$1"; }
  env_get() { [ "$1" != hub ] || echo secret; }
  hub_call() { [ "$HUB" = up ] || return 1; jq -r '"\(.kind) \(.key)"' <<<"$2" >> "$W/sent"; }
}
n=0
is() { if [ "$2" = "$3" ]; then echo "ok    $1"; n=$((n + 1)); else echo "FAIL  $1: wanted '$3', got '$2'"; exit 1; fi; }
sent() { paste -sd, "$W/sent"; : > "$W/sent"; }

alert health-memory-ajar fault "too full"; alert health-disk fault "disk 90% used"
is "a fault is told once" "$(sent)" "fault health-memory-ajar,fault health-disk"
alerts_clear_gone " health-disk "
is "only the one that is gone is cleared" "$(sent)" "clear health-memory-ajar"
is "and the other stays open" "$(ls "$STATE/alerts")" "health-disk"
HUB=down; alerts_clear_gone " "
is "a clear the hub did not take is kept" "$(sent)$(ls "$STATE/alerts")" "health-disk"
HUB=up; alerts_clear_gone " "
is "and sent again" "$(sent)$(ls "$STATE/alerts")" "clear health-disk"
echo 1 > "$STATE/alerts/health-cert-ajar.rent_"; echo 1 > "$STATE/alerts/tick-ajar_"
alerts_clear_gone " "
is "an alert from before the repair is cleared too" "$(sent)" "clear health-cert-ajar.rent"
is "and another part's alert keeps its file under the right name" "$(ls "$STATE/alerts")" "tick-ajar"
echo "alerts-clear: $n checks passed"
