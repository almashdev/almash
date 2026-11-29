#!/usr/bin/env bash
# The text check for site/ (the kit's rules, run on this app's own files): no long dash, no focused test, no obvious
# secret, no real-looking contact detail in tracked files. Prints file:line for each hit and exits 1 on any.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
EM=$'\xe2\x80\x94'; EN=$'\xe2\x80\x93'
SECRET='(AKIA[0-9A-Z]{16}|sk_live_[0-9A-Za-z]{16,}|rk_live_[0-9A-Za-z]{16,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|ghp_[0-9A-Za-z]{30,}|xox[baprs]-[0-9A-Za-z-]{10,})'
FOCUS='(\.only\(|\bfit\(|\bfdescribe\(|\btest\.only\b|\bit\.only\b|\bdescribe\.only\b|\.skip\()'
HITS=0
while IFS= read -r -d '' f; do
  case "$f" in *package-lock.json|*.png|*.woff2|scripts/check-text.sh) continue ;; esac
  [ -f "$f" ] || continue
  if out="$(LC_ALL=C grep -n -I -e "$EM" -e "$EN" -- "$f")"; then echo "$f: long dash: $out"; HITS=$((HITS + 1)); fi
  if out="$(LC_ALL=C grep -n -I -E -e "$SECRET" -- "$f")"; then echo "$f: secret? $out"; HITS=$((HITS + 1)); fi
  case "$f" in *.test.ts|*.test.tsx) if out="$(grep -n -E -e "$FOCUS" -- "$f")"; then echo "$f: focused or skipped test: $out"; HITS=$((HITS + 1)); fi ;; esac
  # test data uses example.test; the only real domains allowed in addresses are the brands' own sender domains
  if out="$(grep -n -I -o -E '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}' -- "$f" | grep -v -i -E '@(example\.test|almash\.ca|fontsource)' | grep -v -E 'no-reply@|@kit/|@/|@types|@typescript|@next|@almash/' )"; then echo "$f: an address that is not example.test: $out"; HITS=$((HITS + 1)); fi
done < <(git ls-files -z -- . ; git ls-files -z --others --exclude-standard -- .)
[ "$HITS" -eq 0 ] || { echo "TEXT CHECK FAILED: $HITS file(s)"; exit 1; }
echo "text check passed"
