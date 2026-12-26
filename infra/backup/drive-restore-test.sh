#!/usr/bin/env bash
# Restore test of the second backup copy (REQ-138), run by .github/workflows/restore-test.yml on a GitHub runner, weekly and by
# hand: the server fetches the newest dump of one database back from Google Drive (a different one each week, or $1), and it is
# decrypted here with the age private key, which the server never has, restored into a throwaway Postgres, and every table's row
# count and the migration number are compared with its manifest. The result goes back to the server, whose health report
# raises the alert. Google Drive not connected yet: it says so and passes.
#
# Environment: BACKUP_AGE_IDENTITY, ALMASH_SSH_KEY, SERVER_HOST, SERVER_KNOWN_HOSTS; PG_BIN (Postgres 17 server binaries).
# Needs: age, jq, a `postgres` OS user; runs as root (sudo -E).
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
: "${BACKUP_AGE_IDENTITY:?}" "${ALMASH_SSH_KEY:?}"
want="${1:-}"; [[ "$want" =~ ^[a-z0-9]*$ ]] || { echo "::error::not a business: use a slug of infra/businesses.conf"; exit 1; }
PG_BIN="${PG_BIN:-/usr/lib/postgresql/17/bin}"
W=$(mktemp -d /tmp/almash-drive-test.XXXXXX); chmod 755 "$W"; install -d -m 1777 "$W/tmp"; install -d -m 700 "$W/copy"
# on the server, in a subshell: server/lib.sh and lib/common.sh both have say, die and an exit trap
# shellcheck disable=SC1091
server() ( . "$ROOT/server/lib.sh"; srv "$1" )
trap 'rm -rf "$W"' EXIT

rc=0; server "sudo almash backup drive fetch $want" > "$W/copy.tar" || rc=$?
if [ "$rc" = 3 ]; then echo "::notice title=second backup copy::Google Drive is not connected yet: nothing to test"; exit 0; fi
[ "$rc" = 0 ] || { echo "::error title=second backup copy::no copy could be fetched from Google Drive (the reason is above)"; exit 1; }
tar -C "$W/copy" -xf "$W/copy.tar"; rm -f "$W/copy.tar"
s=$(jq -r .biz "$W/copy/manifest.json"); [[ "$s" =~ ^[a-z][a-z0-9]+$ ]] || { echo "::error::the manifest names no business"; exit 1; }

export PATH="$PG_BIN:$PATH" ALMASH_PG_MODE=local ALMASH_SHARE="$ROOT" ALMASH_HOME="$W/opt" ALMASH_PG_RUNAS=postgres \
  ALMASH_PG_BIN="$PG_BIN" TMPDIR="$W/tmp"
# shellcheck disable=SC1091
. "$ROOT/lib/common.sh"
# shellcheck disable=SC1091
. "$ROOT/lib/db.sh"
# shellcheck disable=SC1091
. "$ROOT/lib/backup.sh"
trap 'cleanup_all; rm -rf "$W"' EXIT
install -m 600 /dev/null "$W/identity"; printf '%s\n' "$BACKUP_AGE_IDENTITY" > "$W/identity"
RC_REPORT='{"ok":false,"error":"not run"}'
if [ "$(sha256sum "$W/copy/dump.age" | cut -d' ' -f1)" != "$(jq -r .encrypted.sha256 "$W/copy/manifest.json")" ]; then
  RC_REPORT='{"ok":false,"error":"dump.age does not match its manifest"}'
elif ! age -d -i "$W/identity" -o "$W/copy/dump.pgc" "$W/copy/dump.age" 2> /dev/null; then
  RC_REPORT='{"ok":false,"error":"the age private key does not open the copy"}'
else
  WORK_LOG="$W/restore.log"
  restore_check "$s" "$W/copy/dump.pgc" "$W/copy/manifest.json" || true
fi
result=ok; jq -e .ok <<<"$RC_REPORT" > /dev/null || result=failed
server "sudo almash backup drive tested $s $result" || { echo "::error::the server could not note the result"; result=failed; }
stamp=$(jq -r .stamp "$W/copy/manifest.json")
if [ "$result" = ok ]; then
  echo "::notice title=second backup copy::PASS: $s of $stamp, fetched from Google Drive, opened and restored: $(jq -r '"\(.tables) tables, \(.rows) rows, all equal"' <<<"$RC_REPORT")"
else
  echo "::error title=second backup copy::FAIL: $s of $stamp: $(jq -c '.error // .differences' <<<"$RC_REPORT" | cut -c1-300)"; exit 1
fi
