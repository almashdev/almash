# Kit 0.99.14: a tall sheet over the keyboard stays under the phone's clock (REQ-120)

**Fault.** A bottom sheet with a long form grew up to the top edge of an iPhone once the keyboard was up: its title and Close stood
under the clock and the battery. Seen in BuyBack's own sheet ("Walk-in sale", Simulator run 51906499574).

**Cause.** The sheet's greatest height is a part of the whole window. With the keyboard up the room left is smaller than that, so the
sheet took all of it, the strip under the clock too.

**Fix.** The kit's `Sheet` (`native-app/rn/ui`) kept 44 points free above it; an iPhone's clock takes 62. It now keeps the phone's own
top edge free.

**A brand that draws the kit's screens:** takes this version. **A brand with a sheet of its own** in a `KeyboardAvoidingView`: put
`paddingTop: insets.top` on that view, so the room left never includes the clock. `maxHeight` alone does not do it.

Checked: types and kit tests. Not seen on a Simulator yet.
