#!/usr/bin/env bash
# Almash REQ-102 (CarmaCars REQ-1148): the hub role agents (agents/) run on the Almash server as the container almash-agents, not on
# an office PC. Run by .github/workflows/agents.yml (runner side; never on the server).
#   agents.sh install   files, image and container. ALMASH_ANTHROPIC_KEY (repository secret) is written to the server when set; the
#                       container starts only once a key is there. Hub keys are made ON the server the first time (see keys).
#   agents.sh keys      new hub keys for every agent role (makes the agents' staff accounts once); earlier keys stop
#   agents.sh status    container state, the month's ledger, which keys are set (never their values), the last log lines
#   agents.sh academy   each agent takes every quiz of every business (needed before switching a role on in the hub)
#   agents.sh once      the live test: each role signs in and takes one waiting item
#   agents.sh switch-on   every agent that has passed its academy starts to take work (the hub's and the sites', REQ-050)
#   agents.sh switch-off  all of them stop taking work (either one for a single business: ONLY=boook, or ONLY=hub)
#   agents.sh stop      stopped and kept stopped until install
# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
SRC="$REPO_ROOT/agents"
APP=/opt/almash/agents; ST=/opt/almash/state/agents
ROLES="$(node -e "console.log(Object.keys(require('$SRC/roles.json')).join(' '))")"
# The businesses whose own site is live here, as business=database=domain; a new one is added when its domain opens. PiggyBank is a
# separate company on its own server: it is never listed here.
SITES="ajar=ajar=ajar.rent boook=boook=boook.ca zillions=zillions=zillions.ink cleanguys=cleanguys=cleanguys.ca"
# ONLY=<business> (or hub): switch-on and switch-off for that one alone, so a site starts when its own release is live
if [ -n "${ONLY:-}" ] && [ "$ONLY" != all ]; then
  one=""; for x in $SITES; do [ "${x%%=*}" != "$ONLY" ] || one="$x"; done
  [ -n "$one" ] || [ "$ONLY" = hub ] || die "no such business: $ONLY"
fi
CREDIT=10 # dollars a month for every Almash agent together (the plan's credit is shared with CarmaCars, which has the rest)
HIDE='s/agk_[0-9a-f]*/agk_(hidden)/g; s/hag_[0-9a-f]*/hag_(hidden)/g; s/sk-ant-[A-Za-z0-9_-]*/sk-ant-(hidden)/g'

install_agents() {
  local t="/tmp/almash-agents-$$-$RANDOM" k="${ALMASH_ANTHROPIC_KEY:-}"; k="${k//[$'\r\n ']/}"
  tar -C "$REPO_ROOT" -czf - --transform 's,^infra/agents/,,;s,^agents/,,' \
    agents/package.json agents/package-lock.json agents/agent.mjs agents/relay.mjs agents/sites.mjs agents/spend.mjs agents/sdk-runner.mjs agents/knowledge.mjs agents/roles.json agents/brands.json agents/briefs \
    infra/agents/Dockerfile infra/agents/docker-compose.yml infra/agents/run.sh infra/agents/make-keys.sh infra/agents/site-agents.sh infra/agents/.dockerignore \
    | srv "rm -rf $t && mkdir -p $t/src && tar -C $t/src -xzf -"
  [ -z "$k" ] || printf 'ALMASH_ANTHROPIC_KEY=%s\n' "$k" | srv "umask 077 && cat > $t/anthropic.env"
  srv "sudo ROLES='$ROLES' START=${AGENTS_START:-1} bash -s" <<REMOTE
set -euo pipefail
trap 'rm -rf $t' EXIT
install -d -m 755 $APP; install -d -m 700 -o 1000 -g 1000 $ST
for f in \$(cd $t/src && find . -type f | sed 's,^\./,,'); do
  install -d -m 755 "$APP/\$(dirname \$f)"
  cmp -s "$t/src/\$f" "$APP/\$f" || { install -m 644 "$t/src/\$f" "$APP/\$f"; }
done
chmod 755 $APP/make-keys.sh $APP/site-agents.sh
touch $APP/agents.env; chmod 600 $APP/agents.env
if [ -f $t/anthropic.env ] && grep -q '^ALMASH_ANTHROPIC_KEY=.' $t/anthropic.env \
   && ! grep -qxF "\$(grep '^ALMASH_ANTHROPIC_KEY=' $t/anthropic.env)" $APP/agents.env; then
  { grep -v '^ALMASH_ANTHROPIC_KEY=' $APP/agents.env || true; cat $t/anthropic.env; } > $APP/agents.env.new
  install -m 600 $APP/agents.env.new $APP/agents.env; rm -f $APP/agents.env.new
  echo "[agents] Anthropic key updated on the server"
fi
grep -q '^ALMASH_HUB=' $APP/agents.env || { echo ALMASH_HUB=https://hub.almash.ca >> $APP/agents.env; }
# the month's limit is this file's, never an older value left on the server
grep -qxF 'ALMASH_CREDIT_USD=$CREDIT' $APP/agents.env || { sed -i '/^ALMASH_CREDIT_USD=/d' $APP/agents.env; echo 'ALMASH_CREDIT_USD=$CREDIT' >> $APP/agents.env; }
grep -q '^ALMASH_KEY_' $APP/agents.env || { APP=$APP ROLES="\$ROLES" $APP/make-keys.sh; }
APP=$APP SITES='$SITES' $APP/site-agents.sh keys || echo "[agents] not every site has its keys: those agents wait, the others run"
cd $APP
if ! grep -q '^ALMASH_ANTHROPIC_KEY=.' agents.env; then
  docker compose build -q 2>&1 | tail -3 || true
  echo "[agents] installed, NOT started: no Anthropic key yet (repository secret ALMASH_ANTHROPIC_KEY, then agents.yml install)"; exit 0
fi
if [ -f stopped ]; then [ "\$START" = 1 ] || { echo "[agents] stopped by hand: not started"; exit 0; }; rm -f stopped; fi
docker compose up -d --build 2>&1 | tail -5 # recreates it only when the image or the settings changed, also after an install that stopped halfway
echo "[agents] runner up with these files"
REMOTE
}

cmd="${1:-}"
case "$cmd" in
  install) install_agents ;;
  keys) srv "sudo bash -c 'cd $APP && APP=$APP ROLES=\"$ROLES\" ./make-keys.sh && { docker ps --format {{.Names}} | grep -qx almash-agents && docker compose up -d --force-recreate 2>&1 | tail -2 || true; }'" ;;
  status) srv "sudo bash -c 'test -d $APP || { echo not installed; exit 0; }; echo keys set: \$(sed -n \"s/^\\(ALMASH_[A-Z_]*\\)=.\\+/\\1/p\" $APP/agents.env | tr \"\\n\" \" \"); echo ledger: \$(cat $ST/spend.json 2>/dev/null || echo no run yet); docker ps -a --format \"container: {{.Names}} {{.Status}}\" | grep almash-agents || echo container: not created; docker logs --tail 40 almash-agents 2>&1 | sed \"$HIDE\" || true'"
    srv "sudo test ! -x $APP/site-agents.sh || sudo env APP=$APP SITES='$SITES' $APP/site-agents.sh status" ;;
  switch-on|switch-off) srv "sudo env APP=$APP SITES='${one-$SITES}' HUB='$([ "${ONLY:-all}" = all ] || [ "$ONLY" = hub ] && echo 1 || echo 0)' $APP/site-agents.sh ${cmd#switch-}" ;;
  academy|once) srv "sudo bash -c 'cd $APP && grep -q ^ALMASH_ANTHROPIC_KEY=. agents.env || { echo no Anthropic key yet; exit 1; }; was=0; touch busy; docker ps --format {{.Names}} | grep -qx almash-agents && { was=1; docker compose stop >/dev/null 2>&1; }; docker compose run --rm -T agents --$cmd 2>&1 | sed \"$HIDE\"; rc=\${PIPESTATUS[0]}; rm -f busy; [ \$was = 1 ] && docker compose start >/dev/null 2>&1; exit \$rc'" ;;
  stop) srv "sudo bash -c 'cd $APP 2>/dev/null && touch stopped && docker compose stop 2>&1 | tail -2 || echo not installed'" ;;
  *) die "usage: agents.sh install | keys | status | academy | once | switch-on | switch-off | stop" ;;
esac
