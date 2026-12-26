import { useCallback, useEffect, useRef, useState } from 'react';
import { setTaste, tasteOf, choicesNow } from "./cards.js";
export function useChatUi({ post, token, msgs, status, open, page, onError }) {
    const [hello, setHello] = useState(null); // an empty chat of a business that has choices
    const [tastes, setTastes] = useState(null); // null: this site keeps no likes
    const touched = useRef(false), now = useRef({ post, page, onError });
    now.current = { post, page, onError };
    const anyCards = msgs.some((m) => m.ui?.cards?.length);
    useEffect(() => { if (open && !token && !hello)
        now.current.post({ action: 'hello', page: now.current.page() }).then((p) => { if (p?.ok && p.choices?.length)
            setHello({ greeting: p.greeting ?? '', choices: p.choices }); }).catch(() => undefined); }, [open, token, hello]);
    useEffect(() => { if (!token) {
        touched.current = false;
        setTastes(null);
    } }, [token]); // a new conversation starts with nothing liked
    useEffect(() => { if (token && anyCards)
        now.current.post({ action: 'taste', token }).then((p) => { if (p?.ok && !touched.current)
            setTastes({ liked: p.liked ?? [], passed: p.passed ?? [] }); }).catch(() => undefined); }, [token, anyCards]);
    const taste = useCallback(async (id, liked) => {
        const was = tasteOf(tastes, id);
        touched.current = true;
        now.current.onError('');
        setTastes((t) => setTaste(t, id, liked));
        const p = await now.current.post({ action: 'taste', token, item: id, liked }).catch(() => null);
        if (!p?.ok) {
            setTastes((t) => setTaste(t, id, was));
            now.current.onError('That was not saved. Please try again.');
        }
    }, [tastes, token]);
    return { hello, tastes, taste, choices: choicesNow(msgs, status, token ? null : hello?.choices) };
}
