'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useId, useRef } from 'react';
import { prettyDate } from "./notes.js";
// The menu link and the pop-up (from the reference build's whats-new, brand-neutral). The pop-up is a native modal dialog:
// the page behind is inert, Tab stays inside, Esc closes it and focus returns. It opens by itself once (autoOpen) and calls
// `onSeen(release)` the moment it opens so the brand records it; the link opens it again at any time.
export function WhatsNew({ release, date, summary, items, autoOpen, onSeen, className = 'aknew-link', okClass = 'aknew__ok' }) {
    const ref = useRef(null);
    const title = useId();
    const open = () => { const d = ref.current; if (d && !d.open)
        d.showModal(); };
    const close = () => ref.current?.close();
    useEffect(() => {
        if (!autoOpen)
            return;
        open();
        void Promise.resolve(onSeen(release)).catch(() => undefined);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [autoOpen, release]);
    return (_jsxs(_Fragment, { children: [_jsx("button", { type: "button", className: className, onClick: open, "data-testid": "whats-new-link", children: "What's new" }), _jsx("dialog", { ref: ref, className: "aknew", "aria-labelledby": title, "data-testid": "whats-new", "data-release": release, onClick: (e) => { if (e.target === ref.current)
                    close(); }, children: _jsxs("div", { className: "aknew__card", children: [_jsx("p", { className: "aknew__kicker", children: prettyDate(date) }), _jsx("h2", { id: title, className: "aknew__title", children: "What's new" }), _jsx("p", { className: "aknew__summary", children: summary }), _jsx("ul", { className: "aknew__list", children: items.map((t, i) => _jsx("li", { children: t }, i)) }), _jsx("div", { className: "aknew__actions", children: _jsx("button", { type: "button", className: okClass, onClick: close, "data-testid": "whats-new-dismiss", autoFocus: true, children: "Got it" }) })] }) })] }));
}
