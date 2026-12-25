#!/usr/bin/env bash
# The runner's side of the server-provision workflow: builds the Almash server from a fresh OVH Ubuntu 24.04 install
# to every database, Supabase set, certificate and backup in place (docs/server/RUNBOOK.md). Idempotent: each step
# checks before it changes anything, so running the workflow again is always safe.
#
#   provision.sh wait        SSH answers (a fresh install takes a few minutes; up to 30)
#   provision.sh pin         records the host key in infra/server/known_hosts on the first run, else checks it
#   provision.sh bootstrap   sends infra/ (with infra/keys/*.pub) and runs bootstrap.sh as root
#   provision.sh stack       Postgres, Caddy, the AI container; every database and its roles; each app's
#                            SESSION_SECRET, TICK_SECRET and RATE_SALT; each business's Supabase set (Auth, REST,
#                            Storage) at api.<domain>
#   provision.sh certs       a Cloudflare Origin CA certificate for each domain (made here with CLOUDFLARE_API_TOKEN,
#                            which never leaves the runner), sent to the server; kept while valid for 30+ days
#   provision.sh backups     wal-g and the dump bucket (BACKUP_* secrets): nothing secret is printed
#   provision.sh health      `almash health` and `almash cert status`, into the run summary
#
# Environment: SERVER_IP, ALMASH_SSH_KEY; certs: CLOUDFLARE_API_TOKEN; backups: BACKUP_S3_ENDPOINT, BACKUP_S3_BUCKET,
# BACKUP_S3_ACCESS_KEY_ID, BACKUP_S3_SECRET_ACCESS_KEY, BACKUP_WALG_KEY, BACKUP_AGE_IDENTITY, BACKUP_S3_PREFIX.
# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
summary() { [ -n "${GITHUB_STEP_SUMMARY:-}" ] && cat >> "$GITHUB_STEP_SUMMARY" || cat >&2; }

cmd_wait() {
  local ip i; ip=$(server_ip)
  for i in $(seq 1 180); do
    if ssh-keyscan -T 5 -t ed25519 "$ip" 2>/dev/null | grep -q ed25519; then say "SSH answers after $(( (i - 1) * 10 )) s"; return 0; fi
    sleep 10
  done
  die "$ip does not answer on port 22 after 30 minutes"
}

cmd_pin() {
  local ip line pinned; ip=$(server_ip)
  line=$(ssh-keyscan -T 15 -t ed25519 "$ip" 2>/dev/null | grep ed25519 | head -n 1)
  [ -n "$line" ] || die "no ed25519 host key from $ip"
  pinned=$(grep -E "^${ip}[ ,]" "$SERVER_DIR/known_hosts" 2>/dev/null | head -n 1 || true)
  if [ -n "$pinned" ] && [ "$pinned" != "$line" ]; then
    [ "${RESET_HOST_KEY:-false}" = true ] || die "the host key of $ip changed (pinned: ${pinned##* }; now: ${line##* }). A reinstall changes it: run again with reset_host_key only if the server was reinstalled"
    say "host key replaced (reset_host_key)"
  fi
  printf '%s\n' "$line" > "$SERVER_DIR/known_hosts"
  { echo "# The Almash server's IPv4 address on its own line (written from the SERVER_HOST secret at the start of each job; never committed)."; echo "$ip"; } > "$SERVER_DIR/host"
  if [ -z "${SERVER_HOST:-}" ]; then # first run only: the secrets are not set yet. Once set, nothing prints the address (public logs).
    { echo "### Server"; echo; echo "- Address: \`$ip\`"; echo "- Host key: \`$line\`"; echo "- Set the repository secrets \`SERVER_HOST\` = the address and \`SERVER_KNOWN_HOSTS\` = the host key line (Settings > Secrets and variables > Actions > Secrets)."; echo; } | summary
  fi
  # shellcheck disable=SC2016 # expanded on the server
  srv 'echo "$(hostname): $(. /etc/os-release; echo "$PRETTY_NAME"), $(nproc) threads, $(free -g | awk "/Mem:/ {print \$2}") GB RAM, $(lsblk -dno SIZE,MODEL | tr "\n" ";")"' |
    sed 's/^/::notice title=server::/'
}

cmd_bootstrap() {
  local t admin_pub; t=$(mktemp -d)
  git -C "$REPO_ROOT" rev-parse HEAD > "$REPO_ROOT/infra/REVISION" 2>/dev/null || true
  bash "$REPO_ROOT/infra/pack.sh"
  tar -C "$REPO_ROOT" -czf "$t/infra.tgz" infra
  srv 'cat > /tmp/almash-infra.tgz' < "$t/infra.tgz"
  ssh_setup
  admin_pub=$(ssh-keygen -y -f "$SSH_DIR/key")
  # the admin user gets the same key (ALMASH_ADMIN_KEY: bootstrap.sh refuses to lock SSH down without one)
  srv "set -e; rm -rf /tmp/almash-infra; mkdir -p /tmp/almash-infra; tar -C /tmp/almash-infra -xzf /tmp/almash-infra.tgz
       sudo ALMASH_ADMIN_KEY='$admin_pub' bash /tmp/almash-infra/infra/bootstrap.sh; rm -rf /tmp/almash-infra /tmp/almash-infra.tgz"
  rm -rf "$t"
}

cmd_stack() {
  local s v fails=() line
  for s in pg edge; do srv "sudo almash up $s" || fails+=("up $s"); done
  for s in $(reg 1); do
    srv "sudo almash db create $s" || { fails+=("db create $s"); continue; }
    # the app's own server-made secrets (kept when they exist; never printed)
    for v in SESSION_SECRET TICK_SECRET RATE_SALT LINK_SIGNING_KEY; do srv "sudo almash secret new $s/$v" 2> /dev/null || fails+=("secret $s/$v"); done
    # the hub's own server-made secrets (kept when they exist; HUB_KEY_ENC encrypts stored keys, so never rotate it)
    if [ "$(reg_field "$s" 7)" = hub ]; then
      for v in HUB_COOKIE_SECRET HUB_IP_SALT; do srv "sudo almash secret new $s/$v" 2> /dev/null || fails+=("secret $s/$v"); done
      for v in HUB_KEY_ENC HUB_JOBS_SECRET; do srv "sudo almash secret new $s/$v --base64" 2> /dev/null || fails+=("secret $s/$v"); done
    fi
    # a business: its Supabase set (the registry's services) at api.<domain>; the site itself starts at its first deploy
    [ "$(reg_field "$s" 7)" = biz ] && { srv "sudo almash up $s" || fails+=("up $s"); }
  done
  line=$(printf '%s; ' "${fails[@]:-}"); line="${line%; }"
  { echo "### Stack"; echo; if [ "${#fails[@]}" = 0 ]; then echo "- Postgres, Caddy, the AI container, every database and Supabase set: up"; else echo "- **Failed:** $line"; fi; echo; } | summary
  [ "${#fails[@]}" = 0 ] || die "stack: $line"
}

# origin_cert <domain> <dir>: a new key and CSR here, the certificate from Cloudflare's Origin CA (15 years)
origin_cert() {
  local d="$1" dir="$2" out tok
  tok=$(cf_token_for "$d") || tok="$CLOUDFLARE_API_TOKEN"
  openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out "$dir/key.pem" 2>/dev/null
  openssl req -new -key "$dir/key.pem" -subj "/CN=$d" -out "$dir/csr.pem" 2>/dev/null
  out=$(curl -sS https://api.cloudflare.com/client/v4/certificates -H "Authorization: Bearer $tok" \
    -H 'content-type: application/json' --data "$(jq -n --arg d "$d" --rawfile csr "$dir/csr.pem" \
    '{hostnames: [$d, "*." + $d], requested_validity: 5475, request_type: "origin-ecc", csr: $csr}')")
  jq -e '.success' <<<"$out" > /dev/null || { say "$d: Cloudflare refused the certificate: $(jq -c '.errors' <<<"$out" 2>/dev/null | cut -c1-300)"; return 1; }
  jq -r '.result.certificate' <<<"$out" > "$dir/cert.pem"
}

cmd_certs() {
  [ -n "${CLOUDFLARE_API_TOKEN:-}" ] || { echo "### Certificates"$'\n\n'"- Skipped: no CLOUDFLARE_API_TOKEN secret (Caddy uses Let's Encrypt meanwhile)"$'\n' | summary; return 0; }
  local status d t fails=() made=() kept=()
  status=$(srv "sudo almash cert status")
  t=$(mktemp -d); chmod 700 "$t"
  for d in $(reg 8 | sort -u); do
    if grep -q "^$d ok" <<<"$status"; then kept+=("$d"); continue; fi
    mkdir -m 700 "$t/$d"
    if origin_cert "$d" "$t/$d" && cat "$t/$d/cert.pem" "$t/$d/key.pem" | srv "sudo almash cert install $d"; then made+=("$d"); else fails+=("$d"); fi
    rm -rf "${t:?}/$d"
  done
  rm -rf "$t"
  { echo "### Certificates (Cloudflare Origin CA, each domain and *.domain)"; echo
    [ "${#made[@]}" = 0 ] || echo "- Made and installed: ${made[*]}"
    [ "${#kept[@]}" = 0 ] || echo "- Still valid, kept: ${kept[*]}"
    [ "${#fails[@]}" = 0 ] || echo "- **Failed** (the token needs Zone > SSL and Certificates > Edit on these zones): ${fails[*]}"
    echo; } | summary
  [ "${#fails[@]}" = 0 ] || die "certificates failed for: ${fails[*]}"
}

cmd_backups() {
  local v missing=() recipient
  for v in BACKUP_S3_ENDPOINT BACKUP_S3_BUCKET BACKUP_S3_ACCESS_KEY_ID BACKUP_S3_SECRET_ACCESS_KEY BACKUP_WALG_KEY BACKUP_AGE_IDENTITY; do
    [ -n "${!v:-}" ] || missing+=("$v")
  done
  if [ "${#missing[@]}" -gt 0 ]; then
    echo "### Backups"$'\n\n'"- **Not configured**: missing secrets ${missing[*]} (dumps stay on the server meanwhile; \`almash health\` reports it)"$'\n' | summary
    return 0
  fi
  [[ "$BACKUP_WALG_KEY" =~ ^[0-9a-f]{64}$ ]] || die "BACKUP_WALG_KEY must be 64 hex characters (openssl rand -hex 32)"
  command -v age-keygen > /dev/null || sudo apt-get install -y -q age > /dev/null
  recipient=$(printf '%s\n' "$BACKUP_AGE_IDENTITY" | age-keygen -y 2>/dev/null) || die "BACKUP_AGE_IDENTITY is not an age private key (AGE-SECRET-KEY-...)"
  # both keys are sent, so `almash backup configure` makes none and prints none
  local out
  out=$(jq -n --arg endpoint "$BACKUP_S3_ENDPOINT" --arg bucket "$BACKUP_S3_BUCKET" --arg prefix "${BACKUP_S3_PREFIX:-almash}" \
    --arg a "$BACKUP_S3_ACCESS_KEY_ID" --arg s "$BACKUP_S3_SECRET_ACCESS_KEY" --arg k "$BACKUP_WALG_KEY" --arg r "$recipient" \
    '{endpoint: $endpoint, region: "auto", bucket: $bucket, prefix: $prefix, access_key_id: $a, secret_access_key: $s, walg_key: $k, age_recipient: $r}' |
    srv "sudo almash backup configure" 2>&1) || die "backup configure failed: $(grep -v -e 'AGE-SECRET-KEY' -e '^[0-9a-f]\{64\}$' <<<"$out" | tail -n 3)"
  grep -v -e 'AGE-SECRET-KEY' -e '^[0-9a-f]\{64\}$' <<<"$out" || true
  # the first dumps of every database now, in the background (the nightly timer's own unit)
  srv "sudo systemctl start --no-block almash-backup.service" || true
  { echo "### Backups"; echo; echo "- wal-g and dumps to \`$BACKUP_S3_BUCKET/${BACKUP_S3_PREFIX:-almash}/<slug>/\`; first base backup taken, first dumps started in the background"; echo; } | summary
}

cmd_health() {
  local out
  out=$(srv "sudo almash health --no-alert" 2>&1 || true)
  { echo "### Health"; echo; echo '```'; echo "$out" | grep -E '^(FAULT|health:|note)' || true; echo '```'
    echo; echo "### Certificates on the server"; echo; echo '```'; srv "sudo almash cert status" 2>&1 || true; echo '```'; echo; } | summary
}

case "${1:-}" in
  wait) cmd_wait ;; pin) cmd_pin ;; bootstrap) cmd_bootstrap ;; stack) cmd_stack ;; certs) cmd_certs ;;
  backups) cmd_backups ;; health) cmd_health ;;
  *) echo "usage: provision.sh wait|pin|bootstrap|stack|certs|backups|health" >&2; exit 2 ;;
esac
