'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useState } from 'react';
import Link from "../ui/Link.js";
import { askInbox } from "./Inbox.js";
import { CHANNEL_WORD, HISTORY_KINDS, at, goesOut, updateTitle } from "./model.js";
// Everything of one customer, newest first (REQ-150): messages on every channel, their work, the updates we sent and their visits to the
// site. For the customer's page. `person` is the key the business uses for a customer.
const KIND = { message: 'Message', site: 'Site', update: 'Update', work: 'Work' };
export function History({ person, endpoint = '/api/staff/inbox', titles }) {
    const [only, setOnly] = useState(''), [rows, setRows] = useState(null), [more, setMore] = useState(false), [error, setError] = useState('');
    const load = useCallback(async (before) => {
        const r = await askInbox(endpoint, { action: 'read', what: 'history', person, only, before });
        if (!r.ok) {
            setError(r.error ?? '');
            return;
        }
        const d = r.data;
        setError('');
        setMore(d.more);
        setRows((was) => (before ? [...(was ?? []), ...d.rows] : d.rows));
    }, [endpoint, person, only]);
    useEffect(() => { setRows(null); void load(); }, [load]);
    return (_jsxs("div", { className: "aki-history", children: [_jsx("div", { className: "aki-tabs", role: "group", "aria-label": "Show", children: HISTORY_KINDS.map(([k, w]) => _jsx("button", { type: "button", "aria-pressed": only === k, onClick: () => setOnly(k), children: w }, k)) }), error && _jsx("p", { role: "alert", className: "aki-bad", children: error }), !rows ? _jsx("p", { className: "aki-quiet", role: "status", children: error ? '' : 'Loading' }) : !rows.length ? _jsx("p", { className: "aki-quiet", children: "Nothing yet." }) : (_jsx("ol", { children: rows.map((r, i) => (_jsxs("li", { children: [_jsx("small", { children: at(r.at) }), _jsxs("div", { children: [_jsx("span", { children: r.channel ? `${CHANNEL_WORD[r.channel] ?? r.channel} ${r.note ? 'note' : r.sent ? `from ${r.who ?? 'us'}` : 'from them'}` : KIND[r.kind] }), r.state && _jsx("b", { "data-going": goesOut(r.state), children: r.state }), r.kind === 'update' ? _jsx("strong", { children: updateTitle(r.title, titles) }) : r.title && (r.url ? _jsx(Link, { href: r.url, children: r.title }) : _jsx("strong", { children: r.title })), r.detail && (r.detail.length > 240 ? _jsxs("details", { children: [_jsxs("summary", { children: [r.detail.slice(0, 200), "..."] }), _jsx("p", { children: r.detail })] }) : _jsx("p", { children: r.detail }))] })] }, `${r.at}${i}`))) })), more && _jsx("button", { type: "button", className: "aki-b", onClick: () => load(rows?.[rows.length - 1]?.at), children: "Show more" })] }));
}
