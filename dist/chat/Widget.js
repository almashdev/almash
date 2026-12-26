'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useRef, useState } from 'react';
import { askAbout, CARD } from "./cards.js";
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
export function ChatWidget({ brand, endpoint = '/api/chat', storageKey = 'ak_chat', page, item, placeholder = 'Write a message', emailOnly = false }) {
    const [open, setOpen] = useState(false);
    const [token, setToken] = useState(null);
    const [msgs, setMsgs] = useState([]);
    const [status, setStatus] = useState('ai');
    const [agent, setAgent] = useState(null);
    const [typing, setTyping] = useState(false);
    const [hasContact, setHasContact] = useState(false);
    const [text, setText] = useState('');
    const [contact, setContact] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [unread, setUnread] = useState(0);
    const [hello, setHello] = useState(null); // an empty chat of a business that has choices
    const [tastes, setTastes] = useState(null); // null: this site keeps no likes
    const last = useRef(0);
    const touched = useRef(false);
    const log = useRef(null);
    const openRef = useRef(open);
    useEffect(() => { openRef.current = open; if (open)
        setUnread(0); }, [open]);
    const post = useCallback(async (body) => {
        const r = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' });
        return (await r.json());
    }, [endpoint]);
    const merge = useCallback((p) => {
        if (!p.ok) {
            if (p.error === 'not_found') {
                store(storageKey).set(null);
                setToken(null);
                setMsgs([]);
                last.current = 0;
            }
            return;
        }
        if (p.status)
            setStatus(p.status);
        setAgent(p.agent ?? null);
        setTyping(Boolean(p.staff_typing));
        if (p.has_contact !== undefined)
            setHasContact(p.has_contact);
        const fresh = (p.messages ?? []).filter((m) => m.id > last.current);
        if (!fresh.length)
            return;
        last.current = Math.max(...fresh.map((m) => m.id));
        setMsgs((cur) => [...cur.filter((m) => m.id > 0), ...fresh]);
        if (!openRef.current)
            setUnread((n) => n + fresh.filter((m) => m.sender !== 'visitor').length);
    }, [storageKey]);
    // resume a conversation kept in this browser
    useEffect(() => { const t = store(storageKey).get(); if (t && /^[0-9a-f]{64}$/.test(t))
        setToken(t); }, [storageKey]);
    // read new messages every few seconds while a conversation exists
    useEffect(() => {
        if (!token)
            return;
        let stop = false;
        const tick = async () => { try {
            const p = await post({ action: 'poll', token, after: last.current });
            if (!stop)
                merge(p);
        }
        catch { /* try again next time */ } };
        void tick();
        const t = setInterval(tick, open ? 3000 : 15000);
        return () => { stop = true; clearInterval(t); };
    }, [token, open, post, merge]);
    const hasCards = !!msgs.at(-1)?.ui?.cards?.length, anyCards = msgs.some((m) => m.ui?.cards?.length);
    // the newest words stay in view; an answer with cards opens at its first line, not at its last card
    useEffect(() => {
        const box = log.current, last = msgs.at(-1);
        const el = last?.ui?.cards?.length ? box?.querySelector(`[data-msg="${last.id}"]`) : null;
        box?.scrollTo({ top: el ? el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 12 : box.scrollHeight });
    }, [msgs.length, open]);
    useEffect(() => { if (typing && !hasCards)
        log.current?.scrollTo({ top: log.current.scrollHeight }); }, [typing, hasCards]);
    useEffect(() => { if (open && !token && !hello)
        post({ action: 'hello', page: page ?? location.pathname }).then((p) => { if (p.ok && p.choices?.length)
            setHello({ greeting: p.greeting ?? '', choices: p.choices }); }).catch(() => undefined); }, [open, token, hello, post, page]);
    // what this chat liked and turned down is read once; a tap is shown at once and then kept
    useEffect(() => { if (token && anyCards)
        post({ action: 'taste', token }).then((p) => { if (p.ok && !touched.current)
            setTastes({ liked: p.liked ?? [], passed: p.passed ?? [] }); }).catch(() => undefined); }, [token, anyCards, post]);
    const taste = async (id, liked) => {
        const was = tastes?.liked.includes(id) ? true : tastes?.passed.includes(id) ? false : null;
        const show = (v) => setTastes((t) => ({ liked: [...(t?.liked ?? []).filter((x) => x !== id), ...(v === true ? [id] : [])], passed: [...(t?.passed ?? []).filter((x) => x !== id), ...(v === false ? [id] : [])] }));
        touched.current = true;
        setError('');
        show(liked);
        const p = await post({ action: 'taste', token, item: id, liked }).catch(() => null);
        if (!p?.ok) {
            show(was);
            setError('That was not saved. Please try again.');
        }
    };
    const ensure = async () => {
        if (token)
            return token;
        const p = await post({ action: 'open', vid: vid(storageKey), page: page ?? location.pathname, item, greet: true });
        if (!p.ok || !p.token) {
            setError('Chat is not available right now. Please try again in a moment.');
            return null;
        }
        store(storageKey).set(p.token);
        setToken(p.token);
        merge(p);
        return p.token;
    };
    const send = (e) => { e.preventDefault(); void say(text.trim(), true); };
    const say = async (t, typed = false) => {
        if (!t || busy)
            return;
        setBusy(true);
        setError('');
        const tok = await ensure();
        if (!tok) {
            setBusy(false);
            return;
        }
        setMsgs((c) => [...c, { id: -Date.now(), sender: 'visitor', body: t }]);
        if (typed)
            setText('');
        try {
            merge(await post({ action: 'send', token: tok, text: t, after: last.current }));
        }
        catch {
            setError('Your message did not send. Please try again.');
            if (typed)
                setText(t);
        }
        setBusy(false);
    };
    const person = async () => { const tok = await ensure(); if (tok)
        merge(await post({ action: 'person', token: tok, after: last.current })); };
    const leave = async (e) => {
        e.preventDefault();
        const v = contact.trim();
        if (!v || !token)
            return;
        const p = await post(emailOnly || v.includes('@') ? { action: 'contact', token, email: v } : { action: 'contact', token, phone: v });
        if (p.ok) {
            setHasContact(true);
            setContact('');
        }
        else
            setError(emailOnly ? 'That did not look like an email.' : 'That did not look like a phone number or an email.');
    };
    // the choices of the newest message only: an older question is answered already
    const newest = msgs.at(-1), choices = !newest ? (token ? [] : hello?.choices ?? []) : status === 'closed' || newest.sender === 'visitor' ? [] : newest.ui?.choices ?? [];
    return (_jsxs("div", { className: "akch", "data-ak-float": "br", "data-ak-kind": "chat", "data-ak-slot": "0", "data-open": open ? 'true' : 'false', children: [open && (_jsxs("section", { className: "akch-panel", role: "dialog", "aria-label": `Chat with ${brand}`, children: [_jsxs("header", { className: "akch-head", children: [_jsx("strong", { children: agent ? `${agent} from ${brand}` : brand }), _jsx("button", { type: "button", className: "akch-x", "aria-label": "Close chat", onClick: () => setOpen(false), children: "\u00D7" })] }), _jsxs("div", { className: "akch-log", ref: log, role: "log", "aria-live": "polite", "aria-label": "Messages", tabIndex: 0, children: [!msgs.length && !token && hello?.greeting && _jsx("p", { className: "akch-msg akch-msg--them", children: hello.greeting }), msgs.filter((m) => m.sender !== 'system').map((m) => [
                                _jsx("p", { "data-msg": m.id, className: `akch-msg akch-msg--${m.sender === 'visitor' ? 'me' : 'them'}`, children: m.body }, m.id),
                                m.ui?.cards?.length ? _jsx(Cards, { cards: m.ui.cards, tastes: tastes, onTaste: taste, onSay: say, busy: busy }, `c${m.id}`) : null
                            ]), choices.length > 0 && _jsx("div", { className: "akch-choices", role: "group", "aria-label": "Choices", children: choices.map((x) => _jsx("button", { type: "button", disabled: busy, onClick: () => void say(x), children: x }, x)) }), typing && _jsx("p", { className: "akch-msg akch-msg--them akch-typing", "aria-label": "Typing", children: "\u2026" }), status === 'waiting' && _jsx("p", { className: "akch-note", children: "A team member will join soon." }), status === 'closed' && _jsx("p", { className: "akch-note", children: "This chat is closed. Write a message to start again." })] }), !hasContact && token && msgs.length > 1 && (_jsxs("form", { className: "akch-contact", onSubmit: leave, children: [_jsx("label", { htmlFor: "akch-contact", children: emailOnly ? 'Your email, in case we get cut off' : 'Phone or email, in case we get cut off' }), _jsxs("div", { children: [_jsx("input", { id: "akch-contact", value: contact, onChange: (e) => setContact(e.target.value), autoComplete: "email" }), _jsx("button", { type: "submit", children: "Save" })] })] })), error && _jsx("p", { className: "akch-error", role: "alert", children: error }), _jsxs("form", { className: "akch-form", onSubmit: send, children: [_jsx("textarea", { value: text, rows: 2, maxLength: 2000, placeholder: placeholder, "aria-label": "Your message", onChange: (e) => { setText(e.target.value); if (token)
                                    void post({ action: 'typing', token }).catch(() => undefined); }, onKeyDown: (e) => { if (e.key === 'Enter' && !e.shiftKey) {
                                    e.preventDefault();
                                    e.currentTarget.form?.requestSubmit();
                                } } }), _jsxs("div", { className: "akch-actions", children: [status === 'ai' && _jsx("button", { type: "button", className: "akch-link", onClick: person, children: "Talk to a person" }), _jsx("button", { type: "submit", disabled: busy || !text.trim(), children: "Send" })] })] })] })), _jsxs("button", { type: "button", className: "akch-launch", "aria-expanded": open, onClick: () => setOpen((o) => !o), children: [open ? 'Close' : 'Chat', !open && unread > 0 && _jsx("span", { className: "akch-badge", children: unread })] })] }));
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
            const liked = !!tastes?.liked.includes(c.id);
            if (tastes?.passed.includes(c.id))
                return _jsxs("li", { className: "akch-card akch-card--no", children: [_jsxs("span", { children: [_jsx("b", { children: c.name }), " ", CARD.passed] }), _jsx("button", { type: "button", className: "akch-link", "aria-label": `${CARD.undo}: ${c.name}`, onClick: (e) => set(e, c.id, null), children: CARD.undo })] }, c.id);
            return (_jsxs("li", { className: "akch-card", children: [c.photo && _jsx("img", { src: c.photo, alt: "", width: 84, height: 84, loading: "lazy" }), _jsx("p", { className: "akch-card__name", children: c.name }), c.meta && _jsx("p", { children: c.meta }), c.price && _jsx("p", { className: "akch-card__price", children: c.price }), tastes && _jsxs("div", { className: "akch-card__row", children: [_jsx("button", { type: "button", "data-on": liked, "aria-label": `${liked ? CARD.liked : CARD.like}: ${c.name}`, onClick: (e) => set(e, c.id, liked ? null : true), children: liked ? CARD.liked : CARD.like }), _jsx("button", { type: "button", "aria-label": `${CARD.pass}: ${c.name}`, onClick: (e) => set(e, c.id, false), children: CARD.pass })] }), _jsxs("div", { className: "akch-card__row", children: [c.href && _jsx("a", { href: c.href, "aria-label": `${CARD.view}: ${c.name}`, children: CARD.view }), _jsx("button", { type: "button", className: "akch-card__ask", "aria-label": `${CARD.ask}: ${c.name}`, disabled: busy, onClick: () => onSay(askAbout(c)), children: CARD.ask })] })] }, c.id));
        }) }));
}
