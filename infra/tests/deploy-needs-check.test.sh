#!/usr/bin/env bash
# Test of ci/deploy-needs-check.py (REQ-060): a deploy job that skips the check job is refused.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
W=$(mktemp -d /tmp/almash-gate.XXXXXX); trap 'rm -rf "$W"' EXIT
U='uses: almashdev/almash/.github/workflows/deploy-brand.yml@main'
try() { # name, ok or no, the check job's extra line, the deploy job's lines
  printf 'jobs:\n  check:\n    runs-on: x\n%s\n  deploy:\n%s\n    %s\n' "$3" "$4" "$U" > "$W/ci.yml"
  if python3 "$ROOT/ci/deploy-needs-check.py" "$W" > "$W/out"; then got=ok; else got=no; fi
  [ "$got" = "$2" ] || { echo "FAIL $1: expected $2, got $got"; cat "$W/out"; exit 1; }
  echo "ok $1"
}
try 'needs check' ok '' '    needs: check'
try 'needs a list with check' ok '' '    needs: [check, native]'
try 'no needs' no '' '    secrets: inherit'
try 'needs another job' no '' '    needs: [native]'
try 'runs after a failed check' no '' $'    needs: check\n    if: always()'
try 'a check that may fail' no '    continue-on-error: true' '    needs: check'
rm "$W/ci.yml"; ! python3 "$ROOT/ci/deploy-needs-check.py" "$W" > /dev/null || { echo 'FAIL no deploy job'; exit 1; }
echo 'deploy gate test passed'
