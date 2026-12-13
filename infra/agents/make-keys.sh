#!/usr/bin/env bash
# Almash REQ-102: new hub keys for the role agents, made on the server (hub migration 0027 app._agent_setup_make, which also makes
# each agent's staff account once). A hag_ secret per role; only its SHA-256 goes to the database. The secrets are written only to
# $APP/agents.env (root, mode 600). Usage (root, on the server): APP=/opt/almash/agents ROLES="line leads admin" make-keys.sh
set -euo pipefail
: "${APP:?}" "${ROLES:?}"
PSQL="${PSQL:-docker exec -i -u postgres postgres psql -X -q -At -v ON_ERROR_STOP=1 -h /var/run/postgresql -U supabase_admin -d hub}"
json="{" lines="" sep=""
for r in $ROLES; do
  [[ "$r" =~ ^[a-z]+$ ]] || { echo "[agents] bad role name" >&2; exit 1; }
  s="hag_$(openssl rand -hex 32)"
  json="$json$sep\"$r\":\"$(printf %s "$s" | sha256sum | cut -d' ' -f1)\""; sep=","
  lines="${lines}ALMASH_KEY_${r^^}=$s"$'\n'
done
json="$json}"
$PSQL -v h="$json" > /dev/null <<'SQL'
select app._agent_setup_make(:'h'::jsonb);
SQL
touch "$APP/agents.env"
umask 077
{ grep -v '^ALMASH_KEY_' "$APP/agents.env" || true; printf %s "$lines"; } > "$APP/agents.env.new"
install -m 600 "$APP/agents.env.new" "$APP/agents.env"; rm -f "$APP/agents.env.new"
echo "[agents] new hub keys made for: $ROLES (earlier keys stop working)"
