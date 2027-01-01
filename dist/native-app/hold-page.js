/** Call it with the box (its ref's `current`) when a finger lands, and call what it returns when the touch ends, however it ends. */
export function holdPage(view) {
    const held = [];
    for (let n = view?.parentElement; n; n = n.parentElement) {
        if (/ScrollView$/.test(n.nodeName ?? '') && n.setNativeProps) {
            n.setNativeProps({ scrollEnabled: false });
            held.push(n);
        }
    }
    return () => { for (const n of held.splice(0))
        n.setNativeProps?.({ scrollEnabled: true }); };
}
/** From iOS 26 a sideways swipe anywhere on a page goes back, so a sideways stroke left the page and lost the signature. A page that
 *  holds such a box goes back with its Back button and a swipe from the edge. Call it once, in an effect, with the screen's
 *  navigation (`useNavigation()` of the brand's router). */
export function noSwipeBack(nav) {
    for (let n = nav; n; n = n.getParent?.())
        n.setOptions({ fullScreenGestureEnabled: false });
}
