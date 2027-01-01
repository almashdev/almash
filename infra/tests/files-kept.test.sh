#!/usr/bin/env bash
# Test of files_keep (lib/ops.sh) and its use in web_start (lib/deploy.sh): a release copies the uploaded files that stand
# inside the old container to the server before it removes that container, and stops when it cannot.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
W=$(mktemp -d /tmp/almash-files.XXXXXX); trap 'rm -rf "$W"' EXIT
A="$W/a"; STATE="$W/state"; mkdir -p "$A/data/storage/ajar/site" "$W/c/ajar-files/guest" "$STATE"
echo photo > "$W/c/ajar-files/guest/1.jpg"; echo image/jpeg > "$W/c/ajar-files/guest/1.jpg.type"
# the functions under test, out of the files they live in
eval "$(sed -n '/^files_dir()/p; /^files_inside()/p; /^files_probe()/,/^}/p; /^files_keep()/,/^}/p' "$ROOT/lib/ops.sh")"
eval "$(sed -n '/^web_start()/,/^}/p' "$ROOT/lib/deploy.sh")"
FAIL_CP="" FAIL_READ="" REAL="" SICK=""
# shellcheck disable=SC2329 # called by the functions under test
{
  chown() { :; }
  docker() {
    if [ -n "$REAL" ]; then (cd "$W/app" && shift 2 && "$@"); return; fi
    case "$1" in
      inspect) [ "$2" = -f ] || return 0; case "$3" in *Running*) echo true ;; *) if [ -n "$SICK" ] && [ "$4" = ajar-web-blue ]; then echo unhealthy; else echo healthy; fi ;; esac ;;
      exec) case "$*" in *release-check.txt*' ]'*) [ -z "$FAIL_READ" ] || return 1 ;; esac; echo /tmp/ajar-files ;;
      cp) [ -z "$FAIL_CP" ] || return 1; echo cp >> "$W/log"; cp -R "$W/c/ajar-files/." "${*: -1}" ;;
    esac
  }
  say() { echo "say $*" >> "$W/log"; }
  web_color() { echo blue; }
  web_image() { echo "almash/$1-web"; }
  compose_dir() { mkdir -p "$W/d"; echo "$W/d"; }
  biz_render() { :; }
  env_set() { :; }
  in_net() { echo "visit ${*: -1}" >> "$W/log"; }
  compose_project() { echo "$2 ${*: -1}" >> "$W/log"; }
}
: > "$W/log"; web_start ajar t1
[ -f "$A/data/storage/ajar/site/guest/1.jpg.type" ] || { echo "FAIL: the file is not on the server"; exit 1; }
[ "$(grep -v '^say' "$W/log" | tr '\n' ' ')" = "cp rm web-green up web-green visit http://ajar-web-green:3000/ cp stop web-blue rm web-blue " ] || { echo "FAIL order:"; cat "$W/log"; exit 1; }
FAIL_READ=1; : > "$W/log"
if web_start ajar t2; then echo "FAIL: a release went on although a file did not survive"; exit 1; fi
if grep -q 'web-blue' <(grep -v '^say' "$W/log"); then echo "FAIL: the old container was touched"; cat "$W/log"; exit 1; fi
FAIL_READ=""; FAIL_CP=1; : > "$W/log"
if web_start ajar t2; then echo "FAIL: a release went on without the files"; exit 1; fi
if grep -q '^\(up\|stop\|rm\)' "$W/log"; then echo "FAIL: the old container was touched"; cat "$W/log"; exit 1; fi
SICK=1; : > "$W/log"
web_start ajar t2 || { echo "FAIL: a broken old container stops the release that mends it"; cat "$W/log"; exit 1; }
SICK="" FAIL_CP=""
if ! grep -q 'site:/data/files' "$ROOT/compose/biz/docker-compose.yml" || ! grep -q 'LOCAL_FILES_DIR: /data/files' "$ROOT/compose/biz/docker-compose.yml"; then echo "FAIL: the folder is not mounted"; exit 1; fi
# the real shell lines: every folder a site keeps files in is found, the server's own is not, and the check file is read once
REAL=1
mkdir -p "$W/app/var/storage" "$W/app/.data/files" "$W/own" "$W/srv"
found=$(STORAGE_DIR="$W/own" LOCAL_FILES_DIR=/data/files files_inside x)
for d in "$W/app/var/storage" "$W/app/.data/files" "$W/own"; do grep -qx "$d" <<<"$found" || { echo "FAIL: $d is not found"; exit 1; }; done
if grep -qx /data/files <<<"$found"; then echo "FAIL: the server's folder would be copied onto itself"; exit 1; fi
export STORAGE_DIR="$W/srv" LOCAL_FILES_DIR="$W/srv"
files_probe x put
files_probe x take || { echo "FAIL: the check file is not read back"; exit 1; }
if files_probe x take 2>/dev/null; then echo "FAIL: a missing check file passes"; exit 1; fi
grep -q 'STORAGE_DIR: /data/files' "$ROOT/compose/biz/docker-compose.yml" || { echo "FAIL: STORAGE_DIR is not set"; exit 1; }
echo 'files kept test passed'
