#!/usr/bin/env bash
# Test of web_restarts and web_memory_ends (lib/ops.sh): a website that ended and started by itself is told for an hour, a
# release is not, and the reason is counted without a word of the program's log.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STATE=$(mktemp -d /tmp/almash-restarts.XXXXXX); trap 'rm -rf "$STATE"' EXIT
eval "$(sed -n '/^web_memory_pct()/,/^}/p; /^web_memory_ends()/,/^}/p; /^web_restarts()/,/^}/p' "$ROOT/lib/ops.sh")"
ID=aaa N=3
# shellcheck disable=SC2329 # called by the functions under test
{
  docker() {
    case "$1 $*" in
      logs*) printf 'someone@example.test\nFATAL ERROR: JavaScript heap out of memory\nFATAL ERROR: JavaScript heap out of memory\n' ;;
      stats*) echo "${PCT:-93.4%}" ;;
      *RestartCount*) echo "$ID $N" ;;
      *FinishedAt*) echo 2027-01-01T00:00:00Z ;;
      *) echo "$ID" ;;
    esac
  }
  journalctl() { echo 'oom-kill: task_memcg=/docker/aaa'; echo 'oom-kill: task_memcg=/docker/other'; }
}
is() { [ "$2" = "$3" ] || { echo "FAIL $1: $2, expected $3"; exit 1; }; echo "ok $1"; }
is 'the first look tells nothing' "$(web_restarts ajar c)" 0
N=5; is 'two restarts are told' "$(web_restarts ajar c)" 2
is 'and told again within the hour' "$(web_restarts ajar c)" 2
touch -d '-61 minutes' "$STATE/restarts/ajar"; is 'not after an hour' "$(web_restarts ajar c)" 0
ID=bbb N=0; is 'a release is no restart' "$(web_restarts ajar c)" 0
N=1; is 'a restart after a release' "$(web_restarts ajar c)" 1
N=0; is 'restarted by hand' "$(web_restarts ajar c)" 0
N=4; web_restarts ajar c > /dev/null; N=1; is 'a restart after one by hand' "$(web_restarts ajar c)" 1
ID=aaa; is 'why it ended' "$(web_memory_ends c)" '2 times by the program itself, 1 times by the server, last end 2027-01-01T00:00:00Z'
is 'memory in percent' "$(web_memory_pct c)" 93
PCT='--'; is 'memory that cannot be read' "$(web_memory_pct c)" ''
echo 'web restarts test passed'
