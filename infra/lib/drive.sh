# shellcheck shell=bash
# almash backup drive ... (REQ-139). Sourced by bin/almash. The second copy of the backups, on the company's own Google Drive:
# for the day the first store (the bucket of lib/backup.sh) cannot be reached. Ported from the reference platform's drive-backup.
#
# In the Drive folder "Almash backups", for every business, the hub and almash.ca:
#   database/<slug>/<stamp>/   the newest dump of the first store (dump.age, already age encrypted). Its manifest.json goes up
#                              last: a stamp without one was cut short and never counts
#   files/<slug>/current/      the uploaded files as they are now; only what changed goes up
#   files/<slug>/old/<day>/    files replaced or removed on the server that day, 14 days
#   config/<stamp>.tar.gz.age  the server config archive of the first store
# Kept: the newest 7 days and the newest 4 weeks. Everything passes rclone crypt here, before it leaves: contents, file names
# and folder names, with the wal-g key as the password (BACKUP_WALG_KEY). Neither that key nor the age key goes to Drive.
#
#   almash backup drive connect-start    JSON on stdin (client_id, client_secret, account): prints Google's page and a code
#   almash backup drive connect-finish   waits until that code is allowed in Google's window, then keeps the connection
#   almash backup drive run              the nightly copy (almash-drive-backup.timer); not connected: says so and stops
#   almash backup drive fetch [slug]     the newest dump on Drive as a tar on stdout, still age encrypted (drive-restore-test.sh);
#                                        without a slug a different database each week. Exit 3: not connected yet
#   almash backup drive tested <slug> <ok|failed>   the result of that restore test
#   almash backup drive status           one line of words, no secret
# The connection is $A/backup/drive.env (root only, in no backup). Its scope, drive.file, reaches only files this tool made.
# Actions logs are public: what is printed here is counts, sizes and fixed words. rclone's own messages stay in log/drive-backup.log.

DRIVE_ENV="$B/drive.env"
DRIVE_PENDING="$B/drive-connect.env"
DRIVE_FOLDER='Almash backups'
DRIVE_SCOPE='https://www.googleapis.com/auth/drive.file'
DRIVE_STAMP_RE='^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{4}Z$'
DRIVE_DAYS=7 DRIVE_WEEKS=4 DRIVE_OLD_DAYS=14
DRIVE_SPARE=1000000000       # free space left on Drive
DRIVE_RESERVE=10000000000    # free disk left on this server
DRIVE_SIGN_IN='Google no longer accepts the sign-in: run the workflow backup-drive, connect'

drive_connected() { [ -n "$(env_get "$DRIVE_ENV" DRIVE_REFRESH_TOKEN)" ]; }
drive_gb() { awk -v b="$1" 'BEGIN {printf "%.1f", b / 1e9}'; }

# ---------------------------------------------------------------- Google (no secret on a command line)
drive_post() { curl -sS -m 30 -X POST "https://oauth2.googleapis.com/$1" --data @- 2> /dev/null; }   # the form on stdin
# drive_get <path>: Google's Drive API with the token in DRIVE_ACCESS
drive_get() { printf 'header = "Authorization: Bearer %s"\n' "$DRIVE_ACCESS" | curl -sS -m 30 -K - "https://www.googleapis.com/drive/v3/$1" 2> /dev/null; }
# drive_sign_in: DRIVE_ACCESS from the kept connection; DRIVE_ERR says why not
drive_sign_in() {
  local out
  out=$(I="$(env_get "$DRIVE_ENV" DRIVE_CLIENT_ID)" S="$(env_get "$DRIVE_ENV" DRIVE_CLIENT_SECRET)" R="$(env_get "$DRIVE_ENV" DRIVE_REFRESH_TOKEN)" \
    jq -rn '"client_id=\(env.I | @uri)&client_secret=\(env.S | @uri)&refresh_token=\(env.R | @uri)&grant_type=refresh_token"' | drive_post token) || out=""
  DRIVE_ACCESS=$(jq -r '.access_token // empty' <<<"$out" 2> /dev/null) || DRIVE_ACCESS=""
  [ -z "$DRIVE_ACCESS" ] || return 0
  case "$(jq -r '.error // empty' <<<"$out" 2> /dev/null)" in
    invalid_grant) DRIVE_ERR="$DRIVE_SIGN_IN" ;;
    *client*) DRIVE_ERR='Google refuses the app keys: check the two BACKUP_DRIVE_CLIENT secrets, then run the workflow backup-drive, connect' ;;
    *) DRIVE_ERR='Google did not answer' ;;
  esac
  return 1
}

# ---------------------------------------------------------------- connect (once; again after a refused sign-in)
# Google's sign-in for devices without a browser: the owner types a code on google.com/device. The code is shown in a public
# log, so a connection counts only when the account that allowed it is the one in the secret BACKUP_DRIVE_ACCOUNT.
drive_connect_start() {
  local in id secret account out
  backup_configured || die "the first backup is not configured yet (almash backup configure)"
  in=$(cat)
  id=$(jq -r '.client_id // empty' <<<"$in"); secret=$(jq -r '.client_secret // empty' <<<"$in"); account=$(jq -r '.account // empty | ascii_downcase' <<<"$in")
  [[ "$id" =~ ^[A-Za-z0-9-]+\.apps\.googleusercontent\.com$ ]] || die "BACKUP_DRIVE_CLIENT_ID is missing or not a Google client ID"
  [[ "$secret" =~ ^[A-Za-z0-9_-]{10,100}$ ]] || die "BACKUP_DRIVE_CLIENT_SECRET is missing or not a Google client secret"
  [[ "$account" =~ ^[a-z0-9._%+-]+@[a-z0-9.-]+$ ]] || die "BACKUP_DRIVE_ACCOUNT is missing or not an email address"
  out=$(I="$id" S="$DRIVE_SCOPE" jq -rn '"client_id=\(env.I | @uri)&scope=\(env.S | @uri)"' | drive_post device/code) || die "Google did not answer"
  jq -e '.device_code and .user_code' <<<"$out" > /dev/null 2>&1 ||
    die "Google gave no code: is the client of the type 'TVs and Limited Input devices'? ($(jq -r '.error // "no answer"' <<<"$out" 2> /dev/null | tr -cd 'a-z_ ' | cut -c1-60))"
  rm -f "$DRIVE_PENDING"
  env_set "$DRIVE_PENDING" DRIVE_CLIENT_ID "$id"
  env_set "$DRIVE_PENDING" DRIVE_CLIENT_SECRET "$secret"
  env_set "$DRIVE_PENDING" DRIVE_ACCOUNT "$account"
  env_set "$DRIVE_PENDING" DRIVE_DEVICE_CODE "$(jq -r .device_code <<<"$out")"
  env_set "$DRIVE_PENDING" DRIVE_INTERVAL "$(jq -r '.interval // 5' <<<"$out")"
  env_set "$DRIVE_PENDING" DRIVE_UNTIL "$(( $(date +%s) + $(jq -r '.expires_in // 1800' <<<"$out") ))"
  echo "Open https://www.google.com/device, type the code $(jq -r .user_code <<<"$out" | tr -cd 'A-Za-z0-9-'), choose the company's Google account and press Allow (within 30 minutes)"
}

drive_connect_finish() {
  local out="" err wait until id secret refresh who
  [ -s "$DRIVE_PENDING" ] || die "no code is waiting (connect-start first)"
  wait=$(env_get "$DRIVE_PENDING" DRIVE_INTERVAL); until=$(env_get "$DRIVE_PENDING" DRIVE_UNTIL)
  id=$(env_get "$DRIVE_PENDING" DRIVE_CLIENT_ID); secret=$(env_get "$DRIVE_PENDING" DRIVE_CLIENT_SECRET)
  while :; do
    out=$(I="$id" S="$secret" D="$(env_get "$DRIVE_PENDING" DRIVE_DEVICE_CODE)" jq -rn \
      '"client_id=\(env.I | @uri)&client_secret=\(env.S | @uri)&device_code=\(env.D | @uri)&grant_type=urn:ietf:params:oauth:grant-type:device_code"' | drive_post token) || out='{"error":"authorization_pending"}'
    err=$(jq -r '.error // empty' <<<"$out" 2> /dev/null) || err=authorization_pending
    case "$err" in
      '') break ;;
      authorization_pending) ;;
      slow_down) wait=$((wait + 5)) ;;
      access_denied) rm -f "$DRIVE_PENDING"; die "the connection was declined in Google's window" ;;
      *) rm -f "$DRIVE_PENDING"; die "Google ended the connection ($(tr -cd 'a-z_' <<<"$err" | cut -c1-40)): run connect again" ;;
    esac
    [ "$(date +%s)" -lt "$until" ] || { rm -f "$DRIVE_PENDING"; die "nobody pressed Allow in time: run connect again"; }
    sleep "$wait"
  done
  refresh=$(jq -r '.refresh_token // empty' <<<"$out"); DRIVE_ACCESS=$(jq -r '.access_token // empty' <<<"$out")
  who=$(drive_get 'about?fields=user(emailAddress)' | jq -r '.user.emailAddress // empty | ascii_downcase' 2> /dev/null) || who=""
  err=""
  if [ -z "$refresh" ]; then err="Google sent no lasting access: run connect again"
  elif [[ " $(jq -r '.scope // empty' <<<"$out") " != *" $DRIVE_SCOPE "* ]]; then err="the Google Drive box was not ticked: run connect again and tick it"
  elif [ -z "$who" ]; then err="Google Drive did not answer: is the Google Drive API enabled in the Google Cloud project?"
  elif [ "$who" != "$(env_get "$DRIVE_PENDING" DRIVE_ACCOUNT)" ]; then err="that was another Google account: run connect again and choose the company's"; fi
  if [ -n "$err" ]; then
    # what was allowed and is not used is given back
    [ -z "$refresh" ] || T="$refresh" jq -rn '"token=\(env.T | @uri)"' | drive_post revoke > /dev/null || true
    rm -f "$DRIVE_PENDING"; die "$err"
  fi
  # one move: the connection before this one stays in use until here
  local new="$DRIVE_ENV.new"; rm -f "$new"
  env_set "$new" DRIVE_CLIENT_ID "$id"; env_set "$new" DRIVE_CLIENT_SECRET "$secret"
  env_set "$new" DRIVE_REFRESH_TOKEN "$refresh"; env_set "$new" DRIVE_CONNECTED_AT "$(date -u +%FT%TZ)"
  mv "$new" "$DRIVE_ENV"; rm -f "$DRIVE_PENDING" "$STATE/drive.error"
  say "Google Drive is connected"
}

# ---------------------------------------------------------------- rclone
# drive_open <name>: the settings of the remotes gd: (Drive) and dc: (the encrypted folder on it), and a private work folder
drive_open() {
  local key pass
  key=$(env_get "$WALG_ENV" WALG_LIBSODIUM_KEY)
  bk_work "$1" && [ -n "$key" ] || { DRIVE_ERR='The backup key is not on this server'; return 1; }
  DRIVE_WORK="$BK_WORK"
  pass=$(printf '%s' "$key" | docker run --rm -i "$RCLONE_IMAGE" obscure - 2> /dev/null) && [ -n "$pass" ] || { DRIVE_ERR='rclone did not start'; return 1; }
  # the access token is a dummy that ended long ago: rclone asks Google for a fresh one
  RCLONE_CONFIG_GD_TOKEN=$(R="$(env_get "$DRIVE_ENV" DRIVE_REFRESH_TOKEN)" jq -nc '{access_token: "expired", token_type: "Bearer", refresh_token: env.R, expiry: "2020-01-01T00:00:00Z"}')
  RCLONE_CONFIG_GD_CLIENT_ID=$(env_get "$DRIVE_ENV" DRIVE_CLIENT_ID); RCLONE_CONFIG_GD_CLIENT_SECRET=$(env_get "$DRIVE_ENV" DRIVE_CLIENT_SECRET)
  export RCLONE_CONFIG_GD_TOKEN RCLONE_CONFIG_GD_CLIENT_ID RCLONE_CONFIG_GD_CLIENT_SECRET RCLONE_CONFIG_GD_TYPE=drive \
    RCLONE_CONFIG_GD_SCOPE=drive.file RCLONE_CONFIG_GD_USE_TRASH=false RCLONE_CONFIG_DC_TYPE=crypt RCLONE_CONFIG_DC_REMOTE="gd:$DRIVE_FOLDER" \
    RCLONE_CONFIG_DC_PASSWORD="$pass" RCLONE_CONFIG_DC_FILENAME_ENCRYPTION=standard RCLONE_CONFIG_DC_DIRECTORY_NAME_ENCRYPTION=true
  install -d -m 750 "$LOG_DIR"
}
# drc <rclone args>: low priority, slow enough for Google's limits. The container sees the uploaded files (read only) and the
# work folder. A failure leaves its cause in DRIVE_ERR when it is a known one.
drc() {
  local v envs=() rc=0
  for v in GD_TYPE GD_SCOPE GD_USE_TRASH GD_TOKEN GD_CLIENT_ID GD_CLIENT_SECRET DC_TYPE DC_REMOTE DC_PASSWORD DC_FILENAME_ENCRYPTION DC_DIRECTORY_NAME_ENCRYPTION; do
    envs+=(-e "RCLONE_CONFIG_$v")
  done
  docker run --rm --cpu-shares 128 --blkio-weight 10 "${envs[@]}" -v "$A/data/storage:$A/data/storage:ro" -v "$DRIVE_WORK:$DRIVE_WORK" "$RCLONE_IMAGE" \
    "$@" --transfers 2 --checkers 4 --tpslimit 8 --bwlimit 8M < /dev/null 2> "$DRIVE_WORK/err" || rc=$?
  [ "$rc" = 0 ] || { echo "$(date -u +%FT%TZ) $1 ended with $rc" && cat "$DRIVE_WORK/err"; } >> "$LOG_DIR/drive-backup.log"
  return "$rc"
}
# drive_why <words>: the cause of the drc call that just failed, else these words
drive_why() {
  if grep -q 'invalid_grant' "$DRIVE_WORK/err" 2> /dev/null; then DRIVE_ERR="$DRIVE_SIGN_IN"
  elif grep -qE 'storageQuotaExceeded|storage quota' "$DRIVE_WORK/err" 2> /dev/null; then DRIVE_ERR='Google Drive is full'
  else DRIVE_ERR="$1"; fi
  return 1
}
# drive_keep: stamps on stdin, the ones that stay on stdout: the newest of each of the newest 7 days and of the newest 4 weeks.
# Counted in copies, not from today: when no new copy arrives, none is removed.
drive_keep() {
  local s d w days=" " weeks=" " nd=0 nw=0 keep
  while IFS= read -r s; do
    [[ "$s" =~ $DRIVE_STAMP_RE ]] || continue
    d="${s:0:10}"; w=$(date -u -d "$d" +%G-%V) || continue; keep=""
    if [[ "$days" != *" $d "* ]]; then days="$days$d "; nd=$((nd + 1)); [ "$nd" -gt "$DRIVE_DAYS" ] || keep=1; fi
    if [[ "$weeks" != *" $w "* ]]; then weeks="$weeks$w "; nw=$((nw + 1)); [ "$nw" -gt "$DRIVE_WEEKS" ] || keep=1; fi
    [ -z "$keep" ] || echo "$s"
  done < <(sort -ru)
}
# drive_whole: every whole copy on Drive, one "<slug>/<stamp>" a line
drive_whole() {
  local out
  out=$(drc lsf -R --files-only --include '/*/*/manifest.json' dc:database) || { drive_why 'The copies on Google Drive could not be listed'; return 1; }
  sed 's|/manifest\.json$||' <<<"$out" | grep -E '^[a-z0-9]+/[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{4}Z$' | sort || true
}
drive_disk() { # <bytes>: they fit on this server's disk
  local free; free=$(df -B1 --output=avail "$B" | tail -n 1 | tr -dc 0-9)
  [ "${free:-0}" -ge $(($1 + DRIVE_RESERVE)) ] || { DRIVE_ERR="Not enough free disk on the server ($(drive_gb "${free:-0}") GB free)"; return 1; }
}
drive_sum() { sha256sum "$1" 2> /dev/null | cut -d' ' -f1; }

# ---------------------------------------------------------------- the nightly copy
# drive_newest_dump <slug>: DRIVE_STAMP and DRIVE_BYTES of the newest whole dump in the first store. A dump being written now
# has no manifest yet: then the one before it.
drive_newest_dump() {
  local list stamp
  DRIVE_ERR='The first backup store did not answer'
  list=$(rcl lsf --dirs-only "$(bk "$1/dumps/")" < /dev/null 2>> "$LOG_DIR/drive-backup.log") || return 1
  for stamp in $(tr -d / <<<"$list" | grep -E "$DRIVE_STAMP_RE" | sort -r | head -n 2); do
    [ -n "$(rcl lsf --include manifest.json "$(bk "$1/dumps/$stamp/")" < /dev/null 2>> "$LOG_DIR/drive-backup.log")" ] || continue
    DRIVE_STAMP="$stamp"
    DRIVE_BYTES=$(rcl size "$(bk "$1/dumps/$stamp")" --json < /dev/null 2>> "$LOG_DIR/drive-backup.log" | jq -e .bytes) || return 1
    return 0
  done
  DRIVE_ERR='No dump in the first backup store'; return 1
}
# drive_database <slug> <stamp>: up, back, compared
drive_database() {
  local s="$1" stamp="$2" w="$DRIVE_WORK/$1" sum
  install -d -m 700 "$w"
  rcl copy "$(bk "$s/dumps/$stamp")" "$w" -q < /dev/null 2>> "$LOG_DIR/drive-backup.log" || { DRIVE_ERR='The first backup store did not answer'; return 1; }
  sum=$(drive_sum "$w/dump.age")
  [ -n "$sum" ] && [ "$sum" = "$(jq -r .encrypted.sha256 "$w/manifest.json" 2> /dev/null)" ] || { DRIVE_ERR='The dump in the first backup store does not match its manifest'; return 1; }
  drc copyto "$w/dump.age" "dc:database/$s/$stamp/dump.age" &&
    drc copyto "dc:database/$s/$stamp/dump.age" "$w/back" || { drive_why 'The database copy did not reach Google Drive and back'; return 1; }
  [ "$(drive_sum "$w/back")" = "$sum" ] || { DRIVE_ERR='The database copy fetched back from Google Drive is not the same'; return 1; }
  drc copyto "$w/manifest.json" "dc:database/$s/$stamp/manifest.json" || { drive_why 'The database copy did not reach Google Drive'; return 1; }
  rm -rf "$w"
}
# drive_config: the newest config archive of the first store
drive_config() {
  local name have w="$DRIVE_WORK/config"
  name=$(rcl lsf "$(bk _server/config/)" < /dev/null 2>> "$LOG_DIR/drive-backup.log" | grep -E '^[0-9TZ-]+\.tar\.gz\.age$' | sort | tail -n 1) && [ -n "$name" ] ||
    { DRIVE_ERR='No config archive in the first backup store'; return 1; }
  have=$(drc lsf --files-only dc:config) || { drive_why 'The copies on Google Drive could not be listed'; return 1; }
  if ! grep -qxF "$name" <<<"$have"; then
    rcl copyto "$(bk "_server/config/$name")" "$w" -q < /dev/null 2>> "$LOG_DIR/drive-backup.log" || { DRIVE_ERR='The first backup store did not answer'; return 1; }
    drc copyto "$w" "dc:config/$name" && drc copyto "dc:config/$name" "$w.back" || { drive_why 'The server config did not reach Google Drive and back'; return 1; }
    cmp -s "$w" "$w.back" || { DRIVE_ERR='The server config fetched back from Google Drive is not the same'; return 1; }
    have="$have"$'\n'"$name"
  fi
  local stamps keep x
  stamps=$(sed -n 's/\.tar\.gz\.age$//p' <<<"$have"); keep=$(drive_keep <<<"$stamps")
  for x in $stamps; do
    [[ "$x" =~ $DRIVE_STAMP_RE ]] || continue
    grep -qxF "$x" <<<"$keep" || drc deletefile "dc:config/$x.tar.gz.age" || say "drive: an old config copy stays one more day"
  done
}
# drive_files <slug>: a mirror of its uploaded files; one at random is fetched back and compared
drive_files() {
  local s="$1" src="$A/data/storage/$1" f d cutoff
  # an empty folder is a fault on this server far more often than a site that removed every file
  if [ -z "$(find "$src" -type f -print -quit)" ]; then
    local there
    # a site that never sent a file has no folder there; any other failed look is a fault, never an empty copy
    if ! there=$(drc lsf --dirs-only "dc:files/"); then drive_why 'The list of file copies on Google Drive could not be read'; return 1; fi
    grep -qxF "$s/" <<<"$there" || return 0
    there=$(drc lsf -R --files-only "dc:files/$s/current") || { drive_why 'The file copies on Google Drive could not be read'; return 1; }
    [ -z "$there" ] || { DRIVE_ERR='The uploaded files are gone from the server; the copy on Google Drive was left alone'; return 1; }
    return 0
  fi
  drc sync "$src" "dc:files/$s/current" --backup-dir "dc:files/$s/old/$(date -u +%F)" --fast-list || { drive_why 'The uploaded files did not all reach Google Drive'; return 1; }
  f=$(find "$src" -type f -mmin +60 -printf '%P\n' | shuf -n 1)
  if [ -n "$f" ]; then
    rm -f "$DRIVE_WORK/file"
    drc copyto "dc:files/$s/current/$f" "$DRIVE_WORK/file" || [ ! -f "$src/$f" ] || { drive_why 'An uploaded file could not be fetched back'; return 1; }
    # changed or removed on the server meanwhile: nothing to compare
    if [ -n "$(find "$src/$f" -mmin +60 2> /dev/null)" ]; then
      cmp -s "$src/$f" "$DRIVE_WORK/file" || { DRIVE_ERR='An uploaded file fetched back from Google Drive is not the same'; return 1; }
    fi
  fi
  cutoff=$(date -u -d "-$DRIVE_OLD_DAYS days" +%F)
  for d in $(drc lsf --dirs-only "dc:files/$s/old" 2> /dev/null | tr -d / || true); do
    [[ "$d" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ && "$d" < "$cutoff" ]] || continue
    drc purge "dc:files/$s/old/$d" || say "drive: the old files of $s stay one more day"
  done
}
# drive_prune <whole list>: only stamps this tool made (their names open with its key), and only next to a newer whole copy
drive_prune() {
  local s good keep all stamp newest
  for s in $(cut -d/ -f1 <<<"$1" | sort -u); do
    good=$(sed -n "s|^$s/||p" <<<"$1"); keep=$(drive_keep <<<"$good"); newest=$(sort <<<"$good" | tail -n 1)
    all=$(drc lsf --dirs-only "dc:database/$s" | tr -d /) || continue
    for stamp in $all; do
      [[ "$stamp" =~ $DRIVE_STAMP_RE && "$stamp" < "$newest" ]] || continue
      grep -qxF "$stamp" <<<"$keep" || drc purge "dc:database/$s/$stamp" || say "drive: an old copy of $s stays one more day"
    done
  done
}

drive_copy() { # the whole run; DRIVE_PROBLEMS holds what went wrong
  local about quota used free="" whole s f need=0 need_files=0 bytes there todo=() slugs=() sites=() n=0
  drive_sign_in && drive_open drive || { DRIVE_PROBLEMS+=("$DRIVE_ERR"); return 0; }
  about=$(drive_get 'about?fields=storageQuota(limit,usage)') || about=""
  if ! jq -e .storageQuota <<<"$about" > /dev/null 2>&1; then
    DRIVE_PROBLEMS+=('Google Drive did not answer (is the Google Drive API still enabled in the Google Cloud project?)'); return 0
  fi
  quota=$(jq -r '.storageQuota.limit // empty' <<<"$about"); used=$(jq -r '.storageQuota.usage // 0' <<<"$about")
  [ -z "$quota" ] || free=$((quota > used ? quota - used : 0))   # an account without a limit names none
  { drc mkdir dc:database && drc mkdir dc:config && drc mkdir dc:files; } || { drive_why 'Google Drive did not answer'; DRIVE_PROBLEMS+=("$DRIVE_ERR"); return 0; }
  whole=$(drive_whole) || { drive_why 'The copies on Google Drive could not be listed'; DRIVE_PROBLEMS+=("$DRIVE_ERR"); return 0; }

  # what is new, and does it fit
  for s in $(reg_slugs); do [ -n "$(role_password "$s" backup)" ] && slugs+=("$s"); done
  for s in "${slugs[@]}"; do
    drive_newest_dump "$s" || { DRIVE_PROBLEMS+=("$s: $DRIVE_ERR"); continue; }
    grep -qxF "$s/$DRIVE_STAMP" <<<"$whole" && continue
    drive_disk "$((2 * DRIVE_BYTES))" || { DRIVE_PROBLEMS+=("$s: $DRIVE_ERR"); continue; }
    todo+=("$s $DRIVE_STAMP"); need=$((need + DRIVE_BYTES))
  done
  for s in $(reg_slugs biz); do
    [ -d "$A/data/storage/$s" ] || continue
    sites+=("$s")
    bytes=$(find "$A/data/storage/$s" -type f -printf '%s\n' | awk '{t += $1} END {printf "%.0f", t}')
    there=$(drc size "dc:files/$s/current" --fast-list --json 2> /dev/null | jq -r '.bytes // 0') || there=0
    DRIVE_FILE_BYTES=$((DRIVE_FILE_BYTES + bytes))
    need_files=$((need_files + (bytes > there ? bytes - there : 0)))
  done
  if [ -n "$free" ] && [ "$free" -lt $((need + DRIVE_SPARE)) ]; then
    DRIVE_PROBLEMS+=("Not enough free space on Google Drive: $(drive_gb "$free") GB free, $(drive_gb $((need + need_files + DRIVE_SPARE))) GB needed"); return 0
  fi

  # the databases and the config first: they go up even when the files no longer fit
  for f in "${todo[@]}"; do
    if drive_database "${f% *}" "${f#* }"; then whole=$(printf '%s\n%s' "$whole" "${f% *}/${f#* }" | sed '/^$/d'); n=$((n + 1))
    else DRIVE_PROBLEMS+=("${f% *}: $DRIVE_ERR"); fi
  done
  DRIVE_NEW=$n; DRIVE_DATABASES=${#slugs[@]}
  drive_config || DRIVE_PROBLEMS+=("$DRIVE_ERR")
  drive_prune "$whole"
  if [ -n "$free" ] && [ "$free" -lt $((need + need_files + DRIVE_SPARE)) ]; then
    DRIVE_PROBLEMS+=("Not enough free space on Google Drive for the uploaded files: $(drive_gb "$free") GB free, $(drive_gb $((need + need_files + DRIVE_SPARE))) GB needed")
  else
    for s in "${sites[@]}"; do drive_files "$s" || DRIVE_PROBLEMS+=("$s: $DRIVE_ERR"); done
  fi
  # the folder is for this account only: a person who shares it by hand is told
  if drive_get "files?fields=files(shared)&q=$(jq -rn --arg n "$DRIVE_FOLDER" '"name = \u0027\($n)\u0027 and trashed = false" | @uri')" | jq -e 'any(.files[]?; .shared)' > /dev/null 2>&1; then
    DRIVE_PROBLEMS+=("The folder on Google Drive is shared: set it back to Restricted")
  fi
}

drive_run() {
  local t0 detail why; t0=$(date +%s)
  drive_connected || { say "the second backup copy: Google Drive is not connected yet (workflow backup-drive, connect); nothing to do"; return 0; }
  exec 8> "$STATE/drive.lock"; flock -n 8 || die "a copy to Google Drive is already running"
  rm -rf -- "$B"/work/drive.??????   # what a copy that was stopped hard left
  DRIVE_PROBLEMS=() DRIVE_ERR="" DRIVE_NEW=0 DRIVE_DATABASES=0 DRIVE_FILE_BYTES=0
  drive_copy || DRIVE_PROBLEMS+=("The copy stopped before it finished")
  detail=$(jq -nc --argjson d "$DRIVE_DATABASES" --argjson n "$DRIVE_NEW" --argjson f "$DRIVE_FILE_BYTES" --argjson s "$(( $(date +%s) - t0 ))" '{databases: $d, new_dumps: $n, file_bytes: $f, seconds: $s}')
  if [ "${#DRIVE_PROBLEMS[@]}" = 0 ]; then
    date -u +%FT%TZ > "$STATE/drive.last"; rm -f "$STATE/drive.error"
    job_run backup-drive cluster ok "$detail"
    alert backup-drive clear "the second backup copy on Google Drive works again"
    say "the second backup copy: $DRIVE_DATABASES databases ($DRIVE_NEW new dumps), the server config and $(drive_gb "$DRIVE_FILE_BYTES") GB of uploaded files are on Google Drive"
    return 0
  fi
  why=$(printf '%s; ' "${DRIVE_PROBLEMS[@]}"); why="${why%; }"; why="${why:0:400}"
  echo "$why" > "$STATE/drive.error"
  job_run backup-drive cluster failed "$(jq -c --arg e "$why" '. + {error: $e}' <<<"$detail")"
  alert backup-drive fault "the second backup copy on Google Drive failed: $why"
  say "the second backup copy FAILED: $why"
  return 1
}

# ---------------------------------------------------------------- fetch back, and what health says
drive_fetch() {
  local whole slugs s="${1:-}" newest bytes
  [ -z "$s" ] || reg_check "$s"
  drive_connected || { say "Google Drive is not connected yet"; return 3; }
  drive_sign_in && drive_open drive-fetch || die "$DRIVE_ERR"
  whole=$(drive_whole) || die "the copies on Google Drive could not be listed"
  if [ -z "$s" ]; then
    mapfile -t slugs < <(cut -d/ -f1 <<<"$whole" | sed '/^$/d' | sort -u)
    [ "${#slugs[@]}" -gt 0 ] || die "no copy on Google Drive yet"
    s="${slugs[$(( $(date +%s) / 604800 % ${#slugs[@]} ))]}"
  fi
  newest=$(sed -n "s|^$s/||p" <<<"$whole" | tail -n 1); [ -n "$newest" ] || die "no copy of $s on Google Drive"
  bytes=$(drc size "dc:database/$s/$newest" --json | jq -e .bytes) && drive_disk "$bytes" || die "${DRIVE_ERR:-the copy could not be read}"
  drc copy "dc:database/$s/$newest" "$DRIVE_WORK/back" || die "the copy could not be fetched from Google Drive"
  tar -C "$DRIVE_WORK/back" -cf - dump.age manifest.json
}
drive_tested() { # <slug> <ok|failed>
  reg_check "${1:-}"; case "${2:-}" in ok | failed) ;; *) die "usage: almash backup drive tested <slug> <ok|failed>" ;; esac
  echo "$2 $1 $(date -u +%FT%TZ)" > "$STATE/drive.tested"
  job_run backup-drive-restore-test "$1" "$2" '{}'
  if [ "$2" = ok ]; then alert backup-drive-restore-test clear "the restore test from Google Drive passes again"
  else alert backup-drive-restore-test fault "$1: the restore test of the copy on Google Drive failed"; fi
}
# drive_health: for cmd_health (its okay and fault). Its FAULT lines are what server-health emails.
drive_health() {
  local last limit=30 age words
  drive_connected || { echo "note  the second backup copy (Google Drive) is not connected yet"; return 0; }
  last=$(cat "$STATE/drive.last" 2> /dev/null || true)
  # the first copy sends every file: it gets two days from the connection
  [ -n "$last" ] || { last=$(env_get "$DRIVE_ENV" DRIVE_CONNECTED_AT); limit=48; }
  age=$(( ( $(date +%s) - $(date -d "$last" +%s) ) / 3600 ))
  if [ -s "$STATE/drive.error" ]; then fault drive "the second backup copy (Google Drive) failed: $(cat "$STATE/drive.error")"
  elif [ "$age" -ge "$limit" ]; then fault drive "the second backup copy (Google Drive) was last made ${age}h ago"
  else okay "second backup copy ${age}h"; fi
  words=$(cat "$STATE/drive.tested" 2> /dev/null || true)
  [[ "$words" != failed* ]] || fault drive-test "the restore test of the copy on Google Drive failed ($(cut -d' ' -f2 <<<"$words"))"
}

cmd_drive() {
  local sub="${1:-}"; shift || true
  case "$sub" in
    connect-start) drive_connect_start ;;
    connect-finish) drive_connect_finish ;;
    run) drive_run ;;
    fetch) drive_fetch "$@" ;;
    tested) drive_tested "$@" ;;
    status)
      fault() { echo "FAULT $2"; }; okay() { echo "ok    $1"; }
      drive_health ;;
    *) die "usage: almash backup drive connect-start|connect-finish|run|fetch|tested|status" ;;
  esac
}
