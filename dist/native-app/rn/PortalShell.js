import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// The portal shell: one app, several portals (customer, partner, staff roles, Admin). The signed-in person's roles
// decide which portals appear; a person with more than one switches without signing out. Tabs are per portal.
import { useContext, useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HIT, space, type, useTheme } from './theme';
import { Pressy } from './ui';
import { ScreenGuard } from './problem';
import { useLayout } from './layout';
import { BarFrame } from './bar';
import { BarCtx } from './bar-head';
import { TabIcon } from './TabIcon';
import { resolveOpen } from '../portal-open';
/** Portals the roles may open, in the order given. Pure, exported for tests. */
export function visiblePortals(all, roles) {
    return all.filter((p) => p.role === 'public' || roles.includes(p.role) || (roles.includes('admin') && p.role !== 'public'));
}
/** A tab draws as its own component: its hooks are its own (called in the shell, another tab's hooks would close the app), and an error stays in the tab. */
const TabBody = ({ render }) => render();
const NONE = { left: 0, right: 0, bottom: 0 };
/** With the bar on (bar.tsx, BarProvider) each tab has its own bar at the top and the names of the portals are a button in it (`portals` in the brand's map).
 *  `open` switches to a portal and tab from outside (a tapped push alert): set a new `n` each time. `edges` are the phone's safe
 *  area: with it the shell reaches the screen's edges, so the bar's colour does too, and only its buttons and the page stay inside. Without it the whole shell stays inside. */
export function PortalShell({ portals, roles, open, edges }) {
    const { c } = useTheme();
    const bar = !!useContext(BarCtx);
    const shown = visiblePortals(portals, roles);
    const [pid, setPid] = useState(shown[0]?.id ?? '');
    const portal = shown.find((p) => p.id === pid) ?? shown[0];
    const [tid, setTid] = useState('');
    const { width, height, cls } = useLayout();
    const side = cls !== 'compact' && width > height; // wide and low (an open iPhone Duo, an iPad on its side): the tabs stand at the left
    useEffect(() => {
        const r = open ? resolveOpen(shown, open) : null;
        if (r) {
            setPid(r.pid);
            setTid(r.tid);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open?.n]);
    if (!portal)
        return null;
    const inset = edges ?? NONE;
    const tab = portal.tabs.find((t) => t.id === tid) ?? portal.tabs[0];
    const swap = shown.length > 1 ? { label: `Switch portal, now ${portal.label}`, items: shown.map((p) => ({ label: p.label, on: p.id === portal.id, onPress: () => { setPid(p.id); setTid(''); } })) } : null;
    // Clear of the clock, the Dynamic Island and the home bar. SafeAreaView pads only what it overlaps, so an app that already keeps clear gets nothing twice.
    return (_jsxs(SafeAreaView, { edges: [...(bar ? [] : ['top']), ...(edges ? [] : ['left', 'right'])], style: { flex: 1, backgroundColor: c.bg }, children: [shown.length > 1 && !bar ? (_jsx(ScrollView, { horizontal: true, keyboardShouldPersistTaps: "handled", showsHorizontalScrollIndicator: false, style: { flexGrow: 0 }, contentContainerStyle: { gap: space.s, padding: space.s, paddingLeft: space.s + inset.left, paddingRight: space.s + inset.right }, children: shown.map((p) => (_jsx(Pressy, { role: "tab", label: p.label, selected: p.id === portal.id, onPress: () => { setPid(p.id); setTid(''); }, children: _jsx(Text, { style: { color: p.id === portal.id ? c.ink : c.text2, fontSize: type.small, fontWeight: '700', paddingHorizontal: space.m }, children: p.label }) }, p.id))) })) : null, _jsxs(View, { style: { flex: 1, flexDirection: side ? 'row-reverse' : 'column' }, children: [_jsx(View, { style: { flex: 1, paddingLeft: side ? 0 : inset.left, paddingRight: inset.right, paddingBottom: side ? inset.bottom : 0 }, children: tab ? _jsx(BarFrame, { at: { tab: `${portal.id}:${tab.id}` }, title: tab.label, extra: { portals: swap }, children: _jsx(ScreenGuard, { children: _jsx(TabBody, { render: tab.render }) }, `${portal.id}:${tab.id}`) }, `${portal.id}:${tab.id}`) : null }), _jsx(SafeAreaView, { edges: [...(side && bar ? ['top'] : []), ...(edges ? [] : ['bottom'])], accessibilityRole: "tablist", style: { ...(side ? { paddingTop: space.m } : {}), flexDirection: side ? 'column' : 'row', width: side ? 120 + inset.left : undefined, paddingLeft: inset.left, paddingRight: side ? 0 : inset.right, paddingBottom: inset.bottom, borderTopWidth: side ? 0 : 1, borderRightWidth: side ? 1 : 0, borderColor: c.line, backgroundColor: c.card }, children: portal.tabs.map((t) => (_jsx(Pressy, { role: "tab", label: t.badge ? `${t.label}, ${t.badge}` : t.label, selected: t.id === tab?.id, onPress: () => setTid(t.id), style: side ? undefined : { flex: 1 }, children: _jsxs(View, { style: { minHeight: HIT + 8, alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: t.icon ? space.xs : 0 }, children: [t.icon ? _jsx(TabIcon, { name: t.icon, color: t.id === tab?.id ? c.ink : c.text2 }) : null, _jsxs(Text, { numberOfLines: 2, maxFontSizeMultiplier: 1.4, style: { textAlign: 'center', color: t.id === tab?.id ? c.ink : c.text2, fontSize: type.small, fontWeight: t.id === tab?.id ? '700' : '500' }, children: [t.label, t.badge ? ` (${t.badge})` : ''] })] }) }, t.id))) })] })] }));
}
