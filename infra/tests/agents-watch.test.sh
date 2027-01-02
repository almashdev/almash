#!/usr/bin/env bash
# Test of agents_expected and agents_watch (lib/ops.sh): the health check looks at the role agents only when they should run,
# and a loop that stands still is a fault.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
W=$(mktemp -d /tmp/almash-agents.XXXXXX); trap 'rm -rf "$W"' EXIT
eval "$(sed -n '/^agents_expected()/p; /^agents_watch()/,/^}/p; /^agents_watch_each()/,/^}/p' "$ROOT/lib/ops.sh")"
# shellcheck disable=SC2034 # read by the functions above
A="$W" STATE="$W/state"; mkdir -p "$W/agents" "$STATE/agents"
okay() { echo "ok $*"; }; fault() { echo "FAULT $*"; }
is() { [ "$2" = "$3" ] || { echo "FAIL $1: got \"$2\", expected \"$3\""; exit 1; }; echo "ok $1"; }
yes_no() { if agents_expected; then echo yes; else echo no; fi; }
is 'no key yet: not expected' "$(yes_no)" no
echo 'ALMASH_ANTHROPIC_KEY=' > "$W/agents/agents.env"; is 'an empty key: not expected' "$(yes_no)" no
echo 'ALMASH_ANTHROPIC_KEY=test' > "$W/agents/agents.env"; is 'with a key: expected' "$(yes_no)" yes
touch "$W/agents/busy"; is 'the academy runs in their place: not expected' "$(yes_no)" no
touch -d '5 hours ago' "$W/agents/busy"; is 'an old mark says nothing' "$(yes_no)" yes
touch "$W/agents/stopped"; is 'stopped by hand: not expected' "$(yes_no)" no
is 'no heartbeat from an older runner: no fault' "$(agents_watch)" ''
touch "$STATE/agents/alive"; is 'at work' "$(agents_watch)" 'ok agents at work 0m ago'
touch -d '50 minutes ago' "$STATE/agents/alive"; is 'a loop that stands still' "$(agents_watch)" 'FAULT agents-stale the role agents last worked 50 minutes ago'
# each business by itself (REQ-145)
printf '%s\n' 'ALMASH_KEY_LINE=x' 'ALMASH_SITEKEY_AJAR__TRUST_SAFETY=x' 'ALMASH_SITEKEY_AJAR__SUPPORT=x' 'ALMASH_SITEKEY_BOOOK__SALES=x' 'ALMASH_SITE_AJAR=https://ajar.test' >> "$W/agents/agents.env"
S="$STATE/agents/seen"
is 'no marks from an older runner: no fault' "$(agents_watch_each)" ''
mkdir "$S"; touch "$S/hub-line" "$S/ajar-trust_safety" "$S/ajar-support" "$S/boook-sales"; echo 1 > "$S/_model"
is 'every business at work' "$(agents_watch_each | sort | tr '\n' ';')" 'ok agents of ajar;ok agents of boook;ok agents of hub;'
touch -d '2 hours ago' "$S/ajar-trust_safety"
is 'one agent stopped: its business is named, the others are fine' "$(agents_watch_each | sort | tr '\n' ';')" 'FAULT agents-stopped-ajar these agents of ajar have taken no work for over an hour (site down, errors, switched off or not trained): trust_safety;ok agents of boook;ok agents of hub;'
echo 'ALMASH_SITEKEY_BOOOK__CREW=x' >> "$W/agents/agents.env"
is 'an agent that was never switched on: named, no alarm' "$(agents_watch_each | grep boook)" 'ok agents of boook, not switched on yet: crew'
touch -d '2 hours ago' "$S/boook-crew"
is 'switched on once, and silent since: an alarm' "$(agents_watch_each | grep -c 'FAULT agents-stopped-boook.*: crew$')" 1
# REQ-162: a role that became a desk has no key line any more: its old mark says nothing. Its agent is watched as before
sed -i '/BOOOK__CREW/d; s/AJAR__TRUST_SAFETY/AJAR__OPS/' "$W/agents/agents.env"; touch "$S/ajar-ops"
is 'the old mark of a desk is no alarm' "$(agents_watch_each | grep -c FAULT || true)" 0
touch -d '2 hours ago' "$S/ajar-ops"
is 'its agent stopped: an alarm' "$(agents_watch_each | grep -c 'FAULT agents-stopped-ajar.*: ops$')" 1
echo 2 > "$S/_model"
is 'runs that fail in a row' "$(agents_watch_each | grep agents-model)" "FAULT agents-model the last 2 runs of the agents failed (key, credit or the model's service)"
