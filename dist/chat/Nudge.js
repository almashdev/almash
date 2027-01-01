'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { nudgeAllowed, nudgeWait } from "./nudge-plan.js";
// The bubble beside the chat button: one line about the page, with "Chat" and "No thanks". `off` while the chat is open or a conversation
// exists. It waits while a dialog (a game, a form) is open, while the visitor types and while the tab is hidden. An automated browser sees it
// only when a test asks: localStorage ak_nudge_test = the seconds of every wait.
const KEY = 'ak_nudge';
const read = () => {
    try {
        const v = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
        if (v && v.start > 0)
            return v;
    }
    catch { /* private mode */ }
    const v = { start: Date.now(), n: 0, last: 0 };
    save(v);
    return v;
};
const save = (v) => { try {
    sessionStorage.setItem(KEY, JSON.stringify(v));
}
catch { /* private mode: no second line is planned */ } };
const kept = () => { try {
    return sessionStorage.getItem(KEY) !== null;
}
catch {
    return false;
} };
const test = () => { try {
    return Number(localStorage.getItem('ak_nudge_test')) * 1000 || null;
}
catch {
    return null;
} };
const busy = () => document.hidden || !!document.querySelector('[role="dialog"], dialog[open], [data-ak-modal]') || !!document.activeElement?.matches('input, textarea, select, [contenteditable="true"]');
export function ChatNudge({ name, path, lines, off, onChat }) {
    const [line, setLine] = useState(null);
    const box = useRef(null);
    const now = useRef(lines);
    now.current = lines;
    const any = !!lines?.length;
    useEffect(() => {
        setLine(null);
        if (off && kept())
            save({ ...read(), done: true }); // they opened the chat themselves
        if (off || !any || !nudgeAllowed(path) || (navigator.webdriver && !test()))
            return;
        let t;
        const plan = () => {
            const v = read(), wait = kept() ? nudgeWait(v, Date.now()) : null;
            if (wait === null)
                return;
            t = setTimeout(show, test() ?? Math.max(wait, 1000));
        };
        const show = () => {
            if (busy()) {
                t = setTimeout(show, test() ?? 10_000);
                return;
            }
            const v = read(), all = now.current ?? [];
            if (v.done || !all.length)
                return;
            save({ ...v, n: v.n + 1, last: Date.now() });
            setLine(all[v.n % all.length]);
            plan();
        };
        plan();
        return () => clearTimeout(t);
    }, [off, any, path]);
    if (off)
        return null;
    const end = () => { save({ ...read(), done: true }); setLine(null); };
    // the region stays on the page, so a screen reader hears the line when it comes
    return (_jsx("div", { role: "status", ref: box, children: line && (_jsxs("div", { className: "akch-nudge", "data-testid": "chat-nudge", children: [_jsxs("p", { children: [_jsx("b", { children: name }), " ", line] }), _jsxs("div", { children: [_jsx("button", { type: "button", onClick: () => { const said = line; end(); onChat(said); }, children: "Chat" }), _jsx("button", { type: "button", className: "akch-nudge__no", onClick: () => { const next = box.current?.parentElement?.querySelector('[data-ak-launch], .akch-launch'); end(); next?.focus(); }, children: "No thanks" })] })] })) }));
}
