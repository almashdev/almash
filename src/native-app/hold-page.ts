// REQ-135: keeps the page still while a finger draws (a signature box, a design canvas). On an iPhone a view inside a scroll view
// cannot refuse the page's own scroll: React Native asks only the views around the scroll view, so `onPanResponderTerminationRequest:
// () => false` is not enough and a stroke up or down moves the page and is cut off. Every scroll view around the view is switched off
// from the first touch until the finger lifts. No browser shows this fault, only the Simulator or a phone.
interface Node { parentElement?: Node | null; nodeName?: string; setNativeProps?: (p: object) => void }

/** Call it with the box (its ref's `current`) when a finger lands, and call what it returns when the touch ends, however it ends. */
export function holdPage(view: unknown): () => void {
  const held: Node[] = [];
  for (let n = (view as Node | null)?.parentElement; n; n = n.parentElement) {
    if (/ScrollView$/.test(n.nodeName ?? '') && n.setNativeProps) { n.setNativeProps({ scrollEnabled: false }); held.push(n); }
  }
  return () => { for (const n of held.splice(0)) n.setNativeProps?.({ scrollEnabled: true }); };
}

interface Nav { getParent?: () => Nav | undefined; setOptions: (o: object) => void }
/** From iOS 26 a sideways swipe anywhere on a page goes back, so a sideways stroke left the page and lost the signature. A page that
 *  holds such a box goes back with its Back button and a swipe from the edge. Call it once, in an effect, with the screen's
 *  navigation (`useNavigation()` of the brand's router). */
export function noSwipeBack(nav: unknown): void {
  for (let n = nav as Nav | null | undefined; n; n = n.getParent?.()) n.setOptions({ fullScreenGestureEnabled: false });
}
