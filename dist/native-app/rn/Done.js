import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// The tick of a finished job (REQ-112, the site's Tick in src/motion): it pops in beside the words, with the phone's success
// tap. Under reduced motion it is simply there.
import { useEffect, useRef } from 'react';
import { Animated, Text, View } from 'react-native';
import { space, type, useTheme } from './theme';
import { success } from './ui';
export function Done({ children, tap = true }) {
    const { c, look, reduce } = useTheme();
    const v = useRef(new Animated.Value(reduce ? 1 : 0)).current;
    useEffect(() => { if (!reduce)
        Animated.spring(v, { toValue: 1, friction: 5, tension: 160, useNativeDriver: true }).start(); }, [reduce, v]);
    useEffect(() => { if (tap)
        void success(); }, [tap]);
    return (_jsxs(View, { testID: "done", accessible: true, accessibilityLiveRegion: "polite", accessibilityLabel: children, style: { flexDirection: 'row', alignItems: 'center', gap: space.s }, children: [_jsx(Animated.View, { style: { width: 24, height: 24, borderRadius: 12, backgroundColor: c.ok, alignItems: 'center', justifyContent: 'center', transform: [{ scale: v }] }, children: _jsx(Text, { allowFontScaling: false, style: { color: c.card, fontSize: 14, lineHeight: 18, fontWeight: '700' }, children: "\u2713" }) }), _jsx(Text, { style: [look.words, { flex: 1, color: c.ok, fontSize: type.body }], children: children })] }));
}
