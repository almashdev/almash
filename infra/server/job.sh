#!/usr/bin/env bash
# The runner's side of the server-job workflow: ships the files a job lists in jobs.conf (from the brand repository
# kept in infra/jobs/<slug>) to the server and runs `almash job <slug> <name>` there. Only jobs listed in jobs.conf run.
#   job.sh <slug> <job> [areas]    areas: province codes for Ajar's sourcing jobs, such as ON,QC; for mail-address the sealed value; for answers-record
#   the day, who was asked and the questions that named each business
# shellcheck source=lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
slug="${1:?slug}"; name="${2:?job}"; areas="${3:-}"
[[ "$slug" =~ ^[a-z0-9]+$ && "$name" =~ ^[a-z0-9_-]+$ ]] || die "bad slug or job name"
if [ "$name" = mail-address ]; then [[ "$areas" =~ ^[A-Za-z0-9+/=]{300,400}$ ]] || die "mail-address needs the sealed value"
elif [ "$name" = test-people ]; then [[ "$areas" =~ ^[0-9a-f]{64}(,[0-9a-f]{64}){2}$ ]] || die "test-people needs the SHA-256 of three sign-in links"
elif [ "$name" = answers-record ]; then [[ "$areas" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}\ (chatgpt|gemini|claude)(\ [a-z]+=(-|[0-9]{1,2}(,[0-9]{1,2}){0,9}))+$ ]] || die "answers-record needs the day, who was asked and each business, such as 2027-01-04 chatgpt ajar=3,7 boook=-"
else [[ "$areas" =~ ^(all|[A-Z,]*)$ ]] || die "areas are province codes, such as ON,QC, or all"; fi
line=$(grep -vE '^[[:space:]]*(#|$)' "$SERVER_DIR/jobs.conf" | awk -v s="$slug" -v j="$name" '$1 == s && $2 == j' | head -n 1)
[ -n "$line" ] || die "job '$name' for '$slug' is not in infra/server/jobs.conf"
files=$(echo "$line" | awk '{$1=$2=""; print}' | xargs)
t=$(mktemp -d); trap 'rm -rf "$t"' EXIT
# the job's own files (infra/jobs/<slug>, copies kept in step with the brand repository) plus the kit's shared data
mkdir -p "$t/st/packages/kit"
cp -r "$REPO_ROOT/infra/jobs/$slug/." "$t/st/" 2>/dev/null || true
[ -d "$REPO_ROOT/infra/jobs/_shared" ] && cp -r "$REPO_ROOT/infra/jobs/_shared/." "$t/st/"
[ -d "$REPO_ROOT/packages/kit/data" ] && cp -r "$REPO_ROOT/packages/kit/data" "$t/st/packages/kit/data"
for d in seo supply chat ai; do [ ! -d "$REPO_ROOT/packages/kit/src/$d" ] || { mkdir -p "$t/st/packages/kit/src"; cp -r "$REPO_ROOT/packages/kit/src/$d" "$t/st/packages/kit/src/$d"; }; done
# mail-in-key (REQ-142): the secret the run made goes as a file, never as an argument
if [ "$name" = mail-in-key ]; then
  [[ "${MAIL_IN_SECRET:-}" =~ ^[0-9a-f]{64}$ ]] || die "mail-in-key runs from the email-routing workflow"
  (umask 077; printf '%s' "$MAIL_IN_SECRET" > "$t/st/mail-in.key")
fi
# shellcheck disable=SC2086 # the file list splits on purpose
tar -C "$t/st" -czf "$t/job.tgz" $files
# a folder of its own on the server, so a short job never disturbs a long one that is still running
r="/tmp/almash-job-$(date +%s)-$$-$RANDOM"
srv "mkdir -m 700 $r && cat > $r/job.tgz" < "$t/job.tgz"
srv "mkdir $r/files && tar -C $r/files -xzf $r/job.tgz && sudo /opt/almash/bin/almash job '$slug' '$name' $r/files '$areas'; rc=\$?; sudo rm -rf $r; exit \$rc"
