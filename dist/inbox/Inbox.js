'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import Link from "../ui/Link.js";
import { CHANNEL_WORD, INBOX_EMPTY, INBOX_TABS, answerSubject, at, inboxInAddress, goesOut, newestShown, waitFor, wayFirst, wayNow } from "./model.js";
export async function askInbox(endpoint, body) {
    try {
        const r = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' });
        return (await r.json());
    }
    catch {
        return { ok: false, error: 'No connection. Try again.' };
    }
}
export function Inbox({ endpoint = '/api/staff/inbox', subject = '', every = 10_000 }) {
    const id = useId(), [tab, setTab] = useState('waiting'), [q, setQ] = useState(''), [list, setList] = useState(null), [from, setFrom] = useState(0);
    const [sel, setSel] = useState(null), [thread, setThread] = useState(null), [error, setError] = useState('');
    const asked = useRef(0), openKey = useRef(null), head = useRef(null);
    const loadList = useCallback(async () => {
        const n = ++asked.current, r = await askInbox(endpoint, { action: 'read', what: 'list', tab, q: q.trim(), from });
        if (n !== asked.current)
            return; // an older answer never replaces a newer one
        if (r.ok) {
            setList(r.data);
            setError('');
        }
        else
            setError(r.error ?? '');
    }, [endpoint, tab, q, from]);
    const loadThread = useCallback(async (c) => {
        const r = await askInbox(endpoint, { action: 'read', what: 'thread', c });
        if (openKey.current !== c)
            return;
        if (r.ok) {
            setThread(r.data);
            setError('');
        }
        else
            setError(r.error ?? '');
    }, [endpoint]);
    const open = useCallback((c, push = true) => {
        openKey.current = c;
        setSel(c);
        setThread(null);
        setError('');
        if (push)
            window.history.pushState(null, '', c ? `?c=${encodeURIComponent(c)}` : window.location.pathname);
        if (c)
            void loadThread(c);
    }, [loadThread]);
    useEffect(() => {
        const read = () => open(inboxInAddress(window.location.search), false);
        read();
        window.addEventListener('popstate', read);
        return () => window.removeEventListener('popstate', read);
    }, [open]);
    useEffect(() => { const t = setTimeout(loadList, q ? 300 : 0); return () => clearTimeout(t); }, [loadList, q]);
    useEffect(() => {
        const t = setInterval(() => { if (document.hidden)
            return; void loadList(); if (openKey.current)
            void loadThread(openKey.current); }, every);
        return () => clearInterval(t);
    }, [loadList, loadThread, every]);
    const shown = thread?.c;
    useEffect(() => { if (shown)
        head.current?.focus({ preventScroll: true }); }, [shown]);
    const act = async (p) => {
        setError('');
        const r = await askInbox(endpoint, p);
        if (!r.ok) {
            setError(r.error ?? 'That did not work.');
            return false;
        }
        // linking changes the key of the thread: follow it
        const c = r.data?.c ?? openKey.current;
        if (c && c !== openKey.current) {
            openKey.current = c;
            setSel(c);
            window.history.replaceState(null, '', `?c=${encodeURIComponent(c)}`);
        }
        await Promise.all([loadList(), c ? loadThread(c) : null]);
        return true;
    };
    const counts = list?.counts ?? {};
    return (_jsxs("div", { className: "aki", "data-open": sel ? 'true' : 'false', children: [_jsxs("section", { className: "aki-list", "aria-label": "Conversations", children: [_jsx("input", { type: "search", className: "aki-field", "aria-label": "Find a conversation", placeholder: "Name, email, phone or words", maxLength: 80, value: q, onChange: (e) => { setQ(e.target.value); setFrom(0); } }), !q.trim() && _jsx("div", { className: "aki-tabs", role: "group", "aria-label": "Show", children: INBOX_TABS.filter(([k]) => k !== 'link' || counts.link || tab === k).map(([k, w]) => _jsxs("button", { type: "button", "aria-pressed": tab === k, onClick: () => { setTab(k); setFrom(0); setList(null); }, children: [w, counts[k] ? ` ${counts[k]}` : ''] }, k)) }), error && !sel && _jsx("p", { role: "alert", className: "aki-bad", children: error }), !list ? _jsx("p", { className: "aki-quiet", role: "status", children: error ? '' : 'Loading' }) : !list.rows.length ? _jsx("p", { className: "aki-quiet", children: q.trim() ? 'No conversation has that.' : INBOX_EMPTY[tab] }) : (_jsx("ul", { children: list.rows.map((r) => (_jsx("li", { children: _jsxs("button", { type: "button", "aria-current": r.c === sel || undefined, "data-unread": r.unread || undefined, onClick: () => open(r.c), children: [_jsxs("span", { className: "aki-top", children: [_jsx("strong", { children: r.name ?? 'Visitor' }), _jsx("time", { dateTime: r.at ?? undefined, children: at(r.at) })] }), _jsxs("span", { className: "aki-words", children: [r.ours ? 'You: ' : '', r.words] }), _jsxs("span", { className: "aki-tags", children: [r.waits && _jsxs("b", { className: "aki-wait", children: ["Waits ", waitFor(r.since)] }), r.channels.map((c) => _jsx("i", { children: CHANNEL_WORD[c] ?? c }, c)), r.guess && _jsxs("i", { children: ["May be ", r.guess] }), r.with && _jsx("i", { children: r.with })] })] }) }, r.c))) })), (from > 0 || list?.more) && _jsxs("div", { className: "aki-row", children: [from > 0 && _jsx("button", { type: "button", className: "aki-b", onClick: () => setFrom(Math.max(0, from - 50)), children: "Newer" }), list?.more && _jsx("button", { type: "button", className: "aki-b", onClick: () => setFrom(from + 50), children: "Older" })] })] }), _jsxs("section", { className: "aki-thread", "aria-label": "Conversation", children: [sel && _jsx("button", { type: "button", className: "aki-b aki-back", onClick: () => open(null), children: "All conversations" }), error && sel && _jsx("p", { role: "alert", className: "aki-bad", children: error }), !sel ? _jsx("p", { className: "aki-quiet", children: "Choose a conversation." }) : !thread ? _jsx("p", { className: "aki-quiet", role: "status", children: error ? '' : 'Loading' }) : (_jsxs(_Fragment, { children: [_jsxs("header", { children: [_jsx("h2", { ref: head, tabIndex: -1, children: thread.card?.url ? _jsx(Link, { href: thread.card.url, children: thread.name }) : thread.name ?? 'Visitor' }), thread.waits && _jsxs("b", { className: "aki-wait", children: ["Waits ", waitFor(thread.since)] }), (thread.card?.records ?? []).map((r) => (r.url ? _jsxs(Link, { className: "aki-rec", href: r.url, children: [r.label, r.status ? `, ${r.status}` : ''] }, r.label) : _jsx("span", { className: "aki-rec", children: r.label }, r.label))), (thread.can_take || thread.can_done) && _jsxs("div", { className: "aki-row", children: [thread.can_take && (!thread.mine ? _jsx("button", { type: "button", className: "aki-b", onClick: () => act({ action: 'do', do: 'take', c: thread.c }), children: thread.with ? `Take from ${thread.with}` : 'Take it' }) : _jsx("button", { type: "button", className: "aki-b", onClick: () => act({ action: 'do', do: 'release', c: thread.c }), children: "Give back" })), thread.waits && thread.can_done && _jsx("button", { type: "button", className: "aki-b", onClick: () => act({ action: 'do', do: 'done', c: thread.c, at: newestShown(thread.lines) }), children: "No answer needed" })] })] }), thread.can_link && _jsx(Belongs, { t: thread, endpoint: endpoint, act: act }, thread.c), _jsx(Lines, { lines: thread.lines, more: thread.more }), thread.ways.length > 0 && _jsx(Answer, { t: thread, subject: subject, act: act, id: id }, `a${thread.c}`)] }))] })] }));
}
/** Whom it belongs to: yes or no to a suggestion, a search, and "Not theirs" for one that was joined. Nothing here sends anything. */
function Belongs({ t, endpoint, act }) {
    const [q, setQ] = useState(''), [found, setFound] = useState(null);
    useEffect(() => {
        if (q.trim().length < 2) {
            setFound(null);
            return;
        }
        let on = true;
        const h = setTimeout(async () => { const r = await askInbox(endpoint, { action: 'read', what: 'find', q }); if (on && r.ok)
            setFound(r.data); }, 300);
        return () => { on = false; clearTimeout(h); };
    }, [q, endpoint]);
    const link = (to) => act({ action: 'do', do: 'link', c: t.c, to }), joined = t.parts.filter((p) => p.link);
    return (_jsxs(_Fragment, { children: [t.guess && _jsxs("div", { className: "aki-guess", children: [_jsxs("p", { children: ["Is this ", t.guess.label ?? 'the same person', "?"] }), _jsx("button", { type: "button", className: "aki-b aki-b--on", onClick: () => link(t.guess.key), children: "Yes, link" }), _jsx("button", { type: "button", className: "aki-b", onClick: () => act({ action: 'do', do: 'unlink', c: t.c }), children: "Not them" })] }), (!t.person || joined.length > 0) && _jsxs("details", { className: "aki-more", children: [_jsx("summary", { children: t.person ? 'Linked conversations' : 'Link to a customer' }), !t.person && _jsx("input", { type: "search", className: "aki-field", "aria-label": "Find a customer or a lead", placeholder: "Name, email or phone", value: q, maxLength: 80, onChange: (e) => setQ(e.target.value) }), found && (found.length ? _jsx("ul", { children: found.filter((f) => f.key !== t.c).map((f) => _jsx("li", { children: _jsxs("button", { type: "button", className: "aki-b", onClick: () => link(f.key), children: [f.label, f.detail ? `, ${f.detail}` : ''] }) }, f.key)) }) : _jsx("p", { className: "aki-quiet", children: "Nobody by that name." })), joined.length > 0 && _jsx("ul", { children: joined.map((p) => _jsxs("li", { className: "aki-row", children: [_jsxs("span", { children: [CHANNEL_WORD[p.channel] ?? p.channel, ", ", at(p.at)] }), _jsx("button", { type: "button", className: "aki-b", onClick: () => act({ action: 'do', do: 'unlink', conv: p.conv, c: p.conv }), children: "Not theirs" })] }, p.conv)) })] })] }));
}
export function Lines({ lines, more }) {
    const box = useRef(null), last = lines.length ? `${lines.length}${lines[lines.length - 1].at}` : '';
    useEffect(() => { const b = box.current; if (b)
        b.scrollTop = b.scrollHeight; }, [last]);
    return (_jsxs("div", { className: "aki-log", ref: box, role: "log", "aria-label": "Messages", tabIndex: 0, children: [more && _jsx("p", { className: "aki-quiet", children: "The newest 200 messages." }), lines.map((l, i) => (_jsxs("div", { className: `aki-msg ${l.note ? 'aki-msg--note' : l.sent ? 'aki-msg--us' : 'aki-msg--them'}`, children: [l.subject && l.subject !== lines[i - 1]?.subject && _jsx("strong", { children: l.subject }), l.body && _jsx("p", { children: l.body }), _jsxs("small", { children: [[l.note ? 'Only staff' : CHANNEL_WORD[l.channel] ?? l.channel, l.sent ? l.who : null, at(l.at)].filter(Boolean).join(', '), l.state && _jsx("b", { "data-going": goesOut(l.state), children: l.state })] })] }, `${l.conv}${l.at}${i}`)))] }));
}
function Answer({ t, subject: start, act, id }) {
    const [by, setBy] = useState(() => wayFirst(t)?.channel), [text, setText] = useState(''), [subject, setSubject] = useState(null), [busy, setBusy] = useState(false), [missing, setMissing] = useState('');
    const [held, setHeld] = useState(null);
    const way = wayNow(t.ways, by, held), title = subject ?? answerSubject(t.lines, start);
    const send = async (e) => {
        e.preventDefault();
        if (busy)
            return;
        const need = [way.channel === 'email' && !title.trim() && 'a subject', text.trim().length < (way.channel === 'email' ? 2 : 1) && 'a message'].filter(Boolean).join(' and ');
        setMissing(need ? `Write ${need} first.` : '');
        if (need)
            return;
        setBusy(true);
        const ok = await act(way.channel === 'email' ? { action: 'email', id: way.id, to: way.to, subject: title, body: text } : { action: 'do', do: 'reply', c: t.c, channel: way.channel, id: way.id, body: text });
        setBusy(false);
        setHeld(null); // refused because their address changed: it shows the new one now
        if (ok) {
            setText('');
            setSubject(null);
        } // refused: what was typed stays
    };
    return (_jsxs("form", { className: "aki-answer", onSubmit: send, noValidate: true, children: [t.ways.length > 1 && _jsx("div", { className: "aki-tabs", role: "group", "aria-label": "Answer by", children: t.ways.map((w) => _jsx("button", { type: "button", "aria-pressed": w.channel === way.channel, onClick: () => { setBy(w.channel); setHeld(text ? w : null); }, children: CHANNEL_WORD[w.channel] }, w.channel)) }), way.channel === 'email' && _jsxs(_Fragment, { children: [_jsx("label", { htmlFor: `${id}s`, children: "Subject" }), _jsx("input", { id: `${id}s`, className: "aki-field", value: title, maxLength: 200, onChange: (e) => setSubject(e.target.value) })] }), _jsx("label", { htmlFor: `${id}b`, children: way.channel === 'chat' ? 'Answer in the chat' : `${CHANNEL_WORD[way.channel]} to ${way.to ?? 'them'}` }), _jsx("textarea", { id: `${id}b`, className: "aki-field", rows: 3, value: text, maxLength: way.channel === 'email' ? 20000 : 2000, onChange: (e) => { const v = e.target.value; setText(v); setHeld((h) => (v ? h ?? way : null)); } }), _jsxs("div", { className: "aki-row", children: [_jsx("button", { type: "submit", className: "aki-b aki-b--on", disabled: busy, children: busy ? 'Sending' : 'Send' }), missing && _jsx("p", { role: "alert", className: "aki-bad", children: missing })] })] }));
}
