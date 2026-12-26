import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { watchAlertTaps, type TapFirebase, type TapNotifications } from '../../alert-taps.ts';
import { quickItems, quickPath, type Glance, type QuickAction } from '../../glance-sync.ts';

/** Reads again when the app opens, comes back to the front, or someone signs in or out (`who` changes). */
export function useGlance(glance: Glance, who: string, ready = true) {
  useEffect(() => glance.listen(), [glance]);
  useEffect(() => { if (ready) void glance.run(true); }, [glance, who, ready]);
  useEffect(() => { const s = AppState.addEventListener('change', (a) => { if (a === 'active') void glance.run(); }); return () => s.remove(); }, [glance]);
}

/** The parts of expo-quick-actions used here: `import * as QuickActions from 'expo-quick-actions'` in the app. */
export interface QuickModule {
  setItems(items?: never[]): Promise<void>; initial?: { params?: Record<string, unknown> | null } | null;
  addListener(l: (a: { params?: Record<string, unknown> | null }) => void): { remove(): void };
}
let opened = false; // the action that opened the app is followed once
/** The app icon's long-press menu by role; `open` gets the page's path. Null module: an app without the package. */
export function useQuickActions(mod: QuickModule | null, byRole: ReadonlyArray<readonly [role: string, actions: readonly QuickAction[]]>, roles: readonly string[], open: (path: string) => void, ready = true) {
  const key = roles.join();
  useEffect(() => {
    if (!mod || !ready) return;
    mod.setItems(quickItems(byRole, key ? key.split(',') : [], Platform.OS === 'ios' ? 'ios' : 'android') as never[]).catch(() => undefined);
  }, [mod, byRole, key, ready]);
  useEffect(() => {
    if (!mod || !ready) return;
    const first = opened ? null : quickPath(mod.initial);
    opened = true;
    if (first) open(first);
    const s = mod.addListener((a) => { const p = quickPath(a); if (p) open(p); });
    return () => s.remove();
  }, [mod, open, ready]);
}

/** A tap on an alert opens its page. `n`: expo-notifications. `f`: Firebase's two tap calls; both stay the same value between draws. */
export function useAlertTaps(n: TapNotifications | null, f: TapFirebase | null, open: (path: string) => void, ready = true) {
  useEffect(() => (ready ? watchAlertTaps(n, f, open) : undefined), [n, f, open, ready]);
}
