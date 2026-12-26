'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { addRecent, rankItems, readRecent } from "./rank.js";
const loads = new Map();
function loadIndex(url) {
    let p = loads.get(url);
    if (!p) {
        p = fetch(url, { credentials: 'omit' }).then((r) => (r.ok ? r.json() : { items: [] }))
            .then((j) => (Array.isArray(j.items) ? j.items : []))
            .catch(() => { loads.delete(url); return []; });
        loads.set(url, p);
    }
    return p;
}
export function SiteSearch({ brand, groups, order, indexUrl = '/api/search/index', mineUrl, navigate, placeholder = 'A page, a product, a number', hint }) {
    const dlg = useRef(null);
    const input = useRef(null);
    const idp = useId().replace(/[^\w-]/g, '');
    const [items, setItems] = useState([]);
    const [q, setQ] = useState('');
    const [at, setAt] = useState(0);
    const [records, setRecords] = useState(null);
    const [busy, setBusy] = useState(false);
    const signedOut = useRef(false);
    const [recent, setRecent] = useState([]);
    const seq = order ?? Object.keys(groups);
    const open = () => {
        setQ('');
        setAt(0);
        setRecords(null);
        try {
            setRecent(readRecent(localStorage.getItem('aksr-recent')));
        }
        catch { /* private mode */ }
        if (!dlg.current?.open)
            dlg.current?.showModal();
        requestAnimationFrame(() => input.current?.focus());
        void loadIndex(indexUrl).then(setItems);
    };
    const close = () => dlg.current?.close();
    useEffect(() => {
        const typing = (t) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
        const on = (e) => {
            if (dlg.current?.open)
                return;
            const k = (e.key ?? '').toLowerCase(); // autofill fires keydown with no key
            if ((e.metaKey || e.ctrlKey) && !e.altKey && k === 'k') {
                if (document.querySelector('[data-testid="admin-jump"]'))
                    return;
                e.preventDefault();
                open();
                return;
            }
            if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !typing(e.target)) {
                if (document.querySelector('[data-shortcut="/"]'))
                    return;
                e.preventDefault();
                open();
            }
        };
        window.addEventListener('keydown', on);
        return () => window.removeEventListener('keydown', on);
    });
    useEffect(() => {
        const term = q.trim();
        if (!mineUrl || term.length < 2 || signedOut.current)
            return;
        let live = true;
        const t = window.setTimeout(() => {
            setBusy(true);
            fetch(`${mineUrl}?q=${encodeURIComponent(term)}`, { credentials: 'same-origin', cache: 'no-store' })
                .then((r) => r.json())
                .then((j) => {
                if (!live)
                    return;
                if (j.signedIn === false) {
                    signedOut.current = true;
                    setRecords(null);
                    return;
                }
                setRecords({ q: term, groups: Array.isArray(j.groups) ? j.groups : [], message: j.message });
            })
                .catch(() => undefined)
                .finally(() => { if (live)
                setBusy(false); });
        }, 220);
        return () => { live = false; window.clearTimeout(t); };
    }, [q, mineUrl]);
    const options = useMemo(() => {
        const term = q.trim();
        if (!term)
            return recent.map((r) => ({ ...r, key: `h-${r.href}`, group: 'Recent' }));
        const out = [];
        if (records && records.q === term) {
            for (const g of records.groups)
                for (const r of g.rows.slice(0, 6))
                    out.push({ key: `r-${g.key}-${r.href}`, label: r.title, sub: r.sub, href: r.href, group: g.label });
        }
        const found = rankItems(items, term, 24);
        for (const g of seq)
            for (const it of found.filter((x) => x.g === g).slice(0, 6))
                out.push({ key: `i-${it.h}-${it.t}`, label: it.t, sub: it.s, href: it.h, group: groups[g] ?? g });
        return out;
    }, [q, items, records, recent, groups, seq]);
    const go = (o) => {
        if (!o.key.startsWith('r-')) {
            try {
                localStorage.setItem('aksr-recent', JSON.stringify(addRecent(recent, { label: o.label, sub: o.sub, href: o.href })));
            }
            catch { /* private mode */ }
        }
        close();
        if (navigate)
            navigate(o.href);
        else
            window.location.assign(o.href);
    };
    const onKey = (e) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setAt((a) => Math.min(options.length - 1, a + 1));
        }
        else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setAt((a) => Math.max(0, a - 1));
        }
        else if (e.key === 'Enter') {
            e.preventDefault();
            const o = options[at];
            if (o)
                go(o);
        }
    };
    useEffect(() => { document.getElementById(`${idp}-o${at}`)?.scrollIntoView({ block: 'nearest' }); }, [at, idp]);
    const list = `${idp}-list`;
    const icon = (n) => (_jsx("svg", { viewBox: "0 0 20 20", width: n, height: n, "aria-hidden": "true", fill: "none", stroke: "currentColor", strokeWidth: "1.9", strokeLinecap: "round", children: _jsx("path", { d: "M8.5 3a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM12.5 12.5 17 17" }) }));
    return (_jsxs(_Fragment, { children: [_jsxs("button", { type: "button", className: "aksr-btn", onClick: open, "aria-label": "Search", "aria-haspopup": "dialog", "aria-keyshortcuts": "/ Control+K Meta+K", "data-testid": "site-search", children: [icon(18), _jsx("span", { className: "aksr-btn__label", children: "Search" }), _jsx("kbd", { className: "aksr-btn__kbd", "aria-hidden": "true", children: "/" })] }), _jsx("dialog", { ref: dlg, className: "aksr", "aria-labelledby": `${idp}-t`, "data-testid": "site-search-dialog", onClick: (e) => { if (e.target === dlg.current)
                    close(); }, children: _jsxs("div", { className: "aksr__panel", children: [_jsxs("h2", { className: "aksr__vh", id: `${idp}-t`, children: ["Search ", brand] }), _jsxs("div", { className: "aksr__field", children: [icon(20), _jsxs("label", { className: "aksr__vh", htmlFor: `${idp}-q`, children: ["Search ", brand] }), _jsx("input", { ref: input, id: `${idp}-q`, className: "aksr__input", type: "search", role: "combobox", "aria-expanded": options.length > 0, "aria-controls": list, "aria-autocomplete": "list", "aria-activedescendant": options[at] ? `${idp}-o${at}` : undefined, autoComplete: "off", spellCheck: false, enterKeyHint: "go", placeholder: placeholder, value: q, onChange: (e) => { setQ(e.target.value); setAt(0); }, onKeyDown: onKey, "data-testid": "site-search-input" }), _jsx("button", { type: "button", className: "aksr__close", onClick: close, "aria-label": "Esc, close the search", children: "Esc" })] }), _jsx("ul", { className: "aksr__list", id: list, role: "listbox", "aria-label": "Results", "data-testid": "site-search-results", children: options.map((o, i) => {
                                const head = o.group !== options[i - 1]?.group ? o.group : null;
                                return (_jsxs("li", { id: `${idp}-o${i}`, role: "option", "aria-selected": i === at, className: `aksr__opt${i === at ? ' is-on' : ''}${head ? ' aksr__opt--first' : ''}`, "data-group": head ?? undefined, onMouseEnter: () => setAt(i), onClick: () => go(o), children: [_jsx("span", { className: "aksr__label", children: o.label }), o.sub && _jsx("span", { className: "aksr__sub", children: o.sub })] }, o.key));
                            }) }), _jsx("p", { className: "aksr__foot", role: "status", "aria-live": "polite", children: !q.trim() ? (hint ?? 'Pages and help. Signed in, your own records too.')
                                : busy && !options.length ? 'Searching'
                                    : records?.message ?? (!options.length ? `Nothing matches "${q.trim()}". Try fewer letters or another word.` : `${options.length} found`) })] }) })] }));
}
