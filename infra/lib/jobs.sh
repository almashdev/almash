# shellcheck shell=bash
# almash job <slug> <name> <dir> (sourced by bin/almash). Runs one allowlisted data job for a business inside a
# throwaway node container sharing the database's network namespace: <dir> holds the files the server-job workflow shipped
# (infra/server/jobs.conf lists them). The job connects as the business's migrator role acting as its owner; the
# password is read here and never printed. Add a job by adding a case below AND a line in infra/server/jobs.conf.

job_run_node() { # job_run_node <slug> <dir> <shell script run in /job>
  local s="$1" dir="$2" script="$3" code db pw
  code=$(reg_get "$s" code); db=$(reg_get "$s" db); pw=$(role_password "$s" migrator)
  [ -n "$pw" ] || die "no password stored for ${code}_migrator"
  # the migrator may connect only from 127.0.0.1 (pg_hba): share the database's network namespace
  local net host port=5432
  if [ "$PG_MODE" = local ]; then net=host; port="$ALMASH_PG_PORT"; else net="container:$PG_CONTAINER"; fi
  host=127.0.0.1
  docker run --rm --network "$net" -v "$dir:/job" -w /job \
    -e "DATABASE_URL=postgres://${code}_migrator:${pw}@${host}:${port}/${db}?options=-c%20role%3D${code}_owner" \
    node:22-bookworm-slim sh -ec "$script"
}

cmd_job() {
  local s="${1:-}" name="${2:-}" dir="${3:-}"
  reg_check "$s"; [ -d "$dir" ] || die "usage: almash job <slug> <name> <dir>"
  dir=$(readlink -f "$dir")
  local imp='node --experimental-strip-types --no-warnings scripts/seo/import.mjs'
  local ol='https://openlibrary.org/data'
  case "$s:$name" in
    ajar:world)
      job_run_node "$s" "$dir" "npm i --no-save --no-audit --no-fund postgres@3 >/dev/null; $imp world --dir packages/kit/data/world-places" ;;
    ajar:openlibrary)
      job_run_node "$s" "$dir" "apt-get update -qq >/dev/null && apt-get install -y -qq curl ca-certificates >/dev/null
        npm i --no-save --no-audit --no-fund postgres@3 >/dev/null
        for f in works authors ratings; do curl -fsSL -o ol_\$f.txt.gz $ol/ol_dump_\${f}_latest.txt.gz; done
        $imp openlibrary --works ol_works.txt.gz --authors ol_authors.txt.gz --ratings ol_ratings.txt.gz --min-ratings 5 --limit 200000" ;;
    ajar:wikidata)
      # fixed Wikidata classes (CC0 models): cameras, musical instruments, bicycles. Add a class by a PR to this list.
      job_run_node "$s" "$dir" "npm i --no-save --no-audit --no-fund postgres@3 >/dev/null
        $imp wikidata --class Q15328 --category cameras-electronics --limit 2000
        $imp wikidata --class Q34379 --category music-gear --limit 2000
        $imp wikidata --class Q11442 --category sports --limit 2000" ;;
    *) die "no job '$name' for $s (allowlist: infra/lib/jobs.sh)" ;;
  esac
}
