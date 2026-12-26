import { useCallback, useEffect, useRef, useState } from 'react';
import { useChatUi } from "./useChatUi.js";
import { askContact, CHAT_WORDS as W, contactBody, emptyChat, isChatToken, mergeChat, withMine, withoutMine } from "./visitor-state.js";
export function useVisitorChat({ open, active = true, emailOnly = false, ...o }) {
    const [s, setS] = useState(() => emptyChat());
    const [text, setText] = useState(''), [contact, setContact] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
    const now = useRef({ ...o, s, open });
    now.current = { ...o, s, open };
    const told = useRef(0), sending = useRef(false), kept = useRef(null), opening = useRef(null), forgot = useRef(false), asking = useRef(false);
    const post = useCallback((b) => Promise.resolve().then(() => now.current.post(b)).catch(() => null), []);
    const merge = useCallback((p) => { if (!p.ok && p.error === 'not_found') {
        forgot.current = true;
        void now.current.keep.set(null);
    } setS((cur) => mergeChat(cur, p, now.current.open)); }, []);
    const token = s.token;
    // go on with the conversation kept on this device; one question to the device, which a first message waits for too
    const old = useCallback(() => (kept.current ??= Promise.resolve().then(() => now.current.keep.get()).then((t) => (isChatToken(t) ? t : null), () => null)), []);
    useEffect(() => { let here = true; void old().then((t) => { if (here && t)
        setS((cur) => (cur.token ? cur : { ...cur, token: t })); }); return () => { here = false; }; }, [old]);
    useEffect(() => { if (open)
        setS((cur) => (cur.unread ? { ...cur, unread: 0 } : cur)); }, [open]);
    useEffect(() => {
        if (!token || !active)
            return;
        let stop = false;
        const read = async () => { const p = await post({ action: 'poll', token, after: now.current.s.last }); if (!stop && p)
            merge(p); };
        void read();
        const t = setInterval(read, open ? 3000 : 15000);
        return () => { stop = true; clearInterval(t); };
    }, [token, open, active, post, merge]);
    const { hello, tastes, taste, choices } = useChatUi({ post, token, msgs: s.msgs, status: s.status, open, page: o.page, onError: setError });
    const start = async () => {
        const have = now.current.s.token ?? (forgot.current ? null : await old());
        if (have)
            return have;
        const p = await post({ action: 'open', vid: await now.current.vid(), page: now.current.page(), item: now.current.item, greet: true });
        if (!p?.ok || !isChatToken(p.token)) {
            setError(W.unavailable);
            return null;
        }
        forgot.current = false;
        await now.current.keep.set(p.token);
        setS((cur) => ({ ...cur, token: p.token }));
        merge(p);
        return p.token;
    };
    /** The conversation, opened once however many buttons ask for it. */
    const ensure = () => (opening.current ??= start().finally(() => { opening.current = null; }));
    const say = async (words, typed = false) => {
        if (!words || sending.current)
            return;
        sending.current = true;
        setBusy(true);
        setError('');
        try {
            const t = await ensure();
            if (!t)
                return;
            setS((cur) => withMine(cur, words));
            if (typed)
                setText((cur) => (cur.trim() === words ? '' : cur));
            const after = now.current.s.last, p = await post({ action: 'send', token: t, text: words, after });
            if (p?.ok)
                return merge(p);
            if (p)
                merge(p);
            // no answer is not "not sent": the words may have arrived before the signal went
            const seen = p?.error === 'not_found' ? null : await post({ action: 'poll', token: t, after });
            if (seen?.ok) {
                merge(seen);
                if (seen.messages?.some((m) => m.sender === 'visitor' && m.id > after && m.body === words))
                    return;
            }
            setS(withoutMine);
            setError(W.notSent);
            if (typed)
                setText((later) => (later ? `${words} ${later}` : words));
        }
        finally {
            sending.current = false;
            setBusy(false);
        }
    };
    return {
        ...s, text, contact, setContact, busy, error, hello, tastes, taste, choices, say, asks: askContact(s),
        /** the words in the box; the team sees that somebody is typing */
        type: (t) => { setText(t); if (token && Date.now() - told.current > 2500) {
            told.current = Date.now();
            void post({ action: 'typing', token });
        } },
        send: () => say(text.trim(), true),
        person: async () => { if (asking.current)
            return; asking.current = true; try {
            setError('');
            const t = await ensure();
            if (!t)
                return;
            const p = await post({ action: 'person', token: t, after: now.current.s.last });
            if (p)
                merge(p);
            if (!p?.ok)
                setError(W.unavailable);
        }
        finally {
            asking.current = false;
        } },
        leave: async () => {
            const v = contact.trim();
            if (!v || !token)
                return;
            const p = await post({ action: 'contact', token, ...contactBody(v, emailOnly) });
            if (p?.ok) {
                setError('');
                setS((cur) => ({ ...cur, hasContact: true }));
                setContact('');
            }
            else
                setError(!p ? W.unavailable : emailOnly ? W.badEmail : W.badContact);
        }
    };
}
