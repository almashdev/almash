# shellcheck shell=bash
# almash migrate <slug> <dir> and almash db drift <slug> <dir> (spec section 4). Sourced by bin/almash.
#
# <dir> is a repository's db/ folder (with migrations/ and optionally extensions.txt) or the migrations folder
# itself. Files: NNNN_lower_snake.sql, applied in number order, each in one transaction as <code>_migrator after
# `set role <code>_owner`, recorded in app.schema_migrations with its SHA-256. An applied file whose hash differs
# from the repository's, an applied file missing from the repository, or a pending file numbered below an applied
# one stops the run before anything is changed. What psql says about an error reaches a public deploy log: every call here goes
# through mask_run (common.sh), which hides the values and keeps the kind of error and the exit status.

MIG_NAME_RE='^([0-9]{4})_([a-z0-9]+(_[a-z0-9]+)*)\.sql$'

# mig_toplevel <file>: the SQL with comments and dollar-quoted bodies ($$...$$, $tag$...$tag$) removed
mig_toplevel() {
  perl -0777 -pe 's/--[^\n]*//g; s/\$([A-Za-z_][A-Za-z0-9_]*|)\$.*?\$\1\$/\$\$/gs' "$1"
}

mig_dirs() { # dir -> sets MIG_DIR and EXT_FILE
  local d="${1%/}"
  [ -d "$d" ] || die "no such folder: $d"
  if [ -d "$d/migrations" ]; then MIG_DIR="$d/migrations"; EXT_FILE="$d/extensions.txt"
  else MIG_DIR="$d"; EXT_FILE="$(dirname "$d")/extensions.txt"; fi
}

# mig_scan: checks every file name and body; fills MIG_FILES (sorted) and MIG_SHA[number]
mig_scan() {
  local f base n bad=()
  declare -gA MIG_SHA=() MIG_BASE=()
  MIG_FILES=()
  while IFS= read -r f; do
    base=$(basename "$f")
    if ! [[ "$base" =~ $MIG_NAME_RE ]]; then bad+=("$base: name is not NNNN_lower_snake.sql"); continue; fi
    n=$((10#${BASH_REMATCH[1]}))
    [ -n "${MIG_BASE[$n]:-}" ] && { bad+=("$base: number ${BASH_REMATCH[1]} is also used by ${MIG_BASE[$n]}"); continue; }
    MIG_BASE[$n]="$base"
    MIG_SHA[$n]=$(sha256sum "$f" | cut -d' ' -f1)
    MIG_FILES+=("$f")
    # one transaction per file is the runner's: no transaction control, no psql commands, no extensions. Checked on
    # the top level only: a function body ($$ ... $$) may end a block with `end;`, which is not transaction control.
    if mig_toplevel "$f" | grep -qiE '^[[:space:]]*(begin|commit|rollback|end|start[[:space:]]+transaction|abort)[[:space:]]*(transaction|work)?[[:space:]]*;'; then
      bad+=("$base: holds transaction control (each file already runs in one transaction)")
    fi
    # shellcheck disable=SC1003 # a literal backslash
    if grep -qE '^[[:space:]]*\\' "$f"; then bad+=("$base: holds a psql command (a line starting with a backslash)"); fi
    # `create extension if not exists <name>` is a no-op for a name db/extensions.txt lists (created first, by the
    # superuser); anything else that creates, drops or changes an extension is refused
    local stmt ext
    while IFS= read -r stmt; do
      [ -n "$stmt" ] || continue
      ext=$(sed -nE 's/^create[[:space:]]+extension[[:space:]]+if[[:space:]]+not[[:space:]]+exists[[:space:]]+"?([a-z0-9_-]+)"?.*$/\1/ip' <<<"$stmt")
      if [ -n "$ext" ] && [ -f "$EXT_FILE" ] && sed 's/#.*//' "$EXT_FILE" | tr -d ' \t' | grep -qxiF "$ext"; then continue; fi
      bad+=("$base: creates or changes an extension (ask for it in db/extensions.txt instead)")
      break
    done < <(mig_toplevel "$f" | tr '\n' ' ' | grep -oiE '(create|drop|alter)[[:space:]]+extension[^;]*' || true)
  done < <(find "$MIG_DIR" -maxdepth 1 -type f \( -name '*.sql' -o -name '*.SQL' \) | sort)
  if [ "${#bad[@]}" -gt 0 ]; then printf '[almash] migration refused: %s\n' "${bad[@]}" >&2; exit 1; fi
}

# mig_rehash_ok <number> <old sha> <new sha>: true when rehash.conf in the migrations folder lists exactly this pair
mig_rehash_ok() {
  local f="$MIG_DIR/rehash.conf" a b c
  [ -f "$f" ] || return 1
  while read -r a b c _; do
    [ "${a:0:1}" = "#" ] && continue
    [ -n "$a" ] && [ "$((10#$a))" = "$((10#$1))" ] && [ "$b" = "$2" ] && [ "$c" = "$3" ] && return 0
  done < "$f"
  return 1
}

# mig_applied <slug>: "number|name|sha256" lines from the live table
mig_applied() {
  local code; code=$(reg_get "$1" code)
  printf 'set role %s_owner;\nselect number, name, sha256 from app.schema_migrations order by number;\n' "$code" |
    mask_run pg_as "$1" migrator psql -At -F'|'
}

# mig_extensions <slug>: creates what db/extensions.txt asks for, when the allow-list has it
# mig_grant_backup <slug>: the dump role reads a business schema only with USAGE (tables come from default privileges)
mig_grant_backup() {
  local s="$1" code
  code=$(reg_get "$s" code)
  cat <<SQL | mask_run pg_super "$(reg_get "$s" db)" > /dev/null
do \$g\$ declare n text; begin
  for n in select nspname from pg_namespace
    where nspname not in ('pg_catalog','information_schema','extensions','pg_toast','auth','storage','realtime','_realtime','graphql','graphql_public','vault','pgsodium','pgsodium_masks','supabase_functions','supabase_migrations','net','cron','pgbouncer')
      and nspname not like 'pg\\_%'
  loop execute format('grant usage on schema %I to ${code}_backup', n); end loop;
end \$g\$;
SQL
}

# mig_grant_auth <slug>: a business whose policies call auth.jwt() / auth.uid() / auth.role() (Supabase's helpers, made by Auth)
# needs its owner role to use the auth schema when a migration creates such a policy
mig_grant_auth_sql() {
  local code="$1"
  cat <<SQL
do \$g\$ declare f regprocedure; begin
  if exists (select 1 from pg_namespace where nspname = 'auth') and exists (select 1 from pg_roles where rolname = '${code}_owner') then
    execute 'grant usage on schema auth to ${code}_owner';
    for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'auth' and p.proname in ('jwt', 'uid', 'role', 'email')
    loop execute format('grant execute on function %s to ${code}_owner', f); end loop;
  end if;
end \$g\$;
SQL
}
mig_grant_auth() {
  local s="$1"
  mig_grant_auth_sql "$(reg_get "$s" code)" | mask_run pg_super "$(reg_get "$s" db)" > /dev/null
}

mig_extensions() {
  local s="$1" name sql=""
  [ -f "$EXT_FILE" ] || return 0
  while IFS= read -r name; do
    name="${name%%#*}"; name="$(echo "$name" | tr -d '[:space:]')"
    [ -n "$name" ] || continue
    grep -qxF "$name" <(grep -vE '^[[:space:]]*(#|$)' "$SHARE/pg/extensions-allowed.txt") ||
      die "extension '$name' (in $EXT_FILE) is not on infra/pg/extensions-allowed.txt"
    [ -n "$sql" ] || sql="set client_min_messages = warning;"$'\n'
    sql="${sql}create extension if not exists \"$name\" schema extensions;"$'\n'
  done < "$EXT_FILE"
  [ -n "$sql" ] && printf '%s' "$sql" | mask_run pg_super "$(reg_get "$s" db)" > /dev/null
  return 0
}

# mig_prep_sql <file> <highest-applied>: superuser statements to run before a migration. The server's create-db step
# prepares the migration table and the internal_api schema (so the first connection can read them) and keeps pgcrypto in
# schema extensions; a migration that creates them itself, or calls public.digest (the hub's audit trigger), needs the
# empty prepared copy dropped (restrict: anything non-empty stays and the migration fails loudly) or a thin wrapper.
mig_prep_sql() {
  local f="$1" maxa="$2"
  if [ "$maxa" = 0 ] && grep -qiE '^create[[:space:]]+table[[:space:]]+app\.schema_migrations[[:space:]]*\(' "$f"; then
    echo 'drop table if exists app.schema_migrations restrict;'
  fi
  if grep -qiE '^create[[:space:]]+schema[[:space:]]+internal_api[[:space:]]*;' "$f"; then
    echo 'drop schema if exists internal_api restrict;'
  fi
  # these apps' migrations were written for pgcrypto, citext and pg_trgm in schema public (public.digest, public.gin_trgm_ops,
  # functions that fix their search path to pg_catalog, public); the server made them in schema extensions, so move the
  # ones the app lists in db/extensions.txt
  local ext
  for ext in pgcrypto citext pg_trgm btree_gist; do
    if [ -f "$EXT_FILE" ] && grep -qx "$ext" <(sed 's/#.*//' "$EXT_FILE" | tr -d ' \t'); then
      [ "$ext" = pgcrypto ] && printf '%s\n' "do \$m\$ begin if exists (select 1 from pg_extension e join pg_namespace n on n.oid = e.extnamespace where e.extname = 'pgcrypto' and n.nspname = 'extensions') then drop function if exists public.digest(text, text); drop function if exists public.digest(bytea, text); end if; end \$m\$;"
      printf '%s\n' "do \$m\$ begin if exists (select 1 from pg_extension e join pg_namespace n on n.oid = e.extnamespace where e.extname = '$ext' and n.nspname = 'extensions') then alter extension \"$ext\" set schema public; end if; end \$m\$;"
    fi
  done
}

cmd_migrate() {
  local s="${1:-}" dir="${2:-}" code n f base num name sha maxa=0 pending=() actor t0
  reg_check "$s"; [ -n "$dir" ] || die "usage: almash migrate <slug> <dir>"
  code=$(reg_get "$s" code)
  mig_dirs "$dir"; mig_scan
  install -d -m 700 "$STATE"
  exec 8> "$STATE/migrate-$s.lock"
  flock -w 120 8 || die "another migration of $s is running"

  declare -A applied=()
  while IFS='|' read -r num name sha; do
    [ -n "$num" ] || continue
    applied[$num]=1
    [ "$num" -gt "$maxa" ] && maxa=$num
    base="${MIG_BASE[$num]:-}"
    [ -n "$base" ] || die "applied migration $(printf %04d "$num")_$name is missing from $MIG_DIR (history is fixed: never remove a file)"
    [ "$base" = "$(printf %04d "$num")_$name.sql" ] || die "applied migration $(printf %04d "$num")_$name was renamed to $base"
    if [ "${MIG_SHA[$num]}" != "$sha" ]; then
      # An owner-approved record fix (rehash.conf in the migrations folder: `NNNN old_sha new_sha`): only this exact pair, and
      # only after the deploy's drift check has shown the live schema equals the one these files build.
      mig_rehash_ok "$num" "$sha" "${MIG_SHA[$num]}" || die "$base was edited after it was applied (database $sha, file ${MIG_SHA[$num]}); write a new migration instead"
      printf "update app.schema_migrations set sha256 = '%s' where number = %d and sha256 = '%s';\n" "${MIG_SHA[$num]}" "$num" "$sha" | mask_run pg_super "$(reg_get "$s" db)" > /dev/null
      say "$s: recorded hash of $base corrected (rehash.conf)"
    fi
  done < <(mig_applied "$s")

  mig_extensions "$s"
  mig_grant_backup "$s"
  mig_grant_auth "$s"
  for f in "${MIG_FILES[@]}"; do
    base=$(basename "$f"); n=$((10#${base:0:4}))
    [ -n "${applied[$n]:-}" ] && continue
    [ "$n" -lt "$maxa" ] && die "$base is not applied but $(printf %04d "$maxa") already is: migrations apply in number order (renumber it above $(printf %04d "$maxa"))"
    pending+=("$f")
  done
  if [ "${#pending[@]}" = 0 ]; then say "$s: up to date at $(printf %04d "$maxa")"; echo "$maxa"; return 0; fi

  actor="${ALMASH_ACTOR:-$(id -un)}"; actor=$(echo "$actor" | tr -cd 'A-Za-z0-9._@:/-' | cut -c1-80)
  for f in "${pending[@]}"; do
    base=$(basename "$f"); n=$((10#${base:0:4})); name="${base:5}"; name="${name%.sql}"
    t0=$(date +%s)
    mig_prep_sql "$f" "$maxa" | mask_run pg_super "$(reg_get "$s" db)" > /dev/null
    if ! {
      printf 'set client_min_messages = warning;\nbegin;\nset role %s_owner;\n' "$code"
      cat "$f"
      printf '\n;\nset role %s_owner;\n' "$code"
      printf "insert into app.schema_migrations (number, name, sha256, applied_by) values (%d, '%s', '%s', session_user || ' via %s');\n" \
        "$n" "$name" "${MIG_SHA[$n]}" "$actor"
      printf 'commit;\n'
    } | mask_run pg_as "$s" migrator psql > /dev/null; then
      job_run migrate "$s" failed "{\"number\":$n}"
      die "$base failed; it was rolled back and nothing after it ran"
    fi
    say "$s: applied $base ($(( $(date +%s) - t0 ))s)"
    maxa=$n
  done
  mig_grant_backup "$s"
  mig_grant_auth "$s"
  job_run migrate "$s" ok "{\"number\":$maxa,\"applied\":${#pending[@]}}"
  echo "$maxa"
}

# ---------------------------------------------------------------- drift check
# Strips what differs between two dumps of the same shape: comments, SET lines, psql restrict keys, blank lines. A moment
# with a fraction of a second is a clock reading: a migration wrote now() into a function or a default, and a second run
# writes another one (zillions 0237, Jan 2: every later deploy stopped). A moment a person typed has no fraction and counts.
drift_normalise() { grep -vE '^(--|SET |SELECT pg_catalog\.set_config|\\(un)?restrict |[[:space:]]*$)|^GRANT USAGE ON SCHEMA .* TO [a-z0-9_]+_backup;$|^GRANT SELECT ON TABLE app\.schema_migrations TO (service_role|[a-z0-9_]+_internal_ro);$|^(GRANT .*|ALTER DEFAULT PRIVILEGES .* GRANT .*) TO [a-z0-9_]+_internal_ro;$|^GRANT (USAGE ON SCHEMA auth|EXECUTE ON FUNCTION auth\..*) TO [a-z0-9_]+_owner;$' |
  perl -pe 'if (/^CREATE POLICY /) { s/ TO ((?:[a-z_][a-z0-9_]*)(?:, [a-z_][a-z0-9_]*)+)(?= (?:USING|WITH CHECK)|;)/" TO " . join(", ", sort split(m{, }, $1))/e }
    s/\x27\d{4}-\d\d-\d\d \d\d:\d\d:\d\d\.\d{1,6}[+-]\d\d(?::\d\d)?\x27::(?=timestamp)/\x27<clock>\x27::/g'; }
DRIFT_EXCLUDE=(-N auth -N storage -N extensions -N realtime -N _realtime -N graphql -N graphql_public -N vault
  -N pgsodium -N pgsodium_masks -N supabase_functions -N supabase_migrations -N net -N cron -N pgbouncer)

# cmd_db_drift <slug> <dir>: the live schema against a scratch database built from the applied migrations
cmd_db_drift() {
  local s="${1:-}" dir="${2:-}" db code w r vars=() num name sha f prev=0 SCRATCH_LIMIT=300
  reg_check "$s"; [ -n "$dir" ] || die "usage: almash db drift <slug> <dir>"
  db=$(reg_get "$s" db); code=$(reg_get "$s" code)
  mig_dirs "$dir"; mig_scan
  w=$(mktemp -d "${TMPDIR:-/tmp}/almash-drift.XXXXXX"); CLEANUP_DIRS+=("$w")
  # as the superuser: a table made by hand may not be readable by any business role
  # the server's own public.digest wrapper is part of the live database before its first migration needs it
  mig_prep_sql /dev/null 1 | mask_run pg_super "$db" > /dev/null
  pg_super_tool pg_dump "$db" --schema-only "${DRIFT_EXCLUDE[@]}" | drift_normalise > "$w/live.sql"
  scratch_start "drift-$s"
  for r in $(db_role_suffixes "$s"); do vars+=(-v "pw_$r=$(rand_hex 8)"); done
  db_render "$s" | mask_run scratch_psql postgres "${vars[@]}" > /dev/null
  if [ -f "$EXT_FILE" ]; then
    grep -vE '^[[:space:]]*(#|$)' "$EXT_FILE" | tr -d '[:space:]' | while IFS= read -r name; do
      [ -n "$name" ] && echo "create extension if not exists \"$name\" schema extensions;"
    done | mask_run scratch_psql "$db" > /dev/null
  fi
  mig_prep_sql /dev/null 1 | mask_run scratch_psql "$db" > /dev/null
  # the scratch database has no Auth service: stand-ins for the helpers its policies call (the auth schema is not compared)
  cat <<'SQL' | mask_run scratch_psql "$db" > /dev/null
create schema if not exists auth;
create or replace function auth.jwt() returns jsonb language sql stable as $f$ select '{}'::jsonb $f$;
create or replace function auth.uid() returns uuid language sql stable as $f$ select null::uuid $f$;
create or replace function auth.role() returns text language sql stable as $f$ select 'anon'::text $f$;
create or replace function auth.email() returns text language sql stable as $f$ select null::text $f$;
SQL
  mig_grant_auth_sql "$code" | mask_run scratch_psql "$db" > /dev/null
  while IFS='|' read -r num name sha; do
    [ -n "$num" ] || continue
    f="$MIG_DIR/${MIG_BASE[$num]}"
    mig_prep_sql "$f" "$prev" | mask_run scratch_psql "$db" > /dev/null
    prev=$num
    { printf 'begin;\nset role %s_owner;\n' "$code"; cat "$f"; printf '\n;\ncommit;\n'; } | mask_run scratch_psql "$db" > /dev/null ||
      die "drift: ${MIG_BASE[$num]} does not apply to an empty database, or took more than $SCRATCH_LIMIT seconds"
  done < <(mig_applied "$s")
  scratch_tool pg_dump --schema-only "${DRIFT_EXCLUDE[@]}" -d "$db" | drift_normalise > "$w/expected.sql"
  if diff -u "$w/expected.sql" "$w/live.sql" > "$w/diff"; then
    say "drift: none ($s matches its migrations)"; job_run drift "$s" ok '{}'; scratch_stop; return 0
  fi
  local objs
  objs=$(grep -E '^[-+](CREATE|ALTER|GRANT|REVOKE|COMMENT)' "$w/diff" | sed -E 's/^([-+])/\1 /' | cut -c1-160 | head -n 20 || true)
  echo "[almash] drift in $db (- expected from migrations, + live):" >&2
  echo "$objs" >&2
  # inside a function only its name is told: its text stays on the server
  { diff -U0 -F '^CREATE' "$w/expected.sql" "$w/live.sql" || true; } | sed -nE 's/^@@ .* @@ (CREATE [A-Z ]*[^ (]*).*/~ inside \1/p' | sort -u | head -n 20 >&2
  job_run drift "$s" failed '{}'
  scratch_stop
  return 1
}
