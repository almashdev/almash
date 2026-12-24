#!/usr/bin/env bash
# Puts beside infra/ the shared code that server jobs need, before infra/ is sent to the server: the weekly import of local
# businesses runs from the installed files with the kit's reader (REQ-119). Run by infra.yml and server/provision.sh.
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
to="$root/infra/jobs/boook/packages/kit/src"
rm -rf "$to/supply"; mkdir -p "$to"; cp -R "$root/packages/kit/src/supply" "$to/supply"
