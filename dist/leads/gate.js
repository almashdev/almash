'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { count, known, leadsOptions, passed, post, remember, skipNow } from "./client.js";
import { formatPhone, phoneOf, photoLocked } from "./model.js";
// The phone box, on taps only: every photo stays in the page's HTML, so search engines and people without scripts miss nothing.
// A native modal dialog: Tab stays in it, Escape and Close leave it, and the focus goes back to what was pressed.
/** Asks for the number once and then runs `go`. `box` is drawn by the caller, beside its gallery or calendar. */
export function usePhoneBox() {
    const [open, setOpen] = useState(null);
    const from = useRef(null), busy = useRef(false);
    const ask = useCallback((kind, go, close) => {
        if (!leadsOptions().rules[kind] || passed())
            return go();
        if (busy.current)
            return;
        busy.current = true;
        from.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        void known().then((ok) => { busy.current = false; if (ok)
            return go(); setOpen({ kind, go, close }); count('shown', kind); });
    }, []);
    const end = (then) => { setOpen(null); requestAnimationFrame(() => { if (from.current?.isConnected)
        from.current.focus({ preventScroll: true }); }); then?.(); };
    return { ask, box: open ? _jsx(PhoneBox, { kind: open.kind, onGiven: () => { remember(); end(open.go); }, onSkip: () => { skipNow(); count('skipped', open.kind); end(open.go); }, onClose: () => { count('closed', open.kind); end(open.close); } }) : null };
}
/** For a gallery: `show(i, go)` runs go at once for a free photo, and after the box for the others. `locked(i)` marks them. */
export function usePhotoGate(total) {
    const { ask, box } = usePhoneBox(), [asks, setAsks] = useState(false);
    // known in the browser only, so the first render matches the server's
    useEffect(() => { const t = setTimeout(() => setAsks(!passed()), 0); return () => clearTimeout(t); }, [box]);
    const show = useCallback((i, go, close) => { if (photoLocked(i, total, leadsOptions().rules))
        ask('photos', go, close);
    else
        go(); }, [ask, total]);
    return { show, locked: (i) => asks && photoLocked(i, total, leadsOptions().rules), box };
}
function PhoneBox({ kind, onGiven, onSkip, onClose }) {
    const id = useId(), ref = useRef(null), { words: w, rules, signIn, privacy } = leadsOptions();
    const [phone, setPhone] = useState(''), [offers, setOffers] = useState(false), [bad, setBad] = useState(''), [busy, setBusy] = useState(false);
    useEffect(() => { const d = ref.current; if (d && !d.open)
        d.showModal(); d?.querySelector('input[type="tel"]')?.focus(); return () => d?.close(); }, []);
    const send = async (e) => {
        e.preventDefault();
        if (!phoneOf(phone)) {
            setBad(w.bad);
            ref.current?.querySelector('input[type="tel"]')?.focus();
            return;
        }
        setBusy(true);
        setBad('');
        try {
            const r = await post({ op: 'phone', kind, phone, offers }), a = (await r.json().catch(() => ({})));
            if (a.ok)
                return onGiven();
            setBad(a.message ?? w.failed);
        }
        catch {
            setBad(w.failed);
        }
        setBusy(false);
    };
    return (_jsx("dialog", { ref: ref, className: "akpb", "aria-labelledby": `${id}t`, "aria-describedby": `${id}w`, "data-ak-modal": true, "data-testid": "phone-box", onCancel: (e) => { e.preventDefault(); onClose(); }, onClick: (e) => { if (e.target === ref.current)
            onClose(); }, children: _jsxs("form", { className: "akpb-in", onSubmit: send, noValidate: true, children: [_jsx("button", { type: "button", className: "akpb-x", "aria-label": w.close, onClick: onClose, children: _jsx("svg", { viewBox: "0 0 24 24", width: "20", height: "20", "aria-hidden": "true", children: _jsx("path", { d: "M6 6l12 12M18 6L6 18", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round" }) }) }), _jsx("h2", { id: `${id}t`, children: w.title }), _jsx("p", { id: `${id}w`, children: w.why[kind] }), _jsxs("label", { className: "akpb-f", children: [_jsx("span", { children: w.label }), _jsx("input", { type: "tel", name: "phone", inputMode: "tel", autoComplete: "tel", placeholder: "(416) 555-0134", value: phone, onChange: (e) => { setPhone(formatPhone(e.target.value)); setBad(''); }, "aria-invalid": !!bad || undefined, "aria-describedby": `${id}e` })] }), _jsx("p", { id: `${id}e`, className: "akpb-bad", role: "alert", children: bad }), _jsxs("label", { className: "akpb-c", children: [_jsx("input", { type: "checkbox", name: "offers", checked: offers, onChange: (e) => setOffers(e.target.checked) }), _jsx("span", { children: w.offers })] }), _jsx("button", { className: "akpb-go", disabled: busy, "aria-busy": busy, children: w.send }), _jsxs("div", { className: "akpb-more", children: [_jsx("a", { href: `${signIn}?next=${encodeURIComponent(location.pathname + location.search)}`, rel: "nofollow", children: w.signIn }), rules.skip ? _jsx("button", { type: "button", onClick: onSkip, children: w.skip }) : null] }), _jsxs("p", { className: "akpb-s", children: [w.use, " ", _jsx("a", { href: privacy, target: "_blank", rel: "noopener", children: "Privacy" })] })] }) }));
}
