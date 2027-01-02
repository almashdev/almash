'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { nudgeAllowed, nudgeButton, nudgeCovers, nudgeWait } from "./nudge-plan.js";
// The bubble beside the chat button: one line about the page, with "Chat" and "No thanks". `off` while the chat is open or a conversation
// exists. It waits while a dialog (a game, a form) or the cookie bar is open, while the visitor types, while the tab is hidden and while it would lie over a
// field, the button that sends a form or a button of the page (also a link that looks like one); a line that comes to lie over a field or a send button, or a field in use, takes it away.
// A line that comes to lie over a button of the page hides until the button is free again. An automated browser sees it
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
const FIELD = 'input:not([type="hidden"]), textarea, select, [contenteditable="true"]';
const busy = () => document.hidden || !!document.querySelector('[role="dialog"], dialog[open], [data-ak-modal], .ckbar') || !!document.activeElement?.matches(FIELD);
const inTheWay = (el) => nudgeCovers(el.getBoundingClientRect(), [...document.querySelectorAll(`${FIELD}, button[type="submit"], form button:not([type="button"])`)].map((x) => x.getBoundingClientRect()));
// before the line shows it waits for room; once shown it hides while a button is under it
const overButton = (el) => { const b = el.getBoundingClientRect(); return [...document.querySelectorAll('main a[href], main button')].some((x) => { const r = x.getBoundingClientRect(), c = getComputedStyle(x); return nudgeCovers(b, [r]) && nudgeButton(r.height, c.backgroundColor, parseFloat(c.borderTopWidth)); }); };
export function ChatNudge({ name, path, lines, off, onChat }) {
    const [said, setSaid] = useState(null);
    const line = said?.text ?? null;
    const box = useRef(null);
    const now = useRef(lines);
    now.current = lines;
    const any = !!lines?.length;
    const next = useRef(null);
    useEffect(() => {
        setSaid(null);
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
                again();
                return;
            }
            const v = read(), all = now.current ?? [];
            if (v.done || !all.length)
                return;
            setSaid({ text: all[v.n % all.length] });
        };
        const again = () => { clearTimeout(t); t = setTimeout(show, test() ?? 10_000); };
        next.current = { plan, again };
        plan();
        return () => { next.current = null; clearTimeout(t); };
    }, [off, any, path]);
    // measured before it is painted: a line without room is not shown and not counted
    useLayoutEffect(() => {
        const el = box.current?.firstElementChild;
        if (!said || !el)
            return;
        if (inTheWay(el) || overButton(el)) {
            setSaid(null);
            next.current?.again();
            return;
        }
        const v = read();
        save({ ...v, n: v.n + 1, last: Date.now() });
        next.current?.plan();
        let frame = 0;
        // back only on the half second, so it does not blink while the page moves
        const look = (back) => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => { if (inTheWay(el))
            setSaid(null);
        else if (overButton(el) && !el.contains(document.activeElement))
            el.setAttribute('data-hid', '');
        else if (back)
            el.removeAttribute('data-hid'); }); };
        const typing = (e) => { if (e.target?.matches?.(FIELD))
            setSaid(null); };
        const every = setInterval(look, 500, true); // the cookie note closes, a page grows: the bubble or the field moves without a scroll
        const moved = () => look(false);
        addEventListener('scroll', moved, { passive: true, capture: true });
        addEventListener('resize', moved);
        addEventListener('focusin', typing);
        return () => { clearInterval(every); cancelAnimationFrame(frame); removeEventListener('scroll', moved, { capture: true }); removeEventListener('resize', moved); removeEventListener('focusin', typing); };
    }, [said]);
    if (off)
        return null;
    const end = () => { save({ ...read(), done: true }); setSaid(null); };
    // the region stays on the page, so a screen reader hears the line when it comes
    return (_jsx("div", { role: "status", ref: box, children: line && (_jsxs("div", { className: "akch-nudge", "data-testid": "chat-nudge", children: [_jsxs("p", { children: [_jsx("b", { children: name }), " ", line] }), _jsxs("div", { children: [_jsx("button", { type: "button", onClick: () => { const text = line; end(); onChat(text); }, children: "Chat" }), _jsx("button", { type: "button", className: "akch-nudge__no", onClick: () => { const launch = box.current?.parentElement?.querySelector('[data-ak-launch], .akch-launch'); end(); launch?.focus(); }, children: "No thanks" })] })] })) }));
}
