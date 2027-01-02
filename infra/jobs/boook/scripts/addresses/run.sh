#!/bin/sh
# Street addresses for the address field (REQ-150): gets Statistics Canada's Open Database of Addresses for each province given
# (Ontario when none is) and loads it. A province is loaded beside its old rows, then replaces them, so it is safe to run again.
#   sh scripts/addresses/run.sh [ON,QC]
set -eu
provinces="${1:-ON}"
apt-get update -qq >/dev/null && apt-get install -y -qq curl ca-certificates unzip >/dev/null
echo '{"type":"module"}' > package.json
npm i --no-save --no-audit --no-fund postgres@3 >/dev/null
mkdir -p oda
for p in $(echo "$provinces" | tr ',' ' '); do
  curl -fsSL --retry 3 -o "oda/$p.zip" "https://www150.statcan.gc.ca/n1/en/pub/46-26-0001/2021001/ODA_${p}_v1.zip"
  unzip -q -o -j "oda/$p.zip" '*.csv' -d oda
  rm "oda/$p.zip"
done
node --experimental-strip-types --no-warnings scripts/addresses/load.mjs --in oda --provinces "$provinces"
