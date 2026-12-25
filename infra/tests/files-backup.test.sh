#!/usr/bin/env bash
# Test of backup_files (lib/backup.sh): one site without old versions, with recent ones, or with a fault never stops the next.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
W=$(mktemp -d /tmp/almash-fbk.XXXXXX); trap 'rm -rf "$W"' EXIT
A="$W" STATE="$W/state"; mkdir -p "$STATE"; mkdir -p "$A"/data/storage/{new,recent,broken,old}
eval "$(sed -n '/^backup_files()/,/^}/p' "$ROOT/lib/backup.sh")"
# shellcheck disable=SC2329 # called by the function under test
{
  backup_configured() { :; }
  reg_slugs() { echo new recent broken old; }
  bk() { echo "$1"; }
  alert() { echo "$1 $2" >> "$W/log"; }
  job_run() { echo "ok $2" >> "$W/log"; }
  say() { :; }
  rcl() {
    cat > /dev/null
    case "$1 $*" in
      sync*broken*) return 1 ;;
      lsf*new*) return 3 ;;
      lsf*recent*) echo "$(date -u +%F)/" ;;
      lsf*) echo "2020-01-01/"; echo "$(date -u +%F)/" ;;
      purge*) echo "purge $2" >> "$W/log" ;;
    esac
  }
}
set +e; (set -e; backup_files); rc=$?; set -e
[ "$rc" = 1 ] || { echo "FAIL: a failed site is not reported (exit $rc)"; exit 1; }
[ "$(grep -v ' clear$' "$W/log" | tr '\n' ';')" = "ok new;ok recent;backup-files-broken fault;purge old/files/old/2020-01-01;ok old;" ] || { echo "FAIL:"; cat "$W/log"; exit 1; }
[ "$(cd "$STATE" && echo *.last)" = "files-new.last files-old.last files-recent.last" ] || { echo "FAIL: the time of each copy is not kept"; ls "$STATE"; exit 1; }
echo 'files backup test passed'
