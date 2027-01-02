'use client';
import { jsxs as _jsxs, jsx as _jsx } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { useDrawn, useUploads, useUploadUser } from "./use.js";
/**
 * The one line, on every page, that says what is still on its way, and lists only what needs the person: a refused file or
 * a save that did not go through. Nothing on its way, nothing on the screen. Put it in the layout that stays while the
 * person moves about, with who is signed in: an opaque id, null when signed out, undefined when the page does not know.
 * `link` is the brand's own link part, so a tap does not load the whole page again.
 */
export function UploadTray({ box, user, onSaved, link }) {
    useUploads(box);
    const drawn = useDrawn();
    useUploadUser(box, user);
    const saved = useRef(onSaved);
    useEffect(() => { saved.current = onSaved; });
    useEffect(() => box.onSaved((g) => saved.current?.(g)), [box]);
    // a line that stays is put away by the person; it comes back when something needs them, or when all had gone and a new photo starts
    const [away, setAway] = useState(false);
    const w = box.words;
    const { going, refused, waiting, bad } = box.tray();
    const quiet = going.length + waiting.length > 0;
    useEffect(() => { if (!quiet)
        setAway(false); }, [quiet]);
    if (!drawn || (!going.length && !refused.length && !waiting.length && !bad.length))
        return null;
    if (away && !refused.length && !bad.length)
        return null;
    // tried more than twice and still not there: the line says that it goes on by itself, not that it is going
    const stuck = going.length > 0 && going.every((j) => j.tries > 2);
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    const line = [going.length ? offline ? `${w.tray(going.length)}: ${w.noConnection}.` : stuck ? w.stuck : `${w.tray(going.length)}.` : '', ...waiting.slice(0, 1).map((f) => `${w.saves(f.label)}.`)].filter(Boolean).join(' ');
    const cls = 'akup-btn akup-btn--sm';
    return (_jsxs("aside", { className: "akup-tray", "data-testid": "upload-tray", "data-ak-card": true, children: [_jsxs("div", { className: "akup-tray__row", children: [_jsxs("p", { role: "status", children: [line, waiting.length > 1 ? ` (+${waiting.length - 1})` : ''] }), quiet && !refused.length && !bad.length ? _jsx("button", { type: "button", className: cls, onClick: () => setAway(true), children: w.hide }) : null] }), refused.map((j) => (_jsxs("div", { className: "akup-tray__row", children: [_jsxs("p", { role: "alert", children: [_jsx("b", { children: j.name || w.photo(1) }), " ", j.error] }), _jsxs("div", { className: "akup-actions", children: [_jsx("button", { type: "button", className: cls, onClick: () => box.retry(j.id), children: w.retry }), _jsx("button", { type: "button", className: cls, onClick: () => box.remove(j.id), children: w.remove })] })] }, j.id))), bad.map((f) => {
                const lost = box.lost(f);
                return (_jsxs("div", { className: "akup-tray__row", children: [_jsxs("p", { role: "alert", children: [_jsxs("b", { children: [w.notSaved(f.label), "."] }), " ", lost ? w.lost(lost) : f.error] }), _jsxs("div", { className: "akup-actions", children: [link ? link(f.href, w.open, cls) : _jsx("a", { className: cls, href: f.href, children: w.open }), lost ? _jsx("button", { type: "button", className: cls, onClick: () => box.saveWithout(f.id), children: w.without })
                                    : _jsx("button", { type: "button", className: cls, onClick: () => box.retry(f.id), children: w.again }), _jsx("button", { type: "button", className: cls, onClick: () => { if (window.confirm(w.discardSure(f.label)))
                                        box.discard(f.id); }, children: w.discard })] })] }, f.id));
            })] }));
}
