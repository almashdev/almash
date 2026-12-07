# shellcheck shell=bash
# Shared by the runner-side scripts of infra/server/ (GitHub Actions; never run on the server). Sourced.
#
#   ALMASH_SSH_KEY   private half of the admin key: the key put on the server at OVH install time for `ubuntu`;
#                    bootstrap.sh copies it to the admin user `almash`, which every later run uses
#   SERVER_IP        the server (else SERVER_HOST, written to infra/server/host)
# The server's host key is pinned in infra/server/known_hosts once the first provision run has recorded it; a
# changed key stops every script.
set -euo pipefail
SERVER_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SERVER_DIR/../.." && pwd)"
REGISTRY="$REPO_ROOT/infra/businesses.conf"
# The address and pinned host key live in the repository secrets SERVER_HOST and SERVER_KNOWN_HOSTS (secrets, so public logs mask them), never in git
# (a public repository must not show the origin address). Written to the two files at the start of each job.
if [ -n "${SERVER_HOST:-}" ]; then printf '%s\n' "$SERVER_HOST" > "$SERVER_DIR/host"; fi
if [ -n "${SERVER_KNOWN_HOSTS:-}" ]; then printf '%s\n' "$SERVER_KNOWN_HOSTS" > "$SERVER_DIR/known_hosts"; fi
say() { echo "[server] $*" >&2; }
die() { echo "::error title=server::$*" >&2; exit 1; }

server_ip() {
  local ip="${SERVER_IP:-}"
  [ -n "$ip" ] || ip=$(grep -vE '^[[:space:]]*(#|$)' "$SERVER_DIR/host" 2>/dev/null | head -n 1 | tr -d '[:space:]' || true)
  [[ "$ip" =~ ^[0-9]{1,3}(\.[0-9]{1,3}){3}$ ]] || die "no server address (input ip, or infra/server/host)"
  echo "$ip"
}

# reg <field-number> [kind]: a column of businesses.conf (1 slug, 3 db, 6 services, 7 kind, 8 domain)
reg() { grep -vE '^[[:space:]]*(#|$)' "$REGISTRY" | awk -v c="$1" -v k="${2:-}" 'k == "" || $7 == k {print $c}'; }
reg_field() { grep -vE '^[[:space:]]*(#|$)' "$REGISTRY" | awk -v s="$1" -v c="$2" '$1 == s {print $c}'; }

SSH_DIR=""
ssh_setup() {
  [ -n "$SSH_DIR" ] && return 0
  : "${ALMASH_SSH_KEY:?the ALMASH_SSH_KEY secret is missing}"
  SSH_DIR=$(mktemp -d); chmod 700 "$SSH_DIR"
  install -m 600 /dev/null "$SSH_DIR/key"; printf '%s\n' "$ALMASH_SSH_KEY" > "$SSH_DIR/key"
  if grep -q . "$SERVER_DIR/known_hosts" 2>/dev/null; then cp "$SERVER_DIR/known_hosts" "$SSH_DIR/known_hosts"
  else : > "$SSH_DIR/known_hosts"; fi
  # shellcheck disable=SC2064 # expanded now: the folder of this run
  trap "rm -rf '$SSH_DIR'" EXIT
}
# the admin user once bootstrap has made it, else the install-time user
SSH_USER=""
# one shared connection per user (ControlMaster): ufw limits port 22 to 6 new connections in 30 s (Nov 29: provision timed out)
ssh_opts() { echo "-o ControlMaster=auto -o ControlPath=$SSH_DIR/cm-%r -o ControlPersist=600 -i $SSH_DIR/key -o IdentitiesOnly=yes -o UserKnownHostsFile=$SSH_DIR/known_hosts -o StrictHostKeyChecking=yes -o BatchMode=yes -o ConnectTimeout=15 -o ServerAliveInterval=30"; }
srv() { # srv <command...>: runs on the server
  ssh_setup
  if [ -z "$SSH_USER" ]; then
    local u
    for u in almash ubuntu root; do
      # -n: the probe must not read stdin (it swallowed the start of the infra.tgz upload, Nov 29)
      # shellcheck disable=SC2046 # word splitting of the options is wanted
      if ssh -n $(ssh_opts) "$u@$(server_ip)" true 2>/dev/null; then SSH_USER=$u; break; fi
    done
    [ -n "$SSH_USER" ] || die "none of the users almash, ubuntu, root on $(server_ip) accepts ALMASH_SSH_KEY (was its public half pasted at OVH install?)"
  fi
  # shellcheck disable=SC2046,SC2029 # the options split; the command is meant to expand here
  ssh $(ssh_opts) "$SSH_USER@$(server_ip)" "$@"
}

# cf_token_for <domain>: the Cloudflare token whose account holds the ACTIVE zone. Tries CLOUDFLARE_API_TOKEN, then
# CLOUDFLARE_API_TOKEN_2 (a second Cloudflare account). A domain can exist as a pending (unused) zone in one account
# and the live zone in the other, so an active zone wins; a pending zone is used only if no account has an active one.
# Prints nothing if neither sees it. Never prints a token.
cf_token_for() {
  local t pass want
  for pass in active any; do
    for t in "${CLOUDFLARE_API_TOKEN:-}" "${CLOUDFLARE_API_TOKEN_2:-}"; do
      [ -n "$t" ] || continue
      if [ "$pass" = active ]; then want='(.result[0].status // "") == "active"'; else want='(.result[0].id // "") != ""'; fi
      if curl -sS "https://api.cloudflare.com/client/v4/zones?name=$1" -H "Authorization: Bearer $t" | jq -e "$want" > /dev/null 2>&1; then
        printf '%s' "$t"; return 0
      fi
    done
  done
  return 1
}
