'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useId, useState } from 'react';
import { askCount, askNext, askOrder, doubtWords, heldWhy, needsPerson, ownerWords, totalOwed } from "./model.js";
async function send(endpoint, body) {
    try {
        const r = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' });
        return (await r.json());
    }
    catch {
        return { ok: false, error: 'No connection. Try again.' };
    }
}
const SWITCHES = [['ask', 'The finance agent asks for what is owed'], ['cash', 'A To do when somebody says they paid cash'], ['disputes', 'The agent answers card disputes with a complete file']];
export function CollectList({ endpoint = '/api/staff/collect', money, day, link, start = null, every = 60_000 }) {
    const id = useId(), [page, setPage] = useState(start), [tab, setTab] = useState('asked'), [open, setOpen] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
    const load = useCallback(async () => { const r = await send(endpoint, { action: 'read' }); if (r.ok) {
        setPage(r.data);
    }
    else
        setError(r.error ?? ''); }, [endpoint]);
    useEffect(() => { if (!start)
        void load(); const t = setInterval(() => { if (document.visibilityState === 'visible')
        void load(); }, every); return () => clearInterval(t); }, [load, every, start]);
    const act = async (body) => { setBusy(true); setError(''); const r = await send(endpoint, body); if (r.ok) {
        setOpen(null);
        await load();
    }
    else
        setError(r.error ?? ''); setBusy(false); };
    const stop = (person) => (e) => { e.preventDefault(); void act({ action: 'stop', person, why: String(new FormData(e.currentTarget).get('why') ?? '') }); };
    if (!page)
        return _jsx("div", { className: "akc", children: _jsx("p", { role: error ? 'alert' : 'status', children: error || 'One moment.' }) });
    const w = { money, day }, rows = askOrder(page.asked), todo = rows.filter(needsPerson).length;
    return (_jsxs("div", { className: "akc", children: [_jsxs("dl", { className: "akc-top", children: [_jsxs("div", { children: [_jsx("dt", { children: "Owed now" }), _jsx("dd", { children: money(totalOwed(rows)) })] }), _jsxs("div", { children: [_jsx("dt", { children: "Needs a person" }), _jsx("dd", { children: todo })] })] }), _jsx("p", { className: "akc-quiet", children: ownerWords(page) }), page.disputes.length ? _jsx("ul", { children: page.disputes.map((d) => _jsxs("li", { className: "akc-held", "data-todo": true, children: [_jsxs("span", { className: "akc-name", children: ["Card dispute ", _jsx("small", { children: d.number ?? d.id })] }), _jsx("strong", { children: money(d.cents) }), _jsx("span", { className: "akc-next", children: doubtWords(d, w) }), _jsx("button", { type: "button", className: "akc-b", disabled: busy, onClick: () => void act({ action: 'dispute', dispute: d.id, sent: true }), children: "It went out" }), _jsx("button", { type: "button", className: "akc-b", disabled: busy, onClick: () => void act({ action: 'dispute', dispute: d.id, sent: false }), children: "It did not go out" })] }, d.id)) }) : null, _jsxs("div", { className: "akc-tabs", role: "group", "aria-label": "Show", children: [_jsxs("button", { type: "button", "aria-pressed": tab === 'asked', onClick: () => setTab('asked'), children: ["Who owes (", rows.length, ")"] }), _jsxs("button", { type: "button", "aria-pressed": tab === 'held', onClick: () => setTab('held'), children: ["Not asked (", page.held.length, ")"] })] }), error ? _jsx("p", { role: "alert", className: "akc-error", children: error }) : null, tab === 'asked' ? (rows.length ? _jsx("ul", { children: rows.map((r) => {
                    const on = open === r.person, box = `${id}-${r.person}`;
                    return _jsxs("li", { "data-todo": needsPerson(r) || undefined, children: [_jsxs("button", { type: "button", className: "akc-row", "aria-expanded": on, "aria-controls": box, onClick: () => setOpen(on ? null : r.person), children: [_jsx("span", { className: "akc-name", children: r.name ?? r.numbers }), _jsx("strong", { children: money(r.cents) }), _jsx("span", { className: "akc-next", children: askNext(r, page, w) })] }), _jsxs("div", { id: box, hidden: !on, className: "akc-more", children: [_jsxs("p", { children: [r.numbers, ". ", askCount(r, page.max_asks, w), "."] }), link ? _jsx("a", { className: "akc-b", href: link(r.person), children: "Open the customer" }) : null, _jsxs("form", { onSubmit: stop(r.person), children: [_jsx("label", { htmlFor: `${box}-why`, children: "Why should nobody ask?" }), _jsx("input", { id: `${box}-why`, name: "why", required: true, minLength: 3, maxLength: 300, autoComplete: "off" }), _jsx("button", { type: "submit", className: "akc-b", disabled: busy, children: "Stop asking" })] })] })] }, r.person);
                }) }) : _jsx("p", { children: "Nobody owes anything now." }))
                : page.held.length ? _jsx("ul", { children: page.held.map((h) => _jsxs("li", { className: "akc-held", children: [_jsxs("span", { className: "akc-name", children: [link ? _jsx("a", { href: link(h.person), children: h.name ?? h.number }) : h.name ?? h.number, " ", _jsx("small", { children: h.number })] }), _jsx("strong", { children: money(h.cents) }), _jsx("span", { className: "akc-next", children: heldWhy(h) }), h.stop ? _jsx("button", { type: "button", className: "akc-b", disabled: busy, onClick: () => void act({ action: 'resume', id: h.stop.id }), children: "Ask again" }) : null, h.gave_back ? _jsx("button", { type: "button", className: "akc-b", disabled: busy, title: `We gave back ${money(h.gave_back)}`, onClick: () => void act({ action: 'owed', item: h.item, gave_back: h.gave_back }), children: "It is owed" }) : null] }, h.item)) }) : _jsx("p", { children: "Everybody who owes is asked." }), page.admin ? _jsxs("details", { className: "akc-settings", children: [_jsx("summary", { children: "Settings" }), SWITCHES.map(([what, label]) => {
                        const on = what === 'ask' ? page.on : what === 'cash' ? page.cash_on : page.disputes_on;
                        return _jsxs("label", { children: [_jsx("input", { type: "checkbox", role: "switch", checked: on, disabled: busy, onChange: () => void act({ action: 'switch', what, on: !on }) }), label] }, what);
                    })] }) : null] }));
}
