#!/usr/bin/env bash
# Runs the simulation of one build on its own test stack, against the build it has just made.
#   simulate/run.sh <build> <folder of its checkout> [people, as a pattern: admin|sales]
# The checkout has its packages installed. PG is the address of a Postgres, as its superuser (default: the CI service).
# SKIP_BUILD=1 uses the build that is there. SIM_MINUTES: the longest time for one person on one size.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; NAME="$1"; cd "$2"; ROOT="$PWD"
export SIM_DIR="$HERE" SIM_WHO="${3:-}" SIM_OUT="${SIM_OUT:-$PWD/sim-out}" PG="${PG:-postgres://postgres:postgres@127.0.0.1:5432}" HOLD="${HOLD:-/tmp/sim-hold-$NAME.json}"; mkdir -p "$SIM_OUT"; rm -f "$HOLD"
export SIM_APP="$ROOT/src/app" SIM_PG="$PG" SIM_PRESSED="${SIM_PRESSED:-$HERE/pressed.json}"
HOSTPORT="${PG##*@}"; export PGHOST="${HOSTPORT%%:*}" PGPORT="${HOSTPORT##*:}" PGUSER=postgres; CRED="${PG#*//}"; CRED="${CRED%@*}"; [ "$CRED" = "${CRED#*:}" ] || export PGPASSWORD="${CRED#*:}"
PIDS=(); MADE=(); cleanup() { for p in "${PIDS[@]:-}"; do [ -n "$p" ] && kill "$p" 2>/dev/null || true; done; for f in "${MADE[@]:-}"; do [ -n "$f" ] && rm -f "$f"; done; rm -f "$HOLD"; }; trap cleanup EXIT
put() { cp "$HERE/brands/$NAME.spec.ts" "$ROOT/$1/zz-simulate.spec.ts"; MADE+=("$ROOT/$1/zz-simulate.spec.ts"); }
build() { [ -n "${SKIP_BUILD:-}" ] || "$@"; }
up() { for _ in $(seq 1 "${2:-120}"); do curl -fsS -o /dev/null "$1" 2>/dev/null && return; sleep 1; done; echo "$1 did not come up" >&2; return 1; }
held() { for _ in $(seq 1 900); do [ -s "$HOLD" ] && return; kill -0 "$1" 2>/dev/null || { echo "the test stack stopped" >&2; return 1; }; sleep 1; done; echo "the test stack was not ready in 15 minutes" >&2; return 1; }
# the brand's own tests named here run first (they fill the copy with data); the simulation runs whatever they say
ARGS=(--project=desktop-1440 --trace off --reporter list)
case "$NAME" in
  ajar) build npm run -s build; put tests/browser; PGURL_BASE="$PG" bash scripts/e2e-browser.sh desks zz-simulate "${ARGS[@]}" ;;
  zillions) export ZIL_PGURL="$PG/postgres"; build npm run -s build; put tests/e2e; bash scripts/e2e.sh customer print-shop flows staff.spec zz-simulate "${ARGS[@]}" ;;
  adrunners) export PGADMIN="$PG/postgres"; build npm run -s build; put tests/e2e; node --experimental-strip-types --no-warnings scripts/e2e.ts account owed pay results campaigns desk routes staff.spec zz-simulate "${ARGS[@]}" ;;
  tokenrocket) createdb "sim_tokenrocket" 2>/dev/null || true; export DATABASE_URL="$PG/sim_tokenrocket"; build npm run -s build; [ -n "${SKIP_BUILD:-}" ] || bash scripts/prepare-standalone.sh; put tests/e2e; bash scripts/e2e.sh client-path app-views zz-simulate "${ARGS[@]}" ;;
  buyback)
    export BB_PGURL="$PG/postgres" SESSION_SECRET="$(printf 'made-up %.0s' 1 2 3 4 5 6 | tr ' ' -)" INTERNAL_KEY_ID=local INTERNAL_KEY_SECRET="$(printf 'local-%.0s' 1 2 3 4 5 6)" TICK_SECRET=local-tick EMAIL_PROVIDER=fake TEXT_PROVIDER=fake APP_ENV=ci PAGE_CACHE=0 PAGE_CACHE_DIR=/tmp/sim-buyback-pages NEXT_PUBLIC_APP_URL=http://localhost:3107
    KEEP=1 bash scripts/test-db.sh > /tmp/sim-buyback-db.log 2>&1 || tail -5 /tmp/sim-buyback-db.log; export DATABASE_URL="$PG/buyback_test" SMOKE_PGURL="$PG/buyback_test"; build npm run -s build; cp -r .next/static .next/standalone/.next/static; cp -r public .next/standalone/public
    (cd "$ROOT"; PORT=3107 HOSTNAME=127.0.0.1 exec node "$([ -f server/entry.mjs ] && echo server/entry.mjs || echo .next/standalone/server.js)") > /tmp/sim-buyback.log 2>&1 & PIDS+=($!); up http://localhost:3107/api/health
    put tests/e2e; E2E_BASE_URL=http://localhost:3107 npx playwright test sale-flow intake-ready documents agents zz-simulate "${ARGS[@]}" ;;
  cleanguys) # its script starts a Postgres of its own
    unset PGHOST PGPORT PGUSER PGPASSWORD; export SIM_PG="postgres://postgres@127.0.0.1:${CLEANGUYS_LOCAL_PORT:-54403}"
    export CLEANGUYS_LOCAL_DB=cleanguys_sim FAKE_HUB_PORT=3193 FAKE_SUPABASE_PORT=3194 E2E_BASE=http://localhost:3103; build npm run -s build; bash scripts/local-db.sh reset > /tmp/sim-cleanguys-db.log 2>&1 || { tail -5 /tmp/sim-cleanguys-db.log; exit 1; }
    APP_URL=http://localhost:3103 node --experimental-strip-types --no-warnings tests/tools/fake-hub.mjs > /tmp/sim-cg-hub.log 2>&1 & PIDS+=($!); SUPABASE_SERVICE_ROLE_KEY=local-service node tests/tools/fake-supabase.mjs > /tmp/sim-cg-sb.log 2>&1 & PIDS+=($!)
    STANDALONE_DIR="$ROOT/.next/standalone" HUB_INTERNAL_URL=http://127.0.0.1:3193 HUB_PUBLIC_URL=http://127.0.0.1:3193 CAREERS_FEED_URL=http://127.0.0.1:3193 bash scripts/serve-local.sh 3103 > /tmp/sim-cg.log 2>&1 & PIDS+=($!); up http://127.0.0.1:3103/api/health
    put tests/e2e; npx playwright test portals ops job-start subcontractors owed zz-simulate "${ARGS[@]}" ;;
  boook) build npm run -s build; SMOKE_HOLD="$HOLD" node --experimental-strip-types --no-warnings tests/smoke/run.ts > /tmp/sim-boook.log 2>&1 & P=$!; PIDS+=("$P"); held "$P" || { tail -20 /tmp/sim-boook.log; exit 1; }; node "$HERE/brands/held.mjs" boook ;;
  piggybank) export PB_PGURL="$PG/postgres"; build npm run -s build; rm -rf .next/standalone/.next/static .next/standalone/public; cp -r .next/static .next/standalone/.next/static; cp -r public .next/standalone/public
    PB_SMOKE_HOLD="$HOLD" node --experimental-strip-types --no-warnings tests/lint/smoke.mjs > /tmp/sim-piggybank.log 2>&1 & P=$!; PIDS+=("$P"); held "$P" || { tail -20 /tmp/sim-piggybank.log; exit 1; }; node "$HERE/brands/held.mjs" piggybank ;;
  hub) cd hub; export SIM_APP="$PWD/src/app" SIM_PG=postgres://postgres@127.0.0.1:54413; build npm run -s build; export HUB_E2E_PORT=3110 HUB_E2E_PG_PORT=54413 HUB_E2E_MODULES="${SIM_MODULES:-}"; node --experimental-strip-types --no-warnings scripts/e2e/rig.mjs > /tmp/sim-hub.log 2>&1 & P=$!; PIDS+=("$P"); for _ in $(seq 300); do grep -q ready: /tmp/sim-hub.log && break; kill -0 "$P" || { tail -20 /tmp/sim-hub.log; exit 1; }; sleep 1; done; rm -f "$HOLD"; unset HOLD; HOLD=/tmp/none; node --experimental-strip-types --no-warnings "$HERE/brands/held.mjs" hub ;;
  almash) cd site; export SIM_APP="$PWD/src/app"; export SITE_PGURL="$PG/postgres"; bash scripts/db.sh dev > /tmp/sim-almash-db.log 2>&1; build npm run -s build; cp "$HERE/brands/almash-stack.ts" scripts/zz-stack.ts; MADE+=("$PWD/scripts/zz-stack.ts")
    node --experimental-strip-types --no-warnings scripts/zz-stack.ts > /tmp/sim-almash.log 2>&1 & P=$!; PIDS+=("$P"); held "$P" || { tail -20 /tmp/sim-almash.log; exit 1; }; node "$HERE/brands/held.mjs" almash ;;
  *) echo "no such build: $NAME" >&2; exit 2 ;;
esac
