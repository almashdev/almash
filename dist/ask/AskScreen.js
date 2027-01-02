'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { poller } from "../live/poll.js";
import { showPill } from "../ui/pill.js";
import { AskCard, sendAsk } from "./AskCard.js";
import { ASK_HOLDS, busyNow } from "./busy.js";
import { ASK_GUARD_MS, ASK_LOOK_MS, askHead, askOutcome, askReads, askView, isAskPage, NO_ASK } from "./model.js";
// A question an agent asks a person opens over the whole screen, on every page of the Admin and staff portals (REQ-162). Mount it once in each
// portal layout. Drawn as a modal <dialog>: the page below keeps everything typed in it. Styles: @almash/kit/ask/ask.css.
/** An answer being typed on the question's own page: it is never taken away. */
const typed = (self) => [...(self?.querySelectorAll('textarea') ?? [])].some((t) => t.value.trim() !== '');
const noCall = () => false;
export { ASK_HOLDS } from "./busy.js";
export function AskScreen({ endpoint = '/api/staff/ask', quiet = false, version, every = 15_000, holds = ASK_HOLDS, onCall = noCall }) {
    const [list, setList] = useState(NO_ASK);
    const [now, setNow] = useState(0);
    const [busy, setBusy] = useState(false);
    const [aside, setAside] = useState([]);
    const [want, setWant] = useState(null); // "Answer" pressed on the line: it opens during a call too
    const [shown, setShown] = useState(null); // the one on screen, kept while it is open
    const [late, setLate] = useState(null); // settled elsewhere while an answer was typed here
    const [note, setNote] = useState(null);
    const dlg = useRef(null), cur = useRef(null), since = useRef(0), call = useRef(false), out = useRef(0), asked = useRef(0);
    const onPage = isAskPage(usePathname() ?? '');
    const look = useCallback(() => {
        const c = onCall();
        if (c && !call.current)
            setWant(null); // a new call: the page steps back to one line
        call.current = c;
        setBusy(busyNow(document, dlg.current, { typed: typed(dlg.current), holds, onCall: c }));
        setNow(Date.now());
    }, [holds, onCall]);
    const load = useCallback(async (woke = true) => {
        if (!askReads(out.current, Date.now(), woke))
            return;
        const n = ++asked.current, r = await sendAsk(endpoint, { action: 'read', what: 'list' });
        if (r.status === 401 || r.status === 403) {
            out.current = Date.now();
            return;
        } // signed out: it goes on once the person signed in again
        out.current = 0;
        if (!r.ok || n !== asked.current)
            return; // busy or offline: the next look reads it. An older answer never replaces a newer one
        const got = r.data, at = Date.now(), was = cur.current, said = was ? askOutcome(got.questions, was.id, at) : null;
        if (was && said) {
            const keep = typed(dlg.current) && !got.questions.find((x) => x.id === was.id)?.off_until;
            const more = keep || askView(got.questions, at, { busy: false, aside: [], onPage: false }).mode !== 'none';
            if (keep)
                setLate(was);
            setNote(more ? said : null);
            if (!more)
                showPill({ message: said, tone: 'ok', ms: 5000 }); // nothing follows on the screen: the line shows on the page below
            cur.current = null;
        }
        setList(got);
        look();
    }, [endpoint, look]);
    useEffect(() => { if (!quiet)
        void load(); }, [load, quiet, version]);
    useEffect(() => {
        if (quiet)
            return;
        const due = poller(every), t = setInterval(() => { if (due())
            void load(false); }, every);
        const back = () => { if (document.visibilityState === 'visible')
            void load(); };
        document.addEventListener('visibilitychange', back);
        window.addEventListener('focus', back);
        return () => { clearInterval(t); document.removeEventListener('visibilitychange', back); window.removeEventListener('focus', back); };
    }, [load, quiet, every]);
    const any = list.questions.length > 0;
    useEffect(() => {
        if (!any)
            return;
        const t = setInterval(look, ASK_LOOK_MS);
        return () => clearInterval(t);
    }, [any, look]);
    const view = askView(list.questions, now, { busy: busy === 'hold' ? busy : busy && !list.questions.some((x) => x.id === want), aside, onPage, shown: shown?.id });
    const q = late ?? view.q;
    const mode = late ? (busy && want !== late.id ? 'bar' : 'full') : view.mode;
    useEffect(() => {
        const d = dlg.current;
        if (!late)
            cur.current = q;
        if (!d)
            return;
        if (mode === 'full' && !d.open)
            d.showModal();
        if (mode !== 'full' && d.open)
            d.close();
    }, [mode, q, late]);
    useEffect(() => {
        if (mode !== 'full')
            return;
        since.current = Date.now();
        dlg.current?.querySelector('#ask-t')?.focus(); // the keyboard starts on the title, never on an answer: a key meant for the page below answers nothing
    }, [mode, q?.id]);
    if (q && mode === 'full' && shown?.id !== q.id)
        setShown(q);
    if (quiet)
        return null;
    // closed, or its record opened: all that wait now step down to the line, so the next one does not cover what the person went to. A new one covers again
    const putAside = () => { setWant(null); setNote(null); setAside(list.questions.map((x) => x.id)); };
    const close = () => { if (late) {
        setLate(null);
        setNote(null);
    }
    else if (q)
        putAside(); };
    return (_jsxs(_Fragment, { children: [_jsxs("dialog", { ref: dlg, className: "ask-full", "aria-labelledby": "ask-t", "data-testid": "ask-full", onCancel: (e) => { e.preventDefault(); close(); }, onClose: () => { if (mode === 'full' && q && !late)
                    putAside(); }, onClickCapture: (e) => { if (Date.now() - since.current < ASK_GUARD_MS) {
                    e.preventDefault();
                    e.stopPropagation();
                } }, children: [q && _jsx("button", { type: "button", className: "ask-b ask-b--small ask-full__x", onClick: close, "data-testid": "ask-close", children: "Close" }), q && _jsxs("div", { className: "ask-full__in", children: [note && _jsx("p", { className: "ask__note", role: "status", "data-testid": "ask-note", children: note }), !late && view.more > 0 && _jsxs("p", { className: "ask__small", children: [view.more, " more after this one"] }), _jsx(AskCard, { q: q, list: list, endpoint: endpoint, titleId: "ask-t", onRecord: putAside, onSaid: (r) => { if (r.ok)
                                    setLate(null); void load(); } }, q.id)] })] }), mode === 'bar' && q && (_jsxs("div", { className: "ask-bar", role: "status", "data-testid": "ask-bar", children: [_jsxs("span", { children: [_jsxs("b", { children: [askHead(q), ":"] }), " ", q.title] }), _jsx("button", { type: "button", className: "ask-b ask-b--small ask-b--on", onClick: () => { setAside((a) => a.filter((x) => x !== q.id)); setWant(q.id); }, "data-testid": "ask-bar-open", children: "Answer" })] }))] }));
}
