import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { watchAlertTaps } from "../../alert-taps.js";
import { quickItems, quickPath } from "../../glance-sync.js";
/** Reads again when the app opens, comes back to the front, or someone signs in or out (`who` changes). */
export function useGlance(glance, who, ready = true) {
    useEffect(() => glance.listen(), [glance]);
    useEffect(() => { if (ready)
        void glance.run(true); }, [glance, who, ready]);
    useEffect(() => { const s = AppState.addEventListener('change', (a) => { if (a === 'active')
        void glance.run(); }); return () => s.remove(); }, [glance]);
}
let opened = false; // the action that opened the app is followed once
/** The app icon's long-press menu by role; `open` gets the page's path. Null module: an app without the package. */
export function useQuickActions(mod, byRole, roles, open, ready = true) {
    const key = roles.join();
    useEffect(() => {
        if (!mod || !ready)
            return;
        mod.setItems(quickItems(byRole, key ? key.split(',') : [], Platform.OS === 'ios' ? 'ios' : 'android')).catch(() => undefined);
    }, [mod, byRole, key, ready]);
    useEffect(() => {
        if (!mod || !ready)
            return;
        const first = opened ? null : quickPath(mod.initial);
        opened = true;
        if (first)
            open(first);
        const s = mod.addListener((a) => { const p = quickPath(a); if (p)
            open(p); });
        return () => s.remove();
    }, [mod, open, ready]);
}
/** A tap on an alert opens its page. `n`: expo-notifications. `f`: Firebase's two tap calls; both stay the same value between draws. */
export function useAlertTaps(n, f, open, ready = true) {
    useEffect(() => (ready ? watchAlertTaps(n, f, open) : undefined), [n, f, open, ready]);
}
