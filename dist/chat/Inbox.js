'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useRef, useState } from 'react';
import { chatInAddress } from "./link.js";
import { replyReach } from "./reply-path.js";
const WORDS = { ai: 'Assistant', waiting: 'Waiting for a person', human: 'With a person', closed: 'Closed' };
export function ChatInbox({ endpoint = '/api/staff/chat' }) {
    const [rows, setRows] = useState([]);
    const [filter, setFilter] = useState('open');
    const [sel, setSel] = useState(null);
    const [thread, setThread] = useState(null);
    const [text, setText] = useState('');
    const [note, setNote] = useState(false);
    const [error, setError] = useState('');
    // the reply shows the moment Send is pressed, marked until the server has it
    const [sending, setSending] = useState(null);
    const log = useRef(null);
    // an alert links to one chat: open that chat, not the list
    useEffect(() => { const c = chatInAddress(window.location.search); if (c)
        setSel(c); }, []);
    const call = useCallback(async (body) => {
        const r = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' });
        return (await r.json());
    }, [endpoint]);
    const load = useCallback(async () => {
        try {
            // the open chat first: opening it takes its number off the list
            if (sel) {
                const t = await call({ action: 'thread', id: sel });
                if (t.id)
                    setThread(t);
                else if (t.error)
                    setError(String(t.error));
            }
            const i = await call({ action: 'inbox', status: filter });
            if (Array.isArray(i.chats))
                setRows(i.chats);
        }
        catch {
            setError('The chat list did not load. Trying again.');
        }
    }, [call, filter, sel]);
    useEffect(() => { void load(); const t = setInterval(load, 4000); return () => clearInterval(t); }, [load]);
    useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [thread?.messages.length]);
    const act = async (action, extra = {}) => {
        setError('');
        const r = await call({ action, id: sel, ...extra });
        if (r.ok === false)
            setError(String(r.error ?? 'That did not work.'));
        else
            await load();
        return r.ok !== false;
    };
    const send = async (e) => {
        e.preventDefault();
        const b = text.trim();
        if (!b || sending)
            return;
        if (note || !sel) {
            if (await act('note', { body: b }))
                setText('');
            return;
        }
        setSending({ id: String(sel), body: b });
        setText('');
        const ok = await act('reply', { body: b }).catch(() => { setError('Not sent.'); return false; });
        if (!ok)
            setText((typed) => (typed ? `${b}\n${typed}` : b)); // the words come back, ahead of anything typed since
        setSending(null);
    };
    const reach = replyReach(thread ?? {});
    return (_jsxs("div", { className: "akch-inbox", children: [_jsxs("aside", { className: "akch-list", "aria-label": "Chats", children: [_jsx("div", { className: "akch-tabs", role: "tablist", children: ['open', 'waiting', 'mine', 'closed'].map((f) => (_jsx("button", { role: "tab", "aria-selected": filter === f, onClick: () => setFilter(f), children: f === 'mine' ? 'Mine' : f[0].toUpperCase() + f.slice(1) }, f))) }), rows.length === 0 && _jsx("p", { className: "akch-empty", children: "No chats here." }), _jsx("ul", { children: rows.map((r) => (_jsx("li", { children: _jsxs("button", { className: r.id === sel ? 'is-on' : '', onClick: () => { setSel(r.id); setThread(null); }, children: [_jsx("strong", { children: r.name ?? r.number }), " ", _jsx("span", { className: "akch-st", "data-status": r.status, children: r.needs_reply && r.status === 'human' ? 'Needs a reply' : WORDS[r.status] ?? r.status }), r.unread > 0 && _jsx("span", { className: "akch-badge", children: r.unread }), _jsx("small", { children: r.last_body })] }) }, r.id))) })] }), _jsx("section", { className: "akch-thread", "aria-live": "polite", children: !thread ? _jsx("p", { className: "akch-empty", children: sel ? 'Loading…' : 'Choose a chat.' }) : (_jsxs(_Fragment, { children: [_jsxs("header", { children: [_jsxs("h2", { children: [thread.name ?? thread.number, " ", _jsx("span", { className: "akch-st", "data-status": thread.status, children: WORDS[thread.status] })] }), _jsxs("p", { children: [[thread.email, thread.phone, thread.page].filter(Boolean).join(' · ') || 'No contact yet', thread.visitor_online ? ' · on the site now' : ''] }), thread.reason && _jsxs("p", { className: "akch-reason", children: ["Handed over: ", thread.reason] }), [true, false].map((yes) => { const l = (thread.tastes ?? []).filter((t) => t.liked === yes); return l.length ? _jsxs("p", { children: [_jsxs("strong", { children: [yes ? 'Likes' : 'Not for them', ":"] }), " ", l.map((t) => t.name).join(', ')] }, String(yes)) : null; }), _jsxs("div", { className: "akch-actions", children: [thread.status !== 'human' && thread.status !== 'closed' && _jsx("button", { onClick: () => act('take'), children: "Take this chat" }), thread.status === 'human' && _jsx("button", { onClick: () => act('release'), children: "Hand back" }), thread.status !== 'closed' ? _jsx("button", { onClick: () => act('close'), children: "Close" }) : _jsx("button", { onClick: () => act('reopen'), children: "Reopen" })] })] }), _jsxs("div", { className: "akch-log", ref: log, role: "log", "aria-label": "Conversation", tabIndex: 0, children: [thread.messages.map((m) => (_jsxs("p", { className: `akch-msg akch-msg--${m.sender === 'visitor' ? 'them' : 'me'}${m.staff_only ? ' akch-msg--note' : ''}`, children: [m.staff_only && _jsx("em", { children: "Staff only: " }), m.sender === 'staff' && m.staff ? _jsxs("strong", { children: [m.staff, ": "] }) : null, m.body] }, m.id))), sending && sending.id === String(sel) && _jsxs("p", { className: "akch-msg akch-msg--me akch-msg--sending", "data-testid": "chat-sending", children: [sending.body, _jsx("small", { children: " Sending" })] }), thread.visitor_typing && _jsx("p", { className: "akch-msg akch-msg--them akch-typing", children: "\u2026" })] }), error && _jsx("p", { className: "akch-error", role: "alert", children: error }), thread.status !== 'closed' && (_jsxs("form", { className: "akch-form", onSubmit: send, children: [!note && _jsx("p", { className: `akch-reach${reach.ok ? '' : ' akch-reach--no'}`, "data-testid": "chat-reach", children: reach.text }), _jsx("textarea", { rows: 2, value: text, "aria-label": note ? 'Staff-only note' : 'Reply', placeholder: note ? 'A note only staff see' : 'Reply to the visitor', onChange: (e) => { setText(e.target.value); if (!note)
                                        void act('typing'); } }), _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: note, onChange: (e) => setNote(e.target.checked) }), " Staff-only note"] }), _jsx("button", { type: "submit", disabled: !text.trim() || !!sending, children: note ? 'Add note' : 'Send' })] }))] })) })] }));
}
