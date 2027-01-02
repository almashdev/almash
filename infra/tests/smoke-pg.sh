#!/usr/bin/env bash
# Local smoke test of the database tooling against a throwaway Postgres cluster (no Docker): create-db.sql.tmpl for
# every app, pg_hba.conf generation, isolation, the migration runner's refusals, the drift check, and a nightly
# dump with its restore test (and a corrupted dump failing it). Run as root on a machine with Postgres server
# binaries (PG_BIN, default: the newest /usr/lib/postgresql/*/bin) and a `postgres` OS user:
#
#   sudo infra/tests/smoke-pg.sh
#
# Everything lives under a temporary folder that is removed at the end.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PG_BIN="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -n 1)}"
[ -x "$PG_BIN/initdb" ] || { echo "no Postgres server binaries (set PG_BIN)" >&2; exit 1; }
id postgres > /dev/null 2>&1 || { echo "needs a postgres OS user" >&2; exit 1; }
W=$(mktemp -d /tmp/almash-smoke.XXXXXX); chmod 755 "$W"
PORT=$(( 30000 + RANDOM % 20000 ))
export PATH="$PG_BIN:$PATH" ALMASH_HOME="$W/opt" ALMASH_SHARE="$ROOT" ALMASH_PG_MODE=local ALMASH_PG_SOCKET="$W/sock"
export ALMASH_PG_PORT="$PORT" ALMASH_PG_RUNAS=postgres ALMASH_PG_BIN="$PG_BIN" ALMASH_PG_CONF_DIR="$W/conf"
ALMASH_IDENT_EXTRA="$(id -un)"
export ALMASH_HBA_TEST_CIDR=127.0.0.1/32 ALMASH_IDENT_EXTRA TMPDIR="$W/tmp"
AL="$ROOT/bin/almash"
cleanup() { runuser -u postgres -- pg_ctl -s -D "$W/data" -m immediate stop > /dev/null 2>&1 || true; rm -rf "$W"; }
trap cleanup EXIT
pass=0
step() { echo; echo "== $*"; }
ok() { pass=$((pass + 1)); echo "ok: $*"; }
fail() { echo "FAIL: $*" >&2; exit 1; }
expect_fail() { local what="$1"; shift; if "$@" > "$W/out" 2>&1; then cat "$W/out"; fail "$what should have failed"; else ok "$what refused: $(grep -m1 -E 'ERROR|refused|FAIL|error' "$W/out" | cut -c1-140)"; fi; }
su_psql() { psql -XAtq -h "$W/sock" -p "$PORT" -U supabase_admin "$@"; }

step "cluster"
mkdir -p "$W/sock" "$W/conf" "$W/tmp" "$W/data"; chown postgres "$W/sock" "$W/data"; chmod 1777 "$W/tmp"
runuser -u postgres -- initdb --no-instructions -A trust -U supabase_admin -D "$W/data" > /dev/null
"$AL" db hba-render > "$W/conf/pg_hba.conf"
# shellcheck disable=SC1091
( . "$ROOT/lib/common.sh"; . "$ROOT/lib/db.sh"; db_ident_render ) > "$W/conf/pg_ident.conf"
chmod 755 "$W/conf"; chmod 644 "$W/conf"/*
touch "$W/pg.log"; chown postgres "$W/pg.log"
runuser -u postgres -- pg_ctl -s -w -D "$W/data" -l "$W/pg.log" -o "-p $PORT -k $W/sock -c listen_addresses=127.0.0.1 \
  -c hba_file=$W/conf/pg_hba.conf -c ident_file=$W/conf/pg_ident.conf -c shared_preload_libraries=pg_stat_statements" start
ok "Postgres $(su_psql -d postgres -c 'show server_version') on port $PORT"

step "almash db create, every app, twice (idempotent)"
for s in $(grep -vE '^[[:space:]]*(#|$)' "$ROOT/businesses.conf" | awk '{print $1}'); do
  "$AL" db create "$s" 2> /dev/null; "$AL" db create "$s" 2> /dev/null; ok "$s"
done
[ "$(su_psql -d postgres -c "select count(*) from pg_hba_file_rules where error is not null")" = 0 ] || fail "pg_hba.conf has errors"
[ "$(su_psql -d postgres -c "select datconnlimit from pg_database where datname = 'zillions'")" = 40 ] || fail "zillions connection limit"
[ "$(su_psql -d postgres -c "select rolbypassrls from pg_roles where rolname = 'zil_backup'")" = t ] || fail "zil_backup bypassrls"
[ "$(su_psql -d postgres -c "select count(*) from pg_roles where rolname like 'alm\_%' and rolname ~ '(auth|storage|authenticator)$'")" = 0 ] || fail "the Almash site has no Supabase roles"
ok "pg_hba.conf loads; limits and role attributes as the spec says"

step "migrations"
M="$W/repo/db"; mkdir -p "$M/migrations"
cat > "$M/migrations/0001_baseline.sql" <<'EOF'
create table public.zil_orders (id bigint generated always as identity primary key, total_cents int not null);
alter table public.zil_orders enable row level security;
create policy zil_orders_admin on public.zil_orders for all to service_role using (true);
create view internal_api.orders with (security_invoker = false) as select id, total_cents from public.zil_orders;
grant select on internal_api.orders to zil_internal_ro;
EOF
printf 'alter table public.zil_orders add column status text not null default %s;\n' "'new'" > "$M/migrations/0002_status.sql"
echo citext > "$M/extensions.txt"
"$AL" migrate zillions "$M" 2> /dev/null && ok "two migrations applied"
"$AL" migrate zillions "$M" 2>&1 | grep -q 'up to date at 0002' && ok "second run: up to date"
echo '-- edited' >> "$M/migrations/0001_baseline.sql"
expect_fail "an edited applied migration" "$AL" migrate zillions "$M"
# an owner-approved record fix: only the exact (database hash, file hash) pair in rehash.conf is accepted
OLD=$(sha256sum "$M/migrations/0001_baseline.sql" | cut -c1-64)
sed -i '$d' "$M/migrations/0001_baseline.sql"
APPLIED=$(sha256sum "$M/migrations/0001_baseline.sql" | cut -c1-64)
echo '-- edited' >> "$M/migrations/0001_baseline.sql"
printf '0001 %s %s\n' "$APPLIED" "$(printf %064d 0)" > "$M/migrations/rehash.conf"
expect_fail "a rehash pair that does not match the file" "$AL" migrate zillions "$M"
printf '0001 %s %s\n' "$(printf %064d 0)" "$OLD" > "$M/migrations/rehash.conf"
expect_fail "a rehash pair that does not match the database" "$AL" migrate zillions "$M"
printf '0001 %s %s\n' "$APPLIED" "$OLD" > "$M/migrations/rehash.conf"
"$AL" migrate zillions "$M" 2> /dev/null && ok "an exact rehash pair corrects the recorded hash"
rm "$M/migrations/rehash.conf"
"$AL" migrate zillions "$M" 2>&1 | grep -q 'up to date at 0002' && ok "after the fix no rehash.conf is needed"
sed -i '$d' "$M/migrations/0001_baseline.sql"
expect_fail "the file edited back no longer matches the corrected record" "$AL" migrate zillions "$M"
printf '0001 %s %s\n' "$OLD" "$APPLIED" > "$M/migrations/rehash.conf"
"$AL" migrate zillions "$M" 2> /dev/null && ok "the reverse pair restores the original record"
rm "$M/migrations/rehash.conf"
touch "$M/migrations/3_bad.sql"; expect_fail "a bad file name" "$AL" migrate zillions "$M"; rm "$M/migrations/3_bad.sql"
printf 'commit;\n' > "$M/migrations/0003_x.sql"; expect_fail "transaction control" "$AL" migrate zillions "$M"
printf 'create extension hstore;\n' > "$M/migrations/0003_x.sql"; expect_fail "create extension in a migration" "$AL" migrate zillions "$M"
printf 'create table public.half (id int);\nselect 1/0;\n' > "$M/migrations/0003_x.sql"
expect_fail "a failing migration" "$AL" migrate zillions "$M"
printf "create table public.zil_people (email text primary key);\ninsert into public.zil_people values ('ann@example.test');\ninsert into public.zil_people values ('ann@example.test');\n" > "$M/migrations/0003_x.sql"
expect_fail "a migration that fails on a value" "$AL" migrate zillions "$M"
if grep -q 'duplicate key value violates unique constraint "zil_people_pkey"' "$W/out" && ! grep -q 'ann@' "$W/out"; then ok "the value in a database error is hidden, its kind stays"
else cat "$W/out"; fail "the error shows its kind and never the value"; fi
[ "$(su_psql -d zillions -c "select to_regclass('public.half') is null")" = t ] || fail "the failed migration was not rolled back"
ok "the failed migration left nothing behind"; rm "$M/migrations/0003_x.sql"
mv "$M/migrations/0002_status.sql" "$W/"; expect_fail "a removed applied migration" "$AL" migrate zillions "$M"; mv "$W/0002_status.sql" "$M/migrations/"
echo hstore >> "$M/extensions.txt"; expect_fail "an extension off the allow-list" "$AL" migrate zillions "$M"; echo citext > "$M/extensions.txt"
printf 'end;\n' > "$M/migrations/0003_x.sql"; expect_fail "a top-level end;" "$AL" migrate zillions "$M"; rm "$M/migrations/0003_x.sql"
# plpgsql ends its blocks with `end;` inside $$ ... $$, and `create extension if not exists` of a listed extension is a no-op
# shellcheck disable=SC2016 # $f$ is SQL dollar quoting
printf 'create function public.zil_one() returns int language plpgsql as $f$\nbegin\n  return 1;\nend;\n$f$;\ncreate extension if not exists citext;\n' > "$M/migrations/0003_plpgsql.sql"
"$AL" migrate zillions "$M" 2> /dev/null && ok "a function body ending in end; and a listed extension's if-not-exists are accepted"

step "privileges"
pw() { grep -m1 "^$1=" "$W/opt/env/pg.env" | cut -d"'" -f2; }
q() { PGPASSWORD="$(pw "$2")" psql -XAtq -h 127.0.0.1 -p "$PORT" -U "$1" -d "$3" -c "$4" 2>&1; }
expect_fail "zil_app create table" q zil_app ZIL_APP_PASSWORD zillions 'create table public.x ()'
q zil_app ZIL_APP_PASSWORD zillions "insert into public.zil_orders (total_cents) values (1)" > /dev/null && ok "zil_app writes data"
expect_fail "zil_internal_ro reads a base table" q zil_internal_ro ZIL_INTERNAL_RO_PASSWORD zillions 'select * from public.zil_orders'
[ "$(q zil_internal_ro ZIL_INTERNAL_RO_PASSWORD zillions 'select count(*) from internal_api.orders')" = 1 ] && ok "zil_internal_ro reads internal_api"
expect_fail "zil_app into cleanguys" q zil_app ZIL_APP_PASSWORD cleanguys 'select 1'
expect_fail "hub_app into zillions" q hub_app HUB_APP_PASSWORD zillions 'select 1'
expect_fail "zil_app into hub" q zil_app ZIL_APP_PASSWORD hub 'select 1'
"$ROOT/pg/test-isolation.sh" | tail -n 1 | grep -q ', 0 failed' && ok "test-isolation.sh passes"

step "storage rights"
# what the storage service makes on its first start: tables with row security on and no rule
su_psql -d zillions -c "set role zil_storage; create table storage.buckets (id text primary key); alter table storage.buckets enable row level security;
  grant all on storage.buckets to anon, authenticated, service_role"
as() { PGOPTIONS="-c role=$1" q zil_storage ZIL_STORAGE_PASSWORD zillions "$2"; }
expect_fail "the server key before the rule" as service_role "insert into storage.buckets values ('a')"
for _ in 1 2; do "$AL" db storage-rights || fail "almash db storage-rights"; done
as service_role "insert into storage.buckets values ('a')" > /dev/null; [ "$(as service_role 'select count(*) from storage.buckets')" = 1 ] || fail "the server key cannot keep files"
ok "the server key keeps files"
expect_fail "a visitor writing" as anon "insert into storage.buckets values ('b')"
[ "$(as anon 'select count(*) from storage.buckets')$(as authenticated 'select count(*) from storage.buckets')" = 00 ] || fail "a visitor reads the storage tables"
ok "visitors and signed-in people see nothing"

step "drift"
"$AL" db drift zillions "$M" 2> /dev/null && ok "no drift"
su_psql -d zillions -c 'create table public.by_hand (id int)'
"$AL" db drift zillions "$M" > "$W/out" 2>&1 && fail "a hand-made table was not found"
grep -q 'by_hand' "$W/out" && ok "drift names the hand-made table"
su_psql -d zillions -c 'drop table public.by_hand'
# a migration that wrote the time of its own run into a function: the same again from the files, but for that time
# shellcheck disable=SC2016 # $$ and $f$ are SQL dollar quoting
printf '%s\n' 'do $$ begin execute format($f$create function public.zil_since() returns timestamptz language sql stable as %L$f$, format($f$select %L::timestamptz$f$, clock_timestamp())); end $$;' > "$M/migrations/0004_since.sql"
"$AL" migrate zillions "$M" 2> /dev/null || fail "the migration with the time in it"
"$AL" db drift zillions "$M" 2> /dev/null && ok "the time a migration ran at is no drift"
su_psql -d zillions -c "create or replace function public.zil_one() returns int language plpgsql as 'begin return 2; end;'"
"$AL" db drift zillions "$M" > "$W/out" 2>&1 && fail "a function changed by hand was not found"
grep -q 'inside CREATE FUNCTION public.zil_one' "$W/out" || { cat "$W/out"; fail "drift does not name the function that was changed by hand"; }
ok "drift names the function that was changed by hand"
su_psql -d zillions -c "create or replace function public.zil_one() returns int language plpgsql as E'\\nbegin\\n  return 1;\\nend;\\n'"

step "health"
( . "$ROOT/lib/common.sh"; . "$ROOT/lib/ops.sh"; host_is_live api.boook.ca && host_is_live hub.almash.ca && host_is_live elsewhere.test && ! host_is_live www.adrunners.ca ) ||
  fail "certificates are asked only of businesses in server/live"
ok "a business without its domain here is a note, not a fault"

# REQ-160: the strain query on a real server: four website queries that hang are told with the business, and nothing is before them
strained() { ( . "$ROOT/lib/common.sh"; . "$ROOT/lib/ops.sh"; web_color() { :; }; mkdir -p "$STATE"; strain_look 10s ); }
[ -z "$(strained)" ] || fail "strain on a calm server: $(strained)"
hung=(); for _ in 1 2 3 4; do q zil_app ZIL_APP_PASSWORD zillions 'select pg_sleep(12)' > /dev/null & hung+=($!); done; sleep 5
[ "$(strained)" = 'zillions|4 of its database queries have run or waited for over 3 seconds' ] || fail "strain: $(strained)"
su_psql -d postgres -c "select pg_terminate_backend(pid) from pg_stat_activity where usename = 'zil_app'" > /dev/null; wait "${hung[@]}" || true
[ -z "$(strained)" ] || fail "strain that is over: $(strained)"
ok "a business whose queries hang is named, before and after nothing is"

step "hub link"
( . "$ROOT/lib/common.sh"; . "$ROOT/lib/hub-link.sh"
  env_set "$(env_file zillions)" INTERNAL_KEY_ID left-without-its-secret
  printf 'zillions out zillions-to-hub-1 abc\nadrunners in hub-to-adrunners-1 def\n' > "$W/answer"
  [ "$(hub_link_store "$W/answer" | tr '\n' ' ')" = "adrunners zillions " ] || exit 1
  [ "$(env_get "$(env_file zillions)" HUB_CALL_SECRET) $(env_get "$(env_file adrunners)" HUB_KEY_SECRET)" = "abc def" ] || exit 1
  hub_link_plan | jq -e 'map({(.slug): .}) | add | .zillions.out == "zillions-to-hub-1" and .zillions.in == "" and .zillions.live and .adrunners.in == "hub-to-adrunners-1" and (.adrunners.live | not) and (has("hub") | not)' > /dev/null || exit 1
  [ "$(hub_link_addresses almash)" = almash ] && [ -z "$(hub_link_addresses almash)" ] ) || fail "hub link settings"
ok "each business gets its keys under the names it reads, and the hub's address once"

step "backups"
# the server's image has a role postgres that Supabase's own tables grant to: the restore must know it too
su_psql -d zillions -c 'create role postgres nologin' -c 'grant select on public.zil_orders to postgres'
"$AL" backup run zillions 2> "$W/out" || { cat "$W/out"; fail "backup run"; }
d=$(ls -d "$W/opt/backup/local/zillions"/*/)
jq -e '.migration == 3 and (.tables | map(select(.table == "zil_orders"))[0].rows) == 1' "$d/manifest.json" > /dev/null && ok "dump and manifest (same snapshot)"
grep '"backup-restore-test"' "$W/opt/log/jobs.jsonl" | tail -n 1 | jq -e '.status == "ok"' > /dev/null && ok "nightly restore test passed"
cp -r "$d" "$W/bad"; printf '\xff' | dd of="$W/bad/dump.pgc" bs=1 seek=1500 conv=notrunc 2> /dev/null
expect_fail "a corrupted dump" "$AL" backup restore-test zillions --file "$W/bad/dump.pgc"
"$AL" backup run 2> /dev/null && ok "backup run for every database"

step "second backup copy: dumped, sent to a pretend Google Drive, fetched back, opened and restored (lib/drive.sh)"
if [ -n "${RCLONE:-}" ]; then
  [ -x "$RCLONE" ] || fail "no rclone at $RCLONE"
  export RCLONE CLOUD="$W/cloud" GOOGLE="$W/google" FAKE_SERVER_ENV="$W/server.env" AL SERVER_IP=192.0.2.1 ALMASH_SSH_KEY=none
  mkdir -p "$CLOUD" "$GOOGLE" "$W/opt/data/storage"
  age-keygen 2> /dev/null > "$W/age.key"; age-keygen -y "$W/age.key" > "$W/opt/backup/age-recipient.txt"
  printf "WALG_S3_PREFIX='s3://bucket/almash/_cluster/walg'\nAWS_ENDPOINT='https://store.example.test'\nWALG_LIBSODIUM_KEY='%s'\n" "$(openssl rand -hex 32)" > "$W/opt/backup/walg.env"
  printf "DRIVE_CLIENT_ID='a'\nDRIVE_CLIENT_SECRET='b'\nDRIVE_REFRESH_TOKEN='made-up-refresh'\n" > "$W/opt/backup/drive.env"
  echo '{"access_token": "made-up-access"}' > "$GOOGLE/token.json"; echo '{"storageQuota": {"usage": "0"}}' > "$GOOGLE/about.json"; echo '{}' > "$GOOGLE/shared.json"
  real="$PATH"; export PATH="$ROOT/tests/fakes:$PATH"; export -p > "$W/server.env"
  BACKUP_AGE_IDENTITY=$(grep AGE-SECRET "$W/age.key"); export BACKUP_AGE_IDENTITY
  mkdir -p "$W/opt/compose"
  "$AL" backup run > "$W/out" 2>&1 || { cat "$W/out"; fail "backup run with a first store"; }
  "$AL" backup drive run > "$W/out" 2>&1 || { cat "$W/out" "$W/opt/log/drive-backup.log"; fail "drive run"; }
  ok "$(tail -n 1 "$W/out")"
  PG_BIN="$PG_BIN" bash "$ROOT/backup/drive-restore-test.sh" zillions > "$W/out" 2>&1 || { cat "$W/out"; fail "the restore test from Drive"; }
  grep -q 'PASS: zillions .* all equal' "$W/out" && grep -q '^ok zillions' "$W/opt/state/drive.tested" || { cat "$W/out"; fail "no pass"; }
  ok "$(grep -o 'PASS.*' "$W/out")"
  BACKUP_AGE_IDENTITY=$(age-keygen 2> /dev/null | grep AGE-SECRET)
  expect_fail "the wrong private key" bash "$ROOT/backup/drive-restore-test.sh" zillions
  grep -q '^failed zillions' "$W/opt/state/drive.tested" && ok "the server knows of the failed test"
  if grep -q AGE-SECRET -r "$W/opt"; then fail "the private key reached the server"; fi
  export PATH="$real"
else echo "skipped: set RCLONE to an rclone binary"; fi
if pgrep -f "$W/tmp/almash-scratch" > /dev/null; then fail "a scratch server was left running"; fi
ok "no scratch server left running"
echo; echo "smoke: $pass checks passed"
