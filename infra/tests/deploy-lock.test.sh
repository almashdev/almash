#!/usr/bin/env bash
# A deploy that GitHub ended long ago gives its lock back; a running one keeps it (infra/lib/deploy.sh).
# shellcheck disable=SC2016  # the text in single quotes runs in the inner bash
set -euo pipefail
cd "$(dirname "$0")/.."
STATE=$(mktemp -d); export STATE; trap 'rm -rf "$STATE"' EXIT
export PG_MODE=local
run() { bash -c 'set -euo pipefail; say() { echo "$*"; }; die() { echo "$*"; exit 1; }; . lib/deploy.sh; '"$1"; }
run 'deploy_lock shop; touch "$STATE/held"; sleep 60; true' & holder=$!
until [ -f "$STATE/held" ]; do sleep 0.1; done
out=$(run 'flock() { [ "$1" = -n ] && command flock "$@" || command flock -w 1 7; }; deploy_lock shop' || true)
[ "$out" = "another deploy of shop is running" ] || { echo "FAIL: a running deploy lost its lock: $out"; exit 1; }
sleep 2
out=$(LEFTOVER_AFTER=1 run 'deploy_lock shop; echo mine')
[[ "$out" == *"still held the lock"*mine ]] || { echo "FAIL: the leftover kept the lock: $out"; exit 1; }
! kill -0 "$holder" 2>/dev/null || { echo "FAIL: the leftover still runs"; exit 1; }
echo "deploy lock: ok"
