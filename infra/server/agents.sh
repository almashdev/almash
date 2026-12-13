#!/usr/bin/env bash
# Almash REQ-102 (CarmaCars REQ-1145): the hub role agents (agents/) run on the Almash server as the container almash-agents, not on
# an office PC. Run by .github/workflows/agents.yml (runner side; never on the server).
#   agents.sh install   files, image and container. ALMASH_ANTHROPIC_KEY (repository secret) is written to the server when set; the
#                       container starts only once a key is there. Hub keys are made ON the server the first time (see keys).
#   agents.sh keys      new hub keys for every agent role (makes the agents' staff accounts once); earlier keys stop
#   agents.sh status    container state, the month's ledger, which keys are set (never their values), the last log lines
#   agents.sh academy   each agent takes every quiz of every business (needed before switching a role on in the hub)
#   agents.sh once      the live test: each role signs in and takes one waiting item
#   agents.sh stop      stopped and kept stopped until install
# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
SRC="$REPO_ROOT/agents"; INF="$REPO_ROOT/infra/agents"
APP=/opt/almash/agents; ST=/opt/almash/state/agents
ROLES="$(node -e "console.log(Object.keys(require('$SRC/roles.json')).join(' '))")"
HIDE='s/hag_[0-9a-f]*/hag_(hidden)/g; s/sk-ant-[A-Za-z0-9_-]*/sk-ant-(hidden)/g'

install_agents() {
  local t="/tmp/almash-agents-$$-$RANDOM" k="${ALMASH_ANTHROPIC_KEY:-}"; k="${k//[$'\r\n ']/}"
  tar -C "$REPO_ROOT" -czf - --transform 's,^infra/agents/,,;s,^agents/,,' \
    agents/package.json agents/package-lock.json agents/agent.mjs agents/sdk-runner.mjs agents/knowledge.mjs agents/roles.json agents/brands.json agents/briefs \
    infra/agents/Dockerfile infra/agents/docker-compose.yml infra/agents/run.sh infra/agents/make-keys.sh infra/agents/.dockerignore \
    | srv "rm -rf $t && mkdir -p $t/src && tar -C $t/src -xzf -"
  [ -z "$k" ] || printf 'ALMASH_ANTHROPIC_KEY=%s\n' "$k" | srv "umask 077 && cat > $t/anthropic.env"
  srv "sudo ROLES='$ROLES' START=${AGENTS_START:-1} bash -s" <<REMOTE
set -euo pipefail
trap 'rm -rf $t' EXIT
install -d -m 755 $APP; install -d -m 700 -o 1000 -g 1000 $ST
changed=0
for f in \$(cd $t/src && find . -type f | sed 's,^\./,,'); do
  install -d -m 755 "$APP/\$(dirname \$f)"
  cmp -s "$t/src/\$f" "$APP/\$f" || { install -m 644 "$t/src/\$f" "$APP/\$f"; changed=1; }
done
chmod 755 $APP/make-keys.sh
touch $APP/agents.env; chmod 600 $APP/agents.env
if [ -f $t/anthropic.env ] && grep -q '^ALMASH_ANTHROPIC_KEY=.' $t/anthropic.env \
   && ! grep -qxF "\$(grep '^ALMASH_ANTHROPIC_KEY=' $t/anthropic.env)" $APP/agents.env; then
  { grep -v '^ALMASH_ANTHROPIC_KEY=' $APP/agents.env || true; cat $t/anthropic.env; } > $APP/agents.env.new
  install -m 600 $APP/agents.env.new $APP/agents.env; rm -f $APP/agents.env.new; changed=1
  echo "[agents] Anthropic key updated on the server"
fi
for kv in ALMASH_HUB=https://hub.almash.ca ALMASH_CREDIT_USD=50; do
  grep -q "^\${kv%%=*}=" $APP/agents.env || { echo "\$kv" >> $APP/agents.env; changed=1; }
done
grep -q '^ALMASH_KEY_' $APP/agents.env || { APP=$APP ROLES="\$ROLES" $APP/make-keys.sh; changed=1; }
cd $APP
if ! grep -q '^ALMASH_ANTHROPIC_KEY=.' agents.env; then
  docker compose build -q 2>&1 | tail -3 || true
  echo "[agents] installed, NOT started: no Anthropic key yet (repository secret ALMASH_ANTHROPIC_KEY, then agents.yml install)"; exit 0
fi
if [ -f stopped ]; then [ "\$START" = 1 ] || { echo "[agents] stopped by hand: not started"; exit 0; }; rm -f stopped; fi
if [ "\$changed" = 1 ] || ! docker ps --format '{{.Names}}' | grep -qx almash-agents; then docker compose up -d --build 2>&1 | tail -5; echo "[agents] runner started"
else echo "[agents] runner already running the same files"; fi
REMOTE
}

cmd="${1:-}"
case "$cmd" in
  install) install_agents ;;
  keys) srv "sudo bash -c 'cd $APP && APP=$APP ROLES=\"$ROLES\" ./make-keys.sh && { docker ps --format {{.Names}} | grep -qx almash-agents && docker compose up -d --force-recreate 2>&1 | tail -2 || true; }'" ;;
  status) srv "sudo bash -c 'test -d $APP || { echo not installed; exit 0; }; echo keys set: \$(sed -n \"s/^\\(ALMASH_[A-Z_]*\\)=.\\+/\\1/p\" $APP/agents.env | tr \"\\n\" \" \"); echo ledger: \$(cat $ST/spend.json 2>/dev/null || echo no run yet); docker ps -a --format \"container: {{.Names}} {{.Status}}\" | grep almash-agents || echo container: not created; docker logs --tail 40 almash-agents 2>&1 | sed \"$HIDE\" || true'" ;;
  academy|once) srv "sudo bash -c 'cd $APP && grep -q ^ALMASH_ANTHROPIC_KEY=. agents.env || { echo no Anthropic key yet; exit 1; }; was=0; docker ps --format {{.Names}} | grep -qx almash-agents && { was=1; docker compose stop >/dev/null 2>&1; }; docker compose run --rm -T agents --$cmd 2>&1 | sed \"$HIDE\"; rc=\${PIPESTATUS[0]}; [ \$was = 1 ] && docker compose start >/dev/null 2>&1; exit \$rc'" ;;
  stop) srv "sudo bash -c 'cd $APP 2>/dev/null && touch stopped && docker compose stop 2>&1 | tail -2 || echo not installed'" ;;
  *) die "usage: agents.sh install | keys | status | academy | once | stop" ;;
esac
