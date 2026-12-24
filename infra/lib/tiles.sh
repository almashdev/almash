# shellcheck shell=bash
# The live map's street files (REQ-112), sourced by bin/almash and run by the jobs hub:live-map-tiles (by hand, the first
# build) and hub:live-map-refresh (almash-map-tiles.timer). Caddy serves /opt/almash/tiles on every site host at
# /live-map/tiles/ (caddy/Caddyfile, almash_map_tiles), so no map service is involved:
#   ontario.pmtiles  southern Ontario, zoom 0 to 14, from Geofabrik's OpenStreetMap extract (ODbL: the map names OpenStreetMap)
#   world.pmtiles    the world, zoom 0 to 6, from Natural Earth (public domain) with jobs/hub/live-map-world.yml
#   status.json      {"ontario": {"at", "bytes"} or null, "world": the same}
# Both are made by Planetiler in a throwaway container with the lowest CPU and disk share, one at a time. A build does not
# start with too little free memory or disk or under a high load. A new file replaces the old one in one move, and only when it
# is a real PMTiles file of a sane size; after any failure the old file stays. It touches no database, backup or app.

MAP_TILES="${ALMASH_MAP_TILES:-$A/tiles}"
MAP_WORK="${ALMASH_MAP_WORK:-$A/tiles-work}"   # same disk as MAP_TILES (the swap is a rename); emptied after each build
# Planetiler 0.10.2 (Apache-2.0), pinned by digest
MAP_IMAGE='ghcr.io/onthegomap/planetiler:0.10.2@sha256:cf32202dbc001a9ab4bc11534b642b13de3798179817da8558e567a3d13dd403'
MAP_BOUNDS='-83.6,41.6,-74.3,46.6'   # west, south, east, north: southern Ontario and its neighbours' edges
MAP_MAX_AGE_DAYS=25
# Natural Earth 5.1.2, pinned by commit
MAP_NE='https://raw.githubusercontent.com/nvkelso/natural-earth-vector/f1890d9f152c896d250a77557a5751a93d494776'
MAP_NE_FILES='10m_physical/ne_10m_ocean 10m_physical/ne_10m_lakes 10m_cultural/ne_10m_admin_0_boundary_lines_land
  10m_cultural/ne_10m_admin_1_states_provinces_lines 10m_cultural/ne_10m_populated_places_simple
  50m_cultural/ne_50m_admin_0_countries 50m_cultural/ne_50m_admin_1_states_provinces'

map_free_mem_gb() { awk '/MemAvailable/ {printf "%d", $2 / 1048576}' /proc/meminfo; }
map_free_disk_gb() { df -Pk "$MAP_TILES" | awk 'NR == 2 {printf "%d", $4 / 1048576}'; }
map_load() { awk '{printf "%d", $1}' /proc/loadavg; }

# map_room <memory GB> <disk GB>: 0 when the server has room for a build now
map_room() {
  local mem disk load cpus
  mem=$(map_free_mem_gb); disk=$(map_free_disk_gb); load=$(map_load); cpus=$(nproc)
  [ "$mem" -ge "$1" ] || { say "map tiles: ${mem} GB of memory free, $1 needed; not starting"; return 1; }
  [ "$disk" -ge "$2" ] || { say "map tiles: ${disk} GB of disk free, $2 needed; not starting"; return 1; }
  [ "$load" -le "$cpus" ] || { say "map tiles: the load is $load on $cpus CPUs; not starting"; return 1; }
}

# map_planetiler <heap MB> <args>: Planetiler with MAP_WORK as /data; its log is kept, the end of it is shown on a failure
map_planetiler() {
  local heap="$1" log="$LOG_DIR/live-map-tiles.log"; shift
  if docker run --rm --name almash-map-tiles --memory="$((heap + 1024))m" --memory-swap="$((heap + 1024))m" --cpus=2 --cpu-shares=64 \
    --blkio-weight=10 -e JAVA_TOOL_OPTIONS="-Xmx${heap}m" -v "$MAP_WORK:/data" "$MAP_IMAGE" "$@" \
    --threads=2 --tmpdir=/data/tmp --force > "$log" 2>&1; then return 0; fi
  tail -n 20 "$log" >&2; return 1
}

# map_swap <name> <min bytes> <max bytes>: the built file becomes the served one when it is a PMTiles (version 3) file of a sane size
map_swap() {
  local new="$MAP_WORK/$1.pmtiles" size
  size=$(stat -c %s "$new" 2>/dev/null || echo 0)
  if [ "$size" -lt "$2" ] || [ "$size" -gt "$3" ] || [ "$(head -c 8 "$new" | od -An -tx1 | tr -d ' \n')" != 504d54696c657303 ]; then
    say "map tiles: the new $1.pmtiles is not a good PMTiles file ($size bytes); the old one stays"; return 1
  fi
  chmod 644 "$new" && mv -f "$new" "$MAP_TILES/$1.pmtiles" && map_status && say "map tiles: $1.pmtiles, $size bytes"
}

map_status() { # status.json from the files themselves
  local n f out='{}' t="$MAP_TILES/.status.json.new"
  for n in ontario world; do
    f="$MAP_TILES/$n.pmtiles"
    if [ -f "$f" ]; then
      out=$(jq -c --arg n "$n" --arg at "$(date -u -r "$f" +%FT%TZ)" --argjson b "$(stat -c %s "$f")" '.[$n] = {at: $at, bytes: $b}' <<<"$out")
    else out=$(jq -c --arg n "$n" '.[$n] = null' <<<"$out"); fi
  done
  echo "$out" > "$t" && chmod 644 "$t" && mv -f "$t" "$MAP_TILES/status.json"
}

map_clean() { rm -rf "$MAP_WORK" && install -d -m 700 "$MAP_WORK"; }

# what world.pmtiles is made from: its data never changes by itself, so it is rebuilt only when this does
map_world_recipe() { { echo "$MAP_IMAGE $MAP_NE $MAP_NE_FILES"; cat "$1/live-map-world.yml"; } | sha256sum | cut -d' ' -f1; }

map_world() { # map_world <job dir>
  local f e
  map_room 3 2 || return 1
  map_clean && mkdir -p "$MAP_WORK/ne" && cp "$1/live-map-world.yml" "$MAP_WORK/world.yml" || return 1
  for f in $MAP_NE_FILES; do
    for e in shp shx dbf prj cpg; do
      curl -fsS --retry 3 -m 300 -o "$MAP_WORK/ne/$(basename "$f").$e" "$MAP_NE/$f.$e" || { say "map tiles: $f.$e could not be read"; return 1; }
    done
  done
  map_planetiler 1536 generate-custom --schema=/data/world.yml --ne=/data/ne --output=/data/world.pmtiles || return 1
  map_swap world 1000000 104857600 && map_world_recipe "$1" > "$STATE/live-map-world.recipe"
}

map_ontario() { # an hour or two; about 10 GB of disk while it runs
  map_room 5 15 || return 1
  map_clean || return 1
  map_planetiler 3072 --download --area=ontario --bounds="$MAP_BOUNDS" --maxzoom=14 --download_dir=/data/sources \
    --output=/data/ontario.pmtiles || return 1
  map_swap ontario 5000000 4294967296
}

map_tiles() { # map_tiles <first|refresh> <job dir>
  local mode="$1" dir="$2" failed="" w="" o=""
  [ -s "$dir/live-map-world.yml" ] || die "no live-map-world.yml in the job folder"
  install -d -m 755 "$MAP_TILES"; install -d -m 700 "$STATE"; install -d -m 750 "$LOG_DIR"
  exec 8> "$STATE/live-map-tiles.lock"
  flock -n 8 || { say "map tiles: a build is already running"; return 0; }
  if [ "$mode" = first ]; then w=1; o=1
  else
    if [ -f "$MAP_TILES/world.pmtiles" ] && [ "$(cat "$STATE/live-map-world.recipe" 2>/dev/null)" != "$(map_world_recipe "$dir")" ]; then w=1; fi
    if [ -n "$(find "$MAP_TILES/ontario.pmtiles" -mtime +"$MAP_MAX_AGE_DAYS" 2>/dev/null)" ]; then o=1; fi
  fi
  [ -n "$w$o" ] || { say "map tiles: nothing to do"; return 0; }
  if [ -n "$w" ]; then map_world "$dir" || failed="world"; fi
  if [ -n "$o" ]; then map_ontario || failed="$failed ontario"; fi
  rm -rf "$MAP_WORK"; map_status
  if [ -n "$failed" ]; then
    job_run live-map-tiles hub failed '{}'
    alert live-map-tiles fault "the live map's street files were not built ($failed): the files there stay in use, it tries again next week"
    die "map tiles not built: $failed"
  fi
  job_run live-map-tiles hub ok "$(cat "$MAP_TILES/status.json")"
  alert live-map-tiles clear "recovered: the live map's street files"
  cat "$MAP_TILES/status.json"
}
