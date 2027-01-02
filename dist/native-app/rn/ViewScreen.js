import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, Share, useWindowDimensions, View } from 'react-native';
import { PullActionsList } from './PullActions';
import { Blocks, confirmAct } from './Blocks';
import { Button, Field, Note, Sheet, Skeleton } from './ui';
import { radius, space, useTheme } from './theme';
import { query } from '../api-core';
import { hasFile } from '../files-logic';
import { saveAndShare } from './files';
import { Frame } from './layout';
import { Part, setHere } from './problem';
import { tabTitle } from '../bar-map';
import { BarFrame, useBarActs, useBarSearch, useBarTitle } from './bar';
import { HeadCtx } from './bar-head';
import { BarTitle } from './bar-title';
import { mapsLink } from '../directions';
import { Done } from './Done';
import { SavedLine, useSavedReload } from './saved-files';
import { blockKeys } from '../block-keys';
import { anchorIndex, localAnchor, splitHash } from '../anchors';
import { buttonRows, LARGE_TEXT, nextAction } from '../look';
/** A bar button's place: a call, the phone's share sheet, or a page as any link. */
function openFromBar(to, go) {
    if (to.startsWith('tel:'))
        void Linking.openURL(to).catch(() => undefined);
    else if (to.startsWith('share:')) {
        const url = to.slice(6);
        void Share.share({ message: url, url }).catch(() => undefined);
    }
    else
        go(to);
}
const split = (to) => { const { path: bare } = splitHash(to); const i = bare.indexOf('?'); return i < 0 ? { path: bare, query: '' } : { path: bare.slice(0, i), query: bare.slice(i + 1) }; };
// The one screen every website page and portal screen renders through (REQ-094): it asks /api/m/v1/v/<path>, draws the
// answer with the app's own components, refreshes by pulling down, searches on a short pull, opens the actions tray on a
// longer pull, reloads itself on live lists, and shows loading, empty, error and offline states.
/** `views` is the brand's api client (createClient), `go` opens an in-app route or an outside link. `upload` (createUpload in
 *  ./files) sends a form with a picked file as multipart; `startHandoff` (createHandoff in ./handoff) opens a hand-off through
 *  the phone's browser. A brand without files or hand-offs leaves them out; a file answer is saved and shared either way.
 *  With the bar on (bar.tsx) a page opened over the tabs brings its own; in a tab it uses the tab's. */
export function ViewScreen(props) {
    return _jsx(BarFrame, { at: { path: props.path }, children: _jsx(Page, { ...props }) });
}
function Page({ path, extra, views, go: goOut, upload, startHandoff, custom }) {
    const head = useContext(HeadCtx);
    const { c } = useTheme();
    const { path: p, query: q0 } = split(path);
    const [doc, setDoc] = useState(null);
    const [savedAt, setSavedAt] = useState(null);
    const [err, setErr] = useState(null);
    const [busy, setBusy] = useState(false);
    const [find, setFind] = useState(false);
    const [term, setTerm] = useState('');
    const [msg, setMsg] = useState(null);
    // the answer to a button low on a long page stood at the top, out of sight: there it stands over the page instead
    const deep = useRef(false);
    const say = (ok, text) => setMsg({ ok, text, over: deep.current });
    useEffect(() => { if (!msg?.over || !msg.ok)
        return; const t = setTimeout(() => setMsg(null), 6000); return () => clearTimeout(t); }, [msg]);
    const qs = useRef(new URLSearchParams(q0));
    const list = useRef(null);
    // a tab with the bar on says a short page name once, as its large title; else the page starts with it
    const name = head?.tab ? tabTitle(head.label, doc?.title) : { title: doc?.title ?? '', said: false };
    const own = !!doc?.title && !name.said;
    const offset = own ? 1 : 0;
    const oneUp = useWindowDimensions().fontScale > LARGE_TEXT;
    const scrollTo = useCallback((id) => {
        const at = doc ? anchorIndex(doc.blocks, id) : -1;
        const i = at < 0 ? -1 : offset + buttonRows(doc.blocks, oneUp).findIndex((row) => row.includes(doc.blocks[at]));
        if (i >= 0)
            list.current?.scrollToIndex({ index: i, animated: true, viewPosition: 0 });
    }, [doc, offset, oneUp]);
    // a link to "#id" or "<this path>#id" scrolls here; anything else opens as before
    const go = useCallback((to) => { const a = localAnchor(to, p); const maps = mapsLink(to, Platform.OS); if (a)
        scrollTo(a);
    else if (maps)
        void Linking.openURL(maps).catch(() => undefined);
    else
        goOut(to); }, [p, scrollTo, goOut]);
    const want = splitHash(path).hash;
    const done = useRef('');
    useEffect(() => { if (doc && want && done.current !== `${p}#${want}`) {
        done.current = `${p}#${want}`;
        setTimeout(() => scrollTo(want), 150);
    } }, [doc, want, p, scrollTo]);
    const load = useCallback(async () => {
        const r = await views.get(`/v${p}${query({ ...Object.fromEntries(qs.current), ...extra })}`);
        if (r.ok) {
            setDoc(r.data);
            setSavedAt(r.savedAt ?? null);
            setErr(null);
        }
        else if (r.doc && typeof r.doc === 'object' && Array.isArray(r.doc.blocks)) {
            setDoc(r.doc);
            setSavedAt(null);
            setErr(null);
        } // the server's own error page (a 404)
        else {
            setSavedAt(null);
            setErr({ text: r.error, offline: r.code === 'offline' });
        }
        return r.ok;
    }, [p, extra, views]);
    useEffect(() => { setHere(p); Promise.resolve().then(load); }, [load, p]);
    useSavedReload(savedAt !== null || !!err?.offline, load);
    useEffect(() => { if (!doc?.live)
        return; const t = setInterval(load, doc.live * 1000); return () => clearInterval(t); }, [doc?.live, load]);
    const ask = useCallback(async (at) => {
        const r = await views.get(at);
        return r.ok ? { status: 200, body: r.data } : { status: r.code === 'auth' ? 401 : r.code === 'not_found' ? 403 : 0, body: { error: r.error } };
    }, [views]);
    const run = async (a, values = {}) => {
        if (!(await confirmAct(a)))
            return { ok: false };
        setBusy(true);
        setMsg((m) => (m?.over ? null : m));
        const url = `/v${p}${query({ ...Object.fromEntries(qs.current), act: a.act })}`, body = { ...a.params, ...values };
        // a form with a picked file goes as multipart; a file answer is saved and shared; a hand-off opens the phone's browser
        const r = upload && hasFile(body) ? await upload(url, body) : await views.post(url, body);
        const side = r.ok && r.data.file ? await saveAndShare(r.data.file) : r.ok && r.data.handoff ? await (startHandoff?.(r.data.handoff) ?? Promise.resolve({ ok: false, message: 'This app build cannot open that. Update the app.' })) : null;
        setBusy(false);
        if (!r.ok) {
            say(false, r.error);
            return { ok: false, message: r.error };
        }
        if (side) {
            if (!side.ok)
                say(false, side.message ?? 'That did not work. Try again.');
            return { ok: side.ok, message: side.message };
        }
        if (r.data.message)
            say(true, r.data.message);
        let read = false;
        if (r.data.to)
            go(r.data.to);
        else if (r.data.reload !== false)
            read = await load();
        return { ok: true, message: r.data.message, read };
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
    const search = (q) => { if (q.trim())
        qs.current.set('q', q.trim());
    else
        qs.current.delete('q'); load(); };
    const typed = useRef('');
    useBarTitle(doc ? name.title : null, own);
    useBarSearch(doc?.search ? { placeholder: 'Search', value: typed.current, onChange: (v) => { typed.current = v; }, onSubmit: () => search(typed.current) } : null);
    useBarActs(!doc ? [] : doc.bar ? doc.bar.map((b) => ({ key: b.key, item: { label: b.label, badge: b.badge, danger: b.act?.kind === 'danger', onPress: () => { if (b.act)
                void run(b.act);
            else if (b.to)
                openFromBar(b.to, go); } } }))
        : (doc.pull ?? []).map((a) => ({ key: 'page', item: { label: a.label, onPress: () => onAction(a.id) } })));
    const said = msg ? msg.ok ? _jsx(Done, { children: msg.text }, msg.text) : _jsx(Note, { kind: "bad", children: msg.text }) : null;
    const note = said && !msg?.over ? _jsx(View, { style: { padding: space.l }, children: said }) : null;
    if (!doc)
        return (_jsxs(View, { style: { flex: 1, backgroundColor: c.bg, padding: space.l, gap: space.m }, children: [head ? _jsx(View, { style: { margin: -space.l, marginBottom: 0 }, children: _jsx(BarTitle, {}) }) : null, err ? _jsxs(_Fragment, { children: [_jsx(Note, { kind: "bad", children: err.text }), _jsx(Button, { title: err.offline ? 'Try again' : 'Reload', onPress: load })] }) : _jsx(Skeleton, { lines: 6 })] }));
    const data = buttonRows([...(own ? [{ t: 'h1', text: doc.title }] : []), ...doc.blocks], oneUp), keys = blockKeys(data.map((row) => row[0]));
    const offer = nextAction(doc), next = offer && { label: offer.label, onPress: () => { if (offer.act)
            void run(offer.act);
        else if (offer.to)
            openFromBar(offer.to, go); } };
    return (_jsxs(View, { style: { flex: 1, backgroundColor: c.bg }, children: [_jsx(Frame, { wide: doc.wide, children: _jsx(PullActionsList, { listRef: list, deep: deep, over: said && msg?.over ? _jsx(Pressable, { accessible: false, onPress: () => setMsg(null), style: { padding: space.m, borderRadius: radius.inner, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, boxShadow: '0 4px 16px rgba(0,0,0,0.18)' }, children: said }) : null, onScrollToIndexFailed: (f) => { list.current?.scrollToOffset({ offset: f.averageItemLength * f.index, animated: true }); setTimeout(() => list.current?.scrollToIndex({ index: f.index, animated: true }), 200); }, data: data, keyExtractor: (_, i) => keys[i] ?? String(i), renderItem: ({ item }) => _jsx(View, { style: { paddingHorizontal: space.l, paddingVertical: space.s }, children: _jsx(Part, { id: item[0].t, of: item[0], children: _jsx(Blocks, { blocks: item, page: doc.blocks, next: next, go: go, run: run, busy: busy, custom: custom, ask: ask }) }) }), actions: (doc.pull ?? []).map((a) => ({ id: a.id, label: a.label })), onAction: onAction, onRefresh: load, hasSearch: !!doc.search && !head, onSearch: () => setFind(true), header: savedAt ? _jsxs(View, { children: [_jsx(SavedLine, { at: savedAt }), note] }) : err ? _jsx(View, { style: { padding: space.l }, children: _jsx(Note, { kind: "bad", children: err.offline ? 'You are offline. Showing the last answer.' : err.text }) }) : note, contentInsetAdjustmentBehavior: "automatic", contentContainerStyle: { paddingBottom: space.xl } }) }), _jsxs(Sheet, { open: find, onClose: () => setFind(false), title: "Search", children: [_jsx(Field, { label: "Search", value: term, onChangeText: setTerm, returnKeyType: "search", onSubmitEditing: () => { qs.current.set('q', term); setFind(false); load(); } }), _jsx(Button, { title: "Search", onPress: () => { qs.current.set('q', term); setFind(false); load(); } }), term ? _jsx(Button, { kind: "quiet", title: "Clear", onPress: () => { qs.current.delete('q'); setTerm(''); setFind(false); load(); } }) : null] })] }));
}
