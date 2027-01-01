#!/usr/bin/env bash
# Text check, step 1 of the CI `check` job (spec 8.1): in what we write there is no em dash, no en dash used as a sentence
# dash, no focused test (.only / fit / fdescribe) and no obvious secret. Run it from the repository root:
#
#   npx almash-check-text            (or: bash node_modules/@almash/kit/bin/check-text.sh)
#
# Covers every tracked file under src/, db/, docs/ (except docs/source/), supabase/, packages/ and README.md. Prints
# file:line for each hit and exits 1 if there is any. It also refuses other hosting (Vercel, Workers, hosted Supabase). `gitleaks` still runs in CI on the diff; this is the cheap first line.
set -euo pipefail
ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
cd "$ROOT"

EM=$'\xe2\x80\x94'            # U+2014
EN_SPACED=$' \xe2\x80\x93 '   # U+2013 with a space on each side
SECRET='(AKIA[0-9A-Z]{16}|sk_live_[0-9A-Za-z]{16,}|rk_live_[0-9A-Za-z]{16,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|ghp_[0-9A-Za-z]{30,}|xox[baprs]-[0-9A-Za-z-]{10,})'
FOCUS='(\.only\(|\bfit\(|\bfdescribe\(|\btest\.only\b|\bit\.only\b|\bdescribe\.only\b)'

HITS=0
report() { while IFS= read -r line; do echo "$1:$line"; HITS=$((HITS + 1)); done <<< "$2"; }

while IFS= read -r -d '' f; do
  # MapLibre as its makers publish it: not our words
  case "$f" in packages/kit/assets/live-map/maplibre-gl-csp*.js|docs/source/*|*.lock|*package-lock.json|*.png|*.jpg|*.woff2) continue ;; esac
  [ -f "$f" ] || continue
  if out="$(LC_ALL=C grep -n -I -e "$EM" -e "$EN_SPACED" -- "$f")"; then report "$f" "$out"; fi
  case "$f" in
    *.test.ts|*.test.tsx|*.spec.ts|*.test.mjs|*.test.js)
      if out="$(LC_ALL=C grep -n -I -E -e "$FOCUS" -- "$f")"; then report "$f (focused test)" "$out"; fi ;;
  esac
  case "$f" in
    *check-text.sh|*.md) ;;
    *) if out="$(LC_ALL=C grep -n -I -E -e "$SECRET" -- "$f")"; then report "$f (secret?)" "$out"; fi ;;
  esac
done < <(git ls-files -z -- src db docs supabase packages README.md 2>/dev/null)

if [ "$HITS" -gt 0 ]; then
  echo "TEXT CHECK FAILED: $HITS line(s): long dash, focused test or secret"
  exit 1
fi

# Hosting (almash REQ-019, REQ-077): every site runs on the Almash server, so no Vercel, Workers or hosted Supabase in the
# repo, and a workflow takes the server's address from a secret (a repository variable prints it in the public log).
HOST_FILES="$(git ls-files 2>/dev/null | grep -E '(^|/)(vercel\.json|\.vercelignore|wrangler\.(toml|jsonc?)|open-next\.config\.[a-z]+)$|(^|/)\.vercel/' || true)"
HOST_LINES="$( { git grep -nIE '"(vercel|wrangler|@vercel/[a-z0-9-]+|@opennextjs/[a-z0-9-]+)" *:' -- '*package.json'
  git grep -nIE 'vars\.(DEPLOY|SERVER)_HOST' -- .github '*/ci/*.yml'
  git grep -nIE 'https?://([a-z0-9]{20}\.supabase\.co|[a-z0-9.-]+\.workers\.dev)' -- src infra .github; } 2>/dev/null || true)"
if [ -n "$HOST_FILES$HOST_LINES" ]; then
  printf '%s\n' "$HOST_FILES" "$HOST_LINES" | sed '/^$/d'
  echo "HOSTING CHECK FAILED: sites run on the Almash server only, and its address comes from a secret"
  exit 1
fi
# REQ-156: a time put straight before a full stop reads "10:00 a.m..": stop() from @almash/kit/time writes it once
TIMED='([a-zA-Z]*[wW]hen|at|time|timeOf|hhmm|stamp|dateTime|[a-zA-Z]*[cC]lock(To)?)\([^()]*(\([^()]*\)[^()]*)*\)'
AFTER='([[:space:]`<{"'"'"')$]|$)'
STOPS="$(git grep -nE -e "\{$TIMED\}(</[a-zA-Z]+>)?\\.$AFTER" -e "(\{| \? )$TIMED(\}\`)? : ('([^']*[^'.!?])?'|\"([^\"]*[^\".!?])?\")\}\\.$AFTER" -e "$TIMED\)?\.join\([^)]*\)\}\\.$AFTER" -e "concat\(['\"]\.['\"]\)" -- 'src/*.ts' 'src/*.tsx' '*/src/*.ts' '*/src/*.tsx' 'apps/*.tsx' ':!*.test.ts' 2>/dev/null | grep -vE ', false\)\}' || true)"
if [ -n "$STOPS" ]; then
  printf '%s\n' "$STOPS"
  echo "TEXT CHECK FAILED: a time before a full stop gives two: {when(x)}. becomes {stop(when(x))}, from @almash/kit/time"
  exit 1
fi
# a business adds its own checks in scripts/check-text.extra.sh (brand spelling, release notes, SEO copy)
if [ -f scripts/check-text.extra.sh ]; then bash scripts/check-text.extra.sh; fi
echo "TEXT CHECK PASSED"
