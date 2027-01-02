# shellcheck shell=bash
# Shared functions of the `almash` helper (infra/bin/almash). Sourced, never run.
#
# Paths: ALMASH_HOME (default /opt/almash) is the server layout of spec 2.1; ALMASH_SHARE (default $ALMASH_HOME/share)
# holds the installed copy of this repository's infra/ folder (templates, registry, SQL).
#
# Postgres access has two modes so the same code runs on the server and in a local smoke test:
#   ALMASH_PG_MODE=docker (default)  everything runs inside the `postgres` container: the superuser through the
#                                    socket (peer), the migrator and backup roles over TCP to 127.0.0.1 (pg_hba 3.3)
#   ALMASH_PG_MODE=local             a local cluster: ALMASH_PG_SOCKET (socket dir) and ALMASH_PG_PORT, for tests

A="${ALMASH_HOME:-/opt/almash}"
SHARE="${ALMASH_SHARE:-$A/share}"
ENV_DIR="$A/env"
STATE="$A/state"
LOG_DIR="$A/log"
PG_MODE="${ALMASH_PG_MODE:-docker}"
PG_CONTAINER="${ALMASH_PG_CONTAINER:-postgres}"
PG_SUPERUSER="${ALMASH_PG_SUPERUSER:-supabase_admin}"

say() { echo "[almash] $*" >&2; }
# mask_sql_errors: stdin to stdout with the values in a database error hidden (infra/mask-sql-errors.sed): the deploy log is
# public. When the mask itself cannot run, nothing of the error is shown.
mask_sql_errors() { sed -u -E -f "$SHARE/mask-sql-errors.sed" 2> /dev/null || { cat > /dev/null; echo "[almash] a database message was hidden (no $SHARE/mask-sql-errors.sed)"; }; }
# mask_run <command> [args]: runs it with its stderr masked; stdin, stdout and its exit status stay as they are
mask_run() { ( set -o pipefail; { "$@" 2>&1 >&3 3>&- | mask_sql_errors >&2; } 3>&1 ); }
die() { echo "[almash] ERROR: $*" >&2; exit 1; }
need() { local c; for c in "$@"; do command -v "$c" > /dev/null || die "missing command: $c"; done; }
now_stamp() { date -u +%Y-%m-%dT%H%MZ; }

# ---------------------------------------------------------------- registry (businesses.conf)
REGISTRY="${ALMASH_REGISTRY:-$SHARE/businesses.conf}"

reg_lines() { grep -vE '^[[:space:]]*(#|$)' "$REGISTRY"; }
# all slugs, hub first; `reg_slugs biz` only the businesses
reg_slugs() {
  if [ "${1:-}" = biz ]; then reg_lines | awk '$7 == "biz" {print $1}'; else reg_lines | awk '{print $1}'; fi
}
# reg_get <slug> <field>: code db net conn services kind domain
reg_get() {
  local col
  case "$2" in code) col=2 ;; db) col=3 ;; net) col=4 ;; conn) col=5 ;; services) col=6 ;; kind) col=7 ;; domain) col=8 ;;
    *) die "reg_get: unknown field $2" ;; esac
  reg_lines | awk -v s="$1" -v c="$col" '$1 == s {print $c; found=1} END {exit !found}'
}
reg_check() {
  if [[ "${1:-}" =~ ^[a-z][a-z0-9]{1,20}$ ]] && reg_get "$1" code > /dev/null 2>&1; then return 0; fi
  die "unknown slug '${1:-}' (see businesses.conf)"
}
# reg_domains: every apex domain on this server, once each (one Cloudflare Origin CA certificate per domain)
reg_domains() { reg_lines | awk 'NF >= 8 {print $8}' | sort -u; }
reg_has_service() { [[ ",$(reg_get "$1" services)," == *",$2,"* ]]; }
reg_subnet() { echo "172.30.$(reg_get "$1" net).0/24"; }

# ---------------------------------------------------------------- env files (KEY='value', 0600 root)
env_file() { echo "$ENV_DIR/$1.env"; }
env_get() { # file key -> value (empty when absent)
  local line
  [ -f "$1" ] || return 0
  line=$(grep -m1 "^$2=" "$1" || true)
  line="${line#*=}"; line="${line#\'}"; line="${line%\'}"
  printf '%s' "$line"
}
env_set() { # file key value: replaces or appends, atomically, never echoes the value
  local f="$1" k="$2" v="$3" t
  [[ "$k" =~ ^[A-Z][A-Z0-9_]*$ ]] || die "env_set: bad name $k"
  case "$v" in *"'"* | *$'\n'*) die "env_set: $k holds a quote or newline" ;; esac
  install -d -m 700 "$(dirname "$f")"
  [ -f "$f" ] || { : > "$f"; chmod 600 "$f"; }
  t=$(mktemp "$f.XXXXXX"); chmod 600 "$t"
  grep -v "^$k=" "$f" > "$t" || true
  # a caller's `||` turns errexit off: on a full disk the file of before stays as it is
  printf "%s='%s'\n" "$k" "$v" >> "$t" && mv "$t" "$f" || { rm -f "$t"; return 1; }
}
# stack_lock: one at a time for what starts a shared container anew or writes its version: `almash up`, bootstrap.sh (the same file)
# and almash update (lib/update.sh), which holds it until its last backup is made
stack_lock() { install -d -m 700 "$STATE"; exec 4> "$STATE/stack.lock"; flock -w 600 4 || die "an update of a shared image, an infra deploy or another almash up is running: try again when it is done"; }
rand_hex() { openssl rand -hex "${1:-32}"; }
# ensure_secret file key [bytes]: makes the value once, keeps it afterwards
# ensure_field_key slug: FIELD_KEY_1 (32 random bytes, base64) in env/<slug>.env, once: the key @almash/kit/security field encryption
# uses for stored bank account numbers. Kept when it exists; never replaced by a run (a replaced key cannot open old values).
ensure_field_key() { local f; f=$(env_file "$1"); [ -n "$(env_get "$f" FIELD_KEY_1)" ] || env_set "$f" FIELD_KEY_1 "$(openssl rand -base64 32 | tr -d '\n')"; }
ensure_secret() { [ -n "$(env_get "$1" "$2")" ] || env_set "$1" "$2" "$(rand_hex "${3:-32}")"; }

b64url() { openssl base64 -A | tr '+/' '-_' | tr -d '='; }
jwt_hs256() { # secret payload-json
  local h p s
  h=$(printf '%s' '{"alg":"HS256","typ":"JWT"}' | b64url)
  p=$(printf '%s' "$2" | b64url)
  s=$(printf '%s' "$h.$p" | openssl dgst -sha256 -hmac "$1" -binary | b64url)
  printf '%s.%s.%s' "$h" "$p" "$s"
}

# ---------------------------------------------------------------- Postgres access
# pg_super <db> [psql args...]: psql as the cluster superuser (socket, peer); SQL on stdin
pg_super() {
  local db="$1"; shift
  if [ "$PG_MODE" = local ]; then
    psql -X -q -v ON_ERROR_STOP=1 -h "$ALMASH_PG_SOCKET" -p "$ALMASH_PG_PORT" -U "$PG_SUPERUSER" -d "$db" "$@"
  else
    docker exec -i -u postgres "$PG_CONTAINER" psql -X -q -v ON_ERROR_STOP=1 -h /var/run/postgresql -U "$PG_SUPERUSER" -d "$db" "$@"
  fi
}
# pg_super_tool <cmd> <db> [args]: pg_dump or pg_restore as the superuser through the socket
pg_super_tool() {
  local cmd="$1" db="$2"; shift 2
  if [ "$PG_MODE" = local ]; then
    "$cmd" -h "$ALMASH_PG_SOCKET" -p "$ALMASH_PG_PORT" -U "$PG_SUPERUSER" -d "$db" "$@"
  else
    docker exec -i -u postgres "$PG_CONTAINER" "$cmd" -h /var/run/postgresql -U "$PG_SUPERUSER" -d "$db" "$@"
  fi
}

# Every login role's password is kept in env/pg.env as <CODE>_<SUFFIX>_PASSWORD (root only; the postgres container
# is the only one that reads that file). The app and Supabase env files get only their own connection strings.
role_pw_key() { echo "$(reg_get "$1" code)_$2_PASSWORD" | tr '[:lower:]' '[:upper:]'; }
# role_password <slug> <suffix>: the stored password of <code>_<suffix>
role_password() { env_get "$(env_file pg)" "$(role_pw_key "$1" "$2")"; }
# pg_as <slug> <suffix> [cmd] [args...]: runs psql (or pg_dump, pg_restore) as <code>_<suffix> over TCP to
# 127.0.0.1 in the business's database; stdin passes through
pg_as() {
  local slug="$1" suffix="$2" cmd="${3:-psql}" code db pw
  shift 2; [ $# -gt 0 ] && shift
  code=$(reg_get "$slug" code); db=$(reg_get "$slug" db)
  pw=$(role_password "$slug" "$suffix")
  [ -n "$pw" ] || die "no password stored for ${code}_$suffix (run: almash db create $slug)"
  local extra=() flags=(-i)
  [ "$cmd" = psql ] && extra=(-X -q -v ON_ERROR_STOP=1)
  if [ "$PG_MODE" = local ]; then
    PGPASSWORD="$pw" "$cmd" "${extra[@]}" -h 127.0.0.1 -p "$ALMASH_PG_PORT" -U "${code}_$suffix" -d "$db" "$@"
  else
    [ -t 0 ] && [ -t 1 ] && flags=(-it)
    [ -n "${PGOPTIONS:-}" ] && flags+=(-e "PGOPTIONS=$PGOPTIONS")
    docker exec "${flags[@]}" -e PGPASSWORD="$pw" "$PG_CONTAINER" "$cmd" "${extra[@]}" -h 127.0.0.1 -U "${code}_$suffix" -d "$db" "$@"
  fi
}
pg_image() { env_get "$SHARE/compose/pg/.env" PG_IMAGE; }

# local mode only: a Postgres server program, as ALMASH_PG_RUNAS when set (initdb refuses to run as root)
local_pg() {
  local bin="${ALMASH_PG_BIN:+$ALMASH_PG_BIN/}$1"; shift
  if [ -n "${ALMASH_PG_RUNAS:-}" ]; then runuser -u "$ALMASH_PG_RUNAS" -- "$bin" "$@"; else "$bin" "$@"; fi
}

# ---------------------------------------------------------------- scratch Postgres (restore tests, drift check)
# scratch_start <name>: a throwaway server with no network, 1 GB, low priority. Sets SCRATCH_NAME.
# scratch_psql <db> [args], scratch_tool <cmd> [args] (stdin passes through), scratch_stop.
# SCRATCH_LIMIT: seconds one call may take (0: no limit). The drift check sets it: on Dec 26 a `docker exec` never came back,
# and a deploy stood still for half an hour with its lock held.
scratch_start() {
  SCRATCH_NAME="almash-scratch-$1"
  if [ "$PG_MODE" = local ]; then
    SCRATCH_DIR=$(mktemp -d "${TMPDIR:-/tmp}/almash-scratch.XXXXXX")
    SCRATCH_PORT=$(( 20000 + RANDOM % 20000 ))
    [ -n "${ALMASH_PG_RUNAS:-}" ] && chown "$ALMASH_PG_RUNAS" "$SCRATCH_DIR"
    local_pg initdb --no-instructions -A trust -U "$PG_SUPERUSER" -D "$SCRATCH_DIR/data" > /dev/null
    local_pg pg_ctl -s -w -D "$SCRATCH_DIR/data" -l "$SCRATCH_DIR/log" \
      -o "-p $SCRATCH_PORT -k $SCRATCH_DIR -c listen_addresses=''" start > /dev/null
    # the server's image (supabase/postgres) has a role postgres that Supabase's own tables grant to; a plain cluster
    # has only its superuser, so a restore of those tables would fail (restore-test, Dec 6 to 20)
    [ "$PG_SUPERUSER" = postgres ] || scratch_psql postgres -c 'create role postgres nologin'
  else
    docker rm -f "$SCRATCH_NAME" > /dev/null 2>&1 || true
    SCRATCH_PW=$(rand_hex 16)
    # no network (loopback only), 1 GB, one CPU; the image's own superuser password is this run's random one
    docker run -d --name "$SCRATCH_NAME" --network none --memory 1g --cpus 1 --shm-size 256m \
      -e POSTGRES_PASSWORD="$SCRATCH_PW" "$(pg_image)" \
      postgres -c config_file=/etc/postgresql/postgresql.conf -c shared_buffers=256MB -c max_connections=20 -c fsync=off \
      -c archive_mode=off > /dev/null
    local i
    for i in $(seq 1 90); do
      # the image's first start runs its init scripts on a socket-only server: TCP answers only on the real one
      if [ "$(docker exec -e PGPASSWORD="$SCRATCH_PW" "$SCRATCH_NAME" psql -XAtq -h 127.0.0.1 -U "$PG_SUPERUSER" -d postgres -c 'select 1' 2>/dev/null)" = 1 ]; then
        sleep 2; return 0
      fi
      sleep 2
      [ "$i" = 90 ] && { docker logs --tail 30 "$SCRATCH_NAME" >&2; die "scratch Postgres did not start"; }
    done
  fi
}
scratch_psql() {
  local db="$1"; shift
  if [ "$PG_MODE" = local ]; then
    psql -X -q -v ON_ERROR_STOP=1 -h "$SCRATCH_DIR" -p "$SCRATCH_PORT" -U "$PG_SUPERUSER" -d "$db" "$@"
  else
    timeout -k 10 "${SCRATCH_LIMIT:-0}" docker exec -i -e PGPASSWORD="$SCRATCH_PW" "$SCRATCH_NAME" nice -n 10 psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U "$PG_SUPERUSER" -d "$db" "$@"
  fi
}
scratch_tool() {
  local cmd="$1"; shift
  if [ "$PG_MODE" = local ]; then
    "$cmd" -h "$SCRATCH_DIR" -p "$SCRATCH_PORT" -U "$PG_SUPERUSER" "$@"
  else
    timeout -k 10 "${SCRATCH_LIMIT:-0}" docker exec -i -e PGPASSWORD="$SCRATCH_PW" "$SCRATCH_NAME" nice -n 10 "$cmd" -h 127.0.0.1 -U "$PG_SUPERUSER" "$@"
  fi
}
scratch_address() {
  if [ "$PG_MODE" = local ]; then echo "host=$SCRATCH_DIR port=$SCRATCH_PORT user=$PG_SUPERUSER"
  else echo "docker exec -it -e PGPASSWORD=$SCRATCH_PW $SCRATCH_NAME psql -h 127.0.0.1 -U $PG_SUPERUSER"; fi
}
scratch_stop() {
  [ -n "${SCRATCH_NAME:-}" ] || return 0
  if [ "$PG_MODE" = local ]; then
    local_pg pg_ctl -s -D "$SCRATCH_DIR/data" -m immediate stop > /dev/null 2>&1 || true
    rm -rf "$SCRATCH_DIR"
  else
    docker rm -f "$SCRATCH_NAME" > /dev/null 2>&1 || true
  fi
  SCRATCH_NAME=""
}

# work folders removed on exit, whatever the exit (bin/almash's trap)
CLEANUP_DIRS=()
work_dir() { local d; d=$(mktemp -d "${TMPDIR:-/tmp}/almash-$1.XXXXXX"); CLEANUP_DIRS+=("$d"); echo "$d"; }
cleanup_all() {
  scratch_stop
  local d; for d in "${CLEANUP_DIRS[@]}"; do [ -n "$d" ] && rm -rf "$d"; done
  return 0
}

# ---------------------------------------------------------------- job results and alerts
# job_run <job> <slug> <ok|failed> <detail-json>: appends to log/jobs.jsonl (ids and counts only, no personal data)
# and sends the hub a signed call (spec 5.2, 7.1): the run on the job page, an alert when it failed.
job_run() {
  local line
  line=$(jq -nc --arg job "$1" --arg biz "$2" --arg status "$3" --argjson detail "${4:-{\}}" --arg at "$(date -u +%FT%TZ)" \
    '{job: $job, biz: $biz, status: $status, at: $at, detail: $detail,
      business: $biz, ok: ($status == "ok"), started_at: $at, finished_at: $at, note: ($detail | tostring | .[0:300])}')
  install -d -m 750 "$LOG_DIR"
  echo "$line" >> "$LOG_DIR/jobs.jsonl"
  hub_call /internal/v1/job-runs "$line" > /dev/null 2>&1 || true
}
# hub_call <path> <json body>: a signed POST to the hub (spec 7.1) with the key both sides already have (HUB_JOBS_SECRET in the
# hub's settings, base64; key id hub-jobs), through Caddy's container: the hub's internal routes have no public address.
hub_call() {
  local secret ts body_sha sig rid
  secret=$(env_get "$(env_file hub)" HUB_JOBS_SECRET)
  [ -n "$secret" ] || return 1
  secret=$(printf '%s' "$secret" | base64 -d 2>/dev/null | od -An -v -tx1 | tr -d ' \n')
  ts=$(date +%s); rid=$(cat /proc/sys/kernel/random/uuid)
  body_sha=$(printf '%s' "$2" | sha256sum | cut -d' ' -f1)
  sig=$(printf '%s\nPOST\n%s\n%s' "$ts" "$1" "$body_sha" | openssl dgst -sha256 -mac HMAC -macopt "hexkey:$secret" | awk '{print $NF}')
  docker exec caddy wget -q -T 10 -O - --post-data="$2" --header 'content-type: application/json' --header "x-almash-key: hub-jobs" \
    --header "x-almash-timestamp: $ts" --header "x-almash-signature: v1=$sig" --header "x-almash-request-id: $rid" "http://hub-web:3000$1"
}
# alert <key> <fault|clear> <message>: once per fault, again when cleared, at most every 30 minutes (spec 11).
# Goes to the hub's alert endpoint; ALERT_WEBHOOK_URL in env/ops.env is the fallback when the hub is down.
alert() {
  local key="$1" kind="$2" msg="$3" f last now body hook
  install -d -m 700 "$STATE/alerts"
  f="$STATE/alerts/$(printf '%s' "$key" | tr -c 'a-zA-Z0-9_.-' '_')"
  now=$(date +%s)
  if [ "$kind" = fault ]; then
    last=$(cat "$f" 2>/dev/null || echo 0)
    [ $(( now - last )) -lt 1800 ] && return 0
    echo "$now" > "$f"
  else
    [ -f "$f" ] || return 0
  fi
  body=$(jq -nc --arg k "$key" --arg kind "$kind" --arg m "$msg" --arg host "$(hostname)" \
    '{key: $k, kind: $kind, message: $m, host: $host, severity: (if $kind == "fault" then "urgent" else "info" end)}')
  say "alert $kind: $msg"
  # these jobs report their own failure through job_run, which raises the hub's alert: one fault, one alert
  case "$key" in backup-dump-* | backup-restore-test-* | backup-drive | backup-drive-restore-test | walg-base) [ "$kind" = fault ] || rm -f "$f"; return 0 ;; esac
  # a clear the hub did not take is sent again on the next look, so an alert never stays open for a fault that is gone
  if hub_call /internal/v1/alerts "$body" > /dev/null 2>&1 || [ -z "$(env_get "$(env_file hub)" HUB_JOBS_SECRET)" ]; then
    [ "$kind" = fault ] || rm -f "$f"
    [ -z "$(env_get "$(env_file hub)" HUB_JOBS_SECRET)" ] || return 0
  fi
  hook=$(env_get "$(env_file ops)" ALERT_WEBHOOK_URL)
  if [ -n "$hook" ] && curl -fsS -m 10 -X POST "$hook" -H 'content-type: application/json' --data "$body" > /dev/null 2>&1; then return 0; fi
  # this time nobody heard it: the next look tells it, not the one in half an hour. The file stays, because an earlier try may have
  # reached the hub: without the file its alert would never be cleared
  [ "$kind" != fault ] || echo 0 > "$f"
  return 0
}
