// The config plugin for the bar at the top (rn/bar.tsx) on an iPhone: the system's large title goes into the bar as the page's own
// list scrolls. react-native-screens tells the bar which list that is only in its new containers; the kit's bar is the older
// one, which this makes ask for it. Without the plugin the bar still works: it takes the small title itself after a scroll.
// In app.json: "plugins": ["@almash/kit/native-app/bar-plugin"]. Nothing changes on Android.
const fs = require('node:fs');
const path = require('node:path');

const FROM = '- (void)updateContentScrollViewEdgeEffectsIfExists\n{\n';
const TO = `- (void)registerDescendantScrollView:(UIScrollView *)scrollView fromMarker:(UIView *)marker
{
  [self.controller setContentScrollView:scrollView forEdge:NSDirectionalRectEdgeTop];
  [self updateContentScrollViewEdgeEffectsIfExists];
  // a list that comes after its page was waiting starts under the small title: at its top the large one stands
  __weak UIScrollView *list = scrollView;
  __weak UINavigationController *nav = self.controller.navigationController;
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 100 * NSEC_PER_MSEC), dispatch_get_main_queue(), ^{
    UIScrollView *v = list;
    if (v == nil || v.isTracking || v.isDecelerating || v.contentOffset.y > 0 || !nav.navigationBar.prefersLargeTitles) return;
    [nav.navigationBar sizeToFit];
    [nav.view layoutIfNeeded];
    [v setContentOffset:CGPointMake(v.contentOffset.x, -v.adjustedContentInset.top) animated:NO];
  });
}

${FROM}`;

/** The changed file, or the same one when it has the change already. Stops the build when the library is no longer the one this was written for. */
function barFollows(source) {
  if (source.includes(TO)) return source;
  if (source.split(FROM).length !== 2) throw new Error("react-native-screens' RNSScreen.mm changed: update the kit's native-app/bar-plugin, or leave the plugin out");
  return source.replace(FROM, () => TO);
}

module.exports = function withBar(config) {
  const { withDangerousMod } = require('expo/config-plugins');
  return withDangerousMod(config, ['ios', (c) => {
    const file = path.join(path.dirname(require.resolve('react-native-screens/package.json', { paths: [c.modRequest.projectRoot] })), 'ios', 'RNSScreen.mm');
    fs.writeFileSync(file, barFollows(fs.readFileSync(file, 'utf8')));
    return c;
  }]);
};
module.exports.barFollows = barFollows;
