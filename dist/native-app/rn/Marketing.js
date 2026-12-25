import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// The marketing blocks of the view document: hero, showcase, marquee, places map, timeline, footer. Brand-neutral; the
// brand colours come from the theme. A live map needs react-native-maps in the brand app; without it the places show as a list.
import { useEffect, useState } from 'react';
import { Animated, Easing, Linking, Text, View } from 'react-native';
import { MARQUEE_MS, MARQUEE_SPEED, mapRegion } from '../marketing';
import { Badge, Button, H2, P, Photo, Reveal, Row } from './ui';
import { radius, space, type, useTheme } from './theme';
function Marquee({ items, speed = 'normal', tone = 'quiet' }) {
    const { c, reduce } = useTheme();
    const x = useState(() => new Animated.Value(0))[0];
    const [w, setW] = useState(0);
    useEffect(() => {
        if (reduce || !w)
            return;
        const l = Animated.loop(Animated.timing(x, { toValue: -w, duration: MARQUEE_MS * MARQUEE_SPEED[speed], easing: Easing.linear, useNativeDriver: true }));
        l.start();
        return () => l.stop();
    }, [reduce, w, x, speed]);
    const row = items.map((t, i) => _jsx(Text, { style: { color: tone === 'accent' ? c.ink : c.text2, fontSize: type.small, fontWeight: '600', paddingHorizontal: space.l }, children: t }, i));
    return (_jsx(View, { importantForAccessibility: "no-hide-descendants", accessibilityElementsHidden: true, style: { overflow: 'hidden', borderTopWidth: 1, borderBottomWidth: 1, borderColor: c.line, paddingVertical: space.s }, children: _jsxs(Animated.View, { style: { flexDirection: 'row', transform: [{ translateX: x }] }, children: [_jsx(View, { onLayout: (e) => setW(e.nativeEvent.layout.width), style: { flexDirection: 'row' }, children: row }), _jsx(View, { style: { flexDirection: 'row' }, children: row })] }) }));
}
function Places({ b, go }) {
    const { c, dark } = useTheme();
    let M = null;
    try {
        M = require('react-native-maps');
    }
    catch {
        M = null;
    }
    const MapView = M?.default, Marker = M?.Marker;
    return (_jsxs(View, { style: { gap: space.s }, children: [b.title ? _jsx(H2, { children: b.title }) : null, MapView && Marker ? (_jsx(View, { style: { height: 320, borderRadius: radius.outer, overflow: 'hidden', borderWidth: 1, borderColor: c.line }, children: _jsx(MapView, { style: { flex: 1 }, initialRegion: mapRegion(b.center, b.zoomKm), userInterfaceStyle: dark ? 'dark' : 'light', accessibilityLabel: b.title ?? 'Map', toolbarEnabled: false, rotateEnabled: false, children: b.markers.map((m) => _jsx(Marker, { coordinate: { latitude: m.lat, longitude: m.lng }, title: m.title, description: m.detail, pinColor: m.main ? c.ink : c.accent, onCalloutPress: m.to ? () => go(m.to) : undefined }, `${m.lat},${m.lng},${m.title}`)) }) })) : b.markers.map((m) => _jsx(Row, { title: m.title, detail: m.detail, onPress: m.to ? () => go(m.to) : undefined }, `${m.lat},${m.lng},${m.title}`)), b.credit ? _jsx(Text, { style: { color: c.text2, fontSize: type.small }, children: b.credit }) : null] }));
}
export function drawMarketing(b, i, go) {
    return _jsx(Section, { b: b, i: i, go: go }, i);
}
/** The showcase card. `dark` gives the dark card with a pulsing dot and stats that fade up in turn; `logo` is a wordmark that fades in. */
function Showcase({ b, i, go }) {
    const { c, reduce } = useTheme();
    const pulse = useState(() => new Animated.Value(1))[0];
    const stats = useState(() => b.stats.map(() => new Animated.Value(reduce ? 1 : 0)))[0];
    const logo = useState(() => new Animated.Value(reduce ? 1 : 0))[0];
    useEffect(() => {
        if (reduce)
            return;
        const l = Animated.loop(Animated.sequence([Animated.timing(pulse, { toValue: 0.3, duration: 900, useNativeDriver: true }), Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true })]));
        if (b.dark)
            l.start();
        Animated.timing(logo, { toValue: 1, duration: 600, useNativeDriver: true }).start();
        Animated.stagger(120, stats.map((v) => Animated.timing(v, { toValue: 1, duration: 450, easing: Easing.out(Easing.cubic), useNativeDriver: true }))).start();
        return () => l.stop();
    }, [reduce, b.dark, pulse, stats, logo]);
    const fg = b.dark ? '#FFFFFF' : c.text, sub = b.dark ? 'rgba(255,255,255,0.72)' : c.text2, accent = b.dark ? c.accent : c.accentInk;
    return (_jsx(Reveal, { i: i, children: _jsxs(View, { style: { gap: space.m, padding: space.l, borderRadius: radius.outer, borderWidth: 1, borderColor: b.dark ? '#1F2430' : c.line, backgroundColor: b.dark ? '#0E1118' : c.card }, children: [b.logo ? _jsx(Animated.Text, { accessibilityRole: "header", style: { opacity: logo, color: fg, fontSize: type.h2, fontWeight: '800', letterSpacing: 0.5 }, children: b.logo }) : null, b.badge ? _jsxs(View, { style: { flexDirection: 'row', alignItems: 'center', gap: space.s }, children: [b.dark ? _jsx(Animated.View, { accessible: false, style: { opacity: pulse, width: 8, height: 8, borderRadius: 4, backgroundColor: accent } }) : null, b.dark ? _jsx(Text, { style: { color: sub, fontSize: type.small, fontWeight: '600' }, children: b.badge }) : _jsx(Badge, { children: b.badge })] }) : null, _jsxs(Text, { accessibilityRole: b.logo ? undefined : 'header', style: { color: fg, fontSize: type.h1, fontWeight: '800' }, children: [b.title.before, _jsx(Text, { style: { color: accent }, children: b.title.accent }), b.title.after] }), _jsx(Text, { style: { color: sub, fontSize: type.body, lineHeight: 22 }, children: b.lead }), _jsx(View, { style: { flexDirection: 'row', flexWrap: 'wrap', gap: space.l }, children: b.stats.map((x, j) => (_jsxs(Animated.View, { style: { opacity: stats[j], transform: [{ translateY: stats[j].interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }, children: [_jsx(Text, { style: { color: b.dark ? accent : c.ink, fontSize: type.h2, fontWeight: '800' }, children: x.value }), _jsx(Text, { style: { color: sub, fontSize: type.small }, children: x.label })] }, j))) }), b.ctas.map((x) => _jsx(Button, { kind: x.kind === 'quiet' ? 'quiet' : 'primary', title: x.label, onPress: () => go(x.to) }, x.to))] }) }));
}
function Section({ b, i, go }) {
    const { c } = useTheme();
    switch (b.t) {
        case 'hero': return (_jsx(Reveal, { i: i, children: _jsxs(View, { style: { gap: space.m }, children: [b.eyebrow ? _jsx(Text, { style: { color: c.accentInk, fontSize: type.small, fontWeight: '700', letterSpacing: 1 }, children: b.eyebrow.toUpperCase() }) : null, _jsx(Text, { accessibilityRole: "header", style: { color: c.text, fontSize: type.display, fontWeight: '800', lineHeight: 40 }, children: b.title }), b.lead ? _jsx(P, { quiet: true, children: b.lead }) : null, b.image ? _jsx(Photo, { uri: b.image, alt: b.alt ?? '', ratio: 4 / 3 }) : null, b.ctas?.map((x) => _jsx(Button, { kind: x.kind === 'quiet' ? 'quiet' : 'primary', title: x.label, onPress: () => go(x.to) }, x.to))] }) }));
        case 'showcase': return _jsx(Showcase, { b: b, i: i, go: go });
        case 'marquee': return _jsx(Marquee, { items: b.items, speed: b.speed, tone: b.tone });
        case 'places': return _jsx(Places, { b: b, go: go });
        case 'timeline': return (_jsx(View, { style: { gap: space.m }, children: b.items.map((x, j) => (_jsxs(View, { style: { flexDirection: 'row', gap: space.m }, children: [_jsxs(View, { style: { alignItems: 'center' }, children: [_jsx(View, { style: { width: 12, height: 12, borderRadius: 6, backgroundColor: c.ink } }), j < b.items.length - 1 ? _jsx(View, { style: { flex: 1, width: 2, backgroundColor: c.line } }) : null] }), _jsxs(View, { style: { flex: 1, gap: 2, paddingBottom: space.m }, children: [_jsx(Text, { style: { color: c.text2, fontSize: type.small, fontWeight: '700' }, children: x.when }), _jsx(Text, { style: { color: c.text, fontSize: type.body, fontWeight: '600' }, children: x.title }), x.sub ? _jsx(P, { quiet: true, children: x.sub }) : null, x.to ? _jsx(Button, { kind: "quiet", title: "Open", onPress: () => go(x.to) }) : null] })] }, j))) }));
        case 'footer': return (_jsxs(View, { style: { gap: space.s, paddingTop: space.l, borderTopWidth: 1, borderColor: c.line }, children: [_jsx(View, { style: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s }, children: b.links.map((x) => _jsx(Button, { kind: "quiet", title: x.label, onPress: () => go(x.to) }, x.to)) }), b.rows?.map((r, k) => _jsx(View, { style: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s }, children: r.map((x) => _jsx(Button, { kind: "quiet", title: x.label, onPress: () => go(x.to) }, x.to)) }, k)), b.phone ? _jsx(Button, { kind: "quiet", title: b.phone, onPress: () => Linking.openURL(`tel:${b.phone.replace(/[^+\d]/g, '')}`).catch(() => { }) }) : null, _jsx(Text, { style: { color: c.text2, fontSize: type.small }, children: b.copy })] }));
    }
}
