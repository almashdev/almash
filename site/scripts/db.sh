#!/usr/bin/env bash
# One command for the site database on a Postgres you already run (a superuser URL in SITE_PGURL):
#   scripts/db.sh test     fresh database almash_site_test, every migration as alm_owner, every db/tests/*.sql
#   scripts/db.sh dev      fresh database almash_site_dev with the migrations and db/dev-seed.sql (for the smoke run)
# Roles are made the way infra/pg/create-db.sql.tmpl makes them (alm_owner, alm_app in service_role, anon, authenticated).
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MODE="${1:-test}"
ADMIN="${SITE_PGURL:-postgresql://postgres@127.0.0.1:55401/postgres}"
DB="almash_site_${MODE}"
URL="${ADMIN%/*}/$DB"
run() { psql -X -q -v ON_ERROR_STOP=1 "$@"; }

run "$ADMIN" <<SQL
drop database if exists $DB with (force);
select format('create role %I nologin', r) from unnest(array['anon', 'authenticated', 'service_role', 'alm_owner']) r where not exists (select 1 from pg_roles where rolname = r) \gexec
select 'create role alm_app login' where not exists (select 1 from pg_roles where rolname = 'alm_app') \gexec
grant service_role to alm_app;
create database $DB owner alm_owner;
revoke all on database $DB from public;
grant connect on database $DB to alm_app;
SQL
run "$URL" -c "alter database $DB set timezone to 'UTC'" -c "revoke all on schema public from public" -c "grant usage on schema public to alm_owner, service_role" \
           -c "create schema app authorization alm_owner"

echo "== migrations (each one transaction, as alm_owner)"
for f in "$ROOT"/db/migrations/[0-9][0-9][0-9][0-9]_*.sql; do
  echo "   $(basename "$f")"
  run "$URL" -1 -c "set role alm_owner" -f "$f" >/dev/null
done
if [ "$MODE" = dev ]; then
  [ -f "$ROOT/db/dev-seed.sql" ] && run "$URL" -f "$ROOT/db/dev-seed.sql" >/dev/null
  echo "ready: ${URL/postgres@/alm_app@}"; exit 0
fi

echo "== tests (a failed assertion prints a WARNING line and is listed in the summary)"
run "$URL" -f "$ROOT/../packages/kit/src/sql/test-helpers.sql" >/dev/null
for f in "$ROOT"/db/tests/[0-9]*.sql; do
  echo "   $(basename "$f")"
  run "$URL" -f "$f" >/dev/null
done
run "$URL" -f "$ROOT/../packages/kit/src/sql/plain-words.sql" >/dev/null
psql -X -q -At "$URL" -c "select suite || ': ' || count(*) filter (where passed) || ' passed, ' || count(*) filter (where not passed) || ' failed' from test.results group by suite order by suite"
FAILED="$(psql -X -q -At "$URL" -c "select count(*) from test.results where not passed")"
[ "$FAILED" = "0" ] || { psql -X -q -At "$URL" -c "select suite || ' / ' || name || ': ' || coalesce(detail, '') from test.results where not passed"; echo "FAILED: $FAILED assertion(s)"; exit 1; }
echo "ALL TESTS PASSED"
