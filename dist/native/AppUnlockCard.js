'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { authenticate, biometry, haptic, prefGet, prefSet } from "./bridge.js";
export function AppUnlockCard({ appName, unlockKey, androidTitle, classes: c, titleBlock }) {
    const [bio, setBio] = useState(null);
    const [on, setOn] = useState(false);
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState(null);
    useEffect(() => {
        let live = true;
        (async () => {
            const b = await biometry();
            const v = await prefGet(unlockKey);
            if (live) {
                setBio(b);
                setOn(v === '1');
            }
        })();
        return () => { live = false; };
    }, [unlockKey]);
    if (!bio)
        return null;
    const toggle = async (next) => {
        setBusy(true);
        setMsg(null);
        try {
            if (next && !(await authenticate(`Use ${bio.label} to open ${appName}`, androidTitle ?? `Unlock ${appName}`))) {
                setMsg(`${bio.label} did not confirm. Unlock stays off.`);
                return;
            }
            await prefSet(unlockKey, next ? '1' : null);
            setOn(next);
            haptic(next ? 'success' : 'light');
            setMsg(next ? `On. ${appName} asks for ${bio.label} when it opens.` : 'Off.');
        }
        finally {
            setBusy(false);
        }
    };
    return (_jsxs("section", { className: c.section, "aria-labelledby": "au-title", "data-testid": "app-unlock-card", children: [_jsx("h2", { id: "au-title", className: c.title, style: c.title ? undefined : { marginTop: 0 }, children: "App lock" }), _jsxs("label", { className: c.label, children: [_jsx("input", { type: "checkbox", role: "switch", className: c.input ?? 'switch', checked: on, disabled: busy, onChange: (e) => void toggle(e.target.checked), "data-testid": "app-unlock-switch" }), titleBlock
                        ? _jsxs("span", { children: [_jsxs("span", { className: "font-medium block", children: ["Unlock with ", bio.label] }), _jsx("span", { className: c.text, children: "Asked when the app opens and after 5 minutes away. On this phone only." })] })
                        : _jsxs("span", { children: [_jsxs("strong", { children: ["Unlock with ", bio.label] }), _jsx("br", {}), _jsx("span", { className: c.text, children: "Asked when the app opens and after 5 minutes away. On this phone only." })] })] }), msg && _jsx("p", { className: c.msg, role: "status", children: msg })] }));
}
