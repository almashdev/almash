'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useState } from 'react';
import { AskCard, sendAsk } from "./AskCard.js";
import { askHead, askInAddress, askOutcome, countWords, NO_ASK } from "./model.js";
// The page an alert about a question opens (?q=<id>), for Admins and staff, and the list of what is open. An Admin also sees how often the agents ask.
export function AskPage({ endpoint = '/api/staff/ask', home, count = false, every = 15_000 }) {
    const [list, setList] = useState(null), [id, setId] = useState(null), [n, setN] = useState(null), [error, setError] = useState('');
    const load = useCallback(async () => {
        const r = await sendAsk(endpoint, { action: 'read', what: 'list' });
        if (r.ok) {
            setList(r.data);
            setError('');
        }
        else
            setError(r.error ?? 'The questions could not be read.');
    }, [endpoint]);
    useEffect(() => {
        const read = () => setId(askInAddress(window.location.search));
        read();
        void load();
        if (count)
            void sendAsk(endpoint, { action: 'read', what: 'count' }).then((r) => { if (r.ok)
                setN(r.data); });
        const t = setInterval(() => { if (!document.hidden)
            void load(); }, every);
        window.addEventListener('popstate', read);
        return () => { clearInterval(t); window.removeEventListener('popstate', read); };
    }, [load, endpoint, count, every]);
    const go = (to) => { window.history.pushState(null, '', `?q=${to}`); setId(to); window.scrollTo(0, 0); };
    if (!list)
        return _jsx("div", { className: "ask", "data-testid": "ask-wait", children: _jsx("p", { className: "ask__small", role: error ? 'alert' : 'status', children: error || 'One moment…' }) });
    const open = (list ?? NO_ASK).questions.filter((x) => (x.status ?? 'open') === 'open'), it = open.find((x) => x.id === id), rest = open.filter((x) => x.id !== it?.id);
    return (_jsxs("div", { className: "ask-page", children: [it ? _jsx(AskCard, { q: it, list: list, endpoint: endpoint, onSaid: () => void load() }, it.id) : (_jsxs("div", { className: "ask", "data-testid": "ask-none", children: [_jsx("h1", { className: "ask__title", children: id ? 'This one is settled' : open.length ? 'The agents need an answer' : 'No agent needs you now' }), id && _jsx("p", { children: askOutcome(list.questions, id, 0) }), !open.length && _jsx("p", { className: "ask__row", children: _jsx("a", { className: "ask-b ask-b--small", href: home, children: "Back to the start" }) })] })), rest.length > 0 && _jsxs("section", { "aria-label": "Open questions", children: [_jsx("h2", { className: "ask__h2", children: it ? 'Also open' : 'Open questions' }), _jsx("ul", { className: "ask-list", children: rest.map((x) => _jsx("li", { children: _jsxs("button", { type: "button", onClick: () => go(x.id), children: [_jsx("b", { children: x.title }), _jsx("span", { className: "ask__small", children: [askHead(x), x.who, x.for && `for ${x.for}`, x.off_until ? 'put off' : null].filter(Boolean).join(', ') })] }) }, x.id)) })] }), n && _jsx("p", { className: "ask__small", "data-testid": "ask-count", children: countWords(n) })] }));
}
