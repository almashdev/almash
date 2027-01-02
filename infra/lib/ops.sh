# shellcheck shell=bash
# almash up | net | secret | report | health (spec 1.5, 2.2, 2.3, 10.2, 11). Sourced by bin/almash.

# ---------------------------------------------------------------- networks (spec 2.2)
cmd_net() {
  local s name subnet have
  for s in $(reg_slugs); do
    name="net-$s"; subnet=$(reg_subnet "$s")
    have=$(docker network inspect -f '{{range .IPAM.Config}}{{.Subnet}}{{end}}' "$name" 2>/dev/null || true)
    if [ -z "$have" ]; then
      docker network create --driver bridge --subnet "$subnet" --label almash.slug="$s" "$name" > /dev/null
      say "network $name $subnet created"
    elif [ "$have" != "$subnet" ]; then
      die "network $name has subnet $have, expected $subnet (remove it with every container off it, then run again)"
    fi
  done
}

# ---------------------------------------------------------------- secrets (spec 10.2)
# almash secret new <file>/<NAME> [--bytes N] [--base64] [--rotate]: 32 random bytes (hex, or base64 with --base64) into env/<file>.env, mode 0600.
# Kept when it exists; --rotate keeps the old value as <NAME>_PREVIOUS (receivers accept both during a rotation).
cmd_secret() {
  local sub="${1:-}" target="${2:-}" bytes=32 rotate="" b64="" file name f old
  [ "$sub" = new ] || die "usage: almash secret new <file>/<NAME> [--bytes N] [--rotate]"
  shift 2 || true
  while [ $# -gt 0 ]; do case "$1" in --bytes) bytes="$2"; shift 2 ;; --rotate) rotate=1; shift ;; --base64) b64=1; shift ;; *) die "secret: unknown $1" ;; esac; done
  file="${target%%/*}"; name="${target#*/}"
  [[ "$file" =~ ^[a-z0-9][a-z0-9-]{0,40}$ ]] && [[ "$name" =~ ^[A-Z][A-Z0-9_]{1,60}$ ]] && [ "$file/$name" = "$target" ] ||
    die "secret: give <file>/<NAME>, e.g. zillions/HUB_TO_BIZ_SECRET"
  [[ "$bytes" =~ ^[0-9]+$ ]] && [ "$bytes" -ge 16 ] && [ "$bytes" -le 128 ] || die "secret: --bytes 16 to 128"
  f=$(env_file "$file"); old=$(env_get "$f" "$name")
  if [ -n "$old" ] && [ -z "$rotate" ]; then say "$file/$name exists; kept (use --rotate to replace it)"; return 0; fi
  [ -n "$old" ] && env_set "$f" "${name}_PREVIOUS" "$old"
  if [ -n "$b64" ]; then env_set "$f" "$name" "$(openssl rand -base64 "$bytes" | tr -d '\n')"; else env_set "$f" "$name" "$(rand_hex "$bytes")"; fi
  say "$file/$name $([ -n "$old" ] && echo rotated || echo made) (not shown); restart what reads env/$file.env"
}

# ---------------------------------------------------------------- compose projects
# compose_dir <project>: pg, edge, hub or a business slug
compose_dir() {
  case "$1" in pg | edge | hub) echo "$A/compose/$1" ;; *) echo "$A/compose/biz/$1" ;; esac
}
compose_project() { # <project> <compose args...>
  local p="$1" d; shift; d=$(compose_dir "$p")
  [ -f "$d/docker-compose.yml" ] || die "no compose file for $p in $d (almash up $p)"
  docker compose --project-directory "$d" -f "$d/docker-compose.yml" "$@"
}

# biz_render <slug>: compose/biz/<slug>/docker-compose.yml from the template, and its .env (non-secret settings)
biz_render() {
  local s="$1" d profiles svc domain
  d=$(compose_dir "$s"); install -d -m 755 "$d"
  install -m 644 "$SHARE/compose/biz/docker-compose.yml" "$d/docker-compose.yml"
  profiles=""; for svc in auth rest storage; do reg_has_service "$s" "$svc" && profiles="$profiles,$svc"; done
  [ -f "$d/.env" ] || : > "$d/.env"
  chmod 644 "$d/.env"
  domain=$(env_get "$d/.env" DOMAIN)
  env_set "$d/.env" SLUG "$s"
  env_set "$d/.env" COMPOSE_PROFILES "${profiles#,}"
  # the registry's domain unless `almash up <slug> --domain` set another; .invalid only when neither exists
  [ -n "$domain" ] || domain=$(reg_get "$s" domain 2>/dev/null || true)
  [ -n "$domain" ] || domain="$s.invalid"
  env_set "$d/.env" DOMAIN "$domain"
  [ -n "$(env_get "$d/.env" SITE_URL)" ] || env_set "$d/.env" SITE_URL "https://$domain"
  [ -n "$(env_get "$d/.env" API_EXTERNAL_URL)" ] || env_set "$d/.env" API_EXTERNAL_URL "https://api.$domain"
  chmod 644 "$d/.env"
  [ -f "$(env_file "$s")" ] || { : > "$(env_file "$s")"; chmod 600 "$(env_file "$s")"; }
  [ -f "$(env_file "$s-supabase")" ] || { : > "$(env_file "$s-supabase")"; chmod 600 "$(env_file "$s-supabase")"; }
  [ -f "$(env_file "$s-auth")" ] || { : > "$(env_file "$s-auth")"; chmod 600 "$(env_file "$s-auth")"; }
  install -d -m 755 "$A/data/copies/$s"
  chown 1000:1000 "$A/data/copies/$s" 2>/dev/null || true   # the node user in node:22-bookworm-slim
  install -d -m 750 "$A/data/storage/$s"
  install -d -m 700 "$(files_dir "$s")"; chown 1000:1000 "$(files_dir "$s")" 2>/dev/null || true
}

# files_dir <slug>: the uploaded files of a site on this server (/data/files in its web container)
files_dir() { echo "$A/data/storage/$1/site"; }

# files_inside <container>: the folders of uploaded files that stand inside a web container, where a release would remove them
# (/data/files is on the server already)
files_inside() { docker exec "$1" sh -c 'for d in /tmp/*-files "$PWD/.data/files" "$PWD/var/storage" "$STORAGE_DIR" "$LOCAL_FILES_DIR"; do case "$d" in ""|/data/files) ;; *) [ -d "$d" ] && echo "$d" ;; esac; done | sort -u'; }

# files_keep <slug> <container>: copies those folders to the server's own; the names are random, so nothing is written over
files_keep() {
  local s="$1" c="$2" d dirs
  docker inspect "$c" > /dev/null 2>&1 || return 0
  [ "$(docker inspect -f '{{.State.Running}}' "$c")" = true ] || return 0
  dirs=$(files_inside "$c") || return 1
  while IFS= read -r d; do
    [ -n "$d" ] || continue
    docker cp "$c:$d/." "$(files_dir "$s")/" > /dev/null || return 1
  done <<<"$dirs"
  chown -R 1000:1000 "$(files_dir "$s")"
}

# files_probe <container> put|take: proves that uploads outlive a release. put writes a small file where the old container
# keeps its uploads (inside it, for one started before the server's folder); take reads it as the new one, then removes it
files_probe() {
  if [ "$2" = put ]; then docker exec "$1" sh -c 'd=${LOCAL_FILES_DIR:-/tmp/release-files}; mkdir -p "$d" && echo kept > "$d/release-check.txt"'
  else docker exec "$1" sh -c '[ "$STORAGE_DIR" = "$LOCAL_FILES_DIR" ] && [ "$(cat "$STORAGE_DIR/release-check.txt")" = kept ] && rm "$STORAGE_DIR/release-check.txt"'; fi
}

# web_color <project>: the colour serving now (blue, green or empty)
web_color() { cat "$STATE/web-$1.color" 2>/dev/null || true; }

# almash down ai: removes the server's own language model (REQ-086, owner Dec 6 and 11): the container, its volume data,
# the image, the warm-up unit, the state marker and the LLM_URL / LLM_MODEL lines the deploy once wrote into each app env.
# Safe to run again; it never touches a database or a site.
cmd_down() {
  [ "${1:-}" = ai ] || die "usage: almash down ai"
  local f
  systemctl stop almash-ai-warm 2> /dev/null || true
  docker rm -f almash-llm > /dev/null 2>&1 || true
  docker images --format '{{.Repository}}:{{.Tag}} {{.ID}}' | awk '/ollama/ {print $2}' | sort -u | xargs -r docker rmi -f > /dev/null 2>&1 || true
  rm -rf "$A/data/ai" "$A/compose/ai" "$STATE/ai" "$STATE/ai.on"
  for f in "$A"/env/*.env; do
    [ -f "$f" ] || continue
    if [ "$(env_get "$f" LLM_URL)" = "http://almash-llm:11434" ]; then sed -i '/^LLM_URL=/d;/^LLM_MODEL=/d' "$f"; fi
  done
  say "ai: the local model is removed"
}

pg_first_start() { [ ! -f "$A/data/pg/PG_VERSION" ]; }

cmd_up() {
  local p="${1:-}" color svc=() s
  [ -n "$p" ] || die "usage: almash up <pg|edge|hub|slug> [--domain example.com]"
  stack_lock
  case "$p" in
    ai) die "the local model is removed (REQ-086): every business uses the paid API through the kit adapter" ;;
    pg)
      cmd_net
      install -d -m 700 "$A/data/pg" "$B/wal-spool"
      install -d -m 755 "$B/flag"   # read by the postgres user inside the container
      install -d -m 755 "$A/data/pg-conf" "$A/run" "$A/run/pg-socket"
      ensure_secret "$(env_file pg)" POSTGRES_PASSWORD 32
      db_hba
      if pg_first_start; then
        # First start: the image's init scripts run under its own pg_hba.conf, then ours takes over (below)
        env_set "$(compose_dir pg)/.env" PG_HBA_FILE /etc/postgresql/pg_hba.conf
        chmod 644 "$(compose_dir pg)/.env"
        compose_project pg up -d --wait --wait-timeout 600
      fi
      env_set "$(compose_dir pg)/.env" PG_HBA_FILE /etc/almash/pg_hba.conf
      chmod 644 "$(compose_dir pg)/.env"
      compose_project pg up -d --wait --wait-timeout 600
      local uid; uid=$(docker exec "$PG_CONTAINER" id -u postgres)
      chown "$uid" "$B/wal-spool" "$A/run/pg-socket"
      db_hba ;;
    edge)
      cmd_net
      install -d -m 755 "$A/caddy" "$A/caddy/sites" "$A/data/caddy" "$A/tiles"
      edge_cloudflare_ranges
      [ -f "$A/caddy/Caddyfile" ] || install -m 644 "$SHARE/caddy/Caddyfile" "$A/caddy/Caddyfile"
      env_set "$A/compose/edge/.env" HOSTS_REV "$(sha256sum "$SHARE/hosts/server.mjs" | cut -c1-12)"; chmod 644 "$A/compose/edge/.env"
      # almash-hosts answers before the Caddyfile that asks it is live
      compose_project edge up -d --wait --wait-timeout 120
      caddy_apply_global || die "edge: Caddy keeps its previous Caddyfile" ;;
    hub)
      cmd_net
      color=$(web_color hub); [ -n "$color" ] && svc=("web-$color")
      [ "${#svc[@]}" -gt 0 ] || { say "hub: no image deployed yet (almash deploy hub ...)"; return 0; }
      compose_project hub up -d --wait --wait-timeout 120 "${svc[@]}" ;;
    *)
      reg_check "$p"; [ "$(reg_get "$p" kind)" = biz ] || die "$p is not a business"
      if [ "${2:-}" = --domain ]; then
        [[ "${3:-}" =~ ^[a-z0-9.-]+\.[a-z]{2,}$ ]] || die "--domain: a domain name"
        install -d -m 755 "$(compose_dir "$p")"; touch "$(compose_dir "$p")/.env"
        env_set "$(compose_dir "$p")/.env" DOMAIN "$3"
        env_set "$(compose_dir "$p")/.env" SITE_URL "https://$3"
        env_set "$(compose_dir "$p")/.env" API_EXTERNAL_URL "https://api.$3"
      fi
      ensure_field_key "$p"
      cmd_net
      biz_render "$p"
      color=$(web_color "$p"); [ -n "$color" ] && svc=("web-$color")
      # this can start the web container anew: what stands inside it is copied out first
      [ -z "$color" ] || files_keep "$p" "$p-web-$color" || say "$p: nothing could be copied out of $p-web-$color"
      for s in auth rest storage; do reg_has_service "$p" "$s" && svc+=("$s"); done
      [ "${#svc[@]}" -gt 0 ] || { say "$p: nothing to start yet (no image deployed, no Supabase services)"; return 0; }
      compose_project "$p" up -d --wait --wait-timeout 180 "${svc[@]}" ;;
  esac
  say "$p is up"
}

# Cloudflare's published ranges (spec 9): Caddy trusts the visitor headers only from them. Read now; the last good
# list is kept when Cloudflare cannot be reached.
edge_cloudflare_ranges() {
  local env="$A/compose/edge/.env" v4 v6
  v4=$(curl -fsS -m 15 https://www.cloudflare.com/ips-v4 2>/dev/null | tr '\n' ' ' || true)
  v6=$(curl -fsS -m 15 https://www.cloudflare.com/ips-v6 2>/dev/null | tr '\n' ' ' || true)
  if [[ "$v4" =~ ^([0-9./]+[[:space:]]*)+$ ]] && [ -n "$v6" ]; then
    touch "$env"; env_set "$env" CF_RANGES "$(echo "$v4 $v6" | tr -s ' ' | sed 's/ $//')"; chmod 644 "$env"
  elif [ -z "$(env_get "$env" CF_RANGES)" ]; then
    die "Cloudflare's address ranges could not be read and none are stored"
  else
    say "Cloudflare's ranges not reachable; keeping the stored list"
  fi
}

# ---------------------------------------------------------------- report (spec 1.5, 11)
cmd_report() {
  local mem_total mem_avail mem_pct disk_pct s db cores
  mem_total=$(awk '/MemTotal/ {print $2}' /proc/meminfo); mem_avail=$(awk '/MemAvailable/ {print $2}' /proc/meminfo)
  mem_pct=$(( (mem_total - mem_avail) * 100 / mem_total ))
  disk_pct=$(df --output=pcent "$A" | tail -n 1 | tr -dc 0-9)
  cores=$(nproc)
  echo "== server $(hostname) $(date -u +%FT%TZ)"
  echo "memory in use (without page cache): ${mem_pct}% of $(( mem_total / 1024 / 1024 )) GB"
  echo "load (1/5/15 min): $(cut -d' ' -f1-3 /proc/loadavg) on $cores cores"
  echo "disk: ${disk_pct}% used ($(df -h --output=used,size "$A" | tail -n 1 | tr -s ' '))"
  echo; echo "== containers"
  docker stats --no-stream --format 'table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.MemPerc}}' 2>/dev/null || echo "docker not reachable"
  echo; echo "== connections per database"
  pg_super postgres -At -F' ' -c "select rpad(coalesce(datname, '(none)'), 16), count(*) from pg_stat_activity group by 1 order by 2 desc" || true
  pg_super postgres -At -c "select 'total ' || count(*) || ' of ' || current_setting('max_connections') ||
    case when count(*) > 180 then '  (above 180: add PgBouncer if this holds for a day)' else '' end from pg_stat_activity" || true
  echo; echo "== query time per database (pg_stat_statements)"
  local share
  share=$(pg_super postgres -At -F' ' -c "select d.datname, round(100 * sum(s.total_exec_time) / nullif(sum(sum(s.total_exec_time)) over (), 0))
    from extensions.pg_stat_statements s join pg_database d on d.oid = s.dbid group by 1 order by 2 desc" 2>/dev/null ||
    pg_super postgres -At -F' ' -c "select d.datname, round(100 * sum(s.total_exec_time) / nullif(sum(sum(s.total_exec_time)) over (), 0))
    from pg_stat_statements s join pg_database d on d.oid = s.dbid group by 1 order by 2 desc" 2>/dev/null || true)
  echo "${share:-pg_stat_statements not available}" | sed 's/$/%/'
  for s in $(reg_slugs); do
    db=$(reg_get "$s" db)
    pg_super postgres -At -c "select 1 from pg_database where datname = '$db'" | grep -q 1 || continue
    echo; echo "== top 5 queries in $db (total time)"
    printf '%s\n' "select round(s.total_exec_time) || ' ms total, ' || s.calls || ' calls, ' || round(s.mean_exec_time::numeric, 1) || ' ms mean'
      || case when s.mean_exec_time > 500 then '  SLOW' else '' end || E'\n    ' || left(regexp_replace(s.query, '\s+', ' ', 'g'), 140)
      from pg_stat_statements s join pg_database d on d.oid = s.dbid where d.datname = '$db'
      order by s.total_exec_time desc limit 5;" | pg_super "$db" -At 2>/dev/null || echo "    (pg_stat_statements not readable here)"
  done
  # one sample a day; a split signal holds when it is above its threshold in each of the last 7 samples (spec 1.5)
  local top_share; top_share=$(echo "$share" | awk 'NR == 1 {print $2 + 0}')
  install -d -m 700 "$STATE"
  local today; today=$(date -u +%F)
  grep -q "\"day\":\"$today\"" "$STATE/report.jsonl" 2>/dev/null ||
    jq -nc --arg day "$today" --argjson m "$mem_pct" --argjson d "$disk_pct" --argjson q "${top_share:-0}" \
      '{day: $day, mem: $m, disk: $d, top_db_share: $q}' >> "$STATE/report.jsonl"
  echo; echo "== split signals (7 days in a row)"
  tail -n 7 "$STATE/report.jsonl" | jq -s -r 'if length < 7 then "not enough days yet (\(length) of 7)" else
    [ (if all(.[]; .mem > 75) then "memory above 75%: move the largest business to a second server" else empty end),
      (if all(.[]; .disk > 70) then "disk above 70%: move file storage to object storage" else empty end),
      (if all(.[]; .top_db_share > 50) then "one database above 50% of query time: move that business" else empty end)
    ] | if length == 0 then "none" else .[] end end'
}

# ---------------------------------------------------------------- health (spec 11; almash-health.timer, every 2 min)
# The role agents (infra/server/agents.sh) have their key, nobody stopped them by hand and no academy or single round runs in their place.
agents_expected() { grep -qs '^ALMASH_ANTHROPIC_KEY=.' "$A/agents/agents.env" && [ ! -e "$A/agents/stopped" ] && [ -z "$(find "$A/agents" -maxdepth 1 -name busy -mmin -240)" ]; }
# Their loop writes a time each round and at each run (agents/agent.mjs). One run takes 20 minutes at most and may start twice.
agents_watch() {
  local f="$STATE/agents/alive" age
  [ -f "$f" ] || return 0
  age=$(( ($(date +%s) - $(stat -c %Y "$f")) / 60 ))
  if [ "$age" -lt 45 ]; then okay "agents at work ${age}m ago"; else fault agents-stale "the role agents last worked ${age} minutes ago"; fi
}
# REQ-145: each business by itself. Every agent leaves a mark when it could ask for work (site reached, switched on, trained); a mark older than
# an hour is an agent that stopped while the loop goes on. The names come from the keys. An agent with no mark was never switched on (REQ-162): it
# is named, and no fault. From its first switch on it has one.
agents_watch_each() {
  local d="$STATE/agents/seen" who biz n
  [ -d "$d" ] || return 0 # an older runner leaves no marks
  local -A stopped=() seen=() new=()
  while read -r who; do
    biz="${who%%-*}"; seen[$biz]=1
    if [ ! -e "$d/$who" ]; then new[$biz]="${new[$biz]:-} ${who#*-}"
    elif [ -n "$(find "$d/$who" -mmin +60)" ]; then stopped[$biz]="${stopped[$biz]:-} ${who#*-}"; fi
  done < <(sed -n 's/^ALMASH_KEY_\([A-Z_]*\)=..*/hub-\1/p; s/^ALMASH_SITEKEY_\([A-Z]*\)__\([A-Z_]*\)=..*/\1-\2/p' "$A/agents/agents.env" | tr '[:upper:]' '[:lower:]')
  for biz in "${!seen[@]}"; do
    if [ -n "${stopped[$biz]:-}" ]; then fault "agents-stopped-$biz" "these agents of $biz have taken no work for over an hour (site down, errors, switched off or not trained):${stopped[$biz]}"
    else okay "agents of $biz${new[$biz]:+, not switched on yet:${new[$biz]}}"; fi
  done
  n="$(cat "$d/_model" 2>/dev/null || echo 0)"
  if [[ "$n" =~ ^[0-9]+$ ]] && [ "$n" -ge 2 ]; then fault agents-model "the last $n runs of the agents failed (key, credit or the model's service)"; fi
}

# The memory of one website against its limit, in percent: what its program holds, without the files the system keeps ready.
web_memory_pct() { # web_memory_pct <container>
  docker stats --no-stream --format '{{.MemPerc}}' "$1" 2>/dev/null | tr -dc '0-9.' | cut -d. -f1 || true
}
# How often this website's program ended for lack of memory, and who ended it. Counts only, for a public log.
web_memory_ends() { # web_memory_ends <container>
  local id; id=$(docker inspect -f '{{.Id}}' "$1" 2>/dev/null) || { echo "unknown, no such container"; return 0; }
  echo "$(docker logs "$1" 2>&1 | grep -c 'JavaScript heap out of memory' || true) times by the program itself, $(journalctl -k --since '-14 days' --no-pager 2>/dev/null | grep 'oom-kill' | grep -c "$id" || true) times by the server, last end $(docker inspect -f '{{.State.FinishedAt}}' "$1")"
}
# A website whose program ended starts again by itself, so nothing looks broken a minute later: the count of its restarts is
# kept, and each new one is told for an hour (REQ-049, REQ-074).
web_restarts() { # web_restarts <slug> <container>: "<new ones in the last hour>"
  local f="$STATE/restarts/$1" now was d
  now=$(docker inspect -f '{{.Id}} {{.RestartCount}}' "$2" 2>/dev/null) || { echo 0; return 0; }
  install -d -m 700 "$STATE/restarts"
  was=$(cut -d' ' -f1,2 "$f" 2>/dev/null || true)
  if [ "$was" != "$now" ]; then
    if [ -z "$was" ]; then echo "$now 0" > "$f"   # the first look: nobody knows when the restarts so far were
    else
      # a new container (a release) and one restarted by hand start their count again
      d=$(( ${now##* } - ${was##* } )); if [ "${was%% *}" != "${now%% *}" ] || [ "$d" -lt 0 ]; then d=${now##* }; fi
      echo "$now $d" > "$f"
    fi
  fi
  if [ -n "$(find "$f" -mmin -60)" ]; then cut -d' ' -f3 "$f"; else echo 0; fi
}

# REQ-160: a site near its limit, told while it still answers. One line "<slug>|<what is happening>" for each business that is, or
# one line for the whole server when that is what runs out. "?<slug>|" and "?all|" say that it could not be seen. The limits, and why, are in docs/server/RUNBOOK.md, "Strain".
#   the server    80% of max_connections in use
#   a business    its website keeps 80% of its open database connections busy (6 or more; 80% of DB_POOL where that is set), or 4 of
#                 its queries have run or waited over 3 seconds, or its database has 90% of the connections it may have at work, or
#                 refused a new one. Idle connections do not count: a healthy site keeps some, and the pools together may hold more
#                 than a small limit allows
#   a website     answers /healthz, but takes over 3 seconds
strain_look() { # strain_look <how far back refused connections count: 2m, 10s>
  local rows times refused s db most used open busy slow work no ms need why
  rows=$(PGCONNECT_TIMEOUT=10 pg_super postgres -At -F' ' <<'SQL' 2>/dev/null || true
set statement_timeout = '10s';
select '*', current_setting('max_connections'), count(*), 0, 0, 0, 0 from pg_stat_activity where backend_type = 'client backend'
union all
select d.datname, d.datconnlimit::text, count(a.pid), count(a.pid) filter (where a.usename like '%\_app'),
       count(a.pid) filter (where a.usename like '%\_app' and a.state <> 'idle'),
       count(a.pid) filter (where a.usename like '%\_app' and a.state <> 'idle' and clock_timestamp() - a.xact_start > interval '3 seconds'),
       count(a.pid) filter (where a.state <> 'idle')
  from pg_database d left join pg_stat_activity a on a.datid = d.oid and a.backend_type = 'client backend' group by 1, 2;
SQL
  )
  if [ -z "$rows" ]; then echo "?all|"; fi
  read -r most used < <(awk '$1 == "*" {print $2, $3}' <<<"$rows") || true
  if [ "${most:-0}" -gt 0 ] && [ $(( used * 100 )) -ge $(( most * 80 )) ]; then
    echo "server|$used of the $most database connections of the whole server are in use (most by $(grep -v '^\*' <<<"$rows" | sort -k3,3nr | awk 'NR == 1 {print $1}'))"; echo "?all|"; return 0
  fi
  refused=$(docker logs --since "$1" "$PG_CONTAINER" 2>&1 | grep -oE 'too many connections for database "[a-z0-9_]+"' || true)
  times=$(for s in $(reg_slugs); do
    [ -n "$(web_color "$s")" ] || continue
    ( ms=$(date +%s%3N); docker exec caddy wget -q -T 5 -O /dev/null "http://$s-web:3000/healthz" 2>/dev/null && echo "$s $(( $(date +%s%3N) - ms ))" ) &
  done; wait)
  for s in $(reg_slugs); do
    db=$(reg_get "$s" db); why=""
    read -r most used open busy slow work < <(awk -v d="$db" '$1 == d {print $2, $3, $4, $5, $6, $7}' <<<"$rows") || true
    need=$(env_get "$(env_file "$s")" DB_POOL); if [[ "$need" =~ ^[1-9][0-9]*$ ]]; then need=$(( (need * 8 + 9) / 10 )); else need=6; fi
    if [ "${busy:-0}" -ge "$need" ] && [ $(( busy * 10 )) -ge $(( open * 8 )) ]; then why="; $busy of its $open open database connections are busy at once"; fi
    if [ "${slow:-0}" -ge 4 ]; then why="$why; $slow of its database queries have run or waited for over 3 seconds"; fi
    no=$(grep -c "\"$db\"" <<<"$refused" || true)
    if [ "$no" -gt 0 ]; then why="$why; its database has just refused $no new connections, because it has all it may have"
    elif [ "${most:-0}" -gt 0 ] && [ $(( work * 10 )) -ge $(( most * 9 )) ]; then why="$why; $work of the $most connections its database may have are at work"; fi
    ms=$(awk -v s="$s" '$1 == s {print $2}' <<<"$times")
    if [ "${ms:-0}" -gt 3000 ]; then why="$why; its website takes $(( (ms + 500) / 1000 )) seconds to answer"; fi
    if [ -z "$ms" ] && [ -n "$(web_color "$s")" ]; then echo "?$s|"; fi
    # a release runs the old and the new website side by side for a minute: no strain
    if [ -n "$why" ]; then if flock -n "$STATE/deploy-$s.lock" true; then echo "$s|${why#; }"; else echo "?$s|"; fi; fi
  done
}
# What is there at two looks ten seconds apart is a fault; a peak of a moment is not. What the site was doing is kept once (lib/heal.sh).
# An alert that is open stays open while the last look could not see: that is no recovery. Its name goes into `keep` (cmd_health).
strain_watch() {
  local one two s why f
  one=$(strain_look 2m); two=""
  if grep -qv '^?' <<<"${one:-?}"; then sleep "${STRAIN_WAIT:-10}"; two=$(strain_look "${STRAIN_WAIT:-10}s"); else two="$one"; fi
  for f in "$STATE"/alerts/health-strain-*; do
    s="${f##*/health-strain-}"; if grep -qxF -e "?all|" -e "?$s|" <<<"$two"; then keep="${keep}health-strain-$s "; fi
  done
  while IFS='|' read -r s why; do
    case "$s" in "" | "?"*) continue ;; esac
    grep -q "^$s|" <<<"$one" || continue
    # a site that does not answer at all has its own alert; one about its strain that is open stays
    if [[ " ${faults[*]} " == *" healthz-$s|"* ]]; then keep="${keep}health-strain-$s "; continue; fi
    if [ "$s" = server ]; then fault strain-server "All sites still work, but the server is close to its limit: $why. If this stays open for 10 minutes or comes back, have that business checked (docs/server/RUNBOOK.md, Strain)."; continue; fi
    [ -e "$STATE/alerts/health-strain-$s" ] || heal_witness "$s"
    fault "strain-$s" "$s still works, but it is close to its limit: $why. Nothing to do if this clears by itself. If it stays open for 10 minutes or comes back, have $s checked (docs/server/RUNBOOK.md, Strain)."
  done <<<"$two"
  [ -n "$two" ] || okay "no site near its limit"
}

# The health alerts whose fault is gone are cleared. Until Jan 1 2027 each alert's file ended in an extra "_" (the line end of
# echo), so none was ever found again and every alert stayed open in the hub: those files get their right name first.
alerts_clear_gone() { # alerts_clear_gone " <key of a fault now> <key> "
  local f k
  for f in "$STATE"/alerts/*_; do [ ! -e "$f" ] || mv -f "$f" "${f%_}"; done
  for f in "$STATE"/alerts/health-*; do
    [ -e "$f" ] || continue
    k=$(basename "$f"); [[ "$1" == *" $k "* ]] || alert "$k" clear "recovered: ${k#health-}"
  done
}

cmd_health() {
  local quiet="" noalert="" keep="" faults=() oks=0 s c st want=() db f age pct x a n
  # --no-alert: report only (the server-health workflow reads the FAULT lines; the timer's run sends the alerts)
  for a in "$@"; do case "$a" in --quiet) quiet=1 ;; --no-alert) noalert=1 ;; *) die "health: unknown $a" ;; esac; done
  fault() { faults+=("$1|$2"); echo "FAULT $2"; }
  okay() { oks=$((oks + 1)); [ -n "$quiet" ] || echo "ok    $1"; }

  # containers: what should run, from the registry and the deploy state
  want=("$PG_CONTAINER" caddy)
  if grep -q almash-hosts "$A/caddy/Caddyfile" 2>/dev/null; then want+=(almash-hosts); fi
  for s in $(reg_slugs); do
    [ -n "$(web_color "$s")" ] && want+=("$s-web-$(web_color "$s")")
    [ -f "$(compose_dir "$s")/docker-compose.yml" ] || continue
    for c in auth rest storage; do reg_has_service "$s" "$c" && want+=("$s-$c"); done
  done
  if agents_expected; then want+=(almash-agents); agents_watch; agents_watch_each; fi
  for c in "${want[@]}"; do
    st=$(docker inspect -f '{{.State.Status}}/{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$c" 2>/dev/null || echo missing)
    case "$st" in running/healthy | running/none) okay "container $c" ;; *) fault "container-$c" "container $c is $st" ;; esac
  done
  # each app's /healthz through Caddy's networks
  for s in $(reg_slugs); do
    [ -n "$(web_color "$s")" ] || continue
    if docker exec caddy wget -q -T 5 -O /dev/null "http://$s-web:3000/healthz" 2>/dev/null; then okay "$s /healthz"
    else fault "healthz-$s" "$s /healthz does not answer"; fi
    c="$s-web-$(web_color "$s")"; x=$(web_restarts "$s" "$c"); pct=$(web_memory_pct "$c")
    if [ "${x:-0}" -gt 0 ]; then fault "restarted-$s" "the website of $s ended and started again by itself ($x times in the last hour): $(web_memory_ends "$c")"; fi
    if [ "${pct:-0}" -lt 92 ]; then okay "$s memory ${pct:-?}%"; else fault "memory-$s" "the website of $s uses ${pct}% of its memory: it can stop soon"; fi
  done
  # Postgres answers in each database made so far
  for s in $(reg_slugs); do
    [ -n "$(role_password "$s" backup)" ] || continue
    db=$(reg_get "$s" db)
    if [ "$(PGCONNECT_TIMEOUT=10 pg_super "$db" -Atc 'select 1' 2>/dev/null)" = 1 ]; then okay "database $db"
    else fault "db-$s" "database $db does not answer"; fi
  done
  # a site near its limit (REQ-160). Only in the run that sends the alerts: the server-health workflow would tell it a second time
  [ -n "$noalert" ] || strain_watch
  # the minute tick: each deployed business with a TICK_SECRET ran its tick in the last 5 minutes
  for s in $(reg_slugs); do
    if [ "$s" = hub ]; then   # the hub runs its own tick inside its process (hub/src/instrumentation.ts) and records each step
      [ -n "$(web_color hub)" ] || continue
      if ! x=$(PGCONNECT_TIMEOUT=10 pg_super "$(reg_get hub db)" -Atc "select to_regprocedure('app.tick_last()') is not null" 2>/dev/null); then
        fault "tick-stale-hub" "the last run of the hub's minute job could not be read"; continue
      fi
      [ "$x" = t ] || { okay "tick hub (this version keeps no record)"; continue; }
      age=$(PGCONNECT_TIMEOUT=10 pg_super "$(reg_get hub db)" -Atc "select coalesce((extract(epoch from now() - app.tick_last()) / 60)::int, 999)" 2>/dev/null || echo "")
      if [ -z "$age" ]; then fault "tick-stale-hub" "the last run of the hub's minute job could not be read"
      elif [ "$age" -lt 10 ]; then okay "tick hub ${age}m"; else fault "tick-stale-hub" "the minute job of the hub last ran ${age} minutes ago"; fi
      continue
    fi
    [ -n "$(web_color "$s")" ] && [ -n "$(env_get "$(env_file "$s")" TICK_SECRET)" ] || continue
    f="$STATE/tick/$s.last"
    if [ -f "$f" ]; then age=$(( ( $(date +%s) - $(date -d "$(cat "$f")" +%s) ) / 60 )); else age=999; fi
    if [ "$age" -lt 5 ]; then okay "tick $s ${age}m"; else fault "tick-stale-$s" "the minute tick of $s last ran ${age} minutes ago"; fi
  done
  # disk
  pct=$(df --output=pcent "$A" | tail -n 1 | tr -dc 0-9)
  if [ "$pct" -lt 80 ]; then okay "disk ${pct}%"; else fault disk "disk ${pct}% used"; fi
  # WAL archiving: nothing waiting longer than 15 minutes, no failure newer than the last success
  if [ -s "$WALG_ENV" ]; then
    # counted, never cut off with head: with many files waiting head ends first, find is stopped by the closed pipe and the whole
    # health run ended there without a word (Jan 2, exit 141), just when it had something to say
    n=$(find "$B/wal-spool" -maxdepth 1 -type f ! -name '.*' -mmin +15 | wc -l)
    if [ "$n" -gt 0 ]; then fault wal "$n WAL files wait over 15 minutes for the backup"; else okay "WAL pushed"; fi
    st=$(pg_super postgres -Atc "select coalesce(last_failed_time > coalesce(last_archived_time, 'epoch'), false) from pg_stat_archiver" 2>/dev/null || echo f)
    if [ "$st" = t ]; then fault wal-archive "archive_command is failing"; else okay "archive_command"; fi
  else
    fault backup-not-configured "backups are not configured (almash backup configure)"
  fi
  # dumps: under 26 hours old for every database made so far
  for s in $(reg_slugs); do
    [ -n "$(role_password "$s" backup)" ] || continue
    f="$STATE/backup-$s.last"
    if [ -f "$f" ]; then age=$(( ( $(date +%s) - $(date -d "$(cat "$f")" +%s) ) / 3600 )); else age=999; fi
    if [ "$age" -lt 26 ]; then okay "dump $s ${age}h"; else fault "dump-$s" "newest dump of $s is ${age}h old"; fi
  done
  # uploaded files: copied offsite in the last 26 hours, for every business that has a folder of them
  for s in $(reg_slugs biz); do
    [ -s "$WALG_ENV" ] && [ -d "$A/data/storage/$s" ] || continue
    f="$STATE/files-$s.last"
    if [ -f "$f" ]; then age=$(( ( $(date +%s) - $(date -d "$(cat "$f")" +%s) ) / 3600 )); else age=999; fi
    if [ "$age" -lt 26 ]; then okay "files $s ${age}h"; else fault "files-$s" "the newest copy of the uploaded files of $s is ${age}h old"; fi
  done
  # the second copy of the backups, on Google Drive (lib/drive.sh)
  drive_health
  # certificates: over 14 days left on every host Caddy serves
  # (a business whose domain is not pointed here yet has no certificate: a note, so real faults stand out)
  local host end left
  for host in $(caddy_hosts); do
    if ! host_is_live "$host"; then echo "note  $host waits for its domain"; continue; fi
    end=$(echo | timeout 10 openssl s_client -connect 127.0.0.1:443 -servername "$host" 2>/dev/null | openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2) || end=""
    if [ -z "$end" ]; then fault "cert-$host" "no certificate served for $host"; continue; fi
    left=$(( ( $(date -d "$end" +%s) - $(date +%s) ) / 86400 ))
    if [ "$left" -gt 14 ]; then okay "certificate $host ${left}d"; else fault "cert-$host" "certificate of $host ends in ${left} days"; fi
  done
  [ -f /var/run/reboot-required ] && echo "note  a reboot is pending (do it by hand in a quiet hour)"

  # alerts: once per fault, again when it clears (common.sh alert)
  local fk k now_keys=" $keep"
  if [ -n "$noalert" ]; then echo "health: $oks ok, ${#faults[@]} faults"; [ "${#faults[@]}" = 0 ]; return; fi
  for fk in "${faults[@]}"; do k="health-${fk%%|*}"; now_keys="$now_keys$k "; alert "$k" fault "${fk#*|}"; done
  alerts_clear_gone "$now_keys"
  echo "health: $oks ok, ${#faults[@]} faults"
  [ "${#faults[@]}" = 0 ]
}

# host_is_live <host>: does its business have its domain here (server/live)? A host of no known business counts as live.
host_is_live() {
  local s d known=""
  for s in $(reg_slugs); do
    d=$(reg_get "$s" domain)
    [ "$1" = "$d" ] || [[ "$1" == *".$d" ]] || continue
    grep -qxF "$s" "$SHARE/server/live" 2>/dev/null && return 0
    known=1
  done
  [ -z "$known" ]
}

# caddy_hosts: the site addresses in caddy/sites/*.caddy (not wildcards, ports or on-demand catch-alls)
caddy_hosts() {
  local f
  for f in "$A"/caddy/sites/*.caddy; do
    [ -f "$f" ] || continue
    grep -E '^[a-z0-9]' "$f" | grep -E '\{[[:space:]]*$' | sed 's/{[[:space:]]*$//' | tr ',' ' ' | tr -s ' ' '\n' |
      grep -E '^[a-z0-9.-]+\.[a-z]{2,}$' || true
  done | sort -u
}

# ---------------------------------------------------------------- tick (almash-tick.timer, every minute)
# tick_one <slug>: POST the brand's minute tick from inside its network (the secret is read here and never printed).
# Most apps answer on /api/tick, CleanGuys on /api/jobs/tick: the second path is tried when the first is refused.
tick_one() {
  local s="$1" secret out p
  secret=$(env_get "$(env_file "$s")" TICK_SECRET)
  [ -n "$secret" ] || { echo "no TICK_SECRET"; return 2; }
  for p in /api/tick /api/jobs/tick; do
    out=$(docker exec caddy wget -q -T 55 -O - --post-data='' --header "Authorization: Bearer $secret" --header "x-tick-secret: $secret" "http://$s-web:3000$p" 2>/dev/null || true)
    if [ -n "$out" ] && jq -e . >/dev/null 2>&1 <<<"$out"; then
      jq -e '.ok == true' >/dev/null 2>&1 <<<"$out" && return 0
      echo "a job failed: $(jq -c '[.ran[]? | select(.ok == false) | .name]' <<<"$out" 2>/dev/null)"; return 1
    fi
  done
  echo "the tick did not answer"; return 1
}

# cmd_tick: every deployed business, in parallel. A run is "ok" when the app says every job passed or only some job failed
# (the app records and escalates its own job failures); the server alerts when the tick does not answer 3 times in a row.
cmd_tick() {
  local s pids=() slugs=() i res fails
  mkdir -p "$STATE/tick"
  for s in $(reg_slugs); do
    [ "$s" != hub ] || continue   # the hub runs its own tick inside its process
    [ -n "$(web_color "$s")" ] || continue
    [ -n "$(env_get "$(env_file "$s")" TICK_SECRET)" ] || continue
    slugs+=("$s")
    ( tick_one "$s" > "$STATE/tick/$s.out" 2>&1; echo $? > "$STATE/tick/$s.rc" ) &
    pids+=("$!")
  done
  for i in "${!pids[@]}"; do
    wait "${pids[$i]}" || true
    s="${slugs[$i]}"; res=$(cat "$STATE/tick/$s.rc" 2>/dev/null || echo 1)
    fails=$(cat "$STATE/tick/$s.fails" 2>/dev/null || echo 0)
    if [ "$res" = 0 ]; then
      date -u +%FT%TZ > "$STATE/tick/$s.last"; echo 0 > "$STATE/tick/$s.fails"
      [ "$fails" -lt 3 ] || alert "tick-$s" clear "recovered: the minute tick of $s runs again"
    else
      fails=$((fails + 1)); echo "$fails" > "$STATE/tick/$s.fails"
      # a tick that answers but reports a failed job still ran: only "did not answer" and a missing secret count as down
      if grep -q "a job failed" "$STATE/tick/$s.out" 2>/dev/null; then date -u +%FT%TZ > "$STATE/tick/$s.last"; echo 0 > "$STATE/tick/$s.fails"; continue; fi
      say "tick $s: $(cat "$STATE/tick/$s.out")"
      [ "$fails" != 3 ] || alert "tick-$s" fault "the minute tick of $s failed 3 times in a row: $(cat "$STATE/tick/$s.out")"
    fi
  done
}
