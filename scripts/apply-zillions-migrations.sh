#!/usr/bin/env bash
# ============================================================
# apply-zillions-migrations.sh
# Applies migrations 006-008 to the shared Supabase database.
#
# Usage:
#   DB_PASSWORD=<your-postgres-password> bash scripts/apply-zillions-migrations.sh
#
# Or pass the password interactively:
#   bash scripts/apply-zillions-migrations.sh
#
# The DB password is the one from your Supabase project settings:
#   Dashboard → Project Settings → Database → Connection string
# ============================================================

set -euo pipefail

PROJECT_REF="paiooahgaalwhhdwocel"
DB_HOST="db.${PROJECT_REF}.supabase.co"
DB_PORT="5432"
DB_USER="postgres"
DB_NAME="postgres"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MIGRATIONS_DIR="${SCRIPT_DIR}/../supabase/migrations"

# ── Get password ─────────────────────────────────────────────
if [[ -z "${DB_PASSWORD:-}" ]]; then
  read -rsp "Supabase DB password: " DB_PASSWORD
  echo
fi

if [[ -z "${DB_PASSWORD}" ]]; then
  echo "Error: DB_PASSWORD is required." >&2
  exit 1
fi

export PGPASSWORD="${DB_PASSWORD}"

run_migration() {
  local file="$1"
  echo "→ Applying $(basename "$file") ..."
  psql \
    -h "${DB_HOST}" \
    -p "${DB_PORT}" \
    -U "${DB_USER}" \
    -d "${DB_NAME}" \
    --single-transaction \
    -f "${file}"
  echo "  ✓ Done"
}

echo "Connecting to ${DB_HOST}:${DB_PORT}/${DB_NAME} as ${DB_USER}"
echo

run_migration "${MIGRATIONS_DIR}/006_zillions_platform.sql"
run_migration "${MIGRATIONS_DIR}/007_zillions_rls_policies.sql"
run_migration "${MIGRATIONS_DIR}/008_zillions_seed_data.sql"

echo
echo "All migrations applied successfully."
