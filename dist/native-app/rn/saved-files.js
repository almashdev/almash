import { jsx as _jsx } from "react/jsx-runtime";
// Where the kept pages of ../saved.ts live (REQ-112): files in the app's cache folder, which no backup takes, sealed with
// AES-256-GCM by the phone. The key is in the keychain of this phone only and readable only while it is unlocked.
// expo-crypto, expo-file-system and expo-secure-store are optional peers: without them pages are kept until the app closes.
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Platform, Text, View } from 'react-native';
import { createSaved, savedLine } from '../saved';
import { useUnderBar } from './bar-head';
import { space, type, useTheme } from './theme';
const need = (f) => { try {
    return f();
}
catch {
    return null;
} };
const kits = () => {
    if (Platform.OS === 'web')
        return null; // a brand's preview in a browser has no such files
    const crypto = need(() => require('expo-crypto')), fs = need(() => require('expo-file-system')), store = need(() => require('expo-secure-store'));
    return crypto?.AESEncryptionKey && fs?.File && store?.setItemAsync ? { crypto, fs, store } : null;
};
const KEY = 'saved.key.v1';
function memoryDisk() {
    const m = new Map();
    return { get: async (n) => m.get(n)?.text ?? null, set: async (n, text) => { m.set(n, { text, at: Date.now() }); }, del: async (n) => { m.delete(n); }, list: async () => [...m].map(([name, f]) => ({ name, at: f.at })), wipe: async () => { m.clear(); } };
}
/** Sealed files, also for a brand with its own list of kept pages. */
export function sealedDisk() {
    const k = kits();
    if (!k)
        return memoryDisk();
    const { crypto, fs, store } = k;
    const opts = { keychainAccessible: store.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
    const dir = () => new fs.Directory(fs.Paths.cache, 'saved');
    let key = null;
    let gone = Promise.resolve();
    const theKey = () => (key ??= (async () => {
        await gone; // an old key is on its way out: a new one is made after it
        const kept = await store.getItemAsync(KEY, opts);
        if (kept)
            return crypto.AESEncryptionKey.import(kept, 'base64');
        const made = await crypto.AESEncryptionKey.generate();
        await store.setItemAsync(KEY, await made.encoded('base64'), opts);
        return made;
    })().catch((e) => { key = null; throw e; }));
    const file = (n) => new fs.File(dir(), `${n}.bin`);
    return {
        async get(n) {
            const f = file(n);
            return f.exists ? new TextDecoder().decode(await crypto.aesDecryptAsync(crypto.AESSealedData.fromCombined(await f.bytes()), await theKey())) : null;
        },
        async set(n, text) {
            const sealed = await (await crypto.aesEncryptAsync(new TextEncoder().encode(text), await theKey())).combined();
            const d = dir(), f = file(n);
            if (!d.exists)
                d.create({ intermediates: true, idempotent: true });
            if (!f.exists)
                f.create();
            f.write(sealed);
        },
        async del(n) { const f = file(n); if (f.exists)
            f.delete(); },
        async list() { const d = dir(); return d.exists ? d.list().flatMap((f) => (f instanceof fs.File ? [{ name: f.name.replace(/\.bin$/, ''), at: f.modificationTime ?? 0 }] : [])) : []; },
        // the key goes too: a file that could not be deleted can no longer be read
        async wipe() { key = null; try {
            const d = dir();
            if (d.exists)
                d.delete();
        }
        finally {
            gone = store.deleteItemAsync(KEY, opts).catch(() => undefined);
            await gone;
        } }
    };
}
let saved = null;
/** Once, beside the brand's API client: `const saved = startSaved({ base, keep, version })`, then `saved.wrap(fetch)` is the
 *  client's fetch and every sign-out calls `saved.forget(token)`. */
export function startSaved(o) {
    const hash = async (s) => { const c = need(() => require('expo-crypto')); if (!c)
        throw new Error('expo-crypto is missing'); return c.digestStringAsync(c.CryptoDigestAlgorithm.SHA256, s); };
    saved = createSaved({ ...o, hash, disk: o.disk ?? sealedDisk() });
    void saved.sweep();
    return saved;
}
const none = () => () => undefined;
/** When the last kept page was loaded, while the site is not reached; else null. */
export const useSavedAt = () => useSyncExternalStore(saved?.subscribe ?? none, () => saved?.get() ?? null);
/** Reads the screen again when the site answers, only while `on` (it shows a kept page, or could not load). */
export function useSavedReload(on, load) {
    const now = useRef({ on, load });
    useEffect(() => { now.current = { on, load }; });
    useEffect(() => saved?.onBack(() => { if (now.current.on)
        void now.current.load(); }), []);
}
/** The line over a kept page. `at` is the answer's own savedAt; a hand-written screen without one leaves it out. */
export function SavedLine({ at }) {
    const { c, look } = useTheme();
    const any = useSavedAt(), t = at === undefined ? any : at;
    const under = useUnderBar(at === undefined && !!t); // over the page, not in its list
    if (!t)
        return null;
    return (_jsx(View, { testID: "saved-line", accessibilityLiveRegion: "polite", style: { marginTop: under, paddingHorizontal: space.l, paddingVertical: space.s, backgroundColor: c.surface, ...(at === undefined ? {} : { marginHorizontal: space.l, marginTop: space.s, borderRadius: look.inner }) /* on a page it is a box: a band would end before the clock of an open iPhone Duo */ }, children: _jsx(Text, { style: [look.words, { color: c.text, fontSize: type.small }], children: savedLine(t, undefined, undefined, at === undefined) }) }));
}
