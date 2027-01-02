#!/usr/bin/env bash
# One command: a fresh hub database, every migration (as hub_owner, the way `almash migrate` runs them), every test.
#
#   hub/scripts/test-db.sh
#
# Starts a throwaway PostgreSQL server (initdb/pg_ctl/psql 15+ on PATH or under /usr/lib/postgresql/*/bin) in
# $HUB_TEST_TMP (default: a new temp directory) and removes it afterwards. To use a server you already run, set
#   HUB_TEST_PGURL=postgres://postgres@host:5432/postgres     (a superuser: the script creates roles and the database)
# The shared test-runner pattern (test.* helpers; assertions never abort, the summary lists every failure).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MIGRATIONS="$ROOT/db/migrations"
TESTS="$ROOT/db/tests"
DB="${HUB_TEST_DB:-hub_test}"

find_bin() {
  local b
  if command -v "$1" >/dev/null 2>&1; then command -v "$1"; return; fi
  for b in /usr/lib/postgresql/*/bin/"$1" /usr/local/opt/postgresql*/bin/"$1" /opt/homebrew/opt/postgresql*/bin/"$1"; do
    [ -x "$b" ] && { echo "$b"; return; }
  done
  echo "missing PostgreSQL program: $1" >&2; exit 2
}

PSQL="$(find_bin psql)"
CLEANUP_DIR=""
AS_PG=()
cleanup() {
  if [ -n "${HUB_TEST_KEEP:-}" ] && [ -n "$CLEANUP_DIR" ]; then echo "kept: $DB_URL (stop: pg_ctl -D $CLEANUP_DIR/data stop)"; return; fi
  if [ -n "$CLEANUP_DIR" ]; then
    ${AS_PG[@]+"${AS_PG[@]}"} "$PG_CTL" -D "$CLEANUP_DIR/data" -m immediate stop >/dev/null 2>&1 || true
    rm -rf "$CLEANUP_DIR"
  fi
}
trap cleanup EXIT

if [ -n "${HUB_TEST_PGURL:-}" ]; then
  ADMIN_URL="$HUB_TEST_PGURL"
  DB_URL="${HUB_TEST_PGURL%/*}/$DB"
else
  INITDB="$(find_bin initdb)"; PG_CTL="$(find_bin pg_ctl)"
  if [ "$(id -u)" = "0" ]; then
    id postgres >/dev/null 2>&1 || { echo "running as root needs a 'postgres' system user" >&2; exit 2; }
    AS_PG=(runuser -u postgres --)
  fi
  if [ -n "${HUB_TEST_TMP:-}" ]; then
    mkdir -p "$HUB_TEST_TMP"; CLEANUP_DIR="$HUB_TEST_TMP"
    [ ${#AS_PG[@]} -eq 0 ] || chown postgres "$CLEANUP_DIR"
  else
    CLEANUP_DIR="$(mktemp -d)"; [ ${#AS_PG[@]} -eq 0 ] || chown postgres "$CLEANUP_DIR"
  fi
  PORT="${HUB_TEST_PORT:-54339}"
  ${AS_PG[@]+"${AS_PG[@]}"} "$INITDB" -D "$CLEANUP_DIR/data" -U postgres -A trust -E UTF8 --locale=C >/dev/null
  ${AS_PG[@]+"${AS_PG[@]}"} "$PG_CTL" -D "$CLEANUP_DIR/data" -l "$CLEANUP_DIR/log" -w \
      -o "-k $CLEANUP_DIR -p $PORT -c listen_addresses='' -c timezone=UTC -c fsync=off" start >/dev/null
  chmod 755 "$CLEANUP_DIR"
  ADMIN_URL="postgresql://postgres@/postgres?host=$CLEANUP_DIR&port=$PORT"
  DB_URL="postgresql://postgres@/$DB?host=$CLEANUP_DIR&port=$PORT"
fi

run() { "$PSQL" -X -q -v ON_ERROR_STOP=1 "$@"; }

echo "== roles and database (as infra/pg/create-db.sql.tmpl makes them, section 3)"
run "$ADMIN_URL" <<SQL
drop database if exists $DB;
do \$\$ begin
  if not exists (select 1 from pg_roles where rolname = 'hub_owner') then create role hub_owner nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'hub_migrator') then create role hub_migrator login in role hub_owner; end if;
  if not exists (select 1 from pg_roles where rolname = 'hub_app') then create role hub_app login; end if;
  if not exists (select 1 from pg_roles where rolname = 'hub_backup') then create role hub_backup login; end if;
end \$\$;
create database $DB owner hub_owner;
revoke all on database $DB from public;
grant connect on database $DB to hub_migrator, hub_app, hub_backup;
alter role hub_app set statement_timeout = '15s';
SQL
run "$DB_URL" -c "alter database $DB set timezone to 'UTC'" \
              -c "revoke create on schema public from public" -c "revoke all on schema public from public" \
              -c "grant usage on schema public to hub_app, hub_backup"
while read -r ext; do
  [ -n "$ext" ] && run "$DB_URL" -c "create extension if not exists \"$ext\" schema public"
done < "$ROOT/db/extensions.txt"

echo "== migrations (each one transaction, as hub_owner)"
for f in "$MIGRATIONS"/[0-9][0-9][0-9][0-9]_*.sql; do
  b="$(basename "$f")"; n="${b%%_*}"; sha="$(sha256sum "$f" | cut -d' ' -f1)"
  echo "   $b"
  run "$DB_URL" -1 -c "set role hub_owner" -f "$f" \
      -c "insert into app.schema_migrations (number, name, sha256, applied_by) values ($((10#$n)), '${b%.sql}', '$sha', 'test-db')" >/dev/null
done
echo "   tables: $("$PSQL" -X -q -At "$DB_URL" -c "select count(*) from pg_tables where schemaname in ('hub','app')")" \
     " functions: $("$PSQL" -X -q -At "$DB_URL" -c "select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app'")"

echo "== tests (a failed assertion prints a WARNING line and is listed in the summary)"
run "$DB_URL" -f "$TESTS/helpers.sql" >/dev/null
for f in "$TESTS"/[0-9]*.sql; do
  echo "   $(basename "$f")"
  run "$DB_URL" -f "$f" >/dev/null
done

echo "   plain words (kit)"; run "$DB_URL" -f "$ROOT/../packages/kit/src/sql/plain-words.sql" >/dev/null

echo "== summary"
"$PSQL" -X -q -At "$DB_URL" -f "$TESTS/summary.sql"
FAILED="$("$PSQL" -X -q -At "$DB_URL" -c "select count(*) from test.results where not passed")"
[ "$FAILED" = "0" ] || { echo "FAILED: $FAILED assertion(s)"; exit 1; }
echo "ALL TESTS PASSED"
