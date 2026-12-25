#!/usr/bin/env bash
# The two newest crash reports of the Simulator on this Mac: what was thrown and where (native-shots.yml, both jobs; REQ-120).
for f in $(ls -t ~/Library/Logs/DiagnosticReports/*.ips 2>/dev/null | head -2); do echo "== $f"; node -e '
  const t = require("fs").readFileSync(process.argv[1], "utf8"), r = JSON.parse(t.slice(t.indexOf("\n") + 1)), im = r.usedImages ?? [];
  const say = (n, fs) => console.log(n + "\n" + (fs ?? []).slice(0, 25).map((x) => "  " + (im[x.imageIndex]?.name ?? "?") + "  " + (x.symbol ?? "+" + x.imageOffset)).join("\n"));
  console.log(JSON.stringify({ exception: r.exception, asi: r.asi }));
  say("thrown at", r.lastExceptionBacktrace); say("stopped at", r.threads?.[r.faultingThread]?.frames);' "$f"; done
