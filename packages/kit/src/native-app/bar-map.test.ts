import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { keepsPlace, layBar, layItems, planAt, planFor, tabTitle, unnamed, type BarMap } from './bar-map.ts';

const all = () => true;
const names = (l: { label: string }[]) => l.map((i) => i.label);
const map: BarMap = { tab: { main: ['alerts'] }, page: { main: ['share'] }, 'staff:leads': { lead: ['portals'], main: ['create', 'search', 'call', 'alerts'], more: ['help'] }, '/staff/*': { main: ['help'] }, '/staff/leads/[id]': { main: ['callthem', 'message', 'primary'] }, '/staff/leads/new': { main: [] } };

test('a screen gets the plan that names it best, and the default when nothing does', () => {
  const plan = (path: string) => planFor(map, { path }).main[0];
  assert.deepEqual([plan('/staff/leads/42?q=1#x'), plan('/staff/leads/42/'), plan('/staff/leads/new'), plan('/staff/money/7'), plan('/blog/a')], ['callthem', 'callthem', undefined, 'help', 'share']);
  assert.deepEqual([planFor(map, { tab: 'staff:leads' }).lead, planFor(map, { tab: 'site:home' }).main], [['portals'], ['alerts']]);
  assert.deepEqual(unnamed(map, ['staff:leads', 'staff:money', '/staff/leads/1', '/blog/a']), ['staff:money', '/blog/a'], 'the brand test finds a screen with no buttons of its own');
});

test('what does not fit goes in the menu, once each, and Call stays in sight', () => {
  assert.deepEqual(layBar(map['staff:leads']!, all, true), { lead: ['portals'], main: ['create', 'search', 'call'], more: ['alerts', 'help'] });
  assert.deepEqual(layBar({ main: ['create', 'search', 'call'], room: 1 }, all, false), { lead: [], main: ['call'], more: ['create', 'search'] });
  assert.deepEqual(layBar({ main: ['create', 'search', 'alerts'] }, (k) => k !== 'create', false).main, ['search', 'alerts'], 'the next one takes the place of a button nobody has');
});

test('a brand without a phone line never shows Call, not even one a page asks for', () => {
  const every = { call: { label: 'Call us' }, share: { label: 'Share' } }, own = [{ key: 'callthem', item: { label: 'Call Ana' } }];
  const plan = { main: ['callthem', 'call', 'share'], room: 3 };
  assert.deepEqual(names(layItems(plan, own, every, false, true).main), ['Call Ana', 'Call us', 'Share']);
  const none = layItems(plan, own, every, false, false);
  assert.deepEqual([names(none.main), none.more], [['Share'], []]);
});

test("a page's own buttons win over the brand's and are never lost", () => {
  const own = [{ key: 'primary', item: { label: 'Send offer' } }, { key: 'primary', item: { label: 'Decline' } }, { key: 'page', item: { label: 'Archive' } }, { key: 'message', item: { label: 'Write to Ana' } }];
  const bar = layItems({ main: ['primary', 'message'], more: ['help'] }, own, { message: { label: 'Messages' }, help: { label: 'Help' } }, false, true);
  assert.deepEqual([names(bar.main), bar.more.map(names)], [['Send offer', 'Write to Ana'], [['Decline', 'Archive'], ['Help']]]);
  assert.deepEqual(names(layItems({ main: [] }, own, {}, false, true).more.flat()), ['Send offer', 'Decline', 'Archive', 'Write to Ana'], 'an empty plan still keeps them in the menu');
});

test('a tab says its name once', () => {
  assert.deepEqual([tabTitle('Leads', 'New leads'), tabTitle('Home', 'We launch and grow projects for teams everywhere'), tabTitle('More')], [{ title: 'New leads', said: true }, { title: 'Home', said: false }, { title: 'More', said: false }]);
});

test('the iPhone plugin changes the library once, and stops the build when the library is another one', () => {
  const { barFollows } = createRequire(import.meta.url)('./bar-plugin/index.cjs') as { barFollows(s: string): string };
  const once = barFollows('#import "RNSScreen.h"\n@implementation RNSScreenView {\na\n- (void)updateContentScrollViewEdgeEffectsIfExists\n{\nb');
  assert.match(once, /registerDescendantScrollView[\s\S]+updateContentScrollViewEdgeEffectsIfExists\n\{\nb$/);
  assert.match(once, /inlinePredictionType = UITextInlinePredictionTypeNo/, 'the grey word the iPhone expects is never taken for typed text');
  assert.match(once, /_textOf:equals:[\s\S]+field\.isFirstResponder\) return \[words\.string/, 'the words of a field are not written back while somebody types in it');
  assert.match(once, /^#import "RNSScreen\.h"\n#import <objc\/runtime\.h>\n@interface AlmashTyping[\s\S]+UIKeyboardDidShowNotification[\s\S]+@end\n@interface AlmashListTop[\s\S]+@end\n\n@implementation RNSScreenView \{\na/, 'a keyboard never covers the box somebody types in, and leaves a page at its top where it stands');
  assert.match(once, /@selector\(prepareForRecycle\)[\s\S]+?isOf:nil\];\s+then\(me/, 'a list that is given to another page is let go by its bar first: the app closed when an iPhone Duo was opened twice');
  assert.match(once, /isOf:self\.controller\];\s+\[self\.controller setContentScrollView/);
  assert.match(once, /if \(line < 0\) by = line;/, 'a line hidden behind the bar comes back into view');
  assert.equal(barFollows(once), once);
  assert.throws(() => barFollows('another library'), /RNSScreen\.mm changed/);
});

test('the iPhone plugin has the part that names the list built into the app, once', () => {
  const { podSwitch } = createRequire(import.meta.url)('./bar-plugin/index.cjs') as { podSwitch(s: string): string };
  const once = podSwitch("require 'x'\n");
  assert.equal(once, "ENV['RNS_GAMMA_ENABLED'] = '1'\nrequire 'x'\n");
  assert.equal(podSwitch(once), once);
});

test("a list under the iPhone's bar keeps the space between its rows, which lie one view deeper there", () => {
  assert.match(readFileSync(new URL('./rn/bar-title.tsx', import.meta.url), 'utf8'), /flatten\(q\.contentContainerStyle\)[\s\S]+?style=\{\{ gap, rowGap, transform/);
});

test('an opened page takes the lower bar, a tab and a page with a search keep their place', () => {
  const keeps = (tab: boolean, search: boolean, under = true) => keepsPlace({ under, tab, search });
  assert.deepEqual([keeps(false, false), keeps(true, false), keeps(false, true), keeps(true, true, false)], [false, true, true, false]);
});

test('large words on a phone leave one button in sight on a tab, so its name stands whole', () => {
  const plan = { main: ['create', 'search', 'alerts'] }, phone = { width: 393, fontScale: 1.79 };
  assert.deepEqual(layBar(planAt(plan, true, phone), () => true, true), { lead: [], main: ['create'], more: ['search', 'alerts'] });
  assert.equal(planAt(plan, false, phone), plan, 'an opened page says its name itself');
  assert.equal(planAt(plan, true, { width: 393, fontScale: 1.2 }), plan);
  assert.equal(planAt(plan, true, { width: 1024, fontScale: 1.79 }), plan);
});
