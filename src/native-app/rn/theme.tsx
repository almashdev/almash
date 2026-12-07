// Shared theme for every brand app. A brand passes its tokens (the same values as its site's css variables); the kit owns
// everything else: motion, spacing, type, reduced motion and dark mode. React Native source, bundled by Metro.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, useColorScheme } from 'react-native';

export type Colors = { ink: string; ink2: string; bg: string; card: string; surface: string; text: string; text2: string; line: string; accent: string; accentInk: string; ok: string; warn: string; bad: string; onInk: string };
export type BrandTheme = { light: Colors; dark: Colors; name: string };

export const motion = { t1: 120, t2: 200, t3: 240, stagger: 40 } as const;
export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 40 } as const;
export const radius = { outer: 16, pad: 6, get inner() { return this.outer - this.pad; } };
export const HIT = 44;
/** Text sizes; inputs are 16 or more so iOS never zooms. */
export const type = { small: 13, body: 16, input: 16, h3: 17, h2: 20, h1: 26, display: 34 } as const;

const Ctx = createContext<{ c: Colors; reduce: boolean; dark: boolean; name: string } | null>(null);

export function ThemeProvider({ theme, children }: { theme: BrandTheme; children: ReactNode }) {
  const scheme = useColorScheme();
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(() => {});
    const s = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => s.remove();
  }, []);
  const dark = scheme === 'dark';
  return <Ctx.Provider value={{ c: dark ? theme.dark : theme.light, reduce, dark, name: theme.name }}>{children}</Ctx.Provider>;
}
export function useTheme() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useTheme needs a ThemeProvider');
  return v;
}
