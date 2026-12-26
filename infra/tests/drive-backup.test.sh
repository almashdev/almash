#!/usr/bin/env bash
# The second backup copy on Google Drive (lib/drive.sh, REQ-001) with the real rclone and its encryption, folders in place of
# the two stores (fakes/docker) and a pretend Google (fakes/curl). Needs rclone ($RCLONE), age, jq. The restore of what comes back
# is in smoke-pg.sh.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export RCLONE="${RCLONE:-$(command -v rclone)}"; [ -x "$RCLONE" ] || { echo "needs rclone (set RCLONE)"; exit 1; }
W=$(mktemp -d /tmp/almash-drive.XXXXXX); trap 'rm -rf "$W"' EXIT
export ALMASH_HOME="$W/opt" ALMASH_SHARE="$ROOT" CLOUD="$W/cloud" GOOGLE="$W/google" TMPDIR="$W" PATH="$ROOT/tests/fakes:$PATH"
A="$W/opt"; STATE="$A/state"; R2="$CLOUD/bucket/almash"; GD="$CLOUD/Almash backups"
mkdir -p "$A/backup" "$A/env" "$A/data/storage/zillions/site" "$A/data/storage/ajar" "$STATE" "$CLOUD" "$GOOGLE"
KEY=$(printf '%064d' 7)
printf "WALG_S3_PREFIX='s3://bucket/almash/_cluster/walg'\nBACKUP_PREFIX='almash'\nAWS_ENDPOINT='https://store.example.test'\nWALG_LIBSODIUM_KEY='%s'\n" "$KEY" > "$A/backup/walg.env"
echo age1test > "$A/backup/age-recipient.txt"
printf "HUB_BACKUP_PASSWORD='x'\nALM_BACKUP_PASSWORD='x'\nZIL_BACKUP_PASSWORD='x'\n" > "$A/env/pg.env"
is() { [ "$2" = "$3" ] || { echo "FAILED: $1: got '$2', want '$3'"; cat "$A/log/drive-backup.log" 2> /dev/null | tail -n 20; exit 1; }; echo "ok: $1"; }
has() { [[ "$2" == *"$3"* ]] || { echo "FAILED: $1: '$2' does not say '$3'"; cat "$A/log/drive-backup.log" 2> /dev/null | tail -n 20; exit 1; }; echo "ok: $1"; }
drive() { rc=0; out=$("$ROOT/bin/almash" backup drive "$@" 2>&1) || rc=$?; }
dc() { ( cd "$CLOUD"; env -i HOME=/ RCLONE_CONFIG_GD_TYPE=local RCLONE_CONFIG_DC_TYPE=crypt RCLONE_CONFIG_DC_REMOTE="gd:Almash backups" \
  RCLONE_CONFIG_DC_PASSWORD="$(printf %s "$KEY" | "$RCLONE" obscure -)" "$RCLONE" --config /dev/null "$@" 2> /dev/null ) || true; }
dump() { # <slug> <stamp>: a dump in the first store
  mkdir -p "$R2/$1/dumps/$2"; echo "dump of $1 $2" > "$R2/$1/dumps/$2/dump.age"
  jq -n --arg b "$1" --arg s "$(sha256sum "$R2/$1/dumps/$2/dump.age" | cut -d' ' -f1)" '{biz: $b, encrypted: {sha256: $s}}' > "$R2/$1/dumps/$2/manifest.json"
}
fails() { printf '%s' "$1" > "$CLOUD.fail"; printf '%s\n' "${2:-boom}" > "$CLOUD.why"; }
ago() { date -u -d "$1 days ago" +%Y-%m-%dT0710Z; }
for s in hub almash zillions; do dump "$s" "$(ago 1)"; dump "$s" "$(ago 0)"; done
mkdir -p "$R2/_server/config"; echo config > "$R2/_server/config/$(ago 0).tar.gz.age"
echo "a customer photo" > "$A/data/storage/zillions/site/photo.jpg"; touch -d '2 hours ago' "$A/data/storage/zillions/site/photo.jpg"

# ---- not connected
drive run
is "not connected: the nightly job is quiet and leaves no alert" "$rc $(find "$STATE" -path '*/alerts/*' -o -name 'drive.[el]*' | wc -l)" "0 0"
has "and says so" "$out" "not connected yet"
drive fetch; is "a restore test then has its own answer" "$rc" 3
drive status; has "health notes it without a fault" "$out" "note  the second backup copy (Google Drive) is not connected yet"

# ---- connect
echo '{"device_code": "made-up-device", "user_code": "ABCD-EFGH", "interval": 0, "expires_in": 60}' > "$GOOGLE/code.json"
echo '{"user": {"emailAddress": "Backups@example.test"}, "storageQuota": {"limit": "15000000000", "usage": "1000"}}' > "$GOOGLE/about.json"
echo '{"files": [{"shared": false}]}' > "$GOOGLE/shared.json"
echo '{"access_token": "made-up-access"}' > "$GOOGLE/token.json"
start() { rc=0; out=$(jq -n --arg a "$1" '{client_id: "1-a.apps.googleusercontent.com", client_secret: "made-up-secret", account: $a}' | "$ROOT/bin/almash" backup drive connect-start 2>&1) || rc=$?; }
allow() { echo '{"error": "authorization_pending"}' > "$GOOGLE/token.1"; echo "{\"access_token\": \"made-up-access\", \"refresh_token\": \"made-up-refresh\", \"scope\": \"$1\"}" > "$GOOGLE/token.2"; }
scope=https://www.googleapis.com/auth/drive.file
start ""; is "no company account named: no code" "$rc" 1
start other@example.test; has "the code is shown" "$out" "type the code ABCD-EFGH"
allow "$scope"; drive connect-finish
is "another Google account is refused and given back" "$rc $([ -e "$A/backup/drive.env" ] && echo kept || echo none) $(grep -c 'revoke token=made-up-refresh' "$GOOGLE/calls")" "1 none 1"
start backups@example.test; allow openid; drive connect-finish; has "the box not ticked is refused" "$out" "tick it"
start backups@example.test; echo '{"error": "access_denied"}' > "$GOOGLE/token.1"; drive connect-finish; has "declined is said" "$out" "declined"
start backups@example.test; allow "$scope"; drive connect-finish
is "the company's account is connected, root only" "$rc $(stat -c %a "$A/backup/drive.env") $(find "$A/backup" -name '*connect*' | wc -l)" "0 600 0"
is "no secret, account or token is printed or on a command line" "$(grep -cE 'made-up|example\.test' <<<"$out") $([ -e "$GOOGLE/leak" ] && echo leak || echo none)" "0 none"

# ---- the first copy
drive run
is "the copy is made" "$rc $(cat "$STATE/drive.error" 2> /dev/null)" "0 "
is "the newest dump of every database, the files and the config" "$(dc lsf -R --files-only dc: | sort | sed "s/$(ago 0)/NOW/" | paste -sd' ')" \
  "config/NOW.tar.gz.age database/almash/NOW/dump.age database/almash/NOW/manifest.json database/hub/NOW/dump.age database/hub/NOW/manifest.json database/zillions/NOW/dump.age database/zillions/NOW/manifest.json files/zillions/current/site/photo.jpg"
is "nothing on Drive is readable: no name, no content" "$(find "$GD" | grep -cE 'photo|zillions|dump|config|T0710' || true) $(grep -rlE 'customer|dump of' "$GD" | wc -l)" "0 0"
is "the work folder is empty and the first store is as it was" "$(find "$A/backup/work" -mindepth 1 | wc -l) $(find "$R2" -type f | wc -l)" "0 13"
has "the job is recorded" "$(tail -n 1 "$A/log/jobs.jsonl")" '"job":"backup-drive","biz":"cluster","status":"ok"'
is "it comes back the same" "$("$ROOT/bin/almash" backup drive fetch zillions 2> /dev/null | tar -xO dump.age)" "dump of zillions $(ago 0)"
: > "$CLOUD.calls"; drive run; is "a second run sends no dump again" "$rc $(grep -c '^copyto.*dump.age' "$CLOUD.calls" || true)" "0 0"

# ---- files: only what changed, the old ones kept 14 days
echo "a new photo" > "$A/data/storage/zillions/site/two.jpg"; rm "$A/data/storage/zillions/site/photo.jpg"
echo old | dc rcat "dc:files/zillions/old/2020-01-01/x.jpg"
drive run; is "new files go up, removed ones move to old, the oldest go" "$rc $(dc lsf -R --files-only dc:files/zillions | sort | paste -sd' ')" "0 current/site/two.jpg old/$(date -u +%F)/site/photo.jpg"
rm "$A/data/storage/zillions/site/two.jpg"; drive run
is "an emptied folder on the server never empties the copy" "$rc $(dc lsf -R --files-only dc:files/zillions/current)" "1 site/two.jpg"
has "and raises the alert with its cause" "$(cat "$STATE/drive.error") $(ls "$STATE/alerts")" "zillions: The uploaded files are gone from the server; the copy on Google Drive was left alone backup-drive"
echo "a new photo" > "$A/data/storage/zillions/site/two.jpg"; drive run; is "it clears by itself" "$rc $(ls "$STATE/alerts" | wc -l)" "0 0"

# ---- what is kept
for n in $(seq 1 60); do for f in dump.age manifest.json; do echo x | dc rcat "dc:database/hub/$(ago "$n")/$f"; done; done
echo cut | dc rcat "dc:database/hub/$(date -u -d '2 days ago' +%Y-%m-%dT2359Z)/dump.age"   # a copy that was cut short
mkdir -p "$GD/Holiday pictures"; echo mine > "$GD/Holiday pictures/a.jpg"
drive run; kept=$(dc lsf --dirs-only dc:database/hub | tr -d /)
is "7 days stay, and nothing cut short" "$(tail -n 7 <<<"$kept" | paste -sd' ')" "$(for n in 6 5 4 3 2 1 0; do ago "$n"; done | paste -sd' ')"
is "and 4 weeks: each older one is a Sunday" "$rc $(head -n -7 <<<"$kept" | while read -r s; do date -u -d "${s:0:10}" +%u; done | sort -u | paste -sd' ')" "0 7"
weeks=$(while read -r s; do date -u -d "${s:0:10}" +%G-%V; done <<<"$kept" | sort -u | wc -l); is "4 weeks in all" "$weeks" 4
is "what this tool did not make is never touched" "$(cat "$GD/Holiday pictures/a.jpg")" mine

# ---- the causes
dump hub "$(date -u +%Y-%m-%dT2358Z)"
echo '{"user": {}, "storageQuota": {"limit": "15000000000", "usage": "14900000000"}}' > "$GOOGLE/about.json"
drive run; has "a full Drive says how much is free and needed" "$rc $out" "1 [almash] alert fault: the second backup copy on Google Drive failed: Not enough free space on Google Drive: 0.1 GB free, 1.0 GB needed"
echo '{"storageQuota": {"usage": "14900000000"}}' > "$GOOGLE/about.json"
fails database/hub; drive run; has "one failed business does not stop the others" "$rc $(cat "$STATE/drive.error")" "1 hub: The database copy did not reach Google Drive and back"
is "and the files went up" "$(dc cat dc:files/zillions/current/site/two.jpg)" "a new photo"
is "a copy that was cut short does not count" "$("$ROOT/bin/almash" backup drive fetch hub 2> /dev/null | tar -xO dump.age 2> /dev/null; dc lsf -R --files-only dc:database/hub | grep -c 2358Z || true)" "0"
rm "$CLOUD.fail"; drive run; is "the next run mends it" "$rc $(dc lsf -R --files-only dc:database/hub | grep -c 2358Z)" "0 2"
echo '{"files": [{"shared": true}]}' > "$GOOGLE/shared.json"; drive run; has "a shared folder is told" "$out" "The folder on Google Drive is shared"
echo '{"files": []}' > "$GOOGLE/shared.json"; drive run
echo '{"error": "invalid_grant"}' > "$GOOGLE/token.json"; drive run
has "a refused sign-in says what to do" "$rc $(cat "$STATE/drive.error")" "1 Google no longer accepts the sign-in: run the workflow backup-drive, connect"
drive status; has "health reports the cause" "$out" "FAULT the second backup copy (Google Drive) failed: Google no longer accepts the sign-in"
echo '{"access_token": "made-up-access"}' > "$GOOGLE/token.json"; drive run; is "and is well again after it works" "$rc" 0
echo "2020-01-01T00:00:00Z" > "$STATE/drive.last"; drive status; has "a missed night is a fault" "$out" "FAULT the second backup copy (Google Drive) was last made"
date -u +%FT%TZ > "$STATE/drive.last"
drive tested zillions failed; drive status; has "a failed restore test is a fault" "$out" "FAULT the restore test of the copy on Google Drive failed (zillions)"
drive tested zillions ok; drive status; is "a passed one clears it" "$out" "ok    second backup copy 0h"
is "no secret in any log or state file" "$(grep -rlE 'made-up|example\.test' "$A/log" "$STATE" | wc -l)" 0
echo "drive backup test passed"
