import { jsx as _jsx } from "react/jsx-runtime";
// Shared theme for every brand app. A brand passes its tokens (the same values as its site's css variables); the kit owns
// everything else: motion, spacing, type, reduced motion and dark mode. React Native source, bundled by Metro.
import { createContext, useContext, useEffect, useState } from 'react';
import { AccessibilityInfo, useColorScheme } from 'react-native';
export const motion = { t1: 120, t2: 200, t3: 240, stagger: 40 };
export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 40 };
export const radius = { outer: 16, pad: 6, get inner() { return this.outer - this.pad; } };
export const HIT = 44;
/** Text sizes; inputs are 16 or more so iOS never zooms. */
export const type = { small: 13, body: 16, input: 16, h3: 17, h2: 20, h1: 26, display: 34 };
const plain = { corner: radius.outer, inner: radius.inner, words: {}, strong: { fontWeight: '600' }, button: { fontWeight: '600' }, quiet: {} };
const Ctx = createContext(null);
export function ThemeProvider({ theme, children }) {
    const scheme = useColorScheme();
    const [reduce, setReduce] = useState(false);
    useEffect(() => {
        AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(() => { });
        const s = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
        return () => s.remove();
    }, []);
    const dark = scheme === 'dark';
    return _jsx(Ctx.Provider, { value: { c: dark ? theme.dark : theme.light, reduce, dark, name: theme.name, look: { ...plain, ...theme.look } }, children: children });
}
export function useTheme() {
    const v = useContext(Ctx);
    if (!v)
        throw new Error('useTheme needs a ThemeProvider');
    return v;
}
