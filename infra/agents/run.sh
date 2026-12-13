#!/bin/sh
# Almash REQ-102: keeps the public brand repos current in /state/brands (the agents build their training from their docs), then
# runs the agents. The repos are refreshed every 6 hours; a changed lesson voids its pass, so the agent waits for --academy.
set -eu
REPOS="almash zillions cleanguys adrunners tokenrocket.ca ajar boook.ca buybackprogram.ca"
sync() {
  mkdir -p "$ALMASH_BRANDS_DIR"
  for r in $REPOS; do
    d="$ALMASH_BRANDS_DIR/$r"
    if [ -d "$d/.git" ]; then git -C "$d" pull -q --ff-only 2>/dev/null || echo "[agents] $r: pull failed, keeping the last copy"
    else git clone -q --depth 1 --filter=blob:none --sparse "https://github.com/almashdev/$r" "$d" && git -C "$d" sparse-checkout set docs || echo "[agents] $r: clone failed"
    fi
  done
}
sync
if [ "${1:-}" != "" ]; then exec node agent.mjs "$@"; fi
( while sleep 21600; do sync; done ) &
exec node agent.mjs
