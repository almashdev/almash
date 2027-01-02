'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { askAbout, CARD, tasteOf } from "./cards.js";
import { ChatNudge } from "./Nudge.js";
import { useVisitorChat } from "./useVisitorChat.js";
import { CHAT_WORDS as W, chatTitle, shownMessages } from "./visitor-state.js";
// Live chat, the visitor's side (from CarmaCars features/live/ChatWidget.tsx, brand-neutral): a button in the corner, a
// panel with the conversation, "Talk to a person", and a way to leave a phone or email. POSTs to `endpoint` (the
// business route that calls visitorAction in ./server.ts); the conversation's secret lives in this browser only.
// Import '@almash/kit/chat/chat.css' once. `brand` is the name in the header; `placeholder` is the input hint.
const vidKey = (k) => `${k}_vid`;
const store = (k) => ({
    get: () => { try {
        return localStorage.getItem(k);
    }
    catch {
        return null;
    } },
    set: (v) => { try {
        if (v)
            localStorage.setItem(k, v);
        else
            localStorage.removeItem(k);
    }
    catch { /* private mode */ } }
});
const vid = (k) => {
    const s = store(vidKey(k));
    let v = s.get();
    if (!v) {
        v = crypto.randomUUID();
        s.set(v);
    }
    return v;
};
export function ChatWidget({ brand, endpoint = '/api/chat', storageKey = 'ak_chat', page, item, placeholder = 'Write a message', emailOnly = false, nudges }) {
    const [open, setOpen] = useState(false), [said, setSaid] = useState(''); // said: the line that opened the chat
    const log = useRef(null);
    const { token, msgs, status, agent, typing, unread, text, contact, setContact, busy, error, hello, tastes, taste, choices, asks, type, send, say, person, leave } = useVisitorChat({
        post: async (body) => (await (await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' })).json()),
        keep: store(storageKey), vid: () => vid(storageKey), page: () => page ?? location.pathname, item, open, emailOnly
    });
    const hasCards = !!msgs.at(-1)?.ui?.cards?.length;
    // the newest words stay in view; an answer with cards opens at its first line, not at its last card
    useEffect(() => {
        const box = log.current, last = msgs.at(-1);
        const el = last?.ui?.cards?.length ? box?.querySelector(`[data-msg="${last.id}"]`) : null;
        box?.scrollTo({ top: el ? el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 12 : box.scrollHeight });
    }, [msgs.length, open]);
    useEffect(() => { if (typing && !hasCards)
        log.current?.scrollTo({ top: log.current.scrollHeight }); }, [typing, hasCards]);
    return (_jsxs("div", { className: "akch", "data-ak-float": "br", "data-ak-kind": "chat", "data-ak-slot": "0", "data-open": open ? 'true' : 'false', children: [open && (_jsxs("section", { className: "akch-panel", role: "dialog", "aria-label": `Chat with ${brand}`, children: [_jsxs("header", { className: "akch-head", children: [_jsx("strong", { children: chatTitle(brand, agent) }), _jsx("button", { type: "button", className: "akch-x", "aria-label": "Close chat", onClick: () => setOpen(false), children: "\u00D7" })] }), _jsxs("div", { className: "akch-log", ref: log, role: "log", "aria-live": "polite", "aria-label": "Messages", tabIndex: 0, children: [said ? _jsx("p", { className: "akch-msg akch-msg--them", children: said }) : !msgs.length && !token && hello?.greeting && _jsx("p", { className: "akch-msg akch-msg--them", children: hello.greeting }), shownMessages(msgs).map((m) => [
                                _jsx("p", { "data-msg": m.id, className: `akch-msg akch-msg--${m.sender === 'visitor' ? 'me' : 'them'}`, children: m.body }, m.id),
                                m.ui?.cards?.length ? _jsx(Cards, { cards: m.ui.cards, tastes: tastes, onTaste: taste, onSay: say, busy: busy }, `c${m.id}`) : null
                            ]), choices.length > 0 && _jsx("div", { className: "akch-choices", role: "group", "aria-label": "Choices", children: choices.map((x) => _jsx("button", { type: "button", disabled: busy, onClick: () => void say(x), children: x }, x)) }), typing && _jsx("p", { className: "akch-msg akch-msg--them akch-typing", "aria-label": "Typing", children: "\u2026" }), status === 'waiting' && _jsx("p", { className: "akch-note", children: W.waiting }), status === 'closed' && _jsx("p", { className: "akch-note", children: W.closed })] }), asks && (_jsxs("form", { className: "akch-contact", onSubmit: (e) => { e.preventDefault(); void leave(); }, children: [_jsx("label", { htmlFor: "akch-contact", children: emailOnly ? W.contactEmail : W.contact }), _jsxs("div", { children: [_jsx("input", { id: "akch-contact", required: true, value: contact, onChange: (e) => setContact(e.target.value), autoComplete: "email" }), _jsx("button", { type: "submit", children: "Save" })] })] })), error && _jsx("p", { className: "akch-error", role: "alert", children: error }), _jsxs("form", { className: "akch-form", onSubmit: (e) => { e.preventDefault(); void send(); }, children: [_jsx("textarea", { value: text, rows: 2, maxLength: 2000, placeholder: placeholder, "aria-label": W.yours, onChange: (e) => type(e.target.value), onKeyDown: (e) => { if (e.key === 'Enter' && !e.shiftKey) {
                                    e.preventDefault();
                                    e.currentTarget.form?.requestSubmit();
                                } } }), _jsxs("div", { className: "akch-actions", children: [status === 'ai' && _jsx("button", { type: "button", className: "akch-link", onClick: () => void person(), children: W.person }), _jsx("button", { type: "submit", disabled: busy || !text.trim(), children: "Send" })] })] })] })), nudges && page && _jsx(ChatNudge, { name: brand, path: page, lines: nudges(page), off: open || !!token, onChat: (line) => { setSaid(line); setOpen(true); } }), _jsxs("button", { type: "button", className: "akch-launch", "aria-expanded": open, onClick: () => setOpen((o) => !o), children: [open ? 'Close' : 'Chat', !open && unread > 0 && _jsx("span", { className: "akch-badge", children: unread })] })] }));
}
function Cards({ cards, tastes, onTaste, onSay, busy }) {
    const [saving, setSaving] = useState([]);
    // one save at a time for a card, and the keyboard stays on it when its buttons change
    const set = (e, id, liked) => {
        if (saving.includes(id))
            return;
        const li = e.currentTarget.closest('li'), button = e.currentTarget;
        setSaving((s) => [...s, id]);
        void onTaste(id, liked).finally(() => setSaving((s) => s.filter((x) => x !== id)));
        setTimeout(() => { if (!button.isConnected)
            li?.querySelector('button')?.focus(); });
    };
    return (_jsx("ul", { className: "akch-cards", children: cards.map((c) => {
            const kept = tasteOf(tastes, c.id), liked = kept === true;
            if (kept === false)
                return _jsxs("li", { className: "akch-card akch-card--no", children: [_jsxs("span", { children: [_jsx("b", { children: c.name }), " ", CARD.passed] }), _jsx("button", { type: "button", className: "akch-link", "aria-label": `${CARD.undo}: ${c.name}`, onClick: (e) => set(e, c.id, null), children: CARD.undo })] }, c.id);
            return (_jsxs("li", { className: "akch-card", children: [c.photo && _jsx("img", { src: c.photo, alt: "", width: 84, height: 84, loading: "lazy", onError: (e) => { e.currentTarget.hidden = true; } }), _jsx("p", { className: "akch-card__name", children: c.name }), c.meta && _jsx("p", { children: c.meta }), c.price && _jsx("p", { className: "akch-card__price", children: c.price }), tastes && _jsxs("div", { className: "akch-card__row", children: [_jsx("button", { type: "button", "data-on": liked, "aria-label": `${liked ? CARD.liked : CARD.like}: ${c.name}`, onClick: (e) => set(e, c.id, liked ? null : true), children: liked ? CARD.liked : CARD.like }), _jsx("button", { type: "button", "aria-label": `${CARD.pass}: ${c.name}`, onClick: (e) => set(e, c.id, false), children: CARD.pass })] }), _jsxs("div", { className: "akch-card__row", children: [c.href && _jsx("a", { href: c.href, "aria-label": `${CARD.view}: ${c.name}`, children: CARD.view }), _jsx("button", { type: "button", className: "akch-card__ask", "aria-label": `${CARD.ask}: ${c.name}`, disabled: busy, onClick: () => onSay(askAbout(c)), children: CARD.ask })] })] }, c.id));
        }) }));
}
