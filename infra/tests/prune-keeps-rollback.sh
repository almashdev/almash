#!/usr/bin/env bash
# prune_images never removes the running image or the rollback target (deploy.sh), however old their archives are.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
T=$(mktemp -d); A=$T/a; STATE=$T/st; mkdir -p "$A/images/x" "$STATE"; s=x
for i in 1 2 3 4 5; do touch -d "2026-01-0$i" "$A/images/x/x-t$i.tar.zst"; done
echo t5 > "$STATE/web-x.tag"; echo t1 > "$STATE/web-x.previous"
web_image() { echo img; }
docker() { if [ "$1" = images ]; then printf 't1\nt2\nt3\nt4\nt5\n'; else echo "$2" >> "$T/log"; fi; }
# shellcheck disable=SC1090
source <(sed -n '/^prune_images() {/,/^}/p' "$here/../lib/deploy.sh")
prune_images x
[ -f "$A/images/x/x-t1.tar.zst" ] || { echo "FAIL: the rollback archive was pruned"; exit 1; }
[ ! -f "$A/images/x/x-t2.tar.zst" ] || { echo "FAIL: an old archive was kept"; exit 1; }
grep -qx 'img:t1' "$T/log" && { echo "FAIL: the rollback image was removed"; exit 1; }
grep -qx 'img:t2' "$T/log" || { echo "FAIL: an old image was kept"; exit 1; }
echo "prune keeps the rollback target: ok"
