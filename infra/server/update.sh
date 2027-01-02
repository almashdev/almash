#!/usr/bin/env bash
# The runner's side of the server-update workflow (infra/lib/update.sh): runs one step on the server and shows its yes, no and counts.
#   update.sh rehearse <db|caddy|node> <version>
#   update.sh live|back <db|caddy|node> UPDATE
# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
act="${1:-}"; part="${2:-}"; word="${3:-}"
[[ "$act" =~ ^(rehearse|live|back)$ && "$part" =~ ^(db|caddy|node)$ ]] || die "usage: update.sh rehearse|live|back db|caddy|node"
if [ "$act" = rehearse ]; then [[ "$word" =~ ^[0-9]+(\.[0-9]+){2,3}$ ]] || die "rehearse needs the full version (docs/changes/server-update.md)"
else [ "$word" = UPDATE ] || die "this changes the live server: type UPDATE in confirm"; word="--confirm UPDATE"; fi
# as a unit of the server itself: a lost connection or a cancelled run never stops it halfway
out=/opt/almash/state/update.out
srv "sudo systemd-run --quiet --wait --collect --unit=almash-update -p StandardOutput=truncate:$out -p StandardError=append:/opt/almash/state/update.log /opt/almash/bin/almash update $act $part $word; rc=\$?; sudo cat $out; exit \$rc"
