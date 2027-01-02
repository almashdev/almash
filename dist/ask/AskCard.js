'use client';
import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { useId, useState } from 'react';
import Link from "../ui/Link.js";
import { askHead, laterChoices, neededBy } from "./model.js";
export async function sendAsk(endpoint, body) {
    try {
        const r = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin', cache: 'no-store' });
        return { ...(await r.json().catch(() => ({ ok: false }))), status: r.status };
    }
    catch {
        return { ok: false, error: 'No connection. Try again.' };
    }
}
// One question, as a person answers it: who it is about, what happened, what the agent would do, the answers to tap, room to type another, and the
// record. The full-screen page and the page an alert opens draw this one part.
export function AskCard({ q, list, endpoint, onSaid, onRecord, titleId }) {
    const field = useId(), [busy, setBusy] = useState(null), [typing, setTyping] = useState(false), [text, setText] = useState(''), [error, setError] = useState('');
    const send = async (key, body) => {
        if (busy)
            return;
        setBusy(key);
        setError('');
        const r = await sendAsk(endpoint, { action: 'do', id: q.id, ...body });
        setBusy(null);
        if (r.ok)
            setText('');
        else
            setError(r.error ?? 'That did not work. Try again.');
        onSaid(r);
    };
    const need = neededBy(q);
    return (_jsxs("div", { className: "ask", "data-testid": "ask-card", "aria-busy": !!busy, children: [_jsxs("p", { className: "ask__who", children: [_jsx("b", { children: askHead(q) }), q.who ? _jsxs(_Fragment, { children: [" about ", _jsx("b", { children: q.who })] }) : null] }), _jsx("h1", { className: "ask__title", id: titleId, tabIndex: titleId ? -1 : undefined, children: q.title }), q.body && _jsx("p", { className: "ask__body", children: q.body }), q.advice && _jsxs("p", { className: "ask__advice", children: [_jsx("b", { children: "Recommended:" }), " ", q.advice] }), need && _jsx("p", { className: "ask__small", children: need }), _jsxs("div", { className: "ask__answers", children: [q.options.map((o) => (_jsxs("div", { children: [_jsx("button", { type: "button", className: `ask-b${o.recommended ? ' ask-b--on' : ''}`, disabled: !!busy, onClick: () => void send(o.key, { do: 'answer', key: o.key }), "data-testid": `ask-${o.key}`, children: busy === o.key ? 'Sending…' : o.label }), o.note && _jsx("p", { className: "ask__small", children: o.note })] }, o.key))), q.allow_text && !typing && _jsx("button", { type: "button", className: "ask-b", disabled: !!busy, onClick: () => setTyping(true), "data-testid": "ask-text", children: "Type an answer" }), q.allow_text && typing && (_jsxs("form", { className: "ask__type", onSubmit: (e) => { e.preventDefault(); if (text.trim())
                            void send('text', { do: 'answer', text: text.trim() });
                        else
                            setError('Write your answer first.'); }, children: [_jsx("label", { htmlFor: field, children: "What should the agent do?" }), _jsx("textarea", { id: field, autoFocus: true, rows: 3, maxLength: 1000, value: text, onChange: (e) => setText(e.target.value), "data-testid": "ask-text-field" }), _jsxs("div", { className: "ask__row", children: [_jsx("button", { type: "submit", className: "ask-b ask-b--on", disabled: !!busy, "data-testid": "ask-text-send", children: busy === 'text' ? 'Sending…' : 'Send' }), _jsx("button", { type: "button", className: "ask-b", onClick: () => { setTyping(false); setText(''); setError(''); }, children: "Back" })] })] }))] }), error && _jsx("p", { className: "ask__error", role: "alert", children: error }), q.url && _jsx("p", { className: "ask__row", children: _jsx(Link, { prefetch: false, className: `ask-b ask-b--small${q.todo ? ' ask-b--on' : ''}`, href: q.url, onClick: onRecord, "data-testid": "ask-open", children: q.url_label || 'Open the record' }) }), _jsxs("div", { className: "ask__row", children: [_jsx("span", { className: "ask__small", children: "Ask me again" }), laterChoices(list).map((l) => _jsx("button", { type: "button", className: "ask-b ask-b--quiet", disabled: !!busy, onClick: () => void send(l.in, { do: 'later', in: l.in }), "data-testid": `ask-later-${l.in}`, children: l.label }, l.in))] })] }));
}
