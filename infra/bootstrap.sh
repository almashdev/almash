#!/usr/bin/env bash
# Prepares a fresh Ubuntu 24.04 server for the Almash platform and installs (or updates) /opt/almash (spec 1, 2, 10.1).
# Run as root from a checkout or an unpacked copy of this repository's infra/ folder:
#
#   sudo bash infra/bootstrap.sh [--up]
#
# Idempotent: every step compares first and changes only what differs; the last line counts the changes, so a
# second run on the same commit ends with "0 changes". --up then runs `almash up pg`, `up edge`.
#
#   1. UTC clock, packages, unattended security upgrades (never an automatic reboot: the database runs here)
#   2. users: one admin (sudo, SSH key) and deploy-<slug> per repository (forced command, no shell, no tunnels)
#   3. SSH: keys only, no root login, no passwords
#   4. ufw (22 limited, 80, 443 TCP, 443 UDP) and fail2ban
#   5. swap 4 GB, kernel settings
#   6. Docker Engine and compose (Docker's apt repository), log rotation
#   7. wal-g (pinned release, checksum checked)
#   8. /opt/almash: bin, lib, share (this folder), compose (pg, edge, hub, biz), caddy (sites, certs), env, data,
#      backup, images, log; systemd timers
#
# Settings (environment): ALMASH_ADMIN_USER (default almash), ALMASH_ADMIN_KEY (an SSH public key line for the admin
# when it has none yet; otherwise root's or ubuntu's authorized_keys are copied once).
set -euo pipefail
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
A=/opt/almash
ADMIN="${ALMASH_ADMIN_USER:-almash}"
WALG_VERSION=v3.0.7
WALG_SHA256=146bf51b51930c43c8beac7631323db17e988b9c6a8e87a418fca5c4f3a3b04d   # wal-g-pg-ubuntu-24.04-amd64.tar.gz
UP=""; [ "${1:-}" = --up ] && UP=1
CHANGES=0
say() { echo "[bootstrap] $*"; }
changed() { CHANGES=$((CHANGES + 1)); say "changed: $*"; }

[ "$(id -u)" = 0 ] || { echo "run as root" >&2; exit 1; }
# never beside `almash update` or `almash up` (stack_lock in lib/common.sh): let go before this script's own `almash up`
install -d -m 700 "$A/state"; exec 4> "$A/state/stack.lock"
flock -w 600 4 || { echo "an update of a shared image or an almash up is running: run this again when it is done" >&2; exit 1; }
# shellcheck disable=SC1091
. /etc/os-release
[ "${ID:-}" = ubuntu ] && [ "${VERSION_ID:-}" = 24.04 ] || say "WARNING: written for Ubuntu 24.04, this is ${PRETTY_NAME:-unknown}"
export DEBIAN_FRONTEND=noninteractive
cloud-init status --wait > /dev/null 2>&1 || true
apt-get() { command apt-get -o DPkg::Lock::Timeout=900 "$@"; }

# put <src-file|-> <dst> <mode> [owner]: installs when the content, mode or owner differs; returns 0 when it changed
put() {
  local src="$1" dst="$2" mode="$3" owner="${4:-root:root}" t
  t=$(mktemp); if [ "$src" = - ]; then cat > "$t"; else cat "$src" > "$t"; fi
  if [ -f "$dst" ] && cmp -s "$t" "$dst" && [ "$(stat -c '%a %U:%G' "$dst")" = "$mode $owner" ]; then rm -f "$t"; return 1; fi
  install -D -m "$mode" -o "${owner%%:*}" -g "${owner##*:}" "$t" "$dst"; rm -f "$t"
  changed "$dst"; return 0
}
# newdir <mode> <path>...: created when missing, never changed after (a container may own it: data/pg)
newdir() { local mode="$1" d; shift; for d in "$@"; do [ -d "$d" ] || { install -d -m "$mode" "$d"; changed "$d/"; }; done; }
dir() { # dir <mode> <owner> <path>...
  local mode="$1" owner="$2" d; shift 2
  for d in "$@"; do
    if [ ! -d "$d" ] || [ "$(stat -c '%a %U:%G' "$d")" != "$mode $owner" ]; then
      install -d -m "$mode" -o "${owner%%:*}" -g "${owner##*:}" "$d"; changed "$d/"
    fi
  done
}

# ---------------------------------------------------------------- 1. clock, packages, upgrades
[ "$(timedatectl show -p Timezone --value 2>/dev/null)" = UTC ] || { timedatectl set-timezone UTC; changed timezone; }
timedatectl set-ntp true 2>/dev/null || true
PKGS=(ca-certificates curl gnupg jq ufw fail2ban unattended-upgrades apt-listchanges age zstd rsync openssl)
missing=(); for p in "${PKGS[@]}"; do dpkg -s "$p" > /dev/null 2>&1 || missing+=("$p"); done
if [ "${#missing[@]}" -gt 0 ]; then apt-get update -q; apt-get install -y -q "${missing[@]}" > /dev/null; changed "packages ${missing[*]}"; fi
put - /etc/apt/apt.conf.d/20auto-upgrades 644 <<'EOF' || true
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT::Periodic::AutocleanInterval "7";
EOF
put - /etc/apt/apt.conf.d/52almash-unattended 644 <<'EOF' || true
// Almash server (infra/bootstrap.sh): security updates daily, never a reboot by itself (the database is here);
// a pending reboot shows in `almash health` and is done by hand in a quiet hour.
Unattended-Upgrade::Automatic-Reboot "false";
Unattended-Upgrade::Remove-Unused-Dependencies "true";
// Docker's packages restart every container when they upgrade: upgraded by hand (docs/runbooks/bootstrap.md)
Unattended-Upgrade::Package-Blacklist { "docker-ce"; "docker-ce-cli"; "containerd.io"; "docker-compose-plugin"; "docker-buildx-plugin"; };
EOF
if ! systemctl is-enabled unattended-upgrades > /dev/null 2>&1; then
  if systemctl enable --now unattended-upgrades > /dev/null 2>&1; then changed unattended-upgrades; else say "WARNING: unattended-upgrades could not be enabled"; fi
fi

# ---------------------------------------------------------------- 2. users
if ! id "$ADMIN" > /dev/null 2>&1; then useradd -m -s /bin/bash -G sudo "$ADMIN"; changed "user $ADMIN"; fi
id -nG "$ADMIN" | grep -qw sudo || { usermod -aG sudo "$ADMIN"; changed "$ADMIN in sudo"; }
AK="/home/$ADMIN/.ssh/authorized_keys"
if [ ! -s "$AK" ]; then
  dir 700 "$ADMIN:$ADMIN" "/home/$ADMIN/.ssh"
  # the given key, else root's usable lines (a cloud image's root line is often only "please log in as ubuntu"),
  # else the install-time user's
  if [ -n "${ALMASH_ADMIN_KEY:-}" ]; then echo "$ALMASH_ADMIN_KEY" > "$AK"
  else
    grep -hE '^(ssh-|sk-|ecdsa-)' /root/.ssh/authorized_keys > "$AK" 2>/dev/null || true
    [ -s "$AK" ] || grep -hE '^(ssh-|sk-|ecdsa-)' /home/ubuntu/.ssh/authorized_keys > "$AK" 2>/dev/null || true
  fi
  [ -s "$AK" ] && { chown "$ADMIN:$ADMIN" "$AK"; chmod 600 "$AK"; changed "$AK"; }
fi
# the admin runs sudo with its key only (no password is ever set)
put - "/etc/sudoers.d/10-almash-admin" 440 <<EOF || true
$ADMIN ALL=(ALL) NOPASSWD: ALL
EOF
# deploy users: one per repository; the key may only run the gate for its own slug (spec 8.2)
mapfile -t DEPLOY_SLUGS < <(echo infra; grep -vE '^[[:space:]]*(#|$)' "$SRC/businesses.conf" | awk '{print $1}')
for s in "${DEPLOY_SLUGS[@]}"; do
  u="deploy-$s"
  if ! id "$u" > /dev/null 2>&1; then useradd -m -s /bin/sh "$u"; passwd -l "$u" > /dev/null; changed "user $u"; fi
  dir 700 "$u:$u" "/home/$u/.ssh"
  # the public key, when committed as infra/keys/deploy-<slug>.pub (public keys only; the private half is the
  # repository's DEPLOY_SSH_KEY secret)
  if [ -s "$SRC/keys/$u.pub" ]; then
    { echo "# Almash: $u may run only the deploy gate for $s (infra/bin/almash-ssh-gate)"
      sed -n '/^\(ssh-\|sk-\|ecdsa-\)/p' "$SRC/keys/$u.pub" | head -n 1 |
        sed "s#^#restrict,command=\"sudo -n $A/bin/almash-ssh-gate $s\" #"
    } | put - "/home/$u/.ssh/authorized_keys" 600 "$u:$u" || true
  fi
done
put - /etc/sudoers.d/20-almash-deploy 440 <<EOF || true
# Almash deploy users (infra/bootstrap.sh): each runs only the gate, only for its own slug
Defaults!$A/bin/almash-ssh-gate env_keep += "SSH_ORIGINAL_COMMAND"
$(for s in "${DEPLOY_SLUGS[@]}"; do echo "deploy-$s ALL=(root) NOPASSWD: $A/bin/almash-ssh-gate $s"; done)
EOF
for f in /etc/sudoers.d/10-almash-admin /etc/sudoers.d/20-almash-deploy; do
  visudo -c -f "$f" || { echo "sudoers check failed: $f" >&2; cat "$f" >&2; exit 1; }
done

# ---------------------------------------------------------------- 3. SSH
if put - /etc/ssh/sshd_config.d/10-almash.conf 644 <<EOF
# Almash server (infra/bootstrap.sh)
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
PubkeyAuthentication yes
AuthenticationMethods publickey
MaxAuthTries 3
X11Forwarding no
AllowAgentForwarding no
ClientAliveInterval 60
ClientAliveCountMax 5
# the admin may open local tunnels (127.0.0.1:5432); the deploy users may not (restrict, in authorized_keys)
AllowTcpForwarding no
Match User $ADMIN
    AllowTcpForwarding local
EOF
then
  [ -s "$AK" ] || { rm -f /etc/ssh/sshd_config.d/10-almash.conf; echo "refusing to lock SSH down: $AK is empty (set ALMASH_ADMIN_KEY)" >&2; exit 1; }
  install -d -m 755 /run/sshd
  sshd -t
  systemctl reload ssh 2>/dev/null || systemctl restart ssh
fi

# ---------------------------------------------------------------- 4. firewall, fail2ban
want_ufw="22/tcp LIMIT|80/tcp ALLOW|443/tcp ALLOW|443/udp ALLOW"
have_ufw=$(ufw status 2>/dev/null | awk '/^(22|80|443)\/(tcp|udp) / && !/v6/ {print $1, $2}' | sort -u | paste -sd'|' || true)
if ! ufw status | grep -q 'Status: active' || [ "$have_ufw" != "$(tr '|' '\n' <<<"$want_ufw" | sort -u | paste -sd'|')" ]; then
  ufw default deny incoming > /dev/null; ufw default allow outgoing > /dev/null
  ufw limit 22/tcp > /dev/null; ufw allow 80/tcp > /dev/null; ufw allow 443/tcp > /dev/null; ufw allow 443/udp > /dev/null
  ufw --force enable > /dev/null; changed "ufw"
fi
if put - /etc/fail2ban/jail.d/almash.local 644 <<'EOF'
[sshd]
enabled = true
backend = systemd
maxretry = 5
findtime = 10m
bantime = 1h
EOF
then systemctl enable fail2ban > /dev/null 2>&1; systemctl restart fail2ban; fi

# ---------------------------------------------------------------- 5. swap, kernel
if ! swapon --show=NAME --noheadings | grep -q .; then
  fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile > /dev/null && swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  changed "swap 4 GB"
fi
if put - /etc/sysctl.d/90-almash.conf 644 <<'EOF'
# Almash server (infra/bootstrap.sh)
vm.swappiness = 10
vm.dirty_background_ratio = 5
vm.dirty_ratio = 20
vm.overcommit_memory = 0
net.core.somaxconn = 4096
net.ipv4.tcp_max_syn_backlog = 4096
net.ipv4.ip_local_port_range = 10240 65000
net.ipv4.tcp_fin_timeout = 15
fs.file-max = 1048576
fs.inotify.max_user_watches = 524288
EOF
then sysctl --system > /dev/null; fi

# ---------------------------------------------------------------- 6. Docker
if ! command -v docker > /dev/null || ! docker compose version > /dev/null 2>&1; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${VERSION_CODENAME} stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update -q
  apt-get install -y -q docker-ce docker-ce-cli containerd.io docker-compose-plugin docker-buildx-plugin > /dev/null
  changed docker
fi
if jq -n '{"log-driver":"json-file","log-opts":{"max-size":"20m","max-file":"5"},"live-restore":true,"no-new-privileges":true}' |
   put - /etc/docker/daemon.json 644; then systemctl restart docker; fi
systemctl is-enabled docker > /dev/null 2>&1 || { systemctl enable docker > /dev/null 2>&1; changed "docker enabled"; }

# ---------------------------------------------------------------- 7. wal-g
dir 755 root:root "$A" "$A/bin"
if ! { [ -x "$A/bin/wal-g" ] && "$A/bin/wal-g" --version 2>/dev/null | grep -q "$WALG_VERSION"; }; then
  t=$(mktemp -d)
  curl -fsSL -o "$t/walg.tgz" "https://github.com/wal-g/wal-g/releases/download/$WALG_VERSION/wal-g-pg-ubuntu-24.04-amd64.tar.gz"
  echo "$WALG_SHA256  $t/walg.tgz" | sha256sum -c - > /dev/null
  tar -C "$t" -xzf "$t/walg.tgz"
  install -m 755 "$t/wal-g-pg-ubuntu-24.04-amd64" "$A/bin/wal-g"
  rm -rf "$t"; changed "wal-g $WALG_VERSION"
fi

# ---------------------------------------------------------------- 8. /opt/almash (spec 2.1)
dir 755 root:root "$A/lib" "$A/share" "$A/compose" "$A/compose/pg" "$A/compose/edge" "$A/compose/hub" "$A/compose/biz" \
  "$A/caddy" "$A/caddy/sites" "$A/data" "$A/data/storage" "$A/data/copies" "$A/data/pg-conf" "$A/run" "$A/images" "$A/tiles"
# Cloudflare Origin CA certificates (almash cert install): root only; Caddy (root in its container) reads them
dir 700 root:root "$A/caddy/certs"
dir 700 root:root "$A/env" "$A/backup" "$A/backup/work" "$A/state" "$A/log"
dir 755 root:root "$A/backup/flag"
# owned by the containers once they run (Postgres chowns its data directory and the WAL spool): only made here
newdir 700 "$A/data/pg" "$A/data/caddy" "$A/backup/wal-spool" "$A/run/pg-socket"
for s in "${DEPLOY_SLUGS[@]}"; do [ "$s" = infra ] || dir 750 root:root "$A/images/$s"; done
# the source of everything else: this folder, as the installed share/
# (the top folder's own mode and time are set by dir() above: leave that line out, or every run would report it)
if [ -n "$(rsync -a --no-owner --no-group --chmod=D755 --delete --checksum --itemize-changes --exclude keys/ "$SRC/" "$A/share/" | grep -v '^\.d[^ ]* \./$' || true)" ]; then changed "$A/share"; fi
put "$SRC/bin/almash" "$A/bin/almash" 755 || true
put "$SRC/bin/almash-ssh-gate" "$A/bin/almash-ssh-gate" 755 || true
for f in "$SRC"/lib/*.sh; do put "$f" "$A/lib/$(basename "$f")" 644 || true; done
[ -L /usr/local/bin/almash ] || { ln -sf "$A/bin/almash" /usr/local/bin/almash; changed /usr/local/bin/almash; }
# keep_image <src> <dst> <start of the line>: src, with that line as dst has it. Once the server has a database or a Caddy, only
# `almash update` changes its version: it tries it first and has a way back (REQ-150, docs/changes/server-update.md)
keep_image() {
  local have; have=$(grep -m1 -E "$3" "$2" 2>/dev/null || true)
  [ -n "$have" ] || { cat "$1"; return 0; }
  grep -qxF -- "$have" "$1" || say "NOTE: the server keeps its own version:${have##*=}; infra/ names another one (docs/changes/server-update.md)" >&2
  sed -E "s#$3.*#$have#" "$1"
}
# compose files; each project's .env keeps the values the helper added (only the committed names are replaced)
put "$SRC/compose/pg/docker-compose.yml" "$A/compose/pg/docker-compose.yml" 644 || true
put "$SRC/compose/pg/wal-archive.sh" "$A/compose/pg/wal-archive.sh" 755 || true
put <(keep_image "$SRC/compose/edge/docker-compose.yml" "$A/compose/edge/docker-compose.yml" '^    image: caddy:') "$A/compose/edge/docker-compose.yml" 644 || true
put "$SRC/compose/hub/docker-compose.yml" "$A/compose/hub/docker-compose.yml" 644 || true
merge_env() { # committed defaults into the server's .env, keeping keys the helper wrote
  local src="$1" dst="$2" t
  t=$(mktemp)
  { keep_image "$src" "$dst" '^PG_IMAGE=' | grep -E '^[A-Z]'; [ -f "$dst" ] && grep -E '^[A-Z]' "$dst" | grep -vE "^($(grep -oE '^[A-Z_0-9]+' "$src" | paste -sd'|'))="; } > "$t" || true
  put "$t" "$dst" 644 || true; rm -f "$t"
}
merge_env "$SRC/compose/pg/.env" "$A/compose/pg/.env"
[ -f "$A/compose/edge/.env" ] || put - "$A/compose/edge/.env" 644 <<< "ACME_EMAIL='info@almash.ca'" || true
# a Caddyfile in use is changed only by `almash up edge`, together with the site files that must fit it (REQ-115)
if [ ! -f "$A/caddy/Caddyfile" ]; then put "$SRC/caddy/Caddyfile" "$A/caddy/Caddyfile" 644 || true
elif ! cmp -s "$SRC/caddy/Caddyfile" "$A/caddy/Caddyfile"; then say "NOTE: the new Caddyfile is live after: almash up edge"; fi
# systemd units (spec 5.1, 11)
units_changed=""
for u in "$SRC"/systemd/*; do put "$u" "/etc/systemd/system/$(basename "$u")" 644 && units_changed=1; done
[ -n "$units_changed" ] && systemctl daemon-reload
for t in almash-health almash-heal almash-tick almash-backup almash-files-backup almash-drive-backup almash-wal-push almash-walg-base almash-report almash-sourcing almash-supply almash-map-tiles almash-invites-compare; do
  if ! systemctl is-enabled "$t.timer" > /dev/null 2>&1; then
    if systemctl enable --now "$t.timer" > /dev/null 2>&1; then changed "$t.timer"; else say "WARNING: $t.timer could not be enabled"; fi
  fi
done
{ cat "$SRC/REVISION" 2>/dev/null || git -C "$SRC/.." rev-parse HEAD 2>/dev/null || echo unknown; } | put - "$A/REVISION" 644 || true

# the local language model is gone (REQ-086): remove what an earlier bootstrap left
if [ -f "$A/state/ai.on" ] || [ -d "$A/compose/ai" ] || docker inspect almash-llm > /dev/null 2>&1; then "$A/bin/almash" down ai || say "WARNING: almash down ai failed"; fi

# the sites' server keys may keep files in their Storage (lib/db.sh); nothing to do before Postgres runs
if docker inspect -f '{{.State.Running}}' postgres 2>/dev/null | grep -q true; then
  "$A/bin/almash" db storage-rights || say "WARNING: almash db storage-rights failed"
fi

# a site whose uploaded files have no known copy offsite yet gets one now, not at the next nightly run
if [ -s "$A/backup/walg.env" ]; then
  for d in "$A"/data/storage/*/; do
    [ ! -d "$d" ] || [ -f "$A/state/files-$(basename "$d").last" ] || { "$A/bin/almash" backup files || say "WARNING: almash backup files failed"; break; }
  done
fi

if [ -n "$UP" ]; then
  exec 4>&-
  "$A/bin/almash" up pg
  "$A/bin/almash" up edge
fi
[ -f /var/run/reboot-required ] && say "NOTE: a reboot is pending (kernel or libc update)"
say "done: $CHANGES changes"
