// The config plugin for the bar at the top (rn/bar.tsx) on an iPhone: the system's large title goes into the bar as the page's own
// list scrolls. react-native-screens tells the bar which list that is only in its new containers; the kit's bar is the older
// one, which this makes ask for it. Without the plugin the bar still works: it takes the small title itself after a scroll.
// In app.json: "plugins": ["@almash/kit/native-app/bar-plugin"]. Nothing changes on Android.
const fs = require('node:fs');
const path = require('node:path');

const FROM = '- (void)updateContentScrollViewEdgeEffectsIfExists\n{\n';
const TO = `- (void)registerDescendantScrollView:(UIScrollView *)scrollView fromMarker:(UIView *)marker
{
  [AlmashListTop list:scrollView isOf:self.controller];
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

// React Native takes 0 for a list's top. Under the system's bar the top is above 0 by the bar's height, so any keyboard, and the one
// an iPhone Duo speaks of as it is opened, moved a page at its top up under its bar and hid the first line.
const TOP_FROM = '@implementation RNSScreenView {\n';
// React Native keeps a list that has gone and gives it to another page. The bar it was named to must let go of it first: a bar that still
// names a list of another page sent iOS round in circles, and the app closed the second time somebody opened an iPhone Duo.
const TOP_TO = `@interface AlmashListTop : NSObject
+ (void)list:(UIScrollView *)list isOf:(UIViewController *)page;
@end

@implementation AlmashListTop
static NSMapTable<UIScrollView *, UIViewController *> *almashPages;

+ (void)list:(UIScrollView *)list isOf:(UIViewController *)page
{
  if (list == nil) return;
  if (almashPages == nil) almashPages = [NSMapTable weakToWeakObjectsMapTable];
  UIViewController *before = [almashPages objectForKey:list];
  if (before != nil && before != page && [before contentScrollViewForEdge:NSDirectionalRectEdgeTop] == list) {
    [before setContentScrollView:nil forEdge:NSDirectionalRectEdgeTop];
  }
  if (page == nil) [almashPages removeObjectForKey:list]; else [almashPages setObject:page forKey:list];
}
+ (void)load
{
  Method gone = class_getInstanceMethod([RCTScrollViewComponentView class], @selector(prepareForRecycle));
  if (gone != nil) {
    void (*then)(id, SEL) = (void (*)(id, SEL))method_getImplementation(gone);
    method_setImplementation(gone, imp_implementationWithBlock(^(RCTScrollViewComponentView *me) {
      [AlmashListTop list:me.scrollView isOf:nil];
      then(me, @selector(prepareForRecycle));
    }));
  }
  Method m = class_getInstanceMethod([RCTScrollViewComponentView class], @selector(scrollTo:y:animated:));
  if (m == nil) return;
  void (*was)(id, SEL, double, double, BOOL) = (void (*)(id, SEL, double, double, BOOL))method_getImplementation(m);
  method_setImplementation(m, imp_implementationWithBlock(^(RCTScrollViewComponentView *me, double x, double y, BOOL animated) {
    UIScrollView *v = me.scrollView;
    CGFloat bar = v.adjustedContentInset.top;
    if (y < 0 && bar > 0 && v.contentInset.top <= 0 && v.contentInsetAdjustmentBehavior == UIScrollViewContentInsetAdjustmentAutomatic) {
      [me scrollToOffset:CGPointMake(x, fmax(y, -bar)) animated:animated];
    } else {
      was(me, @selector(scrollTo:y:animated:), x, y, animated);
    }
  }));
}
@end

${TOP_FROM}`;
const HEAD_FROM = '#import "RNSScreen.h"\n';
// iOS brings only the words somebody types above the keyboard, and not always those: on an iPhone Duo a box of several lines stayed under
// it. Once the keyboard is up, the page goes on until the whole box stands clear, or as much of it as fits, with the words typed.
const HEAD_TO = `${HEAD_FROM}#import <objc/runtime.h>
@interface AlmashTyping : NSObject
@end

@implementation AlmashTyping
static __weak UIView *almashField;
static CGRect almashKeys;

+ (void)load
{
  NSNotificationCenter *on = NSNotificationCenter.defaultCenter;
  [on addObserver:self selector:@selector(began:) name:UITextFieldTextDidBeginEditingNotification object:nil];
  [on addObserver:self selector:@selector(began:) name:UITextViewTextDidBeginEditingNotification object:nil];
  [on addObserver:self selector:@selector(keysUp:) name:UIKeyboardDidShowNotification object:nil];
  [on addObserver:self selector:@selector(keysGone:) name:UIKeyboardWillHideNotification object:nil];
  // the iPhone draws the word it expects, in grey, behind the cursor. React Native takes those letters for typed ones and puts them back
  // as text: "A quiet place" became "A qu placeiet" in every field of one line. The words above the keyboard stay.
  if (@available(iOS 17.0, *)) {
    for (NSString *name in @[ @"RCTUITextField", @"RCTUITextView" ]) {
      Class field = NSClassFromString(name);
      Method m = field == nil ? nil : class_getInstanceMethod(field, @selector(initWithFrame:));
      if (m == nil) continue;
      id (*was)(id, SEL, CGRect) = (id (*)(id, SEL, CGRect))method_getImplementation(m);
      IMP now = imp_implementationWithBlock(^id(id me, CGRect frame) {
        id<UITextInputTraits> made = was(me, @selector(initWithFrame:), frame);
        made.inlinePredictionType = UITextInlinePredictionTypeNo;
        return made;
      });
      if (!class_addMethod(field, @selector(initWithFrame:), now, method_getTypeEncoding(m))) method_setImplementation(m, now);
    }
  }
  // React Native writes the words of a field back after each letter, because their look differs a little from its own. While it writes, the
  // keyboard hands over the letters that wait, and then the cursor goes back to where it was before them: "A quiet place" became
  // "A near the lakequiet place". While somebody types in a field of one line, the same words are never written back.
  Class box = NSClassFromString(@"RCTTextInputComponentView");
  SEL same = NSSelectorFromString(@"_textOf:equals:");
  Method m = box == nil ? nil : class_getInstanceMethod(box, same);
  if (m == nil) return;
  BOOL (*was)(id, SEL, id, id) = (BOOL (*)(id, SEL, id, id))method_getImplementation(m);
  method_setImplementation(m, imp_implementationWithBlock(^BOOL(id me, NSAttributedString *words, NSAttributedString *shown) {
    UIView *field = [me valueForKey:@"_backedTextInputView"];
    if ([field isKindOfClass:UITextField.class] && field.isFirstResponder) return [words.string ?: @"" isEqualToString:shown.string ?: @""];
    return was(me, same, words, shown);
  }));
}
+ (void)began:(NSNotification *)n
{
  almashField = [n.object isKindOfClass:UIView.class] ? n.object : nil;
  [self soon];
}
+ (void)keysUp:(NSNotification *)n
{
  almashKeys = [n.userInfo[UIKeyboardFrameEndUserInfoKey] CGRectValue];
  [self soon];
}
+ (void)keysGone:(NSNotification *)n
{
  almashKeys = CGRectZero;
}
// after the system's own move of the page
+ (void)soon
{
  [NSObject cancelPreviousPerformRequestsWithTarget:self selector:@selector(lift) object:nil];
  [self performSelector:@selector(lift) withObject:nil afterDelay:0.35];
}
+ (void)lift
{
  UIView *field = almashField;
  UIWindow *window = field.window;
  if (window == nil || !field.isFirstResponder || CGRectIsEmpty(almashKeys)) return;
  CGRect keys = [window convertRect:almashKeys fromCoordinateSpace:window.screen.coordinateSpace];
  if (keys.size.width < window.bounds.size.width / 2) return; // an iPad's small keyboard floats over the page: the person moves it
  UIScrollView *page = nil;
  for (UIView *v = field.superview; v != nil && page == nil; v = v.superview) {
    if (![v isKindOfClass:UIScrollView.class]) continue;
    UIScrollView *s = (UIScrollView *)v;
    if (s.contentSize.height + s.adjustedContentInset.top + s.adjustedContentInset.bottom > s.bounds.size.height + 1) page = s;
  }
  if (page == nil || page.isTracking || page.isDecelerating) return;
  CGRect box = [field convertRect:field.bounds toView:nil];
  CGFloat top = CGRectGetMinY([page convertRect:page.bounds toView:nil]) + page.adjustedContentInset.top;
  CGFloat edge = CGRectGetMinY(keys) - 12;
  CGFloat by = fmax(0, fmin(CGRectGetMaxY(box) - edge, CGRectGetMinY(box) - top - 36)); // 36: its label stays in view
  if ([field conformsToProtocol:@protocol(UITextInput)]) {
    id<UITextInput> words = (id<UITextInput>)field;
    UITextPosition *at = words.selectedTextRange.end;
    CGRect caret = at == nil ? CGRectNull : [field convertRect:[words caretRectForPosition:at] toView:nil];
    if (!CGRectIsNull(caret) && !CGRectIsInfinite(caret)) {
      by = fmax(by, fmin(CGRectGetMaxY(caret), CGRectGetMaxY(box)) - edge);
      // touched low in a tall box whose top is under the bar: the page comes back down to the line being typed
      CGFloat line = fmax(CGRectGetMinY(caret), CGRectGetMinY(box)) - top - 12;
      if (line < 0) by = line;
    }
  }
  CGFloat low = page.contentSize.height + page.adjustedContentInset.bottom - page.bounds.size.height;
  CGFloat y = by < 0 ? fmax(page.contentOffset.y + by, -page.adjustedContentInset.top) : fmax(page.contentOffset.y, fmin(page.contentOffset.y + by, low));
  if (fabs(y - page.contentOffset.y) > 1) [page setContentOffset:CGPointMake(page.contentOffset.x, y) animated:YES];
}
@end
`;

/** The changed file, or the same one when it has the change already. Stops the build when the library is no longer the one this was written for. */
function barFollows(source) {
  for (const [from, to] of [[HEAD_FROM, HEAD_TO], [TOP_FROM, TOP_TO], [FROM, TO]]) {
    if (source.includes(to)) continue;
    if (source.split(from).length !== 2) throw new Error("react-native-screens' RNSScreen.mm changed: update the kit's native-app/bar-plugin, or leave the plugin out");
    source = source.replace(from, () => to);
  }
  return source;
}

// The part that names the list (ScrollViewMarker) is only in an app built with this switch; without it a stand-in is built that cannot draw.
const SWITCH = "ENV['RNS_GAMMA_ENABLED'] = '1'\n";
const podSwitch = (podfile) => (podfile.includes(SWITCH) ? podfile : SWITCH + podfile);

module.exports = function withBar(config) {
  const { withDangerousMod } = require('expo/config-plugins');
  return withDangerousMod(config, ['ios', (c) => {
    const file = path.join(path.dirname(require.resolve('react-native-screens/package.json', { paths: [c.modRequest.projectRoot] })), 'ios', 'RNSScreen.mm');
    fs.writeFileSync(file, barFollows(fs.readFileSync(file, 'utf8')));
    const pods = path.join(c.modRequest.platformProjectRoot, 'Podfile');
    fs.writeFileSync(pods, podSwitch(fs.readFileSync(pods, 'utf8')));
    return c;
  }]);
};
module.exports.barFollows = barFollows;
module.exports.podSwitch = podSwitch;
