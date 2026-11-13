#!/usr/bin/env bash
# Database isolation test (spec 3 "Done when", 10.3). Run as root on the server: /opt/almash/share/pg/test-isolation.sh
# For every app on the server (the hub included), from inside that app's own Docker network:
#   - its app role reaches its own database, and every other database refuses it (42 business pairs plus the hub's)
#   - its app role cannot create a table in public
#   - as anon (through the authenticator), every base table in public and app gives permission denied or zero rows
# Also from the host: each app role to another database on 127.0.0.1 is refused.
# Only databases that exist are tested. Exits 1 on any failure and names it.
# Local smoke test: ALMASH_PG_MODE=local runs every connection directly to 127.0.0.1 (see docs/runbooks/bootstrap.md).
set -euo pipefail
SELF_DIR="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")" && pwd)"
# shellcheck disable=SC1091 # installed beside it as /opt/almash/lib
. "${ALMASH_LIB:-$SELF_DIR/../lib}/common.sh"
# shellcheck disable=SC1091
. "${ALMASH_LIB:-$SELF_DIR/../lib}/db.sh"

fails=0; passes=0
ok() { passes=$((passes + 1)); }
bad() { fails=$((fails + 1)); echo "FAIL: $*"; }

# try <from-slug> <role> <password> <db> <sql>: prints psql's output, returns its exit code
try() {
  if [ "$PG_MODE" = local ]; then
    PGPASSWORD="$3" PGCONNECT_TIMEOUT=5 psql -XAtq -h 127.0.0.1 -p "$ALMASH_PG_PORT" -U "$2" -d "$4" -c "$5" 2>&1
  else
    docker run --rm --network "net-$1" -e PGPASSWORD="$3" -e PGCONNECT_TIMEOUT=5 --entrypoint psql "$(pg_image)" \
      -XAtq -h postgres -U "$2" -d "$4" -c "$5" 2>&1
  fi
}
host_try() { # from the host to 127.0.0.1:5432 (the published port)
  [ "$PG_MODE" = local ] && return 1
  docker run --rm --network host -e PGPASSWORD="$2" -e PGCONNECT_TIMEOUT=5 --entrypoint psql "$(pg_image)" \
    -XAtq -h 127.0.0.1 -U "$1" -d "$3" -c 'select 1' > /dev/null 2>&1
}

existing=$(pg_super postgres -Atc "select datname from pg_database")
slugs=()
for s in $(reg_slugs); do grep -qxF "$(reg_get "$s" db)" <<<"$existing" && slugs+=("$s"); done
echo "testing ${#slugs[@]} databases: ${slugs[*]}"

for a in "${slugs[@]}"; do
  code=$(reg_get "$a" code); role="${code}_app"; pw=$(role_password "$a" app)
  for b in "${slugs[@]}"; do
    db=$(reg_get "$b" db)
    if [ "$a" = "$b" ]; then
      if out=$(try "$a" "$role" "$pw" "$db" 'select 1') && [ "$out" = 1 ]; then ok; else bad "$role cannot reach its own database $db: $out"; fi
    else
      if out=$(try "$a" "$role" "$pw" "$db" 'select 1'); then bad "$role reached $db"; else ok; fi
      if host_try "$role" "$pw" "$db"; then bad "$role reached $db from the host"; else ok; fi
    fi
  done
  db=$(reg_get "$a" db)
  if out=$(try "$a" "$role" "$pw" "$db" 'create table public.isolation_probe ()'); then
    bad "$role created a table in $db"
    try "$a" "${code}_app" "$pw" "$db" 'drop table public.isolation_probe' > /dev/null || true
  else ok; fi
  if reg_has_service "$a" rest; then
    apw=$(role_password "$a" authenticator)
    tables=$(pg_super "$db" -Atc "select format('%I.%I', schemaname, tablename) from pg_tables where schemaname in ('public', 'app')")
    for t in $tables; do
      out=$(try "$a" "${code}_authenticator" "$apw" "$db" "set role anon; select count(*) from $t") || true
      case "$out" in
        0 | *"permission denied"*) ok ;;
        *) bad "anon reads $t in $db: $out" ;;
      esac
    done
  fi
done
echo "isolation: $passes passed, $fails failed"
[ "$fails" = 0 ]
