#!/usr/bin/env bash
# ci/live-check.sh: a release stays when it answers, or when its domain has no certificate yet; anything else rolls back.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
t=$(mktemp -d); trap 'rm -rf "$t"' EXIT
# shellcheck disable=SC2016
printf '#!/usr/bin/env bash\nprintf "%%s" "${FAKE_BODY:-}"\nexit "${FAKE_RC:-0}"\n' > "$t/curl"
chmod +x "$t/curl"
export PATH="$t:$PATH" PUBLIC_HOST=brand.example.test DEPLOY_HOST=192.0.2.1 GITHUB_SHA=abcdef1234567890 TRIES=2 PAUSE=0
good='{"ok":true,"version":"abcdef123456","schema":"0012","db_schema":12}'
fail=0
want() { # want <exit code> <what> [NAME=value ...]
  local code="$1" what="$2" rc=0; shift 2
  env "$@" bash ci/live-check.sh release > /dev/null 2>&1 || rc=$?
  [ "$rc" = "$code" ] || { echo "FAIL: $what: exit $rc, expected $code"; fail=1; }
}
want 0 "the release answers" FAKE_BODY="$good"
want 0 "no certificate yet, never public" FAKE_RC=35
want 1 "no certificate, but the name was public before" FAKE_RC=35 WAS_PUBLIC=1
want 1 "the server cannot be reached" FAKE_RC=7
want 1 "another version answers" FAKE_BODY="${good/abcdef123456/0123456789ab}"
want 1 "the database is at another schema" FAKE_BODY="${good/:12/:13}"
want 1 "an error page" FAKE_BODY="Bad gateway"
[ "$(FAKE_BODY='x-almash-schema: 0012' bash ci/live-check.sh public)" = 1 ] || { echo "FAIL: a public name is not seen"; fail=1; }
[ -z "$(FAKE_RC=6 bash ci/live-check.sh public)" ] || { echo "FAIL: a name that is not public counts as public"; fail=1; }
[ "$fail" = 0 ] && echo "live check test passed"
exit "$fail"
