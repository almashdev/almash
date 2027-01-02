# shellcheck shell=bash
# almash heal: the heal agent (reference platform release 50, 4800; kit sql/self-heal.sql.tmpl). Every minute, for each
# business database that has self-healing: report the server's state for that business (its build, the build before,
# the last deploy, its container's health, disk, its certificate) as the role heal_agent, claim the server actions its
# engine queued and run each one by name from the fixed list below, then write the result back. Nothing else runs.
# Sourced by bin/almash; started by almash-heal.timer.

heal_sql() { # <db> <sql> with :p bound to the JSON on stdin; prints the one value
  local db="$1" sql="$2" p
  p=$(cat)
  pg_super "$db" -At -v p="$p" <<SQL
set role heal_agent;
$sql
SQL
}

heal_state() { # <slug> -> the JSON report for its database
  local s="$1" tag prev dep health color disk days dom problems="[]"
  tag=$(cat "$STATE/web-$s.tag" 2>/dev/null || true); prev=$(cat "$STATE/web-$s.previous" 2>/dev/null || true)
  dep=$(date -u -r "$STATE/web-$s.tag" +%Y-%m-%dT%H:%M:%SZ 2>/dev/null || true)
  color=$(web_color "$s")
  health=$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$s-web-$color" 2>/dev/null || echo missing)
  disk=$(df -P "$A" | awk 'NR==2 {gsub("%", "", $5); print $5}')
  dom=$(reg_get "$s" domain 2>/dev/null || true); days=""
  if [ -n "$dom" ] && [ -s "$CERT_DIR/$dom/cert.pem" ]; then
    days=$(( ( $(date -d "$(openssl x509 -in "$CERT_DIR/$dom/cert.pem" -noout -enddate | cut -d= -f2)" +%s) - $(date +%s) ) / 86400 ))
  fi
  local recent=false; [ -n "$dep" ] && [ $(( $(date +%s) - $(date -d "$dep" +%s) )) -lt 1800 ] && recent=true
  # "starting" is the first minute of every container, not a fault: reported as one, a restart asked for the next restart
  case "$health" in healthy | running | starting) ;; *) problems=$(jq -c --arg h "$health" --argjson r "$recent" '. + [{key: "web_unhealthy", title: "The website is \($h)", recent_deploy: $r}]' <<<"$problems") ;; esac
  [ "${disk:-0}" -lt 85 ] || problems=$(jq -c --arg d "$disk" '. + [{key: "disk_full", title: "Disk \($d)% full"}]' <<<"$problems")
  [ -z "$days" ] || [ "$days" -gt 14 ] || problems=$(jq -c --arg d "$days" '. + [{key: "cert_expiring", title: "Certificate expires in \($d) days"}]' <<<"$problems")
  docker inspect -f '{{.State.Running}}' caddy 2>/dev/null | grep -q true || problems=$(jq -c '. + [{key: "caddy_down", title: "Caddy is down"}]' <<<"$problems")
  jq -nc --arg t "$tag" --arg p "$prev" --arg d "$dep" --arg h "$health" --arg k "$disk" --arg c "$days" --argjson pr "$problems" \
    '{web_tag: $t, previous_tag: $p, deployed_at: $d, web_health: $h, disk_pct: $k, cert_days: $c, problems: $pr}'
}

# heal_witness <slug>: what a site that stands still or is near its limit (ops.sh, strain_watch) was doing, kept in $STATE/standstill-<slug>.log before a repair wipes it
# (app-stats prints it): its processor time by thread, memory, connections, database sessions, and the visits of ten minutes.
# Counts and names of programs only. Nothing here may stop a repair: every part may fail, and the whole takes seconds.
heal_threads() { # <pid...> -> "<thread> <name> <ticks>" a line
  local p f; for p in "$@"; do for f in /proc/"$p"/task/*/stat; do
    sed -E 's/^([0-9]+) \((.*)\) (.*)$/\1\t\2\t\3/' "$f" 2>/dev/null | awk -F'\t' '{gsub(/ /, "-", $2); split($3, v, " "); print $1, $2, v[12] + v[13]}'; done; done
}
heal_witness() {
  local s="$1" out="$STATE/standstill-$1.log" c pid cg t0 t1 db dom pids; c="$s-web-$(web_color "$s")"
  db=$(reg_get "$s" db 2>/dev/null || true); dom=$(reg_get "$s" domain 2>/dev/null || true)
  ( # a shell of its own: whatever goes wrong in here ends here, never the repair
    echo "== $(date -u +%Y-%m-%dT%H:%M:%SZ) $c, started $(docker inspect -f '{{.State.StartedAt}}' "$c" 2>/dev/null | cut -c1-19)"
    pid=$(docker inspect -f '{{.State.Pid}}' "$c" 2>/dev/null || true); cg="/sys/fs/cgroup$(cut -d: -f3 "/proc/$pid/cgroup" 2>/dev/null | head -n 1)"
    if [ -n "$pid" ] && [ -r "$cg/cgroup.procs" ]; then
      echo "memory $(awk '{printf "%d", $1 / 1048576}' "$cg/memory.current") MB; $(awk '$1 ~ /^(usage_usec|nr_periods|nr_throttled)$/ {printf "%s %s ", $1, $2}' "$cg/cpu.stat")"
      mapfile -t pids < "$cg/cgroup.procs"; t0=$(heal_threads "${pids[@]}"); sleep 2; t1=$(heal_threads "${pids[@]}")
      echo "busiest threads in 2 seconds, percent of one processor: $(awk 'NR == FNR {b[$1] = $3; next} $1 in b && $3 > b[$1] {print ($3 - b[$1]) / 2, $2}' <(echo "$t0") <(echo "$t1") | sort -rn | head -n 5 | awk '{printf "%s%s %d", (NR > 1 ? ", " : ""), $2, $1}')"
      echo "connections by far end and state (01 open, 02 asking, 08 closed there): $(cat "/proc/$pid/net/tcp" "/proc/$pid/net/tcp6" 2>/dev/null | awk '$1 ~ /:$/ && $4 != "0A" {n = split($3, a, ":"); m = split($2, l, ":"); k = (l[m] == "0BB8" ? "visitors" : a[n] == "1538" ? "database" : a[n] == "01BB" ? "https" : "other") " " $4; c[k]++} END {for (k in c) printf "%s: %d, ", k, c[k]}')"
    fi
    [ -z "$db" ] || echo "database sessions: $(pg_super postgres -At -v db="$db" <<<"select coalesce(string_agg(x.w || ': ' || x.n, ', '), 'none') from (select coalesce(state, '-') || ' ' || coalesce(wait_event, '-') as w, count(*) as n from pg_stat_activity where datname = :'db' group by 1) x")"
    echo "errors named in its log, 10 minutes: $(docker logs --since 10m "$c" 2>&1 | grep -oE '\b(E[A-Z]{5,14}|ERR_[A-Z_]+|[A-Z][a-zA-Z]+Error|CONNECT_TIMEOUT|CONNECTION_[A-Z]+)\b' | sort | uniq -c | sort -rn | head -n 6 | awk '{printf "%s %s, ", $2, $1}')"
    if [ -n "$dom" ]; then
      docker logs -t --since 12m caddy 2>&1 | app_bad_minutes "$dom"
      docker logs --since 12m caddy 2>&1 | app_requests "$dom" | sed 's/^last 15 minutes/last 12 minutes/'
    fi
  ) >> "$out" 2>/dev/null || true
  tail -n 240 "$out" > "$out.new" 2>/dev/null && mv "$out.new" "$out" || true
}

# heal_restart_web <slug>: a fresh start that visitors do not notice. While the site still answers, the same version starts beside
# the old container and takes over once it is ready (web_start, as in a release). Only a site that answers nothing is stopped and started.
heal_restart_web() {
  local s="$1" c; c="$s-web-$(web_color "$s")"
  (
    exec 7> "$STATE/deploy-$s.lock"
    flock -n 7 || { echo "a release of $s is going on: it brings a fresh container, so nothing was restarted"; exit 0; }
    if [ -s "$STATE/web-$s.tag" ] && in_net "$s" -O /dev/null "http://$c:3000/healthz" 2>/dev/null; then
      web_start "$s" "$(cat "$STATE/web-$s.tag")" > /dev/null 2>&1 && echo "$s started again beside the old container, without a gap"
    else compose_project "$s" restart -t 25 "web-$(web_color "$s")" > /dev/null 2>&1 && echo "restarted $c"; fi
  )
}

heal_run() { # <slug> <action> -> ok|fail and a line
  local s="$1" a="$2" db
  db=$(reg_get "$s" db)
  case "$a" in
    restart_web) heal_witness "$s"; heal_restart_web "$s" ;;
    restart_caddy) { docker exec caddy caddy reload --force --config /etc/caddy/Caddyfile --adapter caddyfile > /dev/null 2>&1 || docker restart caddy > /dev/null 2>&1; } && echo "Caddy reloaded" ;;
    renew_certs) docker exec caddy caddy reload --force --config /etc/caddy/Caddyfile --adapter caddyfile > /dev/null 2>&1 && echo "Caddy reloaded its certificates" ;;
    free_disk) { journalctl --vacuum-time=7d > /dev/null 2>&1 || true; docker image prune -f > /dev/null 2>&1; docker builder prune -f > /dev/null 2>&1 || true
                 find /var/log -name '*.gz' -mtime +7 -delete 2>/dev/null || true; } && echo "disk now $(df -P "$A" | awk 'NR==2 {print $5}') used" ;;
    # the SQL goes in on stdin: psql puts a variable into a script, never into -c
    reset_db_connections) pg_super postgres -At -v db="$db" <<<"select count(pg_terminate_backend(pid)) from pg_stat_activity where datname = :'db' and state = 'idle in transaction' and state_change < now() - interval '10 minutes'" | sed 's/$/ idle connections ended/' ;;
    rollback_web) ( cmd_rollback "$s" ) > /dev/null 2>&1 && echo "rolled back to $(cat "$STATE/web-$s.tag" 2>/dev/null)" ;;
    *) echo "not a whitelisted action"; return 1 ;;
  esac
}

# heal_crawl <slug> <db> <events-file>: this site's crawler minutes go to the database; what it answers (the problems of the
# last 10 minutes, as JSON array elements) is added to the report. Empty when the database has no crawl watch yet.
heal_crawl() {
  local s="$1" db="$2" ev="$3" minutes res
  [ "$(pg_super "$db" -At -c "select to_regprocedure('app.heal_agent_crawl(jsonb,timestamptz)') is not null" 2>/dev/null)" = t ] || { echo "[]"; return 0; }
  minutes=$(crawl_minutes "$ev") || { echo "[]"; return 0; }
  # the minutes go in as a psql variable (:p), never spliced into the SQL text
  res=$(heal_sql "$db" "select coalesce(app.heal_agent_crawl(:'p'::jsonb) -> 'problems', '[]'::jsonb);" <<<"$minutes") || { say "heal: $s crawler minutes refused" >&2; echo "[]"; return 0; }
  echo "${res:-[]}"
}

cmd_heal() {
  local s db out id action res ok dom ev cp state raw
  raw=$(crawl_collect)
  for s in $(reg_slugs); do
    [ "$(reg_get "$s" kind)" = biz ] || continue
    db=$(reg_get "$s" db)
    [ "$(pg_super "$db" -At -c "select to_regprocedure('app.heal_agent_tick(jsonb)') is not null" 2>/dev/null)" = t ] || continue
    state=$(heal_state "$s")
    dom=$(reg_get "$s" domain 2>/dev/null || true)
    if [ -n "$dom" ]; then
      ev=$(mktemp); crawl_events "$dom" <<<"$raw" > "$ev" || true
      cp=$(heal_crawl "$s" "$db" "$ev"); rm -f "$ev"
      state=$(jq -c --argjson c "${cp:-[]}" '.problems += $c' <<<"$state" 2>/dev/null || echo "$state")
    fi
    out=$(heal_sql "$db" "select app.heal_agent_tick(:'p'::jsonb);" <<<"$state") || { say "heal: $s did not answer"; continue; }
    while IFS=$'\t' read -r id action; do
      [ -n "$id" ] || continue
      if res=$(heal_run "$s" "$action" 2>&1); then ok=true; else ok=false; fi
      jq -nc --arg i "$id" --argjson o "$ok" --arg r "${res:0:900}" '{id: $i, ok: $o, result: $r}' | heal_sql "$db" "select app.heal_agent_done(:'p'::jsonb);" > /dev/null || true
      say "heal: $s $action: $ok"
    done < <(jq -r '.actions[] | [(.id | tostring), .action] | @tsv' <<<"$out")
  done
}
