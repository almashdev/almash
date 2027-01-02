import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
// The bar at the top of an app's screens, the same for every brand: a tab's large title that shrinks into the bar as its page
// scrolls, the list's search under it, and each screen's buttons from the brand's one map (../bar-map.ts). On an iPhone it is
// the system's own bar (system-bar.ios.tsx); on Android it is drawn here in the brand's colours.
// It is off until the brand puts <BarProvider> round its app: without it every screen looks as it did.
import { useContext, useMemo, useRef, useState } from 'react';
import { Animated, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { layItems, planAt, planFor } from '../bar-map';
import { lookOf } from '../bar-look';
import { pageTitle } from '../layout';
import { BarCtx, BIG_EDGE, HeadCtx, live, makeHead, useBarActs, useHead } from './bar-head';
import { SYSTEM_BAR, SystemFrame } from './system-bar';
import { hasIcons, isIcon, TabIcon } from './TabIcon';
import { HIT, space, type, useTheme } from './theme';
export { useBarActs, useBarMoved, useBarSearch, useBarTitle, useUnderBar } from './bar-head';
const ANDROID = Platform.OS === 'android';
const ROW = ANDROID ? 60 : 50;
/** Turns the bar on for the whole app. */
export function BarProvider({ bar, children }) { return _jsx(BarCtx.Provider, { value: bar, children: children }); }
/** One button of a page in its bar, by its name in the brand's map; null: not now. */
export function useBarAct(key, item) { useBarActs(item ? [{ key, item }] : []); }
const dress = (key, i) => {
    const l = lookOf(key, i.label), icon = i.icon ?? l.icon;
    return { ...i, label: i.label || l.label || key, sf: i.sf ?? l.sf, icon: isIcon(icon) ? icon : undefined };
};
/** The bar of one screen and the page under it. PortalShell and ViewScreen bring it themselves; a hand-written page opened over
 *  the tabs is put in one by the brand: <BarFrame at={{ path }} title="Pay">. Inside another frame, or with the bar off, it is only its page.
 *  `extra`: buttons the shell itself brings (the switch between portals). */
export function BarFrame({ at, title = '', extra, children }) {
    const config = useContext(BarCtx), inside = useContext(HeadCtx);
    return config && !inside ? _jsx(On, { config: config, at: at, title: title, extra: extra, children: children }) : _jsx(_Fragment, { children: children });
}
function On({ config, at, title, extra, children }) {
    const tab = 'tab' in at;
    const [head] = useState(() => makeHead(tab, title));
    head.label = title;
    const v = useHead(head);
    const { name } = useTheme();
    const where = tab ? at.tab : at.path;
    const win = useWindowDimensions(), { width, fontScale } = win;
    const every = { ...config.buttons?.(at), ...extra };
    if (config.phone && every.call === undefined)
        every.call = { label: `Call ${name}`, onPress: () => { void Linking.openURL(`tel:${config.phone}`).catch(() => undefined); } };
    // the brand's buttons are made again on each draw of the app: only a change to be seen lays the bar again
    const now = useRef({ every, config });
    now.current = { every, config };
    const look = JSON.stringify(Object.entries(every).map(([k, i]) => [k, i, !!i?.onPress]));
    const bar = useMemo(() => {
        const own = [...head.acts.values()].flat().map((a) => ({ key: a.key, item: dress(a.key, a.item) }));
        const all = Object.fromEntries(Object.entries(every).map(([k, i]) => [k, i ? dress(k, live(() => now.current.every[k] ?? undefined)) : null]));
        return layItems(planAt(planFor(config.map, tab ? { tab: where } : { path: where }), tab, { width, fontScale }), own, all, tab, !!config.phone);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [config.map, config.phone, head, v, where, look, width, fontScale]);
    const homes = !!config.home;
    const can = !tab && !!config.back && (config.canGoBack?.() ?? true);
    const back = useMemo(() => (tab ? null : can ? { label: 'Back', icon: 'back', sf: 'chevron.backward', onPress: () => now.current.config.back?.() } : homes ? { label: 'Home', icon: 'home', sf: 'house', onPress: () => now.current.config.home?.() } : null), [tab, can, homes]);
    const name1 = head.title ?? title;
    const own = pageTitle(win); // the page says a tab's name too (bar-title.tsx)
    return (_jsx(HeadCtx.Provider, { value: head, children: SYSTEM_BAR ? _jsx(SystemFrame, { head: head, bar: bar, title: name1, tab: tab && !own, back: back, children: children })
            : _jsx(Drawn, { head: head, bar: bar, title: name1, tab: tab, back: back, children: children }) }));
}
/** A plain button of the bar: its icon, or its words where it has none. */
function BarButton({ item, onPress }) {
    const { c } = useTheme();
    const [open, setOpen] = useState(false);
    const tint = item.disabled ? c.text2 : c.ink;
    return (_jsxs(_Fragment, { children: [_jsxs(Pressable, { accessibilityRole: "button", accessibilityLabel: item.badge ? `${item.label} (${item.badge})` : item.label, accessibilityState: { disabled: !!item.disabled, ...(item.items ? { expanded: open } : {}) }, disabled: item.disabled, onPress: onPress ?? (item.items ? () => setOpen(true) : item.onPress), hitSlop: 2, android_ripple: { color: c.line, borderless: true, radius: 22 }, style: ({ pressed }) => [s.btn, !ANDROID && pressed && { opacity: 0.5 }], children: [hasIcons && item.icon ? _jsx(TabIcon, { name: item.icon, size: 24, color: tint }) : _jsx(Text, { maxFontSizeMultiplier: 1.2, numberOfLines: 1, style: { fontSize: type.body, fontWeight: '600', paddingHorizontal: 6, color: tint }, children: item.label }), item.badge ? _jsx(View, { style: [s.badge, { backgroundColor: c.bad }], children: _jsx(Text, { allowFontScaling: false, style: { fontSize: 11, lineHeight: 14, fontWeight: '700', color: c.bg }, children: item.badge > 99 ? '99+' : item.badge }) }) : null] }), item.items ? _jsx(Menu, { open: open, groups: [item.items], onClose: () => setOpen(false) }) : null] }));
}
/** The menu that opens under a button of the bar, at the right as Android's own does. */
function Menu({ open, groups, onClose }) {
    const { c, look } = useTheme();
    const insets = useSafeAreaInsets();
    const [inside, setInside] = useState(null);
    const close = () => { setInside(null); onClose(); };
    const icon = (i) => (i.on ? 'tick' : i.icon);
    return (_jsxs(Modal, { visible: open, transparent: true, animationType: "fade", onRequestClose: close, statusBarTranslucent: true, children: [_jsx(Pressable, { style: StyleSheet.absoluteFill, onPress: close, accessibilityRole: "button", accessibilityLabel: "Close the menu" }), _jsx(View, { accessibilityRole: "menu", style: [s.menu, { top: insets.top + space.s, right: insets.right + space.s, borderRadius: look.corner, backgroundColor: c.card, borderColor: c.line }], children: _jsx(ScrollView, { bounces: false, keyboardShouldPersistTaps: "handled", children: (inside?.items ? [inside.items] : groups).map((g, n) => _jsx(View, { style: n ? { borderTopWidth: 1, borderColor: c.line, marginTop: 6, paddingTop: 6 } : null, children: g.map((i, k) => {
                            const pic = icon(i);
                            return (_jsxs(Pressable, { accessibilityRole: "menuitem", accessibilityState: { disabled: !!i.disabled, selected: !!i.on }, disabled: i.disabled, android_ripple: { color: c.line }, onPress: () => { if (i.items) {
                                    setInside(i);
                                    return;
                                } close(); i.onPress?.(); }, style: ({ pressed }) => [s.menuRow, !ANDROID && pressed && { backgroundColor: c.surface }], children: [_jsx(View, { style: { width: 24 }, children: pic ? _jsx(TabIcon, { name: pic, size: 22, color: i.danger ? c.bad : c.ink }) : null }), _jsx(Text, { style: [i.on ? look.strong : look.words, { flex: 1, fontSize: type.body, lineHeight: 21, color: i.danger ? c.bad : i.disabled ? c.text2 : c.text }], children: i.badge ? `${i.label} (${i.badge})` : i.label }), i.items ? _jsx(TabIcon, { name: "next", size: 16, color: c.text2 }) : null] }, `${i.label}${k}`));
                        }) }, n)) }) })] }));
}
/** Android's bar: the way back or a tab's first button, the title at the left, the buttons as plain icons and the rest behind the dots. */
function Drawn({ head: h, bar, title, tab, back, children }) {
    const { c, look } = useTheme();
    const insets = useSafeAreaInsets(), clear = !!useContext(BarCtx)?.clear;
    const [more, setMore] = useState(false);
    const large = h.big;
    // the small title comes in as the large one goes; a page without one has it there from the start
    const come = h.y.interpolate({ inputRange: [BIG_EDGE - 14, BIG_EDGE + 6], outputRange: [0, 1], extrapolate: 'clamp' });
    const line = large ? come : h.y.interpolate({ inputRange: [0, 12], outputRange: [0, 1], extrapolate: 'clamp' });
    const waits = large && !h.past;
    const left = back ? [back] : bar.lead;
    return (_jsxs(View, { style: { flex: 1, backgroundColor: c.bg }, children: [_jsxs(View, { style: { paddingTop: insets.top, backgroundColor: c.bg }, children: [_jsxs(View, { style: [s.row, { paddingLeft: (clear ? 0 : insets.left) + 6, paddingRight: (clear ? 0 : insets.right) + 6 }], children: [left.map((i) => _jsx(BarButton, { item: i }, i.label)), _jsx(Animated.View, { pointerEvents: "none", style: { flex: 1, marginLeft: left.length ? 6 : 10, opacity: large ? come : 1 }, accessibilityElementsHidden: waits, importantForAccessibility: waits ? 'no-hide-descendants' : 'auto', children: title ? _jsx(Text, { accessibilityRole: "header", numberOfLines: 1, maxFontSizeMultiplier: 1.25, style: [look.strong.fontFamily ? look.strong : { fontWeight: '700' }, { fontSize: type.h2, lineHeight: 26, color: c.text }], children: title }) : null }), bar.main.map((i) => _jsx(BarButton, { item: i }, i.label)), bar.more.length ? _jsx(BarButton, { item: { icon: 'dots', label: 'More' }, onPress: () => setMore(true) }) : null, _jsx(Menu, { open: more, groups: bar.more, onClose: () => setMore(false) })] }), _jsx(Animated.View, { pointerEvents: "none", style: { height: StyleSheet.hairlineWidth, backgroundColor: c.line, opacity: line } })] }), _jsx(View, { style: { flex: 1 }, children: children })] }));
}
const s = StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', height: ROW },
    btn: { minWidth: HIT, height: HIT, alignItems: 'center', justifyContent: 'center' },
    badge: { position: 'absolute', top: 3, right: 2, minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
    menu: { position: 'absolute', minWidth: 232, maxWidth: 320, maxHeight: '80%', borderWidth: StyleSheet.hairlineWidth, paddingVertical: 6, elevation: 8 },
    menuRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: space.l }
});
