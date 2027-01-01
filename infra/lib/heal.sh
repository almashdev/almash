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
    restart_web) heal_restart_web "$s" ;;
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
