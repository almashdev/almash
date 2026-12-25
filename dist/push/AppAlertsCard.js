'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useState } from 'react';
import { call, has, haptic, inApp, platform } from "../native/bridge.js";
const FCM = 'FirebaseMessaging';
const WAIT = 'One moment: this is still working.';
export function AppAlertsCard({ appName, intro, actions: a, topicLabel, channel, offKey, classes: c, primaryProps }) {
    const [st, setSt] = useState(null);
    const [token, setToken] = useState(null);
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState('');
    const app = typeof window !== 'undefined' && inApp() && has(FCM);
    const load = useCallback(async (t) => { setSt(await a.pushState(t)); }, [a]);
    useEffect(() => {
        if (!app)
            return;
        let live = true;
        (async () => {
            let t = null;
            try {
                const p = (await call(FCM, 'checkPermissions')).receive;
                if (p === 'granted')
                    t = (await call(FCM, 'getToken')).token ?? null;
            }
            catch {
                t = null;
            }
            if (live) {
                setToken(t);
                await load(t);
            }
        })();
        return () => { live = false; };
    }, [app, load]);
    if (!app || !st)
        return null;
    const remember = (off) => { if (!offKey)
        return; try {
        if (off)
            localStorage.setItem(offKey, '1');
        else
            localStorage.removeItem(offKey);
    }
    catch { /* private mode */ } };
    async function turnOn() {
        setBusy(true);
        setMsg('');
        try {
            const p = (await call(FCM, 'requestPermissions')).receive;
            if (p !== 'granted') {
                setMsg(`Alerts are off in the phone settings. Open Settings, ${appName}, Notifications to allow them.`);
                return;
            }
            if (platform() === 'android')
                await call(FCM, 'createChannel', channel).catch(() => undefined);
            const t = (await call(FCM, 'getToken')).token ?? null;
            if (!t) {
                setMsg('This phone could not be set up for alerts. Try again in a moment.');
                return;
            }
            const r = await a.registerPush({ token: t, platform: platform() ?? 'android', device: platform() === 'ios' ? 'iPhone' : 'Android phone' });
            if (!r.ok) {
                setMsg(r.message ?? 'That did not work. Try again.');
                return;
            }
            remember(false);
            setToken(t);
            haptic('success');
            setMsg('Alerts are on for this phone.');
            await load(t);
        }
        catch {
            setMsg('That did not work. Try again.');
        }
        finally {
            setBusy(false);
        }
    }
    async function turnOff() {
        setBusy(true);
        setMsg('');
        remember(true);
        await a.unregisterPush({ token });
        await call(FCM, 'deleteToken').catch(() => undefined);
        setToken(null);
        setMsg('Alerts are off for this phone.');
        await load(null);
        setBusy(false);
    }
    async function toggle(t, on) {
        const next = on ? [...new Set([...st.topics, t])] : st.topics.filter((x) => x !== t);
        setSt({ ...st, topics: next, chosen: true });
        const r = await a.setPushTopics(next);
        if (!r.ok)
            setMsg(r.message ?? 'That did not save.');
    }
    return (_jsxs("section", { className: c.section, "aria-labelledby": "alerts-h", "data-testid": "app-alerts-card", children: [_jsx("h2", { id: "alerts-h", className: c.title, style: c.title ? undefined : { marginTop: 0 }, children: "Alerts on this phone" }), st.this_device ? (_jsxs(_Fragment, { children: [_jsx("ul", { className: c.list, children: st.all.map((t) => {
                            const w = topicLabel(st.role, t);
                            return (_jsx("li", { children: _jsxs("label", { className: c.label, children: [_jsx("input", { type: "checkbox", role: "switch", className: "switch", checked: st.topics.includes(t), onChange: (e) => void toggle(t, e.target.checked) }), " ", _jsxs("span", { children: [_jsx("strong", { children: w.label }), _jsx("br", {}), _jsx("span", { className: c.hint, children: w.hint })] })] }) }, t));
                        }) }), _jsxs("div", { className: c.buttons, children: [_jsx("button", { type: "button", className: c.ghost, disabled: busy, title: busy ? WAIT : undefined, onClick: async () => { const r = await a.testPush(); setMsg(r.n ? 'A test alert is on its way.' : 'No phone is set up for alerts yet.'); }, children: "Send a test alert" }), _jsx("button", { type: "button", className: c.ghost, disabled: busy, title: busy ? WAIT : undefined, onClick: () => void turnOff(), children: "Turn alerts off" })] })] })) : _jsxs(_Fragment, { children: [_jsx("p", { className: c.intro, children: intro }), _jsx("button", { ...primaryProps, type: "button", className: c.primary, disabled: busy, title: busy ? WAIT : undefined, onClick: () => void turnOn(), "data-testid": "app-alerts-on", children: "Turn alerts on" })] }), _jsx("p", { className: c.msg, role: "status", "aria-live": "polite", children: msg })] }));
}
