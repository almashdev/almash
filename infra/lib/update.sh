# shellcheck shell=bash
# almash update (REQ-150): the next version of an image every business shares. Sourced by bin/almash. Steps: docs/changes/server-update.md.
#
#   almash update rehearse db|caddy|node <version>      tries it beside the live one and throws that away; the live one is only read
#   almash update live db|caddy|node --confirm UPDATE   the version that passed in the last 24 hours, 3 to 5 am Toronto; goes back by itself
#   almash update back db|caddy|node --confirm UPDATE   the version of before, by hand, at any hour
#
# No timer and no deploy calls this. The workflow's log is public: stdout says yes, no and counts; everything else is in state/update.log.
NODE_IMAGE=node:22-bookworm-slim        # a moving tag, also used by lib/jobs.sh: an update moves it on this server
NODE_BEFORE=node:almash-before

# Indexes that the release notes of Postgres 17.7 to 17.12 ask to rebuild: pg_trgm and float btree_gist, and btree on bpchar without a
# length. Look at the notes again with each later version.
UPDATE_REINDEX_SQL="select distinct format('reindex index concurrently %I.%I', n.nspname, c.relname)
  from pg_index i join pg_class c on c.oid = i.indexrelid join pg_namespace n on n.oid = c.relnamespace join pg_am m on m.oid = c.relam
  where c.relkind = 'i' and (exists (select from pg_opclass o where o.oid = any (i.indclass::oid[]) and o.opcname in ('gist_trgm_ops', 'gist_float4_ops', 'gist_float8_ops'))
    or (m.amname = 'btree' and exists (select from pg_attribute a where a.attrelid = c.oid and a.atttypid = 'bpchar'::regtype and a.atttypmod = -1)))"
# every function in C finds its library and its name in it (the validator loads both), and every btree index fits its table
UPDATE_CHECK_SQL="do \$\$ declare r record; n int := 0; k int := 0; begin
  for r in select p.oid, p.proname from pg_proc p join pg_language l on l.oid = p.prolang where l.lanname = 'c' loop
    begin perform fmgr_c_validator(r.oid); exception when others then n := n + 1; raise warning 'function %: %', r.proname, sqlerrm; end;
  end loop;
  for r in select c.oid, c.relname from pg_class c join pg_am a on a.oid = c.relam join pg_index i on i.indexrelid = c.oid
            where a.amname = 'btree' and c.relkind = 'i' and c.relpersistence = 'p' and i.indisvalid loop
    k := k + 1;
    begin perform bt_index_check(r.oid, true); exception when others then n := n + 1; raise warning 'index %: %', r.relname, sqlerrm; end;
  end loop;
  raise notice 'CHECKED % %', k, n; end \$\$"
UPDATE_SHAPE_SQL="select count(*) filter (where relkind = 'r') || ' ' || count(*) filter (where relkind = 'i') || ' ' ||
  (select count(*) from pg_proc where pronamespace::regnamespace::text not like 'pg_temp%') from pg_class where relpersistence <> 't'"
# what a rebuild that stopped halfway leaves behind
UPDATE_LEFT_SQL="select n.nspname || '.' || c.relname from pg_index i join pg_class c on c.oid = i.indexrelid join pg_namespace n on n.oid = c.relnamespace
  where not i.indisvalid and c.relname ~ '_cc(new|old)[0-9]*\$'"

update_no() { echo "NOT DONE: $*"; exit 1; }
UPDATE_DBS_SQL="select datname from pg_database where datallowconn and not datistemplate order by 1"
update_dbs() { pg_super postgres -Atc "$UPDATE_DBS_SQL"; }
# update_image <part> <version>: the full image name
update_image() { case "$1" in db) echo "supabase/postgres:$2" ;; caddy) echo "caddy:$2" ;; node) echo "node:$2-bookworm-slim" ;; esac; }
update_now() { # the version that runs
  case "$1" in
    db) docker inspect -f '{{.Config.Image}}' "$PG_CONTAINER" | sed 's/.*://' ;;
    caddy) docker inspect -f '{{.Config.Image}}' caddy | sed 's/.*://' ;;
    node) docker exec almash-hosts node -p process.versions.node ;;
  esac
}

# ---------------------------------------------------------------- rehearsal
pitr_facts() { # every table of every database in the copy with its number of rows, as one line for each database
  local d x
  for d in $(pitr_psql postgres -c "$UPDATE_DBS_SQL"); do
    x=$(printf '%s;\n' "$COUNT_SQL" | pitr_psql "$d") && [ -n "$x" ] || return 1
    echo "$d $(md5sum <<<"$x" | cut -d' ' -f1)"
  done
}
pitr_switch() { # <image>: the copy stops and that image opens it; prints the seconds
  local t; t=$(date +%s)
  # a copy that did not stop would answer as the next version
  docker stop -t 120 "$PITR_NAME" > /dev/null && docker rm "$PITR_NAME" > /dev/null && pitr_start "$1" && pitr_ready 180 || return 1
  echo $(( $(date +%s) - t ))
}
update_wal_kb() { # the change log since the newest base backup, which the copy gets too: up to a week of it
  local f; f=$(pitr_first) || return 1
  pg_super postgres -Atc "select (pg_wal_lsn_diff(pg_current_wal_lsn(), '${f:8:8}/${f:22:2}000000') / 1024)::bigint"
}
rehearse_db() { # <image now> <image next>
  local now="$1" next="$2" a b c d up back k n checked=0 bad=0 rebuild=0 fatal coll s wal
  s='id -u postgres; id -g postgres'
  [ "$(docker run --rm --entrypoint sh "$next" -c "$s")" = "$(docker exec "$PG_CONTAINER" sh -c "$s")" ] || update_no "the next version runs as another user: it could not open the data"
  wal=$(update_wal_kb) && [ -n "$wal" ] || update_no "the size of the last backup could not be read"
  [ "$(df --output=avail -k "$B" | tail -n 1)" -gt $(( $(du -sk "$A/data/pg" | cut -f1) * 2 + wal )) ] || update_no "too little free disk for a copy"
  backup_pitr_test --keep >&2
  a=$(pitr_facts) || update_no "the copy could not be read"; echo "last backup restored: $(wc -l <<<"$a") databases"
  [ "$(cut -d' ' -f1 <<<"$a")" = "$(update_dbs)" ] || update_no "the copy does not have the same databases as the live server"
  for d in $(update_dbs); do
    [ "$(pg_super "$d" -Atc "$UPDATE_SHAPE_SQL")" = "$(pitr_psql "$d" -c "$UPDATE_SHAPE_SQL")" ] || update_no "the copy of $d has other tables, indexes or functions than the live one (a release since? then try again)"
  done
  up=$(pitr_switch "$next") || update_no "the next version does not open the copy"
  b=$(pitr_facts) || b=""; [ "$a" = "$b" ] || update_no "the next version reads other rows"
  echo "the next version opens the copy: ${up}s, same tables and rows: yes"
  coll=$(pitr_psql postgres -c "select count(*) from pg_database where datallowconn and datcollversion is distinct from pg_database_collation_actual_version(oid)")
  for d in $(update_dbs); do
    pitr_psql "$d" -c 'create extension if not exists amcheck' >&2
    s=$(pitr_psql "$d" -c "$UPDATE_CHECK_SQL" 2>&1); echo "$d: $s" >&2
    read -r k n < <(sed -n 's/.*CHECKED \([0-9]*\) \([0-9]*\).*/\1 \2/p' <<<"$s") || update_no "the indexes of $d could not be read"
    checked=$((checked + k)); bad=$((bad + n)); rebuild=$((rebuild + $(pitr_psql "$d" -c "$UPDATE_REINDEX_SQL" | wc -l)))
  done
  # a question asked while it starts is answered with FATAL too
  fatal=$(docker logs "$PITR_NAME" 2>&1 | tee -a /dev/stderr | grep -E 'FATAL|PANIC' | grep -vc 'the database system is' || true)
  echo "indexes read: $checked, indexes or functions that fail: $bad, databases with another sorting: $coll, serious log lines: $fatal"
  [ "$bad $coll $fatal" = "0 0 0" ] || update_no "the next version has faults on the copy"
  echo "indexes to rebuild right after the update: $rebuild"
  back=$(pitr_switch "$now") || update_no "the way back does not work: today's version does not open the copy any more"
  c=$(pitr_facts) || c=""; [ "$a" = "$c" ] || update_no "after the way back the rows differ"
  echo "the way back: ${back}s, same tables and rows: yes"
  pitr_remove
  # the nightly restore test makes an empty server of this image and fills it from a dump
  n=0
  for s in $(reg_slugs); do
    [ -n "$(role_password "$s" backup)" ] || continue
    # shellcheck disable=SC2329,SC2034 # both are read by restore_check
    # shellcheck disable=SC2317 # bk_work calls it
    ( trap cleanup_all EXIT; pg_image() { echo "$next"; }; bk_work rehearse; WORK_LOG="$BK_WORK/log"
      dump_one "$s" "$BK_WORK/dump"; restore_check "$s" "$BK_WORK/dump/dump.pgc" "$BK_WORK/dump/manifest.json" || { echo "$RC_REPORT"; exit 1; } ) >&2 ||
      update_no "a dump of $s does not restore into an empty server of the next version"
    n=$((n + 1))
  done
  echo "dumps restored into an empty server of the next version: $n"
}
rehearse_caddy() { # the next Caddy reads the live settings, then runs with them beside the live one, without a network
  local run=(-e CF_RANGES -e ACME_EMAIL --network none -v "$A/caddy/Caddyfile:/etc/caddy/Caddyfile:ro" -v "$A/caddy/sites:/etc/caddy/sites:ro" -v "$A/caddy/certs:/etc/caddy/certs:ro" -v "$A/tiles:/srv/live-map-tiles:ro") i
  CF_RANGES=$(docker exec caddy printenv CF_RANGES); ACME_EMAIL=$(docker exec caddy printenv ACME_EMAIL); export CF_RANGES ACME_EMAIL
  docker run --rm "${run[@]}" "$2" caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >&2 || update_no "the next version does not accept our settings"
  echo "the next version accepts our settings: yes"
  docker run -d --name almash-update-try "${run[@]}" "$2" > /dev/null
  for i in $(seq 1 30); do docker exec almash-update-try wget -q -T 3 -O /dev/null http://127.0.0.1:2019/config/ 2>/dev/null && break; sleep 1; done
  docker logs almash-update-try >&2
  [ "$i" -lt 30 ] || update_no "the next version does not start with our settings"
  echo "the next version runs with our settings: yes"
}
rehearse_node() { # the next Node runs almash-hosts beside the live one, without a network
  local i
  docker run -d --name almash-update-try --network none --read-only --cap-drop ALL -v "$SHARE:/almash:ro" "$2" node /almash/hosts/server.mjs > /dev/null
  for i in $(seq 1 30); do
    docker exec almash-update-try node -e "fetch('http://127.0.0.1:3000/healthz').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))" 2>/dev/null && break; sleep 1
  done
  docker logs almash-update-try >&2
  [ "$i" -lt 30 ] || update_no "almash-hosts does not run on the next version"
  echo "almash-hosts runs on the next version: yes"
}

# ---------------------------------------------------------------- live
update_hour() { # 3 to 5 am Toronto
  local h; [ -e /usr/share/zoneinfo/America/Toronto ] || return 1
  h=$(TZ=America/Toronto date +%-H); [ "$h" -ge 3 ] && [ "$h" -lt 5 ]
}
# update_quiet: no backup, health check or repair starts by itself until this command ends, however it ends. One that was due starts then
UPDATE_TIMERS=(almash-backup.timer almash-files-backup.timer almash-drive-backup.timer almash-walg-base.timer almash-health.timer almash-heal.timer)
update_quiet() {
  trap 'systemctl start "${UPDATE_TIMERS[@]}" || say "the timers did not start again" || true; cleanup_all' EXIT
  systemctl stop "${UPDATE_TIMERS[@]}" || update_no "the timers of the backups could not be stopped"
}
# update_hold: nothing else changes the sites or uses the database container meanwhile. A release that starts now waits (deploy_lock).
update_hold() {
  local s fd
  HELD=()
  exec 4> "$STATE/stack.lock"; flock -n 4 || update_no "an infra deploy or almash up is running: try again when it is done"
  for s in almash-backup almash-files-backup almash-drive-backup almash-walg-base; do
    case "$(systemctl show -p ActiveState --value "$s.service")" in activating | active | deactivating | reloading) update_no "$s is running: try again when it is done" ;; esac
  done
  for s in $(reg_slugs | sed 's/.*/deploy-& migrate-&/') long-job; do
    exec {fd}> "$STATE/$s.lock"; flock -n "$fd" || update_no "a release or a long job is running ($s): try again when it is done"
    HELD+=("$fd")
  done
  caddy_lock
}
# the sites may change again; the shared containers only when this command ends (stack.lock)
update_release() { local fd; for fd in "${HELD[@]}" 8; do exec {fd}>&-; done; }
# update_works: every live site answers and its database with it, every service is healthy, each public address answers through Caddy
update_works() {
  local i s c d p host
  for i in $(seq 1 "${UPDATE_LOOKS:-24}"); do
    p=""
    for d in $(update_dbs); do [ "$(pg_super "$d" -Atc 'select 1')" = 1 ] || p="$p database-$d"; done
    for s in $(reg_slugs); do
      [ -n "$(web_color "$s")" ] || continue
      in_net "$s" -O - "http://$s-web:3000/api/health" 2>/dev/null | jq -e '.db_schema != null and .ok != false' > /dev/null || p="$p $s"
      for c in auth rest storage; do
        reg_has_service "$s" "$c" || continue
        case "$(docker inspect -f '{{.State.Status}}/{{if .State.Health}}{{.State.Health.Status}}{{end}}' "$s-$c" 2>/dev/null)" in running/healthy | running/) ;; *) p="$p $s-$c" ;; esac
      done
      host=$(site_domain "$s"); [ "$s" != hub ] || host="hub.$host"
      ! host_is_live "$host" || curl -fsSk -m 10 -o /dev/null --resolve "$host:443:127.0.0.1" "https://$host/api/health" || p="$p $host"
    done
    [ -n "$p" ] || return 0
    sleep 5
  done
  say "not working after $i looks:$p"; return 1
}
update_shape() { local d; for d in $(update_dbs); do echo "$d $(pg_super "$d" -Atc "$UPDATE_SHAPE_SQL")"; done; }

switch_db() { # <version>: prints the seconds without a database
  local t i f
  f="$(compose_dir pg)/.env"; env_set "$f" PG_IMAGE "$(update_image db "$1")" && chmod 644 "$f" || return 1
  pg_super postgres -c checkpoint || true
  t=$(date +%s)
  # the minute push of the change log works inside the database's network: it waits
  ( flock -w 120 9 || true; compose_project pg up -d --no-deps postgres >&2 ) 9> "$STATE/wal-push.lock" || return 1
  for i in $(seq 1 180); do
    [ "$(pg_super postgres -Atc 'select not pg_is_in_recovery()' 2>/dev/null)" != t ] || { echo $(( $(date +%s) - t )); return 0; }
    sleep 1
  done
  say "the database does not answer after $i seconds"; return 1
}
switch_caddy() {
  local f t; f="$(compose_dir edge)/docker-compose.yml"; t=$(date +%s)
  sed -i -E "s#^(    image: )caddy:[0-9][0-9.]*\$#\1caddy:$1#" "$f"; grep -qx "    image: caddy:$1" "$f" || return 1
  compose_project edge up -d --no-deps --wait --wait-timeout 120 caddy >&2 || return 1
  echo $(( $(date +%s) - t ))
}
switch_node() { # a version, or "before"
  local t; t=$(date +%s)
  # the old one is what the container runs, whatever the tag says now
  if [ "$1" = before ]; then docker tag "$NODE_BEFORE" "$NODE_IMAGE" || return 1
  else docker tag "$(docker inspect -f '{{.Image}}' almash-hosts)" "$NODE_BEFORE" && docker tag "$(update_image node "$1")" "$NODE_IMAGE" || return 1; fi
  compose_project edge up -d --no-deps --force-recreate --wait --wait-timeout 120 almash-hosts >&2 || return 1
  echo $(( $(date +%s) - t ))
}
archives_again() { # a new change log file leaves the database within two minutes
  local w i; w=$(pg_super postgres -Atc 'select archived_count from pg_stat_archiver') || return 1
  pg_super postgres -Atc 'select pg_switch_wal()' > /dev/null || return 1
  for i in $(seq 1 24); do [ "$(pg_super postgres -Atc 'select archived_count from pg_stat_archiver')" -le "$w" ] || return 0; sleep 5; done
  say "the change log is not archived after $i looks"; return 1
}
update_back() { # <part>: the version of before, and is everything well
  local part="$1" old s
  old=$(cat "$STATE/update-$part.before" 2>/dev/null) && [ -n "$old" ] || update_no "no version of before is known"
  s=$("switch_$part" "$old") || update_no "THE WAY BACK DID NOT WORK: act by hand (docs/changes/server-update.md)"
  echo "back on the version of before: ${s}s"
  update_works || update_no "back, but not every site answers: act by hand (docs/changes/server-update.md)"
  echo "every site works: yes"
}
update_live() { # <part>
  local part="$1" from next old shape="" s d q n=0 dbs list bad=""
  [ -n "$(find "$STATE/update-$part.ok" -mmin -1440 2>/dev/null)" ] || update_no "no rehearsal passed in the last 24 hours"
  read -r from next < "$STATE/update-$part.ok"
  [ "$from" = "$(update_now "$part")" ] || update_no "the rehearsal was from another version than the one that runs"
  update_hour || update_no "only between 3 and 5 am Toronto"
  update_quiet
  ( update_hold )   # asked before the long backup, held after it
  docker image inspect "$(update_image "$part" "$next")" > /dev/null || update_no "the rehearsed version is no longer on the server"
  if [ "$part" = db ]; then ( backup_base ) >&2 || update_no "the fresh backup failed"; echo "fresh backup: yes"; fi
  update_hold
  update_works || update_no "not every site works before the update"
  if [ "$part" = db ]; then shape=$(update_shape) || update_no "the database could not be read"; fi
  update_hour || update_no "the fresh backup took until after 5 am Toronto: try again the next night, after a new rehearsal"
  old="$from"; [ "$part" != node ] || old=before
  echo "$old" > "$STATE/update-$part.before"; rm -f "$STATE/update-$part.ok"
  if s=$("switch_$part" "$next") && [ "$(update_now "$part")" = "$next" ] && update_works && { [ "$part" != db ] || { [ "$shape" = "$(update_shape)" ] && archives_again; }; }; then
    echo "updated: yes, pause at most ${s}s, every site works: yes" || true; job_run server-update cluster ok "{\"part\":\"$part\",\"seconds\":$s}" || true; update_release
  else
    { docker logs --tail 80 "$PG_CONTAINER"; docker logs --tail 40 caddy; docker logs --tail 40 almash-hosts; } >&2 2>&1 || true
    # a line that cannot be written (a full disk) never stops the way back
    echo "something was not right: going back" || true; job_run server-update cluster failed "{\"part\":\"$part\"}" || true
    update_back "$part"; exit 1
  fi
  [ "$part" = db ] || return 0
  dbs=$(update_dbs) && [ -n "$dbs" ] || { echo "the databases could NOT be listed"; bad=1; }
  for d in $dbs; do
    list=$(pg_super "$d" -Atc "$UPDATE_REINDEX_SQL" < /dev/null) || { echo "the indexes of $d could NOT be listed (state/update.log)"; bad=1; }
    while IFS= read -r q; do
      [ -n "$q" ] || continue
      if pg_super "$d" -c "$q" < /dev/null; then n=$((n + 1)); else echo "one index of $d was NOT rebuilt (state/update.log)"; bad=1; fi
    done <<<"$list"
    list=$(pg_super "$d" -Atc "$UPDATE_LEFT_SQL" < /dev/null) || { echo "$d could NOT be searched for half built indexes"; bad=1; }
    [ -z "$list" ] || { echo "half built indexes (_ccnew) to drop by hand in $d: $(wc -l <<<"$list") (names in state/update.log)"; say "$d: $list"; bad=1; }
  done
  echo "indexes rebuilt: $n"
  if ( backup_base ) >&2; then echo "backup on the new version: yes"; else echo "backup on the new version: NO"; bad=1; fi
  [ -z "$bad" ] || { echo "UPDATED and every site works, but the lines above need a hand (docs/changes/server-update.md)"; exit 1; }
}

# ---------------------------------------------------------------- entry
cmd_update() {
  local act="${1:-}" part="${2:-}" now next rx
  case "$act:$part" in rehearse:db | rehearse:caddy | rehearse:node | live:db | live:caddy | live:node | back:db | back:caddy | back:node) ;;
    *) die "usage: almash update rehearse <db|caddy|node> <version>, or almash update live|back <db|caddy|node> --confirm UPDATE" ;; esac
  if [ "$act" != rehearse ]; then [ "$#" = 4 ] && [ "$3 $4" = "--confirm UPDATE" ] || update_no "this changes the live server: add --confirm UPDATE"; fi
  install -d -m 700 "$STATE"; exec 2>> "$STATE/update.log"; say "$(date -u +%FT%TZ) update $*"
  exec 5> "$STATE/update.lock"; flock -n 5 || update_no "another update or rehearsal is running"
  case "$act" in
    live) update_live "$part" ;;
    back) update_quiet; update_hold; update_back "$part" ;;
    rehearse)
      case "$part" in db) rx='^17(\.[0-9]{1,4}){2,3}$' ;; caddy) rx='^2(\.[0-9]{1,4}){2}$' ;; node) rx='^22(\.[0-9]{1,4}){2}$' ;; esac
      next="${3:-}"; [[ "$next" =~ $rx ]] || update_no "give a full version of the same line, such as docs/changes/server-update.md names"
      rm -f "$STATE/update-$part.ok"
      now=$(update_now "$part"); [ -n "$now" ] || update_no "the version that runs could not be read"
      [ "$now" != "$next" ] && [ "$(printf '%s\n' "$now" "$next" | sort -V | tail -n 1)" = "$next" ] || update_no "that version is not newer than the one that runs"
      docker pull -q "$(update_image "$part" "$next")" >&2 || update_no "the version could not be fetched"
      docker rm -f almash-update-try > /dev/null 2>&1 || true
      ( trap 'docker rm -f almash-update-try > /dev/null 2>&1 || true; [ "$part" != db ] || pitr_remove; cleanup_all' EXIT
        "rehearse_$part" "$(update_image "$part" "$now")" "$(update_image "$part" "$next")"
        echo "$now $next" > "$STATE/update-$part.ok"
        echo "REHEARSAL PASSED: live is possible for 24 hours" ) ;;
  esac
}
