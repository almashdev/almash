# Kit 0.99.13: the whole box somebody types in stands above the keyboard (REQ-120)

**Fault.** On an iPhone Duo, folded and opened wide, a box of several lines low on a page stayed under the keyboard while somebody
typed in it (AdRunners' "Anything we should know", seen in its Simulator pictures).

**Cause.** The likely one: `automaticallyAdjustKeyboardInsets` moves the page by the system's own measure, which does not look at the
whole box.

**Fix.** `native-app/bar-plugin` adds a small native part, `AlmashTyping`. Once the keyboard is up, and each time another field is
touched, it looks where the field stands. If the keyboard covers any of it, the page goes on until the whole box is clear. A box
taller than the room left shows its top, and the line being typed always stays in view. It works in every scroll view of the app, the
brand's own too, and leaves the small floating keyboard of an iPad alone.

**A brand with the bar plugin:** takes this version in the app before its next iPhone build. Nothing else.
**A brand without it** (AdRunners) keeps its own way.

Also for every brand (found by Zillions, no kit change): a part that changes between no `flex` and `flex: 1` when the phone is unfolded
keeps its old width on iOS, and the second column runs off the screen. Give both parts a width ('48.5%' or '100%') instead.

Checked: the plugin runs on the real RNSScreen.mm of react-native-screens 4.30.1, twice with the same result, and the new part passes the
compiler's syntax check against stand-in headers. Not seen on a Simulator yet: the next run of each brand types in a long box on the Duo.
