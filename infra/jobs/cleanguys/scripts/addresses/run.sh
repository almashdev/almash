#!/bin/sh
# Street addresses for the address fields (REQ-150): gets Statistics Canada's Open Database of Addresses for Ontario and loads the
# municipalities of our service areas. The old rows are served until the new ones stand, so it is safe to run again.
set -eu
apt-get update -qq >/dev/null && apt-get install -y -qq curl ca-certificates unzip >/dev/null
echo '{"type":"module"}' > package.json
npm i --no-save --no-audit --no-fund postgres@3 >/dev/null
curl -fsSL --retry 3 -o oda.zip "https://www150.statcan.gc.ca/n1/en/pub/46-26-0001/2021001/ODA_ON_v1.zip"
mkdir -p oda && unzip -q -o -j oda.zip '*.csv' -d oda && rm oda.zip
set -- oda/ODA_*.csv   # the zip also holds a list of the sources
[ "$#" = 1 ] && [ -f "$1" ] || { echo "expected one CSV in the zip, found $#: $*"; ls -l oda; exit 1; }
node --experimental-strip-types --no-warnings scripts/addresses/load.mjs "$1"
