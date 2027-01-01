# shellcheck shell=bash
# almash deploy <slug> <image.tar.zst> [--bundle <dir>] and almash rollback <slug> (spec 8.2). Sourced by bin/almash.
#
# What CI sends (over SSH as deploy-<slug>, through bin/almash-ssh-gate; nothing is built on the server):
#   /opt/almash/images/<slug>/<slug>-<commit>.tar.zst          docker save | zstd of almash/<slug>-web:<commit>
#   /opt/almash/images/<slug>/<slug>-<commit>.bundle/          optional, beside it:
#       db/migrations/NNNN_*.sql, db/extensions.txt              applied after a dump and the drift check
#       site.caddy                                               installed as caddy/sites/<slug>.caddy
#       pages.txt                                                the key paths checked after the switch (default /)
#       env.add                                                  KEY='value' third-party settings merged into env/<slug>.env
#
# Blue/green: the app runs as <slug>-web-blue or <slug>-web-green, both answering to the network alias <slug>-web,
# which is Caddy's upstream. The new colour starts beside the old one, must be healthy within 60 seconds, then the
# old one stops: Caddy's next connection reaches the new container, and requests wait up to 30 s (lb_try_duration)
# instead of failing. A rollback is the same switch back to the image recorded as previous.

# keys made on the server: a deploy's env.add may not replace them (spec 10.2)
SERVER_KEYS_RE='^(DATABASE_URL|INTERNAL_DATABASE_URL|SUPABASE_ANON_KEY|SUPABASE_SERVICE_ROLE_KEY|JWT_SECRET|HUB_.*|.*_SECRET|.*_PASSWORD)$'

# One deploy of a business at a time. GitHub ends a deploy job after 30 minutes, but not its process here: one that stood
# still kept the lock on Dec 26 and stopped the next release. So what has held the lock for over 35 minutes is stopped.
deploy_lock() {
  install -d -m 700 "$STATE"; exec 7> "$STATE/deploy-$1.lock"
  flock -n 7 && return 0
  deploy_leftover "$(readlink -f "$STATE/deploy-$1.lock")" "$1"
  flock -w 600 7 || die "another deploy of $1 is running"
}
deploy_leftover() {
  local fd pid age old=()
  for fd in /proc/[0-9]*/fd/7; do
    [ "$(readlink "$fd" 2>/dev/null)" = "$1" ] || continue
    pid="${fd#/proc/}"; pid="${pid%%/*}"; age=$(ps -o etimes= -p "$pid" 2>/dev/null | tr -d ' ')
    [ "$pid" != "$$" ] && [ "${age:-0}" -gt "${LEFTOVER_AFTER:-2100}" ] && old+=("$pid")
  done
  [ ${#old[@]} -gt 0 ] || return 0
  say "$2: a deploy that GitHub ended long ago still held the lock; it is stopped (${#old[@]} processes)"
  kill "${old[@]}" 2>/dev/null || true; sleep 3; kill -9 "${old[@]}" 2>/dev/null || true
  [ "$PG_MODE" = local ] || docker rm -f "almash-scratch-drift-$2" > /dev/null 2>&1 || true
}
web_image() { echo "almash/$1-web"; }

# web_start <project> <tag>: starts the other colour with that image, waits until healthy, stops the old colour
web_start() {
  local p="$1" tag="$2" old new d i st kept probe=""
  old=$(web_color "$p"); if [ "$old" = blue ]; then new=green; else new=blue; fi
  d=$(compose_dir "$p")
  [ "$p" = hub ] || biz_render "$p"
  touch "$d/.env"; chmod 644 "$d/.env"
  env_set "$d/.env" "WEB_IMAGE_$(echo "$new" | tr '[:lower:]' '[:upper:]')" "$(web_image "$p"):$tag"
  chmod 644 "$d/.env"
  if [ -n "$old" ] && [ "$p" != hub ]; then
    # an old container that is not healthy never stops the release or rollback that mends it
    [ "$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{end}}' "$p-web-$old" 2>/dev/null)" = healthy ] && probe=1
    if [ -z "$probe" ]; then files_keep "$p" "$p-web-$old" || say "$p: the old container is not healthy, and nothing could be copied out of it"
    elif ! { files_probe "$p-web-$old" put && files_keep "$p" "$p-web-$old"; }; then say "$p: the uploaded files inside the old container could not be copied; it keeps serving"; return 1; fi
  fi
  compose_project "$p" rm -sf "web-$new" > /dev/null 2>&1 || true
  compose_project "$p" up -d --no-deps "web-$new"
  st=starting
  for i in $(seq 1 30); do
    st=$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$p-web-$new" 2>/dev/null || echo missing)
    [ "$st" = healthy ] && break
    [ "$st" = unhealthy ] || [ "$st" = exited ] && break
    sleep 2
    [ "$i" = 30 ] && st="not healthy after 60 s"
  done
  if [ "$st" != healthy ]; then
    say "$p-web-$new is $st; its last lines:"; docker logs --tail 40 "$p-web-$new" 2>&1 | sed 's/^/  /' >&2 || true
    compose_project "$p" rm -sf "web-$new" > /dev/null 2>&1 || true
    return 1
  fi
  if [ -n "$probe" ]; then
    if files_probe "$p-web-$new" take; then say "$p: a file written in the old container opens in the new one: yes"
    else say "$p: a file written in the old container opens in the new one: NO; the old one keeps serving"; compose_project "$p" rm -sf "web-$new" > /dev/null 2>&1 || true; return 1; fi
  fi
  # the first visit to a fresh container fills its memory, which can take many seconds on a big list: that visit is ours, while the old one still serves
  for i in 1 2 3; do in_net "$p" -T 20 -O /dev/null "http://$p-web-$new:3000/" 2>/dev/null && break; sleep 2; done
  echo "$new" > "$STATE/web-$p.color"
  if [ -n "$old" ]; then
    # what came in while the new one started
    if [ "$p" = hub ] || files_keep "$p" "$p-web-$old"; then kept=1; else kept=""; say "$p: the last uploaded files could not be copied; $p-web-$old is stopped and stays until the next release"; fi
    compose_project "$p" stop -t 25 "web-$old" > /dev/null 2>&1 || true
    if [ -n "$kept" ]; then compose_project "$p" rm -f "web-$old" > /dev/null 2>&1 || true; fi
  fi
  say "$p: $(web_image "$p"):$tag serving as $p-web-$new"
}

# one writer at a time for the files Caddy reads (a deploy of one business, `almash up edge` and a new certificate can meet)
caddy_lock() { install -d -m 700 "$STATE"; exec 8> "$STATE/caddy.lock"; flock -w 300 8 || die "another change of Caddy's files is running"; }

# the error lines of the last validate or reload, not the last lines: those are often unrelated info logs of other sites
caddy_errors() { { grep -iE '"level":"(error|fatal)"|^Error|error:' "$STATE/caddy-validate.log" || tail -n 3 "$STATE/caddy-validate.log"; } | tail -n 5 | tr '\n' ' '; }

# owns_catch_all <Caddyfile>: does this global file serve every other host name itself (REQ-115)?
owns_catch_all() { grep -qE '^https://[[:space:]]*\{' "$1" 2>/dev/null; }

# strip_catch_all <site file>: an app's own `https://` or `:443` block goes, because the server owns the one catch-all and Caddy
# refuses two. Everything else stays as it is.
strip_catch_all() {
  awk '
    skip { if ($0 ~ /^}/) skip = 0; next }
    /^(https:\/\/|:443|https:\/\/:443)[[:space:]]*\{[[:space:]]*$/ { skip = 1; print "# (the app'"'"'s own catch-all is left out: the server owns it, REQ-115)"; next }
    { print }
  ' "$1" > "$1.strip" && cat "$1.strip" > "$1" && rm -f "$1.strip"
}

# caddy_apply_global: this release's Caddyfile (share/) becomes the live one, with the installed site files made to fit it. The whole
# set is checked by the running Caddy in a staging folder first; a refused set changes nothing, a failed reload puts everything back.
# Between two runs the files on disk always fit each other, so a restart of Caddy at any moment starts.
caddy_apply_global() {
  local src="$SHARE/caddy/Caddyfile" dst="$A/caddy/Caddyfile" sites="$A/caddy/sites" st="$A/caddy/sites/.staged" old f ok=""
  caddy_lock
  if [ ! -f "$dst" ]; then install -m 644 "$src" "$dst"; return 0; fi
  docker inspect -f '{{.State.Running}}' caddy 2>/dev/null | grep -q true || { say "Caddy is not running: its Caddyfile is left as it is"; return 1; }
  cmp -s "$src" "$dst" && docker exec caddy cat /etc/caddy/Caddyfile 2>/dev/null | cmp -s - "$dst" && return 0
  # staged inside sites/, which the container already sees; `import sites/*.caddy` does not match a folder
  rm -rf "$st"; install -d -m 755 "$st" "$st/sites"
  install -m 644 "$src" "$st/Caddyfile"
  for f in "$sites"/*.caddy; do
    [ -f "$f" ] || continue
    install -m 644 "$f" "$st/sites/"
    if owns_catch_all "$src"; then strip_catch_all "$st/sites/$(basename "$f")"; fi
  done
  if ! docker exec caddy caddy validate --config /etc/caddy/sites/.staged/Caddyfile --adapter caddyfile > "$STATE/caddy-validate.log" 2>&1; then
    rm -rf "$st"; say "Caddy refused the new Caddyfile, nothing was changed: $(caddy_errors)"; return 1
  fi
  old=$(work_dir caddy); install -d -m 700 "$old/sites"; cp -p "$dst" "$old/Caddyfile"
  for f in "$sites"/*.caddy; do [ -f "$f" ] && cp -p "$f" "$old/sites/"; done
  # written into the same files: the container holds the Caddyfile itself, not its folder
  cat "$st/Caddyfile" > "$dst"; for f in "$st"/sites/*.caddy; do [ -f "$f" ] && cat "$f" > "$sites/$(basename "$f")"; done
  rm -rf "$st"
  if caddy_take; then ok=1; fi
  if [ -z "$ok" ]; then
    say "Caddy did not take the new Caddyfile, the previous files are back: $(caddy_errors)"
    cat "$old/Caddyfile" > "$dst"; for f in "$old"/sites/*.caddy; do [ -f "$f" ] && cat "$f" > "$sites/$(basename "$f")"; done
    caddy_take || say "WARNING: Caddy did not reload the previous files either; look at docker logs caddy"
    return 1
  fi
  # the set that worked before stays on the server, for going back by hand (docs/kit/plans.md)
  install -d -m 700 "$A/caddy-before/sites"; cp -p "$old/Caddyfile" "$A/caddy-before/"; cp -p "$old"/sites/*.caddy "$A/caddy-before/sites/" 2>/dev/null || true
  say "Caddy runs the new Caddyfile"
}
# caddy_take: the running Caddy loads the files on disk. A container that still holds a replaced Caddyfile is restarted to see it.
caddy_take() {
  if docker exec caddy cat /etc/caddy/Caddyfile 2>/dev/null | cmp -s - "$A/caddy/Caddyfile"; then
    docker exec caddy caddy reload --force --config /etc/caddy/Caddyfile --adapter caddyfile > "$STATE/caddy-validate.log" 2>&1
  else
    docker restart caddy > "$STATE/caddy-validate.log" 2>&1 && sleep 3 && docker exec caddy wget -q -T 3 -O /dev/null http://127.0.0.1:2019/config/ >> "$STATE/caddy-validate.log" 2>&1
  fi
}

# caddy_install_site <slug> <file>: validated by the running Caddy before it is kept; a refused file is put back
caddy_install_site() {
  local s="$1" src="$2" dst="$A/caddy/sites/$1.caddy" prev=""
  install -d -m 755 "$A/caddy/sites"
  caddy_lock
  [ -f "$dst" ] && { prev=$(mktemp); cp -p "$dst" "$prev"; }
  install -m 644 "$src" "$dst"
  if docker exec caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile > "$STATE/caddy-validate.log" 2>&1 &&
     docker exec caddy caddy reload --force --config /etc/caddy/Caddyfile --adapter caddyfile >> "$STATE/caddy-validate.log" 2>&1; then
    [ -n "$prev" ] && rm -f "$prev"; say "Caddy serves sites/$s.caddy"; return 0
  fi
  if [ -n "$prev" ]; then mv "$prev" "$dst"; else rm -f "$dst"; fi
  say "Caddy refused sites/$s.caddy: $(caddy_errors)"; return 1
}

# site_domain <slug>: the domain the site file is written for (the business's compose .env, else the registry)
site_domain() {
  local d=""
  if [ "$1" = hub ]; then d="${ALMASH_HUB_DOMAIN:-}"; else d=$(env_get "$(compose_dir "$1")/.env" DOMAIN 2>/dev/null || true); fi
  [ -n "$d" ] || d=$(reg_get "$1" domain 2>/dev/null || true)
  echo "${d:-$1.invalid}"
}

# site_render <slug> <out> [source]: the repository's own site file (source) or the template, with __SLUG__ and
# __DOMAIN__ filled in, the app's own catch-all left out when the server has one, the api block left out for a business without Auth, REST or Storage, and a `tls` line for
# every site an installed Cloudflare Origin CA certificate covers (lib/tls.sh)
site_render() {
  local s="$1" out="$2" src="${3:-}" domain tmpl=biz
  [ "$s" = hub ] && tmpl=hub
  [ -n "$src" ] || src="$SHARE/caddy/sites/$tmpl.caddy.tmpl"
  domain=$(site_domain "$s")
  sed -e "s/__SLUG__/$s/g" -e "s/__DOMAIN__/$domain/g" "$src" > "$out"
  if ! { reg_has_service "$s" auth || reg_has_service "$s" rest || reg_has_service "$s" storage; }; then
    # no Supabase services: the api.<domain> block is left out
    sed -i '/^# api-begin/,/^# api-end/d' "$out"
  fi
  if owns_catch_all "$A/caddy/Caddyfile"; then strip_catch_all "$out"; fi
  site_tls "$out"
}

# in_net <slug> <wget args>: a request from inside the business's network (Caddy is on every network)
in_net() { shift; docker exec caddy wget -q -T 10 "$@"; }

# verify_live <slug> <tag> <pages-file>: health, schema, key pages and headers; the signed internal health call
verify_live() {
  local s="$1" tag="$2" pages="$3" h ver schema dbs p hdr host i problems=()
  h=$(in_net "$s" -O - "http://$s-web:3000/api/health" 2>/dev/null || true)
  ver=$(jq -r '.version // empty' <<<"$h" 2>/dev/null || true)
  schema=$(jq -r '.schema // empty' <<<"$h" 2>/dev/null || true); dbs=$(jq -r '.db_schema // empty' <<<"$h" 2>/dev/null || true)
  [ -n "$h" ] || problems+=("/api/health does not answer")
  [ -z "$h" ] || [ "$ver" = "$tag" ] || [ "${ver:0:12}" = "${tag:0:12}" ] || problems+=("/api/health version is '$ver', not $tag")
  [ -z "$h" ] || [ "$((10#${schema:-0}))" = "$((10#${dbs:--1}))" ] || problems+=("schema $schema but database at $dbs")
  while IFS= read -r p; do
    p="${p%%#*}"; p=$(echo "$p" | tr -d '[:space:]'); [ -n "$p" ] || continue
    # one slow answer is not a broken page (Ajar, Jan 1: a good release was taken back): three tries, and only a page that fails all three counts
    for i in 1 2 3; do hdr=$(docker exec caddy wget -S -q -T 10 -O /dev/null "http://$s-web:3000$p" 2>&1 || true); grep -q ' 200 ' <<<"$hdr" && break; sleep 3; done
    grep -q ' 200 ' <<<"$hdr" || problems+=("$p: not 200")
    grep -qi 'x-content-type-options' <<<"$hdr" || problems+=("$p: no x-content-type-options")
    grep -qi 'content-security-policy' <<<"$hdr" || problems+=("$p: no content-security-policy")
  done < <(if [ -f "$pages" ]; then cat "$pages"; else echo /; fi)
  # the public hostname, once its DNS reaches this server
  host=$(env_get "$(compose_dir "$s")/.env" DOMAIN 2>/dev/null || true)
  if [ -n "$host" ] && [[ "$host" != *.invalid ]] && getent hosts "$host" > /dev/null 2>&1; then
    curl -fsS -m 10 --resolve "$host:443:127.0.0.1" "https://$host/api/health" > /dev/null 2>&1 ||
      say "note: https://$host/api/health through Caddy did not answer (certificate or DNS not ready?)"
  fi
  # the hub's signed call (spec 7.1), when the hub's secret for this business exists
  local secret key ts sig
  secret=$(env_get "$(env_file hub)" "HUB_TO_$(echo "$s" | tr '[:lower:]' '[:upper:]')_SECRET")
  key=$(env_get "$(env_file hub)" "HUB_TO_$(echo "$s" | tr '[:lower:]' '[:upper:]')_KEY_ID")
  if [ -n "$secret" ] && [ "$s" != hub ]; then
    ts=$(date +%s)
    sig=$(printf '%s\n%s\n%s\n%s' "$ts" GET /internal/v1/health "$(printf '' | sha256sum | cut -d' ' -f1)" | openssl dgst -sha256 -hmac "$secret" | awk '{print $NF}')
    in_net "$s" -O /dev/null --header "x-almash-key: $key" --header "x-almash-timestamp: $ts" \
      --header "x-almash-signature: v1=$sig" "http://$s-web:3000/internal/v1/health" 2>/dev/null || problems+=("signed /internal/v1/health refused")
  fi
  if [ "${#problems[@]}" -gt 0 ]; then printf '[almash] verify: %s\n' "${problems[@]}" >&2; return 1; fi
  say "$s: verified (version $ver, schema $schema)"
}

prune_images() {
  local s="$1" keep_tags pinned t f
  # Never prune the running image or the one recorded as previous: rollback needs both, whatever else was uploaded since.
  pinned=$(cat "$STATE/web-$s.tag" "$STATE/web-$s.previous" 2>/dev/null || true)
  # the newest three archives (and bundles); the image tags they hold stay loaded
  find "$A/images/$s" -maxdepth 1 -name "$s-*.tar.zst" -printf '%T@ %p\n' | sort -rn | tail -n +4 | cut -d' ' -f2- |
    while read -r f; do
      t=${f##*/"$s"-}; t=${t%.tar.zst}
      grep -qxF "$t" <<<"$pinned" && continue
      rm -rf "$f" "${f%.tar.zst}.bundle"
    done
  keep_tags=$( { find "$A/images/$s" -maxdepth 1 -name "$s-*.tar.zst" -printf '%f\n' | sed -e "s/^$s-//" -e 's/\.tar\.zst$//'; echo "$pinned"; } )
  docker images "$(web_image "$s")" --format '{{.Tag}}' | while read -r t; do
    grep -qxF "$t" <<<"$keep_tags" || docker rmi "$(web_image "$s"):$t" > /dev/null 2>&1 || true
  done
}

cmd_deploy() {
  local s="${1:-}" archive="${2:-}" bundle="" tag loaded prev t0
  reg_check "$s"; shift 2 || die "usage: almash deploy <slug> <image.tar.zst> [--bundle dir]"
  while [ $# -gt 0 ]; do case "$1" in --bundle) bundle="$2"; shift 2 ;; *) die "deploy: unknown $1" ;; esac; done
  archive=$(readlink -f "$archive"); [[ "$archive" == "$A/images/$s/"*.tar.zst ]] && [ -f "$archive" ] ||
    die "the archive must be a file in $A/images/$s/ ending .tar.zst"
  [ -n "$bundle" ] || bundle="${archive%.tar.zst}.bundle"
  [ -d "$bundle" ] || bundle=""
  deploy_lock "$s"; t0=$(date +%s)
  need zstd
  # 1. the image
  loaded=$(zstd -dc "$archive" | docker load | sed -n 's/^Loaded image: //p' | tail -n 1)
  [[ "$loaded" == "$(web_image "$s"):"* ]] || die "the archive holds '$loaded', expected $(web_image "$s"):<commit>"
  tag="${loaded##*:}"
  prev=$(cat "$STATE/web-$s.tag" 2>/dev/null || true)
  # 2. third-party settings from the deploy (never the server-made ones)
  if [ -n "$bundle" ] && [ -f "$bundle/env.add" ]; then
    local k v
    while IFS= read -r line; do
      [[ "$line" =~ ^([A-Z][A-Z0-9_]*)=\'?([^\']*)\'?$ ]] || continue
      k="${BASH_REMATCH[1]}"; v="${BASH_REMATCH[2]}"
      if [[ "$k" =~ $SERVER_KEYS_RE ]] && [ -n "$(env_get "$(env_file "$s")" "$k")" ]; then say "env.add: $k is made on the server; kept"; continue; fi
      env_set "$(env_file "$s")" "$k" "$v"
    done < "$bundle/env.add"
    rm -f "$bundle/env.add"
  fi
  # 2a. the paid AI API (REQ-086): one shared file on the server, /opt/almash/state/ai.env (AI_API_KEY, CLOUDFLARE_ACCOUNT_ID or AI_API_BASE,
  #     optional AI_TEXT_MODEL, AI_VISION_MODEL), applied to every business that does not set its own value. The owner pastes the key once.
  if [ -f "$STATE/ai.env" ]; then
    local ak av
    for ak in AI_API_KEY AI_API_BASE CLOUDFLARE_ACCOUNT_ID AI_TEXT_MODEL AI_VISION_MODEL; do
      [ -n "$(env_get "$(env_file "$s")" "$ak")" ] || { av=$(env_get "$STATE/ai.env" "$ak"); [ -z "$av" ] || env_set "$(env_file "$s")" "$ak" "$av"; }
    done
  fi
  # 2a2. Amazon SES (REQ-093): one shared file, /opt/almash/state/ses.env (AWS_SES_ACCESS_KEY_ID, AWS_SES_SECRET_ACCESS_KEY, AWS_SES_REGION,
  #      AWS_SES_CONFIGURATION_SET, optional SES_SNS_TOPIC_ARN), applied to every business that does not set its own value.
  if [ -f "$STATE/ses.env" ]; then
    local sk sv
    for sk in AWS_SES_ACCESS_KEY_ID AWS_SES_SECRET_ACCESS_KEY AWS_SES_REGION AWS_SES_CONFIGURATION_SET SES_SNS_TOPIC_ARN; do
      [ -n "$(env_get "$(env_file "$s")" "$sk")" ] || { sv=$(env_get "$STATE/ses.env" "$sk"); [ -z "$sv" ] || env_set "$(env_file "$s")" "$sk" "$sv"; }
    done
  fi
  # 3. restore point: config backup and a fresh dump of this database
  backup_config || say "config backup failed (deploy continues; the nightly one retries)"
  ( trap cleanup_all EXIT; backup_one "$s" ) || die "the pre-deploy dump of $s failed: nothing was changed"
  # 4. drift check, then migrations (a failure stops here with the old app serving)
  if [ -n "$bundle" ] && [ -d "$bundle/db/migrations" ]; then
    cmd_db_drift "$s" "$bundle/db" || { job_run deploy "$s" failed "{\"tag\":\"$tag\",\"stage\":\"drift\"}"; die "drift: the live database differs from its migrations; nothing was deployed"; }
    ALMASH_ACTOR="deploy:$tag" cmd_migrate "$s" "$bundle/db" > /dev/null || die "migration failed; the old image keeps serving"
  fi
  # 5. the new container beside the old, then the switch
  db_storage_rights "$s" || say "WARNING: the rights of the site's storage could not be set (almash db storage-rights)"
  if ! web_start "$s" "$tag"; then
    job_run deploy "$s" failed "{\"tag\":\"$tag\",\"stage\":\"health\"}"
    die "the new image did not become healthy; the old one keeps serving"
  fi
  [ -n "$prev" ] && [ "$prev" != "$tag" ] && echo "$prev" > "$STATE/web-$s.previous"
  echo "$tag" > "$STATE/web-$s.tag"
  # 6. Caddy's site file
  local site; site=$(mktemp); CLEANUP_DIRS+=("$site")
  if [ -n "$bundle" ] && [ -f "$bundle/site.caddy" ]; then site_render "$s" "$site" "$bundle/site.caddy"; else site_render "$s" "$site"; fi
  caddy_install_site "$s" "$site" || say "the site file was refused; Caddy keeps the previous one"
  # 7. verify, or roll back by itself
  if ! verify_live "$s" "$tag" "${bundle:+$bundle/pages.txt}"; then
    job_run deploy "$s" failed "{\"tag\":\"$tag\",\"stage\":\"verify\"}"
    if [ -n "$prev" ]; then say "verification failed: rolling back to $prev"; cmd_rollback "$s" || true; fi
    die "deploy of $tag failed verification"
  fi
  prune_images "$s"
  job_run deploy "$s" ok "{\"tag\":\"$tag\",\"previous\":\"${prev:-}\",\"seconds\":$(( $(date +%s) - t0 ))}"
  say "$s: $tag deployed in $(( $(date +%s) - t0 ))s"
}

cmd_rollback() {
  local s="${1:-}" prev cur
  reg_check "$s"
  deploy_lock "$s"
  prev=$(cat "$STATE/web-$s.previous" 2>/dev/null || true); cur=$(cat "$STATE/web-$s.tag" 2>/dev/null || true)
  [ -n "$prev" ] || die "no previous version of $s is recorded"
  docker image inspect "$(web_image "$s"):$prev" > /dev/null 2>&1 || die "$(web_image "$s"):$prev is no longer on this server"
  web_start "$s" "$prev" || die "the previous image did not become healthy either; $(web_color "$s") keeps serving"
  echo "$prev" > "$STATE/web-$s.tag"; [ -n "$cur" ] && echo "$cur" > "$STATE/web-$s.previous"
  job_run rollback "$s" ok "{\"to\":\"$prev\",\"from\":\"${cur:-}\"}"
  say "$s rolled back to $prev (the schema stays: migrations are backward compatible by rule)"
}
