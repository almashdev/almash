# Kit 0.99.0: a signature keeps every stroke on an iPhone (REQ-135)

**Fault.** In an iPhone app the page scrolled away under a finger that drew up or down in a signature box, and the stroke was cut off.
A box that answers `onPanResponderTerminationRequest: () => false` has the fault too: React Native 0.88 asks only the views around a
scroll view, never one inside it. A browser does not show it.

From iOS 26 a sideways swipe anywhere on a page also goes back, so a sideways stroke closed the page and the signature was gone.

**Fix.** `holdPage` and `noSwipeBack` from `@almash/kit/native-app/hold-page`.

**A brand with a signature box or a drawing canvas in its app** (Boook, CleanGuys, PiggyBank, the Zillions designer):

1. A ref on the box: `const box = useRef<React.ComponentRef<typeof View>>(null); const letGo = useRef<() => void>(() => undefined);`
2. In the pan responder: `onPanResponderGrant` starts with `letGo.current = holdPage(box.current);`, and both `onPanResponderRelease` and
   `onPanResponderTerminate` call `letGo.current()` and keep the stroke.
3. `useEffect(() => () => letGo.current(), []);`, so a box that goes away under a finger never leaves the page stuck.
4. `const nav = useNavigation(); useEffect(() => noSwipeBack(nav), [nav]);`. A slider, a scratch card or anything else that is dragged
   sideways needs this one alone.

Checked: on an iPhone Simulator the page stands still under up and down strokes with `holdPage`. `noSwipeBack` was read in the source of
react-native-screens, not yet tried on a device: a brand tries one sideways stroke when it takes this version.

The other brands change nothing.
