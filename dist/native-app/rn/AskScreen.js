import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Keyboard, KeyboardAvoidingView, Modal, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ASK_GUARD_MS, ASK_LOOK_MS, askHead, askOutcome, askView, laterChoices, neededBy, NO_ASK } from '../../ask/model';
import { askBusy, holdAsk } from '../ask-open';
import { pullHeld } from './hold';
import { Button, Field, H1, Note, P } from './ui';
import { space, type, useTheme } from './theme';
/** Put it in a screen that holds the person (a signature, a handover, a payment): no question shows until it is done. `on`: this screen is the one in front. */
export function useAskHolds(on = true) { useEffect(() => (on ? holdAsk() : undefined), [on]); }
/** The questions of the agents in the phone app: the same model and the same answers as the website's AskScreen. Mount it once, beside the pages of a
 *  signed-in staff portal. `call` posts to the route of askAction; `open` opens a page of the app or the site. */
export function AskScreen({ call, open, onPage = false, every = 15_000, version }) {
    const { c, reduce } = useTheme();
    const [list, setList] = useState(NO_ASK), [now, setNow] = useState(0), [busy, setBusy] = useState(false), [aside, setAside] = useState([]), [want, setWant] = useState(null);
    const [shown, setShown] = useState(null), [note, setNote] = useState(''), [typing, setTyping] = useState(false), [text, setText] = useState(''), [sending, setSending] = useState(null), [error, setError] = useState('');
    const since = useRef(0), cur = useRef(null), words = useRef(''), up = useRef(false), last = useRef(''), onCall = useRef(call);
    onCall.current = call;
    words.current = text;
    const look = useCallback(() => { setBusy(up.current ? askBusy({ typing: false, sheet: false, open: true }) : askBusy({ typing: Keyboard.isVisible(), sheet: pullHeld() })); setNow(Date.now()); }, []);
    const load = useCallback(async () => {
        if (AppState.currentState !== 'active')
            return;
        const r = await onCall.current({ action: 'read', what: 'list' }).catch(() => ({ ok: false }));
        if (!r.ok)
            return;
        const got = r.data, was = cur.current, said = was ? askOutcome(got.questions, was.id, Date.now()) : null;
        if (was && said) {
            setNote(said);
            if (words.current.trim()) {
                setList({ ...got, questions: got.questions.map((x) => (x.id === was.id ? { ...was } : x)) });
                return;
            }
            cur.current = null;
        } // what is typed stays; the server says who was first
        setList(got);
        look();
    }, [look]);
    useEffect(() => { void load(); }, [load, version]);
    useEffect(() => {
        const t = setInterval(() => void load(), every), l = setInterval(look, ASK_LOOK_MS), a = AppState.addEventListener('change', (s) => { if (s === 'active')
            void load(); });
        return () => { clearInterval(t); clearInterval(l); a.remove(); };
    }, [load, look, every]);
    const v = askView(list.questions, now, { busy: busy === 'hold' ? busy : busy && !list.questions.some((x) => x.id === want), aside, onPage, shown }), q = v.q, full = v.mode === 'full';
    useEffect(() => { up.current = full; cur.current = full ? q : null; }, [full, q]);
    useEffect(() => {
        if (!full || !q)
            return;
        since.current = Date.now();
        setShown(q.id);
        if (last.current !== q.id) {
            last.current = q.id;
            setTyping(false);
            setText('');
            setError('');
        } // back from a call: what was typed is still there
    }, [full, q?.id]);
    useEffect(() => { if (!note || full)
        return; const t = setTimeout(() => setNote(''), 5000); return () => clearTimeout(t); }, [note, full]);
    const send = async (key, body) => {
        if (!q || sending || Date.now() - since.current < ASK_GUARD_MS)
            return;
        setSending(key);
        setError('');
        setNote('');
        const r = await call({ action: 'do', id: q.id, via: 'app', ...body }).catch(() => ({ ok: false, error: 'No connection. Try again.' }));
        setSending(null);
        if (r.ok) {
            words.current = '';
            setText('');
            setTyping(false);
        }
        else
            setError(r.error ?? 'That did not work. Try again.');
        await load();
    };
    const close = () => { if (q) {
        setAside(list.questions.map((x) => x.id));
        setWant(null);
        setNote('');
    } };
    const need = q && neededBy(q);
    return (_jsxs(_Fragment, { children: [_jsx(Modal, { visible: full && !!q, animationType: reduce ? 'none' : 'fade', onRequestClose: close, supportedOrientations: ['portrait', 'landscape'], children: q ? _jsx(SafeAreaView, { style: { flex: 1, backgroundColor: c.bg }, children: _jsxs(KeyboardAvoidingView, { behavior: "padding", style: { flex: 1 }, children: [_jsx(View, { style: { alignItems: 'flex-end', paddingHorizontal: space.l, paddingTop: space.s }, children: _jsx(Button, { title: "Close", kind: "quiet", onPress: close }) }), _jsxs(ScrollView, { contentContainerStyle: { flexGrow: 1, justifyContent: 'center', padding: space.l, gap: space.m, width: '100%', maxWidth: 640, alignSelf: 'center' }, keyboardShouldPersistTaps: "handled", children: [note ? _jsx(Note, { kind: "warn", children: note }) : null, v.more > 0 ? _jsx(P, { quiet: true, children: `${v.more} more after this one` }) : null, _jsx(P, { children: [askHead(q), q.who ? `about ${q.who}` : ''].filter(Boolean).join(' ') }), _jsx(H1, { children: q.title }), q.body ? _jsx(P, { children: q.body }) : null, q.advice ? _jsx(View, { style: { backgroundColor: c.surface, borderRadius: 12, padding: space.l }, children: _jsx(P, { children: `Recommended: ${q.advice}` }) }) : null, need ? _jsx(P, { quiet: true, children: need }) : null, q.options.map((o) => _jsxs(View, { style: { gap: space.xs }, children: [_jsx(Button, { title: o.label, kind: o.recommended ? 'primary' : 'quiet', busy: sending === o.key, disabled: !!sending, onPress: () => send(o.key, { do: 'answer', key: o.key }) }), o.note ? _jsx(Text, { style: { color: c.text2, fontSize: type.small }, children: o.note }) : null] }, o.key)), q.allow_text && !typing ? _jsx(Button, { title: "Type an answer", kind: "quiet", disabled: !!sending, onPress: () => setTyping(true) }) : null, q.allow_text && typing ? _jsxs(_Fragment, { children: [_jsx(Field, { label: "What should the agent do?", value: text, onChangeText: setText, multiline: true, maxLength: 1000, autoFocus: true }), _jsx(Button, { title: "Send", busy: sending === 'text', disabled: !text.trim() || !!sending, onPress: () => send('text', { do: 'answer', text: text.trim() }) })] }) : null, error ? _jsx(Note, { kind: "bad", children: error }) : null, q.url ? _jsx(Button, { title: q.url_label || 'Open the record', kind: q.todo ? 'primary' : 'quiet', onPress: () => { const to = q.url; close(); open(to); } }) : null, _jsx(P, { quiet: true, children: "Ask me again" }), _jsx(View, { style: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s }, children: laterChoices(list).map((l) => _jsx(Button, { title: l.label, kind: "quiet", busy: sending === l.in, disabled: !!sending, onPress: () => send(l.in, { do: 'later', in: l.in }) }, l.in)) })] })] }) }) : null }), (v.mode === 'bar' && q) || (note && !full) ? _jsx(SafeAreaView, { edges: ['bottom', 'left', 'right'], pointerEvents: "box-none", style: { position: 'absolute', left: 0, right: 0, bottom: 0 }, children: _jsxs(View, { accessibilityLiveRegion: "polite", style: { margin: space.m, padding: space.m, borderRadius: 16, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, flexDirection: 'row', alignItems: 'center', gap: space.m, width: 'auto', maxWidth: 640 }, children: [_jsx(Text, { numberOfLines: 3, style: { flex: 1, color: c.text, fontSize: type.body }, children: v.mode === 'bar' && q ? `${askHead(q)}: ${q.title}` : note }), v.mode === 'bar' && q ? _jsx(Button, { title: "Answer", onPress: () => { Keyboard.dismiss(); setAside((a) => a.filter((x) => x !== q.id)); setWant(q.id); } }) : null] }) }) : null] }));
}
