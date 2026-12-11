import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// The portal shell: one app, several portals (customer, partner, staff roles, Admin). The signed-in person's roles
// decide which portals appear; a person with more than one switches without signing out. Tabs are per portal.
import { useState } from 'react';
import { Text, View } from 'react-native';
import { HIT, space, type, useTheme } from './theme';
import { Pressy } from './ui';
/** Portals the roles may open, in the order given. Pure, exported for tests. */
export function visiblePortals(all, roles) {
    return all.filter((p) => p.role === 'public' || roles.includes(p.role) || (roles.includes('admin') && p.role !== 'public'));
}
export function PortalShell({ portals, roles }) {
    const { c } = useTheme();
    const shown = visiblePortals(portals, roles);
    const [pid, setPid] = useState(shown[0]?.id ?? '');
    const portal = shown.find((p) => p.id === pid) ?? shown[0];
    const [tid, setTid] = useState('');
    if (!portal)
        return null;
    const tab = portal.tabs.find((t) => t.id === tid) ?? portal.tabs[0];
    return (_jsxs(View, { style: { flex: 1, backgroundColor: c.bg }, children: [shown.length > 1 ? (_jsx(View, { style: { flexDirection: 'row', gap: space.s, padding: space.s }, children: shown.map((p) => (_jsx(Pressy, { role: "tab", label: p.label, onPress: () => { setPid(p.id); setTid(''); }, children: _jsx(Text, { style: { color: p.id === portal.id ? c.ink : c.text2, fontSize: type.small, fontWeight: '700', paddingHorizontal: space.m }, children: p.label }) }, p.id))) })) : null, _jsx(View, { style: { flex: 1 }, children: tab?.render() }), _jsx(View, { accessibilityRole: "tablist", style: { flexDirection: 'row', borderTopWidth: 1, borderColor: c.line, backgroundColor: c.card }, children: portal.tabs.map((t) => (_jsx(Pressy, { role: "tab", label: t.label, onPress: () => setTid(t.id), style: { flex: 1 }, children: _jsx(View, { style: { minHeight: HIT + 8, alignItems: 'center', justifyContent: 'center' }, children: _jsxs(Text, { style: { color: t.id === tab?.id ? c.ink : c.text2, fontSize: type.small, fontWeight: t.id === tab?.id ? '700' : '500' }, children: [t.label, t.badge ? ` (${t.badge})` : ''] }) }) }, t.id))) })] }));
}
