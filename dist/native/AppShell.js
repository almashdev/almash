'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { authenticate, biometry, call, haptic, listen, platform, prefGet, prefSet } from "./bridge.js";
import { cameraOptions, cancelled, factsOf, photoFile, photoModeFor } from "./camera.js";
import { lockDue, UNLOCK_AFTER_MS } from "./shell.js";
function go(path) {
    if (path === location.pathname + location.search + location.hash)
        return;
    // a full navigation: sign-in links must reach the server
    location.assign(path);
}
export default function AppShell(p) {
    const router = useRouter();
    const [lock, setLock] = useState('off');
    const [label, setLabel] = useState('Face ID');
    const [offline, setOffline] = useState(false);
    const [toast, setToast] = useState(null);
    const awayAt = useRef(null);
    const enabled = useRef(false);
    const unlockBtn = useRef(null);
    const props = useRef(p);
    props.current = p;
    const { appName, unlockKey } = p;
    const unlock = useCallback(async () => {
        const ok = await authenticate(`Unlock ${appName}`, props.current.androidTitle ?? `Unlock ${appName}`);
        if (ok) {
            setLock('off');
            haptic('success');
        }
        else
            setLock('ask');
    }, [appName]);
    // ---- once: splash, status bar, unlock, links, alerts, connection
    useEffect(() => {
        const stops = [];
        const pathOf = (raw) => props.current.appPathOf(raw);
        void call('SplashScreen', 'hide', { fadeOutDuration: 200 }).catch(() => undefined);
        void call('StatusBar', 'setStyle', { style: 'DARK' }).catch(() => undefined);
        (async () => {
            enabled.current = (await prefGet(unlockKey)) === '1';
            if (!enabled.current)
                return;
            const b = await biometry();
            if (!b) {
                enabled.current = false;
                return;
            }
            setLabel(b.label);
            setLock('ask');
            void unlock();
        })();
        stops.push(listen('App', 'appUrlOpen', (e) => { const x = pathOf(e?.url); if (x)
            go(x); }));
        stops.push(listen('App', 'appStateChange', (e) => {
            if (!enabled.current)
                return;
            if (!e?.isActive) {
                awayAt.current = Date.now();
                setLock((l) => (l === 'off' ? 'veil' : l));
                return;
            }
            if (lockDue(awayAt.current, Date.now(), UNLOCK_AFTER_MS)) {
                setLock('ask');
                void unlock();
            }
            else
                setLock((l) => (l === 'veil' ? 'off' : l));
            awayAt.current = null;
        }));
        stops.push(listen('FirebaseMessaging', 'notificationActionPerformed', (e) => {
            const x = pathOf(e?.notification?.data?.url ?? null);
            if (x)
                go(x);
        }));
        stops.push(listen('FirebaseMessaging', 'notificationReceived', (e) => {
            const n = e?.notification;
            if (!n?.title)
                return;
            haptic('light');
            setToast({ title: n.title, body: n.body ?? '', url: pathOf(n.data?.url ?? null) });
            router.refresh();
        }));
        stops.push(listen('FirebaseMessaging', 'tokenReceived', (e) => { if (e?.token)
            props.current.onPushToken(e.token, platform() ?? 'android'); }));
        props.current.onStart?.();
        void call('Network', 'getStatus').then((s) => setOffline(s.connected === false)).catch(() => undefined);
        stops.push(listen('Network', 'networkStatusChange', (s) => {
            setOffline(s?.connected === false);
            if (s?.connected)
                router.refresh();
        }));
        return () => { for (const s of stops)
            s(); };
    }, [router, unlock, unlockKey]);
    // ---- photo fields: the phone's camera
    useEffect(() => {
        const onClick = (ev) => {
            const el = ev.target instanceof HTMLInputElement ? ev.target : null;
            if (!el)
                return;
            const mode = photoModeFor(factsOf(el));
            if (!mode)
                return;
            ev.preventDefault();
            call('Camera', 'getPhoto', cameraOptions(mode)).then((photo) => {
                if (!photo?.base64String)
                    return;
                const dt = new DataTransfer();
                dt.items.add(photoFile(photo.base64String, photo.format));
                el.files = dt.files;
                el.dispatchEvent(new Event('input', { bubbles: true }));
                el.dispatchEvent(new Event('change', { bubbles: true }));
                haptic('success');
            }).catch((e) => {
                if (cancelled(e))
                    return;
                // no camera permission or an older app: the WebView's own chooser
                el.dataset.nativeCamera = 'off';
                el.click();
                delete el.dataset.nativeCamera;
            });
        };
        document.addEventListener('click', onClick, true);
        return () => document.removeEventListener('click', onClick, true);
    }, []);
    // ---- while locked, the page behind is out of reach
    useEffect(() => {
        if (lock === 'off')
            return;
        const others = [...document.body.children].filter((n) => !n.hasAttribute('data-app-lock'));
        for (const n of others)
            n.inert = true;
        if (lock === 'ask')
            unlockBtn.current?.focus();
        return () => { for (const n of others)
            n.inert = false; };
    }, [lock]);
    useEffect(() => {
        if (!toast)
            return;
        const t = setTimeout(() => setToast(null), 8000);
        return () => clearTimeout(t);
    }, [toast]);
    const { open, close, unlock: unlockStyle } = p.buttons;
    return (_jsxs(_Fragment, { children: [offline && _jsx("div", { className: "as-offline", role: "status", "data-testid": "app-offline", children: "No connection. You are seeing the last page that loaded." }), toast && (_jsxs("div", { className: "as-toast", role: "status", "data-testid": "app-toast", children: [_jsx("p", { className: "as-toast__title", children: toast.title }), toast.body && _jsx("p", { className: "as-toast__body", children: toast.body }), _jsxs("div", { className: "as-toast__actions", children: [toast.url && _jsx("button", { ...open, type: "button", onClick: () => { const u = toast.url; setToast(null); go(u); }, children: "Open" }), _jsx("button", { ...close, type: "button", className: `${close.className ?? ''} as-toast__close`.trim(), onClick: () => setToast(null), children: "Close" })] })] })), lock !== 'off' && (_jsx("div", { className: `as-lock${lock === 'veil' ? ' as-lock--veil' : ''}`, "data-app-lock": true, role: "dialog", "aria-modal": "true", "aria-labelledby": "as-lock-t", "data-testid": "app-lock", children: _jsxs("div", { className: "as-lock__in", children: [_jsx("div", { className: "as-lock__mark", "aria-hidden": "true", children: p.mark }), _jsx("div", { className: "as-lock__rule", "aria-hidden": "true" }), _jsxs("h1", { className: "as-lock__title", id: "as-lock-t", children: [appName, " is locked"] }), _jsxs("p", { className: "as-lock__text", children: ["Use ", label, " to open your account."] }), _jsxs("button", { ...unlockStyle, ref: unlockBtn, type: "button", onClick: () => void unlock(), "data-testid": "app-unlock", children: ["Unlock with ", label] }), typeof p.signOut === 'string'
                            ? _jsx("form", { action: p.signOut, method: "post", onSubmit: () => { void prefSet(unlockKey, null); }, children: _jsx("button", { type: "submit", className: "as-lock__out", children: "Sign out instead" }) })
                            : _jsx("form", { action: async () => { await prefSet(unlockKey, null); await p.signOut(); }, children: _jsx("button", { type: "submit", className: "as-lock__out", children: "Sign out instead" }) })] }) }))] }));
}
