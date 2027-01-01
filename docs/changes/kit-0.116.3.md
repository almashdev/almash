# Kit 0.116.3: the line being typed never hides behind the bar (REQ-120)

**Fault.** On an iPhone Duo on its side, a long box was touched in its lower half while its top stood under the bar. The words went into
the first line, behind the bar, where nobody can read them (PiggyBank's Simulator pictures of Dec 26).

**Cause.** `AlmashTyping` (0.99.13) only ever moved a page up, out from under the keyboard. Nothing brought it back down.

**Fix.** `native-app/bar-plugin`: when the line being typed stands above the lower edge of the bar, the page comes down until it is clear.

**A brand's steps:** raise the kit in the app before its next iPhone build. No migration.

Checked: the plugin test. Not seen on a Simulator yet: PiggyBank's next run types in that box.

**Also:** `BarConfig.clear`. An app that keeps its pages clear of the window's sides itself had that room twice in the drawn bar (Android),
so its buttons stood short of the page's edge. Such an app passes `clear: true`.
