#!/usr/bin/env bash
# Test of mask-sql-errors.sed and mask_run (REQ-103): the public deploy log shows the kind of a database error, never a value,
# and a failed command still fails.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export ALMASH_SHARE="$ROOT"
# shellcheck source=/dev/null
. "$ROOT/lib/common.sh"
fail() { echo "FAIL $1"; exit 1; }
is() { local got; got=$(printf '%b' "$2" | mask_sql_errors); [ "$got" = "$(printf '%b' "$3")" ] || { printf 'FAIL %s\nwant: %b\ngot:  %s\n' "$1" "$3" "$got"; exit 1; }; echo "ok $1"; }
H='(value hidden: the public log never shows table data)'
is 'a duplicate key' 'psql:<stdin>:12: ERROR:  duplicate key value violates unique constraint "person_email_key"\nDETAIL:  Key (email)=(ann@example.test) already exists.\n' \
  "psql:<stdin>:12: ERROR:  duplicate key value violates unique constraint \"person_email_key\"\nDETAIL:  $H"
is 'a failing row over several lines' 'ERROR:  new row for relation "person" violates check constraint "person_ck"\nDETAIL:  Failing row contains (1, Ann\nExample, 12 Main St).\nCONTEXT:  PL/pgSQL function app.x(jsonb) line 3 at RAISE\n' \
  "ERROR:  new row for relation \"person\" violates check constraint \"person_ck\"\nDETAIL:  $H\nCONTEXT:  PL/pgSQL function app.x(jsonb) line 3 at RAISE"
is 'a bad value' 'ERROR:  invalid input syntax for type uuid: "Ann Example"\nCONTEXT:  COPY person, line 1, column id: "Ann Example"\n' \
  'ERROR:  invalid input syntax for type uuid: "(value hidden)"\nCONTEXT:  COPY person, line 1, column id: "(value hidden)"'
is 'a statement in the context' "ERROR:  division by zero\nCONTEXT:  SQL statement \"update person set name = 'Ann'\n where id = 7\"\n" \
  'ERROR:  division by zero\nCONTEXT:  SQL statement "(value hidden)"'
is 'a raised message' "ERROR:  No match for ann.b@example.test, +1 555 010 0199, (416) 555-0199 or 'Ann'\nHINT:  Can't guess it.\n" \
  "ERROR:  No match for (email hidden), (number hidden), (number hidden) or '(value hidden)'\nHINT:  Can't guess it."
is 'names and our own lines stay' '[almash] zillions: applied 0093_x.sql (1s)\nERROR:  column "nope" of relation "app.person" does not exist\nERROR:  syntax error at or near "selct"\nLINE 3: selct 1\n        ^\n' \
  "[almash] zillions: applied 0093_x.sql (1s)\nERROR:  column \"nope\" of relation \"app.person\" does not exist\nERROR:  syntax error at or near \"selct\"\nLINE 3: $H\n        ^"

both() { cat; echo 'ERROR:  bad "Ann"' >&2; return "$1"; }
rc=0; out=$(echo in | mask_run both 3 2> /tmp/mask-err.$$) || rc=$?
err=$(cat /tmp/mask-err.$$); rm -f /tmp/mask-err.$$
[ "$rc" = 3 ] && [ "$out" = in ] && [ "$err" = 'ERROR:  bad "(value hidden)"' ] || fail "mask_run: rc=$rc out=$out err=$err"
# the runner's own form: a failure inside `if ! { ... } | mask_run ...` is seen, with and without the caller's pipefail
if echo x | mask_run both 1 > /dev/null 2>&1; then fail 'a failed command passed'; fi
if ( set +o pipefail; echo x | mask_run both 1 > /dev/null 2>&1 ); then fail 'a failed command passed without pipefail'; fi
echo x | mask_run both 0 > /dev/null 2>&1 || fail 'a good command failed'
rc=0; err=$(export SHARE=/nowhere; echo x | mask_run both 0 2>&1 > /dev/null) || rc=$?
[ "$rc" = 0 ] && [[ "$err" != *Ann* ]] || fail "without the mask file: rc=$rc $err"
if grep -nE '\| *(pg_super|pg_as|scratch_psql) |^ *(pg_super|pg_as|scratch_psql) ' "$ROOT/lib/migrate.sh"; then fail 'migrate.sh calls psql without the mask'; fi
echo 'mask test passed'
