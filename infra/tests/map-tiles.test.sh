#!/usr/bin/env bash
# The live map's street files (REQ-112): lib/tiles.sh with a pretend container and download, the zone switch of server/dns.sh
# with a pretend Cloudflare, and, when CADDY names a caddy binary, the real Caddyfile's answers under /live-map/tiles/.
#   [CADDY=/path/to/caddy] infra/tests/map-tiles.test.sh
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
W=$(mktemp -d); PIDS=(); trap 'for p in "${PIDS[@]}"; do kill "$p" 2>/dev/null || true; done; rm -rf "$W"' EXIT
is() { [ "$2" = "$3" ] || { echo "FAILED: $1: got '$2', want '$3'"; exit 1; }; echo "ok: $1"; }

# ---- the builds
export A="$W/almash" STATE="$W/state" LOG_DIR="$W/log" LOG="$W/calls"
T="$A/tiles"; mkdir -p "$T"
say() { echo "$*" >> "$LOG"; }
die() { echo "die: $*" >> "$LOG"; exit 1; }
job_run() { echo "job_run $3" >> "$LOG"; }
alert() { echo "alert $2" >> "$LOG"; }
# shellcheck source=../lib/tiles.sh
. "$ROOT/lib/tiles.sh"
map_free_mem_gb() { echo "${MEM:-32}"; }
map_free_disk_gb() { echo 100; }
map_load() { echo "${LOAD:-0}"; }
curl() { local o=""; while [ $# -gt 0 ]; do [ "$1" = -o ] && o="$2"; shift; done; echo x > "$o"; }
docker() { # writes the file asked for: a PMTiles header and 6 MB, or rubbish
  local o; o=$(grep -o '/data/[a-z]*\.pmtiles' <<<"$*" | head -n 1); o="$MAP_WORK/${o#/data/}"
  echo "docker $(basename "$o")" >> "$LOG"
  if [ -n "${BAD:-}" ]; then printf 'rubbish' > "$o"; else printf 'PMTiles\003%s' "${MARK:-a}" > "$o"; fi
  head -c 6000000 /dev/zero >> "$o"
}
run() { : > "$LOG"; ( map_tiles "$1" "$ROOT/jobs/hub" ) > "$W/out" 2>&1 || true; }
builds() { grep -c '^docker' "$LOG" || true; }

run refresh
is "the timer never makes the first files" "$(builds) $(find "$T" -name '*.pmtiles' | wc -l)" "0 0"
MEM=2 run first
is "low memory: nothing is started, and it says so" "$(builds) $(jq -c . "$T/status.json") $(grep -c 'alert fault' "$LOG")" '0 {"ontario":null,"world":null} 1'
LOAD=999 run first
is "a high load: nothing is started" "$(builds)" "0"
run first
is "the first build makes both" "$(builds) $(jq -r '[.ontario.bytes, .world.bytes] | map(. > 6000000) | all' "$T/status.json") $(stat -c %a "$T/world.pmtiles")" "2 true 644"
is "the work folder is gone" "$(find "$MAP_WORK" 2>/dev/null | wc -l)" "0"
run refresh
is "fresh files are left alone" "$(builds)" "0"
touch -d '40 days ago' "$T/ontario.pmtiles"; sum=$(sha256sum < "$T/ontario.pmtiles")
BAD=1 run refresh
is "a bad new file never replaces the old one" "$(builds) $([ "$(sha256sum < "$T/ontario.pmtiles")" = "$sum" ] && echo kept) $(grep -c 'alert fault' "$LOG")" "1 kept 1"
MARK=b run refresh
is "an old Ontario is refreshed, the world is not" "$(grep '^docker' "$LOG") $(head -c 9 "$T/ontario.pmtiles" | tail -c 1)" "docker ontario.pmtiles b"

# ---- the zone switch: a pretend curl keeps one state file per zone
mkdir "$W/bin"
cat > "$W/bin/curl" <<'F'
#!/usr/bin/env bash
m=GET; u=""; while [ $# -gt 0 ]; do case "$1" in -X) m=$2; shift ;; https://*) u=$1 ;; esac; shift; done
echo "$m $u" >> "$CF_LOG"
case "$u" in
  *"/zones?name="*) d=${u#*name=}; echo "{\"success\":true,\"result\":[{\"id\":\"$d\",\"status\":\"active\"}]}" ;;
  */managed_headers) z=${u%/managed_headers}; z=${z##*/}
    if [ "$z" = zillions.ink ]; then echo '{"success":false,"errors":[{"code":10000,"message":"Authentication error"}]}'; exit; fi
    [ "$m" = PATCH ] && echo true > "$CF_STATE/$z"
    echo "{\"success\":true,\"result\":{\"managed_request_headers\":[{\"id\":\"add_visitor_location_headers\",\"enabled\":$(cat "$CF_STATE/$z" 2>/dev/null || echo false)}]}}" ;;
esac
F
chmod +x "$W/bin/curl"; mkdir "$W/cf"; echo true > "$W/cf/ajar.rent"
printf '# comment\nzillions\najar\nhub\nalmash\n' > "$W/live"
export CF_LOG="$W/cf.log" CF_STATE="$W/cf"
zones() { : > "$CF_LOG"; PATH="$W/bin:$PATH" CLOUDFLARE_API_TOKEN=secret-token LIVE_FILE="$W/live" GITHUB_STEP_SUMMARY="$W/sum" bash "$ROOT/server/dns.sh" location live > "$W/out" 2> "$W/err"; }
rc=0; zones || rc=$?
is "yes or no per zone, one line for a shared domain, fails on a no" "$rc $(paste -sd'|' "$W/out")" "1 ajar.rent: yes|almash.ca: yes (turned on now)|zillions.ink: no"
is "a refusal names the permission" "$(grep -c 'zillions.ink: .*Zone > Transform Rules > Edit' "$W/err")" "1"
is "a zone that is on is only read" "$(grep -c 'PATCH.*ajar' "$CF_LOG" || true)" "0"
is "no token is printed" "$(cat "$W/out" "$W/err" "$W/sum" | grep -c secret-token || true)" "0"

# ---- Caddy: the real Caddyfile with a small site (high ports: this runs without root)
[ -n "${CADDY:-}" ] || { echo "skipped: Caddy's answers (set CADDY)"; exit 0; }
C="$W/caddy"; mkdir -p "$C/sites"
sed -e "s#root \* /srv/live-map-tiles#root * $T#" -e 's#admin 127.0.0.1:2019#admin off\n\tauto_https off\n\thttp_port 18479\n\thttps_port 18478#' "$ROOT/caddy/Caddyfile" > "$C/Caddyfile"
cat > "$C/sites/t.caddy" <<'F'
http://127.0.0.1:18480 {
	import almash_common
	import almash_app 127.0.0.1:18481
}
http://127.0.0.1:18481 {
	respond "app {header.CF-IPCity}"
}
F
export CF_RANGES='173.245.48.0/20' ACME_EMAIL=x@example.test XDG_DATA_HOME="$W/data" XDG_CONFIG_HOME="$W/config"
"$CADDY" validate --config "$C/Caddyfile" --adapter caddyfile > "$W/caddy.log" 2>&1 || { cat "$W/caddy.log"; exit 1; }
"$CADDY" run --config "$C/Caddyfile" --adapter caddyfile > "$W/caddy.log" 2>&1 & PIDS+=("$!")
U=http://127.0.0.1:18480; unset -f curl
for _ in $(seq 50); do curl -s --noproxy '*' -o /dev/null "$U/" && break; sleep 0.1; done
curl -s --noproxy '*' -o /dev/null "$U/" || { echo "FAILED: Caddy did not start"; cat "$W/caddy.log"; exit 1; }
get() { curl -s --noproxy '*' -D "$W/h" -o "$W/b" -w '%{http_code}' "$@"; }
h() { tr -d '\r' < "$W/h" | sed -n "s/^$1: //Ip"; }
is "a byte range" "$(get -H 'Range: bytes=0-6' -H 'Accept-Encoding: gzip, zstd' "$U/live-map/tiles/world.pmtiles") $(cat "$W/b") $(h content-type) $(h content-encoding)" "206 PMTiles application/vnd.pmtiles "
is "a long cache that is checked again" "$(h cache-control)" "public, max-age=86400, must-revalidate"
is "unchanged since last time" "$(get -H "If-None-Match: $(h etag)" "$U/live-map/tiles/world.pmtiles")" "304"
is "status.json" "$(get "$U/live-map/tiles/status.json") $(h content-type) $(h cache-control)" "200 application/json no-cache"
rm "$T/world.pmtiles"; : > "$T/.hidden"
for p in world.pmtiles "" .hidden ontario.pmtiles.bak; do
  is "404 and not the app: /live-map/tiles/$p" "$(get --path-as-is "$U/live-map/tiles/$p") $(grep -c app "$W/b" || true) $(h cache-control)" "404 0 "
done
is "the rest of /live-map is the app's; a made up city is dropped" "$(get -H 'CF-IPCity: Paris' "$U/live-map/x.css") $(cat "$W/b")" "200 app "
