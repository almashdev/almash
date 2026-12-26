import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { Animated, Text, View } from 'react-native';
import { Card, H2, P } from './ui';
import { radius, space, type, useTheme } from './theme';
// The visitor map, drawn natively with react-native-svg from the dots the server made with the website's own geometry: the
// same sheet, grid, equator, dot sizes and colours. Counts only, never a person. Tap a dot for its country's numbers; the
// page reloads itself with its `live` setting. react-native-svg is an optional peer (a require in try/catch is optional to
// Metro): a brand without it shows the countries as a plain list instead.
const svg = (() => { try {
    return require('react-native-svg');
}
catch {
    return null;
} })();
const AnimatedCircle = svg ? Animated.createAnimatedComponent(svg.Circle) : null;
/** A soft pulse on the dots with someone on the site now (off with reduced motion). */
function LivePulse({ d }) {
    const { reduce } = useTheme();
    const v = useRef(new Animated.Value(0)).current;
    useEffect(() => {
        if (reduce)
            return;
        const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: 1600, useNativeDriver: false }));
        loop.start();
        return () => loop.stop();
    }, [reduce, v]);
    if (reduce || !AnimatedCircle)
        return null;
    return _jsx(AnimatedCircle, { cx: d.x, cy: d.y, r: v.interpolate({ inputRange: [0, 1], outputRange: [d.r, d.r + 10] }), fill: "none", stroke: "#f87171", strokeOpacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }), strokeWidth: 2 });
}
export function VisitorMap({ b }) {
    const { c } = useTheme();
    const [sel, setSel] = useState(null);
    const d = sel ? b.dots.find((x) => x.code === sel) ?? null : null;
    if (!svg)
        return _jsxs(View, { style: { gap: space.s }, children: [b.dots.map((x) => _jsxs(P, { children: [x.name, ": ", x.live, " now, ", x.day, " in 24 hours"] }, x.code)), b.caption ? _jsx(P, { quiet: true, children: b.caption }) : null] });
    const { default: Svg, Circle, G, Line, Text: SvgText } = svg;
    return (_jsxs(View, { style: { gap: space.m }, children: [_jsx(View, { accessible: true, accessibilityRole: "image", accessibilityLabel: b.alt, style: { aspectRatio: b.w / b.h, borderRadius: radius.inner, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', backgroundColor: '#050b16' }, children: _jsxs(Svg, { width: "100%", height: "100%", viewBox: `0 0 ${b.w} ${b.h}`, children: [Array.from({ length: 11 }, (_, i) => _jsx(Line, { x1: (i + 1) * 60, y1: 0, x2: (i + 1) * 60, y2: b.h, stroke: "rgba(255,255,255,0.06)" }, `v${i}`)), Array.from({ length: 5 }, (_, i) => _jsx(Line, { x1: 0, y1: (i + 1) * 60, x2: b.w, y2: (i + 1) * 60, stroke: "rgba(255,255,255,0.06)" }, `h${i}`)), _jsx(Line, { x1: 0, y1: b.h / 2, x2: b.w, y2: b.h / 2, stroke: "rgba(255,255,255,0.14)" }), b.dots.map((x) => (_jsxs(G, { onPress: () => setSel(sel === x.code ? null : x.code), children: [x.live ? _jsx(LivePulse, { d: x }) : null, _jsx(Circle, { cx: x.x, cy: x.y, r: x.r, fill: x.live ? 'rgba(220,38,38,0.55)' : 'rgba(255,255,255,0.22)', stroke: sel === x.code ? c.accentInk : x.live ? '#f87171' : 'rgba(255,255,255,0.5)', strokeWidth: sel === x.code ? 3 : x.hot ? 2 : 1 }), x.r >= 9 ? _jsx(SvgText, { x: x.x, y: x.y + 4, textAnchor: "middle", fontSize: 10, fontFamily: "Courier", fill: "#fff", children: x.code }) : null, _jsx(Circle, { cx: x.x, cy: x.y, r: Math.max(x.r, 16), fill: "#000", fillOpacity: 0.01 })] }, x.code)))] }) }), d ? (_jsxs(Card, { children: [_jsx(H2, { children: d.name }), _jsxs(Text, { style: { color: d.live ? c.ok : c.text2, fontSize: type.body }, children: [d.live, " on the site now"] }), _jsxs(P, { children: [d.day, " in the last 24 hours"] }), _jsx(P, { quiet: true, children: d.hot ? `${d.hot} with strong interest` : 'No strong interest yet' })] })) : null, b.caption ? _jsx(P, { quiet: true, children: b.caption }) : null] }));
}
