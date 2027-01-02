'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { cloneElement, createContext, Fragment, isValidElement, useContext, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useSearchParams } from 'next/navigation';
import { LIST_SORT_LABEL, pickItems, rowAsked, rowOf } from "./model.js";
// Find, filter and sort above a staff list. <ListTools> holds the choice and draws the bar, <ListRows/> stands where the rows go
// (inside the business's own <tbody> or <ul>). The sort is kept per person on the server (SortPrefs in the staff layout), the
// filters on this device. What was typed is kept nowhere and nothing goes into the address: it can be a customer's name.
const FOLD = 50;
const Rows = createContext(null);
const Prefs = createContext(null);
/** Around the staff pages: `saved` is savedSorts(app.list_sorts(<person>)), read by the layout. */
export function SortPrefs({ saved, endpoint = '/api/list-sort', children }) {
    const [mine, setMine] = useState({});
    const value = useMemo(() => ({
        saved: { ...saved, ...mine },
        keep: (list, sort) => {
            setMine((m) => ({ ...m, [list]: sort }));
            void fetch(endpoint, { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ list, sort }) }).catch(() => undefined);
        }
    }), [saved, mine, endpoint]);
    return _jsxs(Prefs.Provider, { value: value, children: [_jsx(RowAsked, {}), children] });
}
const mark = (row) => {
    if (document.querySelector('[data-row-on]'))
        return; // the same row in two lists: the first one is where it is worked on
    for (let d = row.closest('details'); d; d = d.parentElement?.closest('details') ?? null)
        d.open = true;
    row.setAttribute('data-row-on', '');
    row.scrollIntoView({ block: 'center' });
};
const unmark = () => document.querySelectorAll('[data-row-on]').forEach((r) => r.removeAttribute('data-row-on'));
/** The line above the lists when an alert named a row (?on=<id>): the row is marked and in view, or, once the page is there and no
 *  list holds it, people read why. A page without ListTools puts data-row="<id>" on its rows; a layout without SortPrefs (a
 *  customer's portal) renders this itself. */
export function RowAsked() {
    const id = rowAsked(useSearchParams()?.toString() ?? '');
    const [gone, setGone] = useState(null);
    useEffect(() => {
        if (!id)
            return undefined;
        let tries = 0;
        const look = () => {
            const own = [...document.querySelectorAll('[data-row]')].find((r) => r.dataset.row === id);
            if (own)
                mark(own);
            if (own || document.querySelector('[data-row-on]')) {
                setGone(null);
                clearInterval(timer);
                return;
            }
            tries += 1;
            if (tries === 6)
                setGone(id); // a slow page may still bring it, so it goes on looking
            if (tries > 60)
                clearInterval(timer);
        };
        const timer = setInterval(look, 500);
        look();
        return () => { clearInterval(timer); unmark(); };
    }, [id]);
    return id && gone === id ? _jsx("p", { className: "lt__gone", role: "status", "data-testid": "row-gone", children: "What this alert was about is no longer in the list below: it was finished or changed since." }) : null;
}
const KEY = 'lf:';
const listeners = new Set();
const listen = (f) => { listeners.add(f); window.addEventListener('storage', f); return () => { listeners.delete(f); window.removeEventListener('storage', f); }; };
// kept here too, so a browser that blocks storage still filters
const memory = new Map();
const readKept = (id) => { try {
    return localStorage.getItem(KEY + id) ?? memory.get(id) ?? '';
}
catch {
    return memory.get(id) ?? '';
} };
const keep = (id, v) => {
    const s = Object.keys(v).length ? JSON.stringify(v) : '';
    memory.set(id, s);
    try {
        if (s)
            localStorage.setItem(KEY + id, s);
        else
            localStorage.removeItem(KEY + id);
    }
    catch { /* storage blocked */ }
    listeners.forEach((f) => f());
};
const parse = (s) => {
    try {
        const v = JSON.parse(s || '{}');
        return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter((e) => typeof e[1] === 'string')) : {};
    }
    catch {
        return {};
    }
};
export function ListTools({ data, children }) {
    const { id, items, filters, sorts, def, find, cap, capGuess } = data;
    const tools = data.tools && (find || filters.length > 0 || sorts.length > 1);
    const prefs = useContext(Prefs);
    const uid = useId();
    const [q, setQ] = useState('');
    // words typed while the page was still loading (a slow phone) filter too
    const typed = useRef(null);
    useEffect(() => { if (typed.current?.value)
        setQ(typed.current.value); }, []);
    const [here, setHere] = useState(null);
    const [open, setOpen] = useState(false);
    const kept = useSyncExternalStore(listen, () => readKept(id), () => '');
    const picked = useMemo(() => Object.fromEntries(Object.entries(parse(kept)).filter(([n, v]) => filters.some((f) => f.name === n && f.options.includes(v)))), [kept, filters]);
    const ask = here ?? prefs?.saved[id];
    const sort = ask && sorts.includes(ask) ? ask : def;
    const found = useMemo(() => (tools ? pickItems(data, q, picked, sort) : items), [data, tools, items, q, picked, sort]);
    const narrowed = tools && (q.trim() !== '' || Object.keys(picked).length > 0);
    // the row an alert is about comes first, whatever the filters kept on this device say
    const asked = rowAsked(useSearchParams()?.toString() ?? '');
    const on = useMemo(() => rowOf(items, asked), [items, asked]);
    const fold = tools && !open && found.length > FOLD + 10 ? found.slice(0, FOLD) : found;
    const rows = useMemo(() => (on ? [on, ...fold.filter((i) => i !== on)] : fold), [on, fold]);
    // a row with a form in it is only hidden, so what was typed there is still in it when the row comes back
    const shown = useMemo(() => { const on = new Set(rows); return { rows, away: items.filter((i) => i.stay && !on.has(i)) }; }, [rows, items]);
    // Show more goes away when it is pressed: the keyboard goes on at the first row it brought
    const box = useRef(null);
    useEffect(() => { if (open)
        box.current?.querySelectorAll('tbody > tr, ul > li, ol > li')[FOLD]?.querySelector('a[href], button, summary, input, select')?.focus(); }, [open]);
    // a link to one row (#id) that is folded away opens the list
    useEffect(() => { const to = window.location.hash.slice(1); if (to && !document.getElementById(to))
        setOpen(true); }, []);
    useEffect(() => { const row = on && box.current?.querySelector('tbody > tr, ul > li, ol > li'); if (row)
        mark(row); }, [on]);
    const clear = () => { setQ(''); keep(id, {}); };
    const pick = (name, v) => { const next = { ...picked }; if (v)
        next[name] = v;
    else
        delete next[name]; keep(id, next); };
    const count = (at, v) => items.reduce((n, i) => n + (i.f[at] === v ? 1 : 0), 0);
    return (_jsxs("div", { className: "lt", "data-list": id, ref: box, children: [tools && (_jsxs("div", { className: "lt__bar", role: "search", "aria-label": "This list", children: [find && _jsxs("label", { className: "lt__find", htmlFor: `${uid}q`, children: [_jsx("span", { className: "lt__sr", children: "Find in this list" }), _jsx("input", { ref: typed, id: `${uid}q`, type: "search", value: q, onChange: (e) => setQ(e.target.value), placeholder: "Find in this list", maxLength: 60, autoComplete: "off", "data-testid": "list-find" })] }), filters.map((f, at) => (_jsxs("label", { className: "lt__pick", "data-on": picked[f.name] ? '' : undefined, children: [_jsx("span", { className: "lt__sr", children: f.name }), _jsxs("select", { value: picked[f.name] ?? '', onChange: (e) => pick(f.name, e.target.value), "data-testid": "list-filter", children: [_jsxs("option", { value: "", children: [f.name, ": all"] }), f.options.map((v) => _jsxs("option", { value: v, children: [v, " (", count(at, v), ")"] }, v))] })] }, f.name))), sorts.length > 1 && (_jsxs("label", { className: "lt__pick", children: [_jsx("span", { className: "lt__sr", children: "Sort" }), _jsx("select", { value: sort, onChange: (e) => { const s = e.target.value; setHere(s); prefs?.keep(id, s); }, "data-testid": "list-sort", children: sorts.map((s) => _jsx("option", { value: s, children: LIST_SORT_LABEL[s] }, s)) })] })), _jsxs("p", { className: "lt__n", role: "status", "data-testid": "list-count", children: [narrowed ? (found.length ? `${found.length} of ${items.length}` : 'Nothing matches') : cap ? (capGuess ? `${items.length} loaded, there may be more` : `The first ${items.length} are loaded`) : `${items.length} in this list`, narrowed && cap ? (capGuess ? ' loaded, there may be more' : `. Only the first ${items.length} are loaded`) : '', narrowed && _jsx("button", { type: "button", className: "lt__link", onClick: clear, "data-testid": "list-clear", children: "Show all" })] })] })), _jsx(Rows.Provider, { value: shown, children: children }), fold.length < found.length && _jsx("p", { className: "lt__more", children: _jsxs("button", { type: "button", className: "lt__link", onClick: () => setOpen(true), "data-testid": "list-more", children: ["Show ", found.length - fold.length, " more"] }) })] }));
}
/** The rows, where the business's table or list has them. */
export function ListRows() {
    const r = useContext(Rows);
    if (!r)
        return null;
    return _jsx(_Fragment, { children: [...r.rows.map((i) => _jsx(Fragment, { children: i.node }, i.k)),
            ...r.away.map((i) => (isValidElement(i.node) ? _jsx(Fragment, { children: cloneElement(i.node, { hidden: true }) }, i.k) : null))] });
}
