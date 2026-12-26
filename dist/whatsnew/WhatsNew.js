'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { Fragment, useEffect, useId, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { atEnd, markSeen, mustWait, prettyDate } from "./notes.js";
// The menu link and the pop-up (from the reference build's whats-new, brand-neutral). The pop-up is a native modal dialog:
// the page behind is inert, Tab stays inside and focus returns. With autoOpen it opens by itself and stays until the person
// has scrolled to the end: before that the button is off and Esc, the back gesture and the backdrop do nothing (REQ-127).
// `onSeen(release)` runs for every note shown when the person dismisses it, so a page left before that shows it again.
// `onSeenAll(releases)` replaces those calls with one: queued server actions are lost when the person opens another page.
// The link opens it again at any time, with nothing to scroll first.
// On a page where something is under way (mustWait, and the business's own `waitOn` pages) it does not open by itself, and one that
// is open leaves without counting as seen: it comes back on the next page (REQ-112).
export function WhatsNew({ release, date, summary, items, older = [], autoOpen: unseen, waitOn, onSeen, onSeenAll, className = 'aknew-link', okClass = 'aknew__ok' }) {
    const autoOpen = !mustWait(usePathname() ?? '/', waitOn) && unseen;
    const own = useRef(false);
    const ref = useRef(null);
    const body = useRef(null);
    const heading = useRef(null);
    const title = useId(), hint = useId();
    const notes = [{ release, date, summary, items }, ...older];
    const key = notes.map((n) => n.release).join(' ');
    // which set of notes was read to the end, and which was dismissed
    const [read, setRead] = useState('');
    const [done, setDone] = useState('');
    const locked = autoOpen && done !== key && read !== key;
    const measure = () => { if (body.current && atEnd(body.current))
        setRead(key); };
    const open = () => { const d = ref.current; if (d && !d.open) {
        d.showModal();
        heading.current?.focus();
        measure();
    } };
    const close = () => { if (!locked)
        ref.current?.close(); };
    // a browser may close a dialog without asking (a second Esc, the back gesture): open it again until the end was reached
    const closed = () => {
        if (locked) {
            open();
            return;
        }
        if (!autoOpen || done === key)
            return;
        setDone(key);
        markSeen(notes.map((n) => n.release), onSeen, onSeenAll);
    };
    useEffect(() => {
        if (autoOpen) {
            open();
            own.current = true;
        }
        else if (own.current) {
            own.current = false;
            ref.current?.close();
        }
        // the window or the text size may change so that everything fits
        const ro = new ResizeObserver(measure);
        if (body.current)
            ro.observe(body.current);
        return () => ro.disconnect();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [autoOpen, key]);
    return (_jsxs(_Fragment, { children: [_jsx("button", { type: "button", className: className, onClick: open, "data-testid": "whats-new-link", children: "What's new" }), _jsx("dialog", { ref: ref, className: "aknew", "aria-labelledby": title, "data-testid": "whats-new", "data-release": release, onKeyDown: (e) => { if (e.key === 'Escape' && locked)
                    e.preventDefault(); }, onCancel: (e) => { if (locked)
                    e.preventDefault(); }, onClose: closed, onClick: (e) => { if (e.target === ref.current)
                    close(); }, children: _jsxs("div", { className: "aknew__card", children: [_jsxs("div", { ref: body, className: "aknew__body", onScroll: measure, tabIndex: 0, role: "region", "aria-labelledby": title, "data-testid": "whats-new-body", children: [_jsx("h2", { ref: heading, id: title, className: "aknew__title", tabIndex: -1, children: "What's new" }), notes.map((n) => (_jsxs(Fragment, { children: [_jsx("p", { className: "aknew__kicker", children: prettyDate(n.date) }), _jsx("p", { className: "aknew__summary", children: n.summary }), _jsx("ul", { className: "aknew__list", children: n.items.map((t, i) => _jsx("li", { children: t }, i)) })] }, n.release)))] }), _jsxs("div", { className: "aknew__actions", children: [locked && _jsx("p", { id: hint, className: "aknew__hint", children: "Scroll to the end to continue." }), _jsx("button", { type: "button", className: okClass, onClick: close, disabled: locked, "aria-describedby": locked ? hint : undefined, "data-testid": "whats-new-dismiss", children: "Got it" })] })] }) })] }));
}
