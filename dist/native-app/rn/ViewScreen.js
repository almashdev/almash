import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { PullActionsList } from './PullActions';
import { Blocks, confirmAct } from './Blocks';
import { Button, Field, Note, Sheet, Skeleton } from './ui';
import { space, useTheme } from './theme';
import { query } from '../api-core';
const split = (to) => { const i = to.indexOf('?'); return i < 0 ? { path: to, query: '' } : { path: to.slice(0, i), query: to.slice(i + 1) }; };
// The one screen every website page and portal screen renders through (REQ-094): it asks /api/m/v1/v/<path>, draws the
// answer with the app's own components, refreshes by pulling down, searches on a short pull, opens the actions tray on a
// longer pull, reloads itself on live lists, and shows loading, empty, error and offline states.
/** `views` is the brand's api client (createClient), `go` opens an in-app route or an outside link. */
export function ViewScreen({ path, extra, views, go }) {
    const { c } = useTheme();
    const { path: p, query: q0 } = split(path);
    const [doc, setDoc] = useState(null);
    const [err, setErr] = useState(null);
    const [busy, setBusy] = useState(false);
    const [find, setFind] = useState(false);
    const [term, setTerm] = useState('');
    const [msg, setMsg] = useState(null);
    const qs = useRef(new URLSearchParams(q0));
    const load = useCallback(async () => {
        const r = await views.get(`/v${p}${query({ ...Object.fromEntries(qs.current), ...extra })}`);
        if (r.ok) {
            setDoc(r.data);
            setErr(null);
        }
        else
            setErr({ text: r.error, offline: r.code === 'offline' });
    }, [p, extra, views]);
    useEffect(() => { Promise.resolve().then(load); }, [load]);
    useEffect(() => { if (!doc?.live)
        return; const t = setInterval(load, doc.live * 1000); return () => clearInterval(t); }, [doc?.live, load]);
    const run = async (a, values = {}) => {
        if (!(await confirmAct(a)))
            return { ok: false };
        setBusy(true);
        const r = await views.post(`/v${p}${query({ ...Object.fromEntries(qs.current), act: a.act })}`, { ...a.params, ...values });
        setBusy(false);
        if (!r.ok) {
            setMsg({ ok: false, text: r.error });
            return { ok: false, message: r.error };
        }
        if (r.data.message)
            setMsg({ ok: true, text: r.data.message });
        if (r.data.to)
            go(r.data.to);
        else if (r.data.reload !== false)
            await load();
        return { ok: true, message: r.data.message };
    };
    const onAction = (id) => {
        const a = doc?.pull?.find((x) => x.id === id);
        if (!a)
            return;
        if (a.act)
            run(a.act);
        else if (a.to)
            go(a.to);
    };
    if (!doc)
        return (_jsx(View, { style: { flex: 1, backgroundColor: c.bg, padding: space.l, gap: space.m }, children: err ? _jsxs(_Fragment, { children: [_jsx(Note, { kind: "bad", children: err.text }), _jsx(Button, { title: err.offline ? 'Try again' : 'Reload', onPress: load })] }) : _jsx(Skeleton, { lines: 6 }) }));
    return (_jsxs(View, { style: { flex: 1, backgroundColor: c.bg }, children: [_jsx(PullActionsList, { data: [...(doc.title ? [{ t: 'h1', text: doc.title }] : []), ...doc.blocks], keyExtractor: (_, i) => String(i), renderItem: ({ item }) => _jsx(View, { style: { paddingHorizontal: space.l, paddingVertical: space.s }, children: _jsx(Blocks, { blocks: [item], go: go, run: run, busy: busy }) }), actions: (doc.pull ?? []).map((a) => ({ id: a.id, label: a.label })), onAction: onAction, onRefresh: load, hasSearch: !!doc.search, onSearch: () => setFind(true), header: err ? _jsx(View, { style: { padding: space.l }, children: _jsx(Note, { kind: "bad", children: err.offline ? 'You are offline. Showing the last answer.' : err.text }) }) : msg ? _jsx(View, { style: { padding: space.l }, children: _jsx(Note, { kind: msg.ok ? 'ok' : 'bad', children: msg.text }) }) : null, contentContainerStyle: { paddingBottom: space.xl } }), _jsxs(Sheet, { open: find, onClose: () => setFind(false), title: "Search", children: [_jsx(Field, { label: "Search", value: term, onChangeText: setTerm, returnKeyType: "search", onSubmitEditing: () => { qs.current.set('q', term); setFind(false); load(); } }), _jsx(Button, { title: "Search", onPress: () => { qs.current.set('q', term); setFind(false); load(); } }), term ? _jsx(Button, { kind: "quiet", title: "Clear", onPress: () => { qs.current.delete('q'); setTerm(''); setFind(false); load(); } }) : null] })] }));
}
