#!/usr/bin/env bash
# The runner's side of the server-job workflow: ships the files a job lists in jobs.conf (from the brand repository
# checked out in $BRAND_DIR) to the server and runs `almash job <slug> <name>` there. Only jobs listed in jobs.conf run.
#   job.sh <slug> <job>
# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
slug="${1:?slug}"; name="${2:?job}"; dir="${BRAND_DIR:?BRAND_DIR}"
[[ "$slug" =~ ^[a-z0-9]+$ && "$name" =~ ^[a-z0-9_-]+$ ]] || die "bad slug or job name"
line=$(grep -vE '^[[:space:]]*(#|$)' "$SERVER_DIR/jobs.conf" | awk -v s="$slug" -v j="$name" '$1 == s && $2 == j' | head -n 1)
[ -n "$line" ] || die "job '$name' for '$slug' is not in infra/server/jobs.conf"
files=$(echo "$line" | cut -d' ' -f3- | xargs)
t=$(mktemp -d); trap 'rm -rf "$t"' EXIT
# shellcheck disable=SC2086 # the file list splits on purpose
tar -C "$dir" -czf "$t/job.tgz" $files
srv 'rm -rf /tmp/almash-job && mkdir -p /tmp/almash-job && cat > /tmp/almash-job.tgz' < "$t/job.tgz"
srv "tar -C /tmp/almash-job -xzf /tmp/almash-job.tgz && sudo /opt/almash/bin/almash job '$slug' '$name' /tmp/almash-job; rc=\$?; rm -rf /tmp/almash-job /tmp/almash-job.tgz; exit \$rc"
