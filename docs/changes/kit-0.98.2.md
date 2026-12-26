# Kit 0.98.2: lists under the iPhone's bar keep the space between their cards (REQ-120)

**Fault.** In a real iPhone build with the bar (kit 0.87.0 and later) the cards and headings of a `PullActionsList` touched each
other when the list set its space with `gap` in `contentContainerStyle`. Android and the web preview do not show it.

**Cause.** Under that bar `GlideScroll` puts all rows inside one view, which a pull moves. The `gap` stayed on the content outside,
where it has only that one view to lie between.

**Fix.** The inner view takes `gap` and `rowGap` from `contentContainerStyle`.

**A brand:** takes this version in the site and in the app before its next iPhone build. If the app has a list of its own around
`GlideScroll`, a wrapper with a negative margin around `BarTitle` belongs only where the kit draws the title (not under the iPhone's
bar): it shortened the first text of the list there.

Seen in PiggyBank's pictures from the iPhone Simulator; proven there by the next run.
