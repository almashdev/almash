#!/usr/bin/env bash
# Test of files_keep (lib/ops.sh) and its use in web_start (lib/deploy.sh): a release copies the uploaded files that stand
# inside the old container to the server before it removes that container, and stops when it cannot.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
W=$(mktemp -d /tmp/almash-files.XXXXXX); trap 'rm -rf "$W"' EXIT
A="$W/a"; STATE="$W/state"; mkdir -p "$A/data/storage/ajar/site" "$W/c/ajar-files/guest" "$STATE"
echo photo > "$W/c/ajar-files/guest/1.jpg"; echo image/jpeg > "$W/c/ajar-files/guest/1.jpg.type"
# the functions under test, out of the files they live in
eval "$(sed -n '/^files_dir()/p; /^files_inside()/p; /^files_keep()/,/^}/p' "$ROOT/lib/ops.sh")"
eval "$(sed -n '/^web_start()/,/^}/p' "$ROOT/lib/deploy.sh")"
FAIL_CP=""
# shellcheck disable=SC2329 # called by the functions under test
{
  chown() { :; }
  docker() {
    case "$1" in
      inspect) [ "$2" = -f ] || return 0; case "$3" in *Running*) echo true ;; *) echo healthy ;; esac ;;
      exec) echo /tmp/ajar-files ;;
      cp) [ -z "$FAIL_CP" ] || return 1; echo cp >> "$W/log"; cp -r "$W/c/ajar-files/." "${*: -1}" ;;
    esac
  }
  say() { echo "say $*" >> "$W/log"; }
  web_color() { echo blue; }
  web_image() { echo "almash/$1-web"; }
  compose_dir() { mkdir -p "$W/d"; echo "$W/d"; }
  biz_render() { :; }
  env_set() { :; }
  compose_project() { echo "$2 ${*: -1}" >> "$W/log"; }
}
: > "$W/log"; web_start ajar t1
[ -f "$A/data/storage/ajar/site/guest/1.jpg.type" ] || { echo "FAIL: the file is not on the server"; exit 1; }
[ "$(grep -v '^say' "$W/log" | tr '\n' ' ')" = "cp rm web-green up web-green cp stop web-blue rm web-blue " ] || { echo "FAIL order:"; cat "$W/log"; exit 1; }
FAIL_CP=1; : > "$W/log"
if web_start ajar t2; then echo "FAIL: a release went on without the files"; exit 1; fi
if grep -q '^\(up\|stop\|rm\)' "$W/log"; then echo "FAIL: the old container was touched"; cat "$W/log"; exit 1; fi
if ! grep -q 'site:/data/files' "$ROOT/compose/biz/docker-compose.yml" || ! grep -q 'LOCAL_FILES_DIR: /data/files' "$ROOT/compose/biz/docker-compose.yml"; then echo "FAIL: the folder is not mounted"; exit 1; fi
echo 'files kept test passed'
