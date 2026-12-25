'use client';
import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import Link from "../ui/Link.js";
import { change, choose, chosen, cleared, count, hrefOf, inUse, isOn, live, OPEN, pageList, toggle, untoldLine } from "./logic.js";
const SHOWN = 7;
/** One list with its filters: a row of categories, a panel at the side (a sheet on a phone), the filters in use, the order and
 *  the pages. Everything is a link or a plain form, so it works before the script; with it, a change applies at once. */
export function Browse({ path, filters, state, sorts, total, page, pages, noun, note, children }) {
    const router = useRouter();
    const [busy, start] = useTransition();
    const [open, setOpen] = useState(false);
    const [all, setAll] = useState([]);
    const panel = useRef(null), button = useRef(null);
    const go = (s) => start(() => router.push(hrefOf(path, s), { scroll: false }));
    const set = (patch) => go(change(state, patch));
    const lead = filters.find((f) => f.kind === 'one' && !!f.lead);
    const rest = filters.filter((f) => f !== lead), used = inUse(rest, state), leads = lead ? live(lead.options, chosen(state, lead.key)) : [];
    useEffect(() => {
        if (!open)
            return;
        const back = button.current, body = document.body.style;
        body.overflow = 'hidden';
        panel.current?.querySelector('button')?.focus();
        return () => { body.overflow = ''; back?.focus(); };
    }, [open]);
    // on a narrow screen the chosen category may stand outside the row: bring it in, moving the row only
    const row = useRef(null), kind = lead ? state[lead.key] ?? '' : '';
    useEffect(() => { const el = row.current, on = el?.querySelector('[aria-current]'); if (el && on)
        el.scrollLeft = on.offsetLeft - el.offsetLeft - (el.clientWidth - on.offsetWidth) / 2; }, [kind]);
    const keys = (e) => {
        if (!open)
            return;
        if (e.key === 'Escape') {
            e.stopPropagation();
            setOpen(false);
        }
        if (e.key !== 'Tab')
            return;
        const f = [...panel.current.querySelectorAll('button, input, select, a[href]')].filter((x) => x.offsetParent), first = f[0], last = f.at(-1);
        if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last?.focus();
        }
        else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first?.focus();
        }
    };
    // a typed value applies when it is done: Enter, or leaving the field
    const typed = (key) => ({ name: key, defaultValue: state[key] ?? '', key: `${key}:${state[key] ?? ''}`, onBlur: (e) => { const v = e.target.value.trim(); if (v !== (state[key] ?? ''))
            set({ [key]: v }); } });
    const named = (o) => _jsxs(_Fragment, { children: [o.label, o.n !== undefined && _jsx("span", { className: "bw__n", children: o.n.toLocaleString('en-CA') })] });
    const field = (f) => {
        const untold = 'untold' in f && f.untold ? (isOn(f, state)
            ? _jsxs("label", { className: "bw__tick bw__untold", children: [_jsx("input", { type: "checkbox", name: OPEN, value: f.key, checked: chosen(state, OPEN).includes(f.key), onChange: () => go(toggle(state, OPEN, f.key)) }), _jsx("span", { children: untoldLine(f.untold, true) })] })
            : _jsx("p", { className: "bw__hint", children: untoldLine(f.untold, false) })) : null;
        if (f.kind === 'one')
            return (_jsxs("label", { className: "bw__field", children: [_jsx("span", { className: "bw__label", children: f.label }), _jsxs("select", { name: f.key, value: state[f.key] ?? '', onChange: (e) => go(choose(f, state, e.target.value)), children: [_jsx("option", { value: "", children: f.any }), live(f.options, chosen(state, f.key)).map((o) => _jsxs("option", { value: o.value, children: [o.label, o.n !== undefined ? ` (${o.n.toLocaleString('en-CA')})` : ''] }, o.value))] }), untold] }, f.key));
        if (f.kind === 'many') {
            const on = chosen(state, f.key), shown = live(f.options, on), whole = all.includes(f.key);
            if (!shown.length)
                return null;
            return (_jsxs("fieldset", { className: "bw__field", children: [_jsx("legend", { className: "bw__label", children: f.label }), shown.map((o, i) => _jsxs("label", { className: "bw__tick", hidden: !whole && i >= SHOWN && !on.includes(o.value), children: [_jsx("input", { type: "checkbox", name: f.key, value: o.value, checked: on.includes(o.value), onChange: () => go(toggle(state, f.key, o.value)) }), _jsx("span", { children: named(o) })] }, o.value)), shown.length > SHOWN && _jsx("button", { type: "button", className: "bw__more", "aria-expanded": whole, onClick: () => setAll(whole ? all.filter((k) => k !== f.key) : [...all, f.key]), children: whole ? 'Show fewer' : `Show all ${shown.length}` }), untold] }, f.key));
        }
        if (f.kind === 'flag')
            return _jsxs("label", { className: "bw__tick bw__field", children: [_jsx("input", { type: "checkbox", name: f.key, value: "1", checked: state[f.key] === '1', onChange: () => set({ [f.key]: state[f.key] === '1' ? '' : '1' }) }), _jsxs("span", { children: [f.label, f.n !== undefined && _jsx("span", { className: "bw__n", children: f.n.toLocaleString('en-CA') })] })] }, f.key);
        if (f.kind === 'text')
            return _jsxs("label", { className: "bw__field", children: [_jsx("span", { className: "bw__label", children: f.label }), _jsx("input", { type: "search", maxLength: 80, ...typed(f.key) })] }, f.key);
        const dates = f.kind === 'dates';
        return (_jsxs("fieldset", { className: "bw__field", children: [_jsx("legend", { className: "bw__label", children: f.label }), _jsx("div", { className: `bw__two${dates ? ' bw__two--dates' : ''}`, children: f.keys.map((k, i) => {
                        const { key, ...p } = typed(k);
                        return (_jsxs("label", { children: [_jsx("span", { className: "bw__small", children: f.labels[i] }), dates
                                    ? _jsx("input", { type: "date", min: i ? state[f.keys[0]] || f.min : f.min, name: k, defaultValue: state[k] ?? '', suppressHydrationWarning: true, onChange: (e) => { const v = e.target.value; if (!v || /^20\d\d-/.test(v))
                                            set(i === 0 && v && (state[f.keys[1]] ?? '') <= v ? { [k]: v, [f.keys[1]]: '' } : { [k]: v }); } })
                                    : _jsx("input", { type: "text", inputMode: "numeric", pattern: "[0-9]*", maxLength: 6, ...p })] }, key));
                    }) }), f.hint && _jsx("p", { className: "bw__hint", children: f.hint }), untold] }, f.key));
    };
    return (_jsxs("div", { className: "bw", "data-busy": busy || undefined, "data-testid": "browse", children: [lead && _jsx("nav", { ref: row, className: "bw__lead", "aria-label": lead.label, children: [{ value: '', label: lead.any }, ...leads].map((o) => _jsx(Link, { href: hrefOf(path, choose(lead, state, o.value)), scroll: false, prefetch: false, className: "bw__chip", "aria-current": (state[lead.key] ?? '') === o.value ? 'true' : undefined, children: named(o) }, o.value)) }), _jsxs("div", { className: "bw__body", children: [_jsxs("div", { className: "bw__panel", ref: panel, "data-open": open || undefined, ...(open ? { role: 'dialog', 'aria-modal': true, 'aria-label': 'Filters' } : {}), onKeyDown: keys, children: [_jsxs("form", { action: path, onSubmit: (e) => { e.preventDefault(); document.activeElement?.blur(); }, role: "search", "aria-label": "Filters", children: [_jsxs("div", { className: "bw__top", children: [_jsx("h2", { children: "Filters" }), _jsx("button", { type: "button", className: "bw__close", onClick: () => setOpen(false), children: "Close" })] }), lead && state[lead.key] && _jsx("input", { type: "hidden", name: lead.key, value: state[lead.key] }), state.sort && _jsx("input", { type: "hidden", name: "sort", value: state.sort }), rest.map(field), _jsx("noscript", { children: _jsx("button", { type: "submit", children: "Search" }) })] }), _jsxs("div", { className: "bw__foot", children: [used.length > 0 && _jsx(Link, { href: hrefOf(path, lead && state[lead.key] ? change(cleared(state), { [lead.key]: state[lead.key] }) : cleared(state)), scroll: false, className: "bw__clear", children: "Clear filters" }), _jsx("button", { type: "button", className: "bw__show", onClick: () => setOpen(false), children: busy ? 'Looking' : `Show ${count(total, noun)}` })] })] }), _jsxs("div", { className: "bw__list", children: [_jsxs("div", { className: "bw__bar", children: [_jsxs("p", { role: "status", "data-testid": "result-count", children: [_jsx("strong", { children: busy ? 'Looking' : count(total, noun) }), note && !busy ? _jsxs("span", { className: "bw__note", children: [" ", note] }) : null] }), _jsxs("button", { type: "button", ref: button, className: "bw__open", "aria-haspopup": "dialog", onClick: () => setOpen(true), children: ["Filters", used.length ? ` (${used.length})` : ''] }), _jsxs("label", { className: "bw__sort", children: [_jsx("span", { children: "Order" }), _jsx("select", { value: state.sort ?? '', onChange: (e) => set({ sort: e.target.value }), children: sorts.map((o) => _jsx("option", { value: o.value, children: o.label }, o.value)) })] })] }), used.length > 0 && _jsx("ul", { className: "bw__used", "aria-label": "Filters in use", children: used.map((u) => _jsx("li", { children: _jsxs(Link, { href: hrefOf(path, u.next), scroll: false, prefetch: false, "aria-label": `Remove ${u.label}`, children: [u.label, _jsx("span", { "aria-hidden": "true", children: " \u00D7" })] }) }, u.id)) }), children, pages > 1 && _jsxs("nav", { className: "bw__pages", "aria-label": "Pages", children: [page > 1 && _jsx(Link, { rel: "prev", href: hrefOf(path, change(state, { page: String(page - 1) })), children: "Previous" }), pageList(page, pages).map((n, i) => (n ? _jsx(Link, { href: hrefOf(path, change(state, { page: String(n) })), "aria-current": n === page ? 'page' : undefined, "aria-label": `Page ${n}`, children: n }, n) : _jsx("span", { "aria-hidden": "true", children: "\u2026" }, `gap${i}`))), page < pages && _jsx(Link, { rel: "next", href: hrefOf(path, change(state, { page: String(page + 1) })), children: "Next" })] })] })] })] }));
}
