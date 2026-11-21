#!/usr/bin/env bash
# The pinned models into almash-llm (compose/ai/.env), checked against their digests; anything not pinned is removed.
# Run by `almash up ai` in the background at the lowest priority (systemd-run, nice 19, idle I/O). State for each
# model in /opt/almash/state/ai: ready, warming, or failed with the reason (`almash health` and the RUNBOOK read it).
set -uo pipefail
D="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
S=/opt/almash/state/ai
# shellcheck source=/dev/null
. "$D/.env"
install -d -m 700 "$(dirname "$S")"
state() { touch "$S"; grep -v "^$1=" "$S" > "$S.tmp" 2>/dev/null || true; echo "$1=$2" >> "$S.tmp"; mv "$S.tmp" "$S"; }
log() { echo "[ai-warm $(date -u +%H:%M:%S)] $*"; }
pull() { # key model digest
  local key="$1" model="$2" digest="$3" id i
  for i in 1 2 3; do
    id=$(docker exec almash-llm ollama list 2>/dev/null | awk -v m="$model" '$1 == m {print $2}')
    if [ -n "$id" ] && [ "${id:0:12}" = "${digest:0:12}" ]; then state "$key" ready; log "$model ready ($id)"; return 0; fi
    if [ -n "$id" ]; then
      docker exec almash-llm ollama rm "$model" > /dev/null 2>&1 || true
      state "$key" "failed: digest $id is not the pinned $digest"; log "$model: digest $id is not $digest, removed"; return 1
    fi
    state "$key" warming; log "pulling $model (try $i)"
    docker exec almash-llm ollama pull "$model" > /dev/null 2>&1 || sleep 30
  done
  state "$key" "failed: $model could not be downloaded"; return 1
}
for _ in $(seq 1 30); do docker exec almash-llm ollama list > /dev/null 2>&1 && break; sleep 2; done
pull text "$LOCAL_LLM_MODEL" "$LOCAL_LLM_DIGEST"
pull vision "$LOCAL_VISION_MODEL" "$LOCAL_VISION_DIGEST"
docker exec almash-llm ollama list 2>/dev/null | awk 'NR > 1 {print $1}' | while read -r m; do
  [ "$m" = "$LOCAL_LLM_MODEL" ] || [ "$m" = "$LOCAL_VISION_MODEL" ] || { log "removing $m (not pinned)"; docker exec almash-llm ollama rm "$m" > /dev/null 2>&1 || true; }
done
