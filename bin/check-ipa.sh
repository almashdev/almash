#!/usr/bin/env bash
# REQ-120: almash-check-ipa <file.ipa> <bundle id>. The signed app and its widget must both carry the shared keychain group
# (native-app/glance-plugin), or the widget never sees what the app writes and a card has nothing to draw. Run on a Mac on the
# exported .ipa before the upload; it fails when something the phone needs is missing from a signature.
set -euo pipefail
ipa=${1:?usage: almash-check-ipa <file.ipa> <bundle id>}; id=${2:?usage: almash-check-ipa <file.ipa> <bundle id>}
dir=$(mktemp -d); trap 'rm -rf "$dir"' EXIT
unzip -q "$ipa" -d "$dir"
app=$(ls -d "$dir"/Payload/*.app | head -1)
fail=0
check() { # bundle, label, keys...
  local b=$1 label=$2 ent team k; shift 2
  ent=$(codesign -d --entitlements - --xml "$b" 2>/dev/null | plutil -convert xml1 -o - - 2>/dev/null || true)
  for k in "$@"; do grep -q "<key>$k</key>" <<<"$ent" || { echo "::error::$label is signed without $k"; fail=1; }; done
  # the group's prefix must be the one Apple gave this app, or the phone refuses the storage
  team=$(grep -A1 '<key>application-identifier</key>' <<<"$ent" | sed -n 's/.*<string>\([A-Z0-9]*\)\..*/\1/p' || true)
  [ -n "$team" ] && grep -qF "<string>$team.$id.glance</string>" <<<"$ent" || { echo "::error::$label has no keychain group <team>.$id.glance"; fail=1; }
}
check "$app" "the app" keychain-access-groups aps-environment
grep -A1 '<key>aps-environment</key>' <<<"$(codesign -d --entitlements - --xml "$app" 2>/dev/null | plutil -convert xml1 -o - - 2>/dev/null || true)" | grep -q '<string>production</string>' \
  || { echo "::error::the app is not signed for alerts from the store (aps-environment is not production)"; fail=1; }
ext="$app/PlugIns/ExpoWidgetsTarget.appex"
if [ -d "$ext" ]; then check "$ext" "the widget" keychain-access-groups; else echo "::error::the widget is not in the app"; fail=1; fi
[ "$fail" = 0 ] && echo "The app and the widget are signed for the shared data."
exit $fail
