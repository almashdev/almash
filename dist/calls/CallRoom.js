'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { acceptSlide, openSession, orderPeople } from "./adapter.js";
export function CallRoom({ join, title, slides, side, sideTitle = 'Details', live = false, fallbackUrl, leaveHref, api = '/api/calls' }) {
    const [phase, setPhase] = useState('lobby');
    const [error, setError] = useState(null);
    const [people, setPeople] = useState([]);
    const [me, setMe] = useState(null);
    const [mic, setMic] = useState(true);
    const [cam, setCam] = useState(true);
    const [screen, setScreen] = useState(false);
    const [hands, setHands] = useState({});
    const [chat, setChat] = useState([]);
    const [unread, setUnread] = useState(0);
    const [tab, setTab] = useState(slides?.length ? 'deck' : side ? 'side' : 'chat');
    const [presenterSlide, setPresenterSlide] = useState(0);
    const [mySlide, setMySlide] = useState(0);
    const [follow, setFollow] = useState(true);
    const [liveList, setLiveList] = useState(null);
    const [session, setSession] = useState(null);
    const s = useRef(null);
    const meRole = useRef(null);
    const mySlideRef = useRef(0);
    const tabRef = useRef(tab);
    useEffect(() => { tabRef.current = tab; }, [tab]);
    useEffect(() => { mySlideRef.current = mySlide; }, [mySlide]);
    const presenting = me?.role === 'presenter';
    const n = slides?.length ?? 0;
    const shown = follow && !presenting ? presenterSlide : mySlide;
    const body = useMemo(() => JSON.stringify(join.as ?? {}), [join]);
    const presence = useCallback((event) => {
        const data = JSON.stringify({ ...JSON.parse(body), event });
        if (event === 'left' && typeof navigator !== 'undefined' && navigator.sendBeacon) {
            navigator.sendBeacon(`${api}/presence`, new Blob([data], { type: 'application/json' }));
            return;
        }
        void fetch(`${api}/presence`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: data, keepalive: true }).catch(() => undefined);
    }, [body, api]);
    const onMsg = useCallback((from, name, m, fromRole) => {
        if (m.t === 'slide' && acceptSlide(fromRole, m))
            setPresenterSlide(m.i);
        if (m.t === 'ask' && s.current && meRole.current === 'presenter')
            s.current.send({ t: 'slide', i: mySlideRef.current });
        if (m.t === 'hand')
            setHands((h) => ({ ...h, [from]: m.up }));
        if (m.t === 'chat') {
            setChat((c) => (c.some((x) => x.id === m.id) ? c : [...c, { id: m.id, from, name, text: m.text, at: m.at }].slice(-200)));
            if (tabRef.current !== 'chat')
                setUnread((u) => u + 1);
        }
    }, []);
    async function start() {
        setPhase('joining');
        setError(null);
        try {
            const r = await fetch(`${api}/${join.guest ? 'guest' : 'token'}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body });
            const t = (await r.json());
            if (!r.ok || t.error)
                throw new Error(t.error ?? 'The call could not be opened');
            if (t.provider === 'off')
                throw new Error('The call in the site is off right now. Use the outside call link.');
            const sess = await openSession({ ...t, api });
            s.current = sess;
            meRole.current = t.role;
            setMe(t);
            setSession(sess);
            sess.onChange(() => setPeople(orderPeople(sess.people())));
            sess.onMessage((rcv) => onMsg(rcv.from, rcv.name, rcv.msg, sess.people().find((p) => p.identity === rcv.from)?.role));
            sess.onEnded(() => { setPhase('left'); presence('left'); });
            await sess.connect();
            await sess.setMic(mic).catch(() => setMic(false));
            await sess.setCam(cam).catch(() => setCam(false));
            setPeople(orderPeople(sess.people()));
            setPhase('in');
            presence('joined');
            if (t.role !== 'presenter')
                sess.send({ t: 'ask' });
            else
                sess.send({ t: 'slide', i: mySlideRef.current });
        }
        catch (e) {
            setError(e.message);
            setPhase('lobby');
        }
    }
    function leave() { s.current?.disconnect(); s.current = null; setSession(null); setPhase('left'); presence('left'); }
    // the heartbeat; the presenter repeats the slide for whoever came in late; leaving the page leaves the call
    useEffect(() => {
        if (phase !== 'in')
            return;
        const hb = setInterval(() => presence('seen'), 30_000);
        const rep = setInterval(() => { if (meRole.current === 'presenter')
            s.current?.send({ t: 'slide', i: mySlideRef.current }); }, 8_000);
        const bye = () => presence('left');
        window.addEventListener('pagehide', bye);
        return () => { clearInterval(hb); clearInterval(rep); window.removeEventListener('pagehide', bye); };
    }, [phase, presence]);
    useEffect(() => () => s.current?.disconnect(), []);
    // Admin: who is in now, who left, who has not joined
    useEffect(() => {
        if (!live || phase !== 'in' || !me)
            return;
        let stop = false;
        const load = () => fetch(`${api}/live?room=${encodeURIComponent(me.room)}`).then((r) => r.json()).then((v) => { if (!stop && Array.isArray(v.in))
            setLiveList(v); }).catch(() => undefined);
        void load();
        const i = setInterval(load, 10_000);
        return () => { stop = true; clearInterval(i); };
    }, [live, phase, me, api]);
    function go(i) {
        const j = Math.max(0, Math.min(n - 1, i));
        setMySlide(j);
        if (presenting) {
            setPresenterSlide(j);
            s.current?.send({ t: 'slide', i: j });
        }
        else
            setFollow(false);
    }
    async function toggle(kind) {
        const sess = s.current;
        if (!sess)
            return;
        try {
            if (kind === 'mic') {
                await sess.setMic(!mic);
                setMic(!mic);
            }
            if (kind === 'cam') {
                await sess.setCam(!cam);
                setCam(!cam);
            }
            if (kind === 'screen') {
                await sess.setScreen(!screen);
                setScreen(!screen);
            }
        }
        catch (e) {
            setError(kind === 'screen' ? 'Screen sharing was not allowed.' : `The ${kind === 'mic' ? 'microphone' : 'camera'} is not available: ${e.message}`);
        }
    }
    function hand() { const up = !hands[me?.identity ?? '']; setHands((h) => ({ ...h, [me.identity]: up })); s.current?.send({ t: 'hand', up }); }
    function say(text) {
        const v = text.trim().slice(0, 500);
        if (!v || !me)
            return;
        const m = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, from: me.identity, name: me.name, text: v, at: Date.now() };
        setChat((c) => [...c, m]);
        s.current?.send({ t: 'chat', id: m.id, text: m.text, at: m.at });
    }
    if (phase === 'left') {
        return (_jsxs("div", { className: "call-end stack", "data-testid": "call-left", children: [_jsx("h2", { className: "call-h", children: "You left the call" }), _jsxs("div", { className: "row", children: [_jsx("button", { type: "button", className: "btn btn--primary btn--sm", onClick: () => setPhase('lobby'), "data-testid": "call-rejoin", children: "Join again" }), _jsx("a", { className: "btn btn--ghost btn--sm", href: leaveHref, children: "Back" })] })] }));
    }
    if (phase !== 'in') {
        return (_jsxs("div", { className: "call-lobby stack", "data-testid": "call-lobby", children: [_jsx("h2", { className: "call-h", children: title }), _jsx("p", { className: "small", children: "Your camera and microphone open when you join. You can turn either off at any time." }), _jsxs("div", { className: "call-lobby__opts", children: [_jsxs("label", { className: "call-check", children: [_jsx("input", { type: "checkbox", checked: mic, onChange: (e) => setMic(e.target.checked), "data-testid": "call-lobby-mic" }), " ", _jsx("span", { children: "Microphone on" })] }), _jsxs("label", { className: "call-check", children: [_jsx("input", { type: "checkbox", checked: cam, onChange: (e) => setCam(e.target.checked), "data-testid": "call-lobby-cam" }), " ", _jsx("span", { children: "Camera on" })] })] }), error && _jsx("p", { className: "alert alert--error", role: "alert", "data-testid": "call-error", children: _jsx("span", { children: error }) }), _jsxs("div", { className: "row", children: [_jsx("button", { type: "button", className: "btn btn--primary", onClick: () => void start(), disabled: phase === 'joining', title: phase === 'joining' ? 'Joining the call' : undefined, "data-testid": "call-join", "data-guide": "call-join", children: phase === 'joining' ? 'Joining...' : 'Join the call' }), fallbackUrl && _jsx("a", { className: "btn btn--ghost btn--sm", href: fallbackUrl, target: "_blank", rel: "noopener noreferrer", "data-testid": "call-fallback", children: "Use the outside call link" })] })] }));
    }
    const slide = slides?.[shown];
    const raised = people.filter((p) => hands[p.identity]);
    return (_jsxs("div", { className: "call", "data-testid": "call-room", "data-provider": me?.provider, children: [_jsxs("section", { className: "call-stage", "aria-label": "Video", children: [_jsx("ul", { className: `call-tiles call-tiles--${Math.min(people.length, 4)}`, "data-testid": "call-tiles", children: people.map((p) => _jsx(Tile, { p: p, session: session, hand: !!hands[p.identity] }, p.identity)) }), error && _jsx("p", { className: "alert alert--warn small", role: "status", children: _jsx("span", { children: error }) }), _jsxs("div", { className: "call-bar", role: "toolbar", "aria-label": "Call controls", "data-guide": "call-controls", children: [_jsx("button", { type: "button", className: `btn btn--sm ${mic ? 'btn--ghost' : 'btn--primary'}`, "aria-pressed": !mic, onClick: () => void toggle('mic'), "data-testid": "call-mic", children: mic ? 'Mute' : 'Unmute' }), _jsx("button", { type: "button", className: `btn btn--sm ${cam ? 'btn--ghost' : 'btn--primary'}`, "aria-pressed": !cam, onClick: () => void toggle('cam'), "data-testid": "call-cam", children: cam ? 'Camera off' : 'Camera on' }), _jsx("button", { type: "button", className: "btn btn--sm btn--ghost call-bar__share", "aria-pressed": screen, onClick: () => void toggle('screen'), "data-testid": "call-screen", children: screen ? 'Stop sharing' : 'Share screen' }), _jsx("button", { type: "button", className: "btn btn--sm btn--ghost", "aria-pressed": !!hands[me?.identity ?? ''], onClick: hand, "data-testid": "call-hand", "data-guide": "call-hand", children: hands[me?.identity ?? ''] ? 'Lower hand' : 'Raise hand' }), _jsx("button", { type: "button", className: "btn btn--sm btn--danger", onClick: leave, "data-testid": "call-leave", children: "Leave" })] })] }), _jsxs("aside", { className: "call-side", "aria-label": "Beside the call", children: [_jsxs("div", { className: "call-tabs", role: "tablist", children: [!!n && _jsx("button", { type: "button", role: "tab", "aria-selected": tab === 'deck', onClick: () => setTab('deck'), "data-testid": "call-tab-deck", children: "Slides" }), side && _jsx("button", { type: "button", role: "tab", "aria-selected": tab === 'side', onClick: () => setTab('side'), "data-testid": "call-tab-side", children: sideTitle }), _jsxs("button", { type: "button", role: "tab", "aria-selected": tab === 'chat', onClick: () => { setTab('chat'); setUnread(0); }, "data-testid": "call-tab-chat", children: ["Chat", unread ? ` (${unread})` : ''] }), _jsxs("button", { type: "button", role: "tab", "aria-selected": tab === 'people', onClick: () => setTab('people'), "data-testid": "call-tab-people", children: ["People (", people.length, ")", raised.length ? `, ${raised.length} hand${raised.length > 1 ? 's' : ''}` : ''] })] }), tab === 'deck' && slide && _jsxs("div", { className: "call-deck", "data-testid": "call-deck", "data-slide": shown, "data-guide": "call-deck", children: [_jsxs("p", { className: "small muted", children: ["Slide ", shown + 1, " of ", n, presenting ? ': everyone sees this one' : follow ? ': following the presenter' : ''] }), _jsx("h3", { className: "call-h", "data-testid": "call-slide-title", children: slide.title }), !!slide.points.length && _jsx("dl", { className: "th-points", children: slide.points.map((p) => _jsxs("div", { children: [_jsx("dt", { className: "small muted", children: p.label }), _jsx("dd", { children: p.value })] }, p.label)) }), !!slide.lines.length && _jsx("ul", { className: "small", children: slide.lines.map((l) => _jsx("li", { children: l }, l)) }), _jsxs("div", { className: "call-deck__nav", children: [_jsx("button", { type: "button", className: "btn btn--sm btn--ghost", onClick: () => go(shown - 1), disabled: shown === 0, title: shown === 0 ? 'This is the first slide' : undefined, "data-testid": "call-slide-prev", children: "Previous" }), _jsx("button", { type: "button", className: `btn btn--sm ${presenting ? 'btn--primary' : 'btn--ghost'}`, onClick: () => go(shown + 1), disabled: shown >= n - 1, title: shown >= n - 1 ? 'This is the last slide' : undefined, "data-testid": "call-slide-next", children: "Next" }), !presenting && !follow && _jsx("button", { type: "button", className: "btn btn--sm btn--ghost", onClick: () => setFollow(true), "data-testid": "call-slide-follow", children: "Back to the presenter" })] })] }), tab === 'side' && _jsx("div", { className: "call-panel", children: side }), tab === 'chat' && _jsxs("div", { className: "call-chat", "data-testid": "call-chat", children: [_jsx("ol", { className: "call-chat__list", "aria-live": "polite", children: chat.map((c) => _jsxs("li", { className: c.from === me?.identity ? 'is-me' : undefined, children: [_jsx("b", { children: c.from === me?.identity ? 'You' : c.name }), " ", _jsx("span", { children: c.text })] }, c.id)) }), !chat.length && _jsx("p", { className: "small muted", children: "Messages here go to everyone in the call and are not kept after it." }), _jsxs("form", { className: "call-chat__form", onSubmit: (e) => { e.preventDefault(); const f = e.currentTarget; const i = f.elements.namedItem('msg'); say(i.value); i.value = ''; }, children: [_jsx("label", { className: "vh", htmlFor: "call-msg", children: "Message" }), _jsx("input", { id: "call-msg", name: "msg", maxLength: 500, autoComplete: "off", placeholder: "Write to everyone", "data-testid": "call-chat-input" }), _jsx("button", { type: "submit", className: "btn btn--sm btn--primary", "data-testid": "call-chat-send", children: "Send" })] })] }), tab === 'people' && _jsxs("div", { className: "call-panel", "data-testid": "call-people", children: [_jsx("ul", { className: "call-people", children: people.map((p) => _jsxs("li", { children: [_jsx("span", { children: p.local ? `${p.name} (you)` : p.name }), _jsxs("span", { className: "small muted", children: [p.role === 'presenter' ? 'Presenter' : p.role === 'host' ? 'Interviewer' : p.role === 'guest' ? 'Candidate' : '', hands[p.identity] ? ' · hand raised' : '', p.mic ? '' : ' · muted'] })] }, p.identity)) }), live && liveList && _jsxs("div", { className: "stack", "data-testid": "call-live", children: [_jsxs("p", { className: "small", children: [_jsxs("b", { children: ["In the call now (", liveList.in.length, ")"] }), ": recorded as there by itself."] }), liveList.left.length > 0 && _jsxs("p", { className: "small", children: [_jsx("b", { children: "Left" }), ": ", liveList.left.map((x) => `${x.name} (${x.minutes} min)`).join(', ')] }), liveList.not_joined.length > 0 && _jsxs("p", { className: "small", "data-testid": "call-not-joined", children: [_jsxs("b", { children: ["Not joined yet (", liveList.not_joined.length, ")"] }), ": ", liveList.not_joined.map((x) => x.name).join(', ')] })] })] })] })] }));
}
function Tile({ p, session, hand }) {
    const v = useRef(null);
    const [has, setHas] = useState(false);
    const src = p.screen ? 'screen' : 'camera';
    useEffect(() => { setHas(!!(v.current && session && (p.cam || p.screen) && session.attach(p.identity, src, v.current))); }, [session, p.identity, p.cam, p.screen, src]);
    const initials = p.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
    return (_jsxs("li", { className: `call-tile${p.speaking ? ' is-speaking' : ''}${p.screen ? ' is-screen' : ''}`, "data-testid": `call-tile-${p.local ? 'me' : p.identity}`, children: [_jsx("video", { ref: v, autoPlay: true, playsInline: true, muted: p.local, hidden: !has }), !has && _jsx("span", { className: "call-tile__face", "aria-hidden": "true", children: initials }), _jsxs("span", { className: "call-tile__name", children: [p.local ? 'You' : p.name, p.mic ? '' : ' (muted)', hand ? ' (hand up)' : ''] })] }));
}
