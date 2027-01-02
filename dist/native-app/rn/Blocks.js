import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Fragment, useEffect, useState } from 'react';
import { Alert, Clipboard, Image, Linking, Text, useWindowDimensions, View } from 'react-native';
import { Badge, Button, Card, Empty, Field, H1, H2, Note, P, Photo, Reveal, Row, Sheet, Toggle } from './ui';
import { radius, space, type, useTheme } from './theme';
import { isPicked, sizeText } from '../files-logic';
import { pickFile } from './files';
import { LiveMap } from './LiveMap';
import { VisitorMap } from './VisitorMap';
import { drawMarketing } from './Marketing';
import { Done } from './Done';
import { DateField } from './DateField';
import { FormVoice } from './voice-slot';
import { useSavedFields } from './useSavedFields';
import { afterSent } from '../fields-saved';
import { blockKeys, onlyList } from '../block-keys';
import { foldRows } from '../form-rows';
import { fit } from '../../select/match';
import { linkParts } from '../../links/parts';
import { buttonRows, iconFor, LARGE_TEXT } from '../look';
import { isIcon, TabIcon } from './TabIcon';
/** Copies a value exactly (an amount, an address). React Native's own Clipboard, so no extra package. */
function CopyButton({ value }) {
    const [done, setDone] = useState(false);
    return _jsx(Button, { kind: "quiet", title: done ? 'Copied' : 'Copy', onPress: () => { Clipboard.setString(value); setDone(true); setTimeout(() => setDone(false), 2000); } });
}
/** A QR code from its module rows, drawn with plain views on white (scanners need the light border). */
function QrBlock({ rows, alt }) {
    const cell = Math.max(2, Math.floor(176 / Math.max(rows.length, 1)));
    return (_jsx(View, { accessible: true, accessibilityRole: "image", accessibilityLabel: alt, style: { alignSelf: 'flex-start', backgroundColor: '#FFFFFF', padding: cell * 2, borderRadius: 8 }, children: rows.map((r, y) => _jsx(View, { style: { flexDirection: 'row' }, children: [...r].map((m, x) => _jsx(View, { style: { width: cell, height: cell, backgroundColor: m === '1' ? '#000000' : '#FFFFFF' } }, x)) }, y)) }));
}
/** Web addresses in a note or a message open in the browser. */
const linked = (text) => { const parts = linkParts(text); return parts.some((p) => p.href) ? parts.map((p, i) => (p.href ? _jsx(Text, { accessibilityRole: "link", style: { textDecorationLine: 'underline' }, onPress: () => void Linking.openURL(p.href), children: p.text }, i) : p.text)) : text; };
const eyebrowOf = (text, color) => _jsx(Text, { style: { color, fontSize: type.small, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' }, children: text });
/** A PDF (or other file) from the phone's document picker, checked for size and type before it is kept in the form. */
function FileField({ f, value, set }) {
    const { c } = useTheme();
    const [problem, setProblem] = useState(null);
    const choose = async () => {
        const r = await pickFile(f.accept, f.maxBytes);
        if (!r)
            return;
        if ('problem' in r) {
            setProblem(r.problem);
            return;
        }
        setProblem(null);
        set(r.file);
    };
    return (_jsxs(View, { style: { gap: space.xs }, children: [_jsx(Text, { style: { color: c.text2, fontSize: type.small, fontWeight: '600' }, children: f.label }), isPicked(value) ? _jsxs(Text, { style: { color: c.text, fontSize: type.body }, children: [value.name, ", ", sizeText(value.size)] }) : f.hint ? _jsx(Text, { style: { color: c.text2, fontSize: type.small }, children: f.hint }) : null, _jsxs(View, { style: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s }, children: [_jsx(Button, { kind: "quiet", title: isPicked(value) ? 'Choose another file' : f.accept === 'application/pdf' ? 'Choose a PDF' : 'Choose a file', onPress: choose }), isPicked(value) ? _jsx(Button, { kind: "quiet", title: "Remove", onPress: () => set('') }) : null] }), problem ? _jsx(Note, { kind: "bad", children: problem }) : null] }));
}
/** More options than this are one button that opens a list: 48 half hours as buttons fill three screens. */
export const LONG_SELECT = 5;
function LongSelect({ f, value, set }) {
    const { c } = useTheme();
    const [open, setOpen] = useState(false), [find, setFind] = useState('');
    const chosen = f.options.find((o) => o.value === value), close = () => { setOpen(false); setFind(''); };
    const shown = fit(f.options, find, (o) => o.label);
    return (_jsxs(View, { style: { gap: space.xs }, children: [_jsx(Text, { style: { color: c.text2, fontSize: type.small, fontWeight: '600' }, children: f.label }), _jsx(Button, { kind: "quiet", title: chosen?.label ?? 'Choose', onPress: () => setOpen(true) }), _jsxs(Sheet, { open: open, onClose: close, title: f.label, children: [_jsx(Field, { label: "Search", value: find, onChangeText: setFind, autoCorrect: false, returnKeyType: "search" }), shown.map((o) => _jsx(Button, { kind: o.value === value ? 'primary' : 'quiet', title: o.label, onPress: () => { set(o.value); close(); } }, o.value)), shown.length ? null : _jsx(Text, { style: { color: c.text2, fontSize: type.body }, children: "Nothing fits. Try another word." })] })] }));
}
const tone = (t) => t ?? 'plain';
/** The colour of a row's last words: a badge says late or paid, any other word stays grey. */
const rowTone = (t) => (t && t !== 'accent' ? t : undefined);
function FormBlock({ b, run, busy }) {
    const saved = Object.fromEntries(b.fields.map((f) => [f.id, f.kind === 'switch' ? !!f.value : f.value ?? '']));
    const [v, setV] = useState(saved);
    const [sent, setSent] = useState(null);
    const [more, setMore] = useState([]); // rows opened by hand, for each set of rows
    useSavedFields(saved, setV);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per send, with the page that came back
    useEffect(() => { if (sent) {
        setV((x) => afterSent(sent, saved, x));
        setMore([]);
    } }, [sent]);
    const { hidden, after } = foldRows(b.repeat ?? [], more, saved, v);
    const [msg, setMsg] = useState(null);
    const { c } = useTheme();
    const missing = b.fields.filter((f) => 'required' in f && f.required && !String(v[f.id] ?? '').trim()).map((f) => f.label);
    const send = async () => {
        const r = await run(b.submit, v);
        // a file that went up is not sent twice, nor is a message once its page came back; a form that only answers (an estimate) keeps what was typed
        if (r.ok && r.read)
            setSent(v);
        else if (r.ok)
            setV((x) => Object.fromEntries(Object.entries(x).map(([k, y]) => [k, isPicked(y) ? '' : y])));
        setMsg(r.message ? { ok: r.ok, text: r.message } : null);
    };
    const one = (f) => {
        if (f.kind === 'file')
            return _jsx(FileField, { f: f, value: v[f.id], set: (x) => setV({ ...v, [f.id]: x }) }, f.id);
        if (f.kind === 'date')
            return _jsx(DateField, { label: f.label, value: String(v[f.id] ?? ''), required: f.required, set: (x) => setV({ ...v, [f.id]: x }) }, f.id);
        if (f.kind === 'switch')
            return _jsxs(View, { style: { flexDirection: 'row', alignItems: 'center', gap: space.m }, children: [_jsx(Text, { style: { flex: 1, color: c.text, fontSize: type.body }, children: f.label }), _jsx(Toggle, { value: !!v[f.id], onChange: (x) => setV({ ...v, [f.id]: x }), label: f.label })] }, f.id);
        if (f.kind === 'select' && f.options.length > LONG_SELECT)
            return _jsx(LongSelect, { f: f, value: v[f.id], set: (x) => setV({ ...v, [f.id]: x }) }, f.id);
        if (f.kind === 'select')
            return (_jsxs(View, { style: { gap: space.xs }, children: [_jsx(Text, { style: { color: c.text2, fontSize: type.small, fontWeight: '600' }, children: f.label }), _jsx(View, { style: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s }, children: f.options.map((o) => _jsx(Button, { kind: v[f.id] === o.value ? 'primary' : 'quiet', title: o.label, onPress: () => setV({ ...v, [f.id]: o.value }) }, o.value)) })] }, f.id));
        const k = f.kind;
        return _jsx(Field, { label: f.label, value: String(v[f.id] ?? ''), onChangeText: (x) => setV({ ...v, [f.id]: x }), multiline: k === 'long', numberOfLines: k === 'long' ? 4 : 1, ...(k === 'email' ? { keyboardType: 'email-address', autoCapitalize: 'none', autoCorrect: false, autoComplete: 'email', textContentType: 'emailAddress' } : k === 'number' ? { keyboardType: 'decimal-pad' /* an iPhone's number-pad has no point: 12.50 could not be typed */ } : k === 'code' ? { keyboardType: 'number-pad', autoCapitalize: 'none' } : k === 'password' ? { autoCapitalize: 'none', secureTextEntry: true } : {}), placeholder: 'hint' in f ? f.hint : undefined }, f.id);
    };
    return (_jsxs(View, { style: { gap: space.m }, children: [_jsx(FormVoice, { fields: b.fields, values: v, onFill: (got) => setV((x) => ({ ...x, ...got })) }), b.fields.map((f) => {
                if (hidden.has(f.id))
                    return null;
                const k = after.indexOf(f.id), add = b.repeat?.[k]?.add;
                return add ? _jsxs(Fragment, { children: [one(f), _jsx(Button, { kind: "quiet", title: add, onPress: () => setMore((m) => (b.repeat ?? []).map((_, j) => (m[j] ?? 0) + (j === k ? 1 : 0))) })] }, f.id) : one(f);
            }), missing.length ? _jsxs(Text, { style: { color: c.text2, fontSize: type.small }, children: ["Still needed: ", missing.join(', ')] }) : null, _jsx(Button, { title: b.submit.label, onPress: send, busy: busy, disabled: missing.length > 0 }), msg ? msg.ok ? _jsx(Done, { tap: false, children: msg.text }, msg.text) : _jsx(Note, { kind: "bad", children: msg.text }) : null] }));
}
export function Blocks({ blocks, go, run, busy, custom, ask, page = blocks, next }) {
    const { c } = useTheme();
    const alone = onlyList(page); // a page that is one empty list says so in the middle; one empty part of a page is a quiet line
    const oneUp = useWindowDimensions().fontScale > LARGE_TEXT;
    // two short buttons that follow each other share one line
    const drawAll = (list) => buttonRows(list, oneUp).map((row) => {
        const i = list.indexOf(row[0]);
        return row.length === 1 ? draw(row[0], i) : _jsx(View, { style: { flexDirection: 'row', gap: space.s }, children: row.map((x, j) => _jsx(View, { style: { flex: 1 }, children: draw(x, i + j) }, j)) }, i);
    });
    const emptyList = (b) => {
        const line = b.empty ?? 'Nothing here yet', icon = iconFor(`${b.title ?? ''} ${line}`, 'folder');
        const action = b.action ? { label: b.action.label, onPress: () => go(b.action.to) } : undefined;
        if (alone)
            return _jsx(Empty, { title: line, icon: icon, action: action ?? next });
        if (!line)
            return null;
        return (_jsxs(View, { style: { gap: space.s }, children: [_jsxs(View, { style: { flexDirection: 'row', alignItems: 'center', gap: space.s }, children: [_jsx(TabIcon, { name: icon, color: c.text2, size: 18 }), _jsx(View, { style: { flex: 1 }, children: _jsx(P, { quiet: true, children: line }) })] }), action ? _jsx(Button, { kind: "quiet", title: action.label, onPress: action.onPress }) : null] }));
    };
    const draw = (b, i) => {
        switch (b.t) {
            case 'h1':
            case 'h2':
            case 'h3': {
                const h = b.t === 'h1' ? _jsx(H1, { children: b.text }) : b.t === 'h2' ? _jsx(H2, { children: b.text }) : _jsx(Text, { accessibilityRole: "header", style: { color: c.text, fontSize: type.h3, fontWeight: '600' }, children: b.text });
                return b.eyebrow ? _jsxs(View, { style: { gap: space.xs }, children: [eyebrowOf(b.eyebrow, c.ink), h] }, i) : _jsx(View, { children: h }, i);
            }
            case 'p': return _jsx(P, { children: linked(b.text) }, i);
            case 'quiet': return _jsx(P, { quiet: true, children: linked(b.text) }, i);
            case 'note': return _jsx(Note, { kind: b.tone === 'accent' ? 'ok' : b.tone, children: b.text }, i);
            case 'badges': return _jsx(View, { style: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s }, children: b.items.map((x, j) => _jsx(Badge, { kind: tone(x.tone), children: x.text }, j)) }, i);
            case 'kv': return _jsx(View, { style: { gap: space.xs }, children: b.rows.map(([k, v], j) => _jsxs(View, { style: { flexDirection: 'row', justifyContent: 'space-between', gap: space.m }, children: [_jsx(Text, { style: { color: c.text2, fontSize: type.small, flexShrink: 0, maxWidth: '60%' }, children: k }), _jsx(Text, { style: { color: c.text, fontSize: type.body, flexShrink: 1, minWidth: 0, textAlign: 'right' }, children: v })] }, j)) }, i);
            case 'list': {
                const pictured = b.items.some((x) => x.image); // one picture in a list: every row keeps its place, so the words line up
                return (_jsxs(View, { children: [b.title ? _jsx(H2, { children: b.title }) : null, b.items.length ? b.items.map((x) => (_jsx(Row, { title: x.title, detail: x.detail, image: pictured ? x.image ?? '' : undefined, trailing: x.badge ? x.badge.text : x.trailing, tone: rowTone(x.badge?.tone), onPress: x.to ? () => go(x.to) : undefined }, x.id))) : emptyList(b)] }, i));
            }
            case 'image': return b.fit === 'contain'
                ? _jsx(View, { style: { aspectRatio: b.ratio ?? 4 / 3, backgroundColor: c.surface, borderRadius: radius.inner, overflow: 'hidden' }, children: _jsx(Image, { source: { uri: b.src }, accessibilityLabel: b.alt, style: { flex: 1 }, resizeMode: "contain" }) }, i)
                : _jsx(Photo, { uri: b.src, alt: b.alt, ratio: b.ratio }, i);
            case 'button': return _jsx(Button, { title: b.label, kind: b.kind === 'quiet' ? 'quiet' : 'primary', onPress: () => (b.act ? run(b.act) : b.to ? go(b.to) : undefined), busy: busy && !!b.act }, i);
            case 'form': return _jsx(FormBlock, { b: b, run: run, busy: busy }, i);
            case 'card': return _jsx(Reveal, { i: i, children: _jsxs(Card, { onPress: b.to ? () => go(b.to) : undefined, children: [b.icon ? _jsx(Text, { accessible: false, style: { fontSize: type.h2 }, children: b.icon }) : null, b.number ? _jsx(Text, { style: { color: c.ink, fontSize: type.small, fontWeight: '700' }, children: b.number }) : null, drawAll(b.blocks)] }) }, i);
            case 'chips': return _jsx(View, { style: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s }, children: b.items.map((x) => _jsx(Button, { kind: x.on ? 'primary' : 'quiet', title: x.label, onPress: () => go(x.to) }, x.to)) }, i);
            case 'steps': return _jsx(View, { style: { gap: space.m }, children: b.items.map((x, j) => _jsxs(Card, { children: [_jsx(Text, { style: { color: c.ink, fontSize: type.small, fontWeight: '700' }, children: String(j + 1).padStart(2, '0') }), _jsx(Text, { style: { color: c.text, fontSize: type.h3, fontWeight: '600' }, children: x.title }), x.text ? _jsx(P, { quiet: true, children: x.text }) : null] }, j)) }, i);
            // two tiles a row, a lone one fills it
            case 'stats': return _jsx(View, { style: { flexDirection: 'row', flexWrap: 'wrap', gap: space.m }, children: b.items.map((x, j) => (_jsx(View, { style: { flexGrow: 1, flexBasis: oneUp ? '100%' : '40%' }, children: _jsxs(Card, { onPress: x.to ? () => go(x.to) : undefined, label: x.to ? `${x.label}, ${x.value}${x.unit ? ` ${x.unit}` : ''}. Opens.` : undefined, children: [_jsxs(View, { style: { flexDirection: 'row', justifyContent: 'space-between' }, children: [_jsx(TabIcon, { name: isIcon(x.icon) ? x.icon : iconFor(`${String(x.value).startsWith('$') ? '$ ' : ''}${x.label}`, 'chart'), color: c.ink }), x.to ? _jsx(TabIcon, { name: "next", color: c.text2, size: 18 }) : null] }), _jsxs(Text, { style: { color: x.tone ? c[x.tone === 'accent' ? 'ink' : x.tone] : c.text, fontSize: type.h2, fontWeight: '700' }, children: [x.value, x.unit ? _jsxs(Text, { style: { fontSize: type.small, fontWeight: '500', color: c.text2 }, children: [" ", x.unit] }) : null] }), _jsx(Text, { style: { color: c.text2, fontSize: type.small }, children: x.label })] }) }, j))) }, i);
            case 'faq': return _jsx(View, { style: { gap: space.m }, children: b.items.map((x, j) => _jsxs(Card, { children: [_jsx(Text, { style: { color: c.text, fontSize: type.body, fontWeight: '600' }, children: x.q }), _jsx(P, { quiet: true, children: x.a })] }, j)) }, i);
            case 'code': return _jsxs(Card, { children: [_jsx(Text, { selectable: true, style: { color: c.text, fontFamily: 'Courier', fontSize: type.small }, children: b.text }), b.copy ? _jsx(CopyButton, { value: b.text }) : null] }, i);
            case 'map': return b.live ? _jsx(LiveMap, { ...b.live, ask: ask && b.live.ask ? (q) => ask(b.live.ask + q) : undefined, b: b, onOpen: go }, i) : _jsx(VisitorMap, { b: b }, i);
            case 'hero':
            case 'showcase':
            case 'marquee':
            case 'places':
            case 'timeline':
            case 'footer': return drawMarketing(b, i, go);
            case 'table': return (_jsx(View, { accessibilityRole: "summary", style: { borderWidth: 1, borderColor: c.line, borderRadius: radius.inner, overflow: 'hidden' }, children: [b.head, ...b.rows].map((r, y) => _jsx(View, { style: { flexDirection: 'row', backgroundColor: y === 0 ? c.surface : c.card, borderTopWidth: y ? 1 : 0, borderColor: c.line }, children: r.map((cell, x) => _jsx(Text, { style: { flex: 1, padding: space.s, color: y === 0 ? c.text2 : c.text, fontSize: type.small, fontWeight: y === 0 ? '700' : '400', textAlign: b.right?.includes(x) ? 'right' : 'left' }, children: cell }, x)) }, y)) }, i));
            case 'bars': {
                const max = b.max ?? Math.max(1, ...b.items.map((x) => x.value));
                return _jsx(View, { style: { gap: space.s }, children: b.items.map((x, j) => (_jsxs(View, { accessible: true, accessibilityLabel: `${x.label}, ${x.text ?? x.value}`, style: { gap: 4 }, children: [_jsxs(View, { style: { flexDirection: 'row', justifyContent: 'space-between', gap: space.m }, children: [_jsx(Text, { style: { color: c.text, fontSize: type.small, flexShrink: 1 }, children: x.label }), _jsx(Text, { style: { color: c.text2, fontSize: type.small }, children: x.text ?? String(x.value) })] }), _jsx(View, { style: { height: 8, borderRadius: 4, backgroundColor: c.surface, overflow: 'hidden' }, children: _jsx(View, { style: { height: 8, width: `${Math.max(2, Math.min(100, (x.value / max) * 100))}%`, backgroundColor: x.tone && x.tone !== 'accent' ? c[x.tone] : c.ink } }) })] }, j))) }, i);
            }
            case 'divider': return _jsx(View, { accessibilityElementsHidden: true, importantForAccessibility: "no", style: { height: 1, backgroundColor: c.line } }, i);
            case 'rich': return _jsx(Text, { style: { fontSize: type.body, lineHeight: 22, color: b.quiet ? c.text2 : c.text }, children: b.parts.map((x, j) => x.to
                    ? _jsx(Text, { accessibilityRole: "link", onPress: () => (/^https?:|^mailto:|^tel:/.test(x.to) ? Linking.openURL(x.to) : go(x.to)), style: { color: c.ink, textDecorationLine: 'underline', fontWeight: x.bold ? '700' : '400' }, children: x.text }, j)
                    : _jsx(Text, { style: { fontWeight: x.bold ? '700' : '400' }, children: x.text }, j)) }, i);
            case 'section': return _jsxs(View, { style: { gap: space.xs, paddingTop: space.m }, children: [b.eyebrow ? eyebrowOf(b.eyebrow, c.ink) : null, _jsx(H2, { children: b.title }), b.accent ? _jsx(View, { accessible: false, style: { width: 44, height: 4, borderRadius: 2, backgroundColor: c.ink } }) : null, b.lead ? _jsx(P, { quiet: true, children: b.lead }) : null] }, i);
            case 'panel': return _jsxs(View, { style: { gap: space.m, padding: space.m, borderRadius: radius.inner, borderWidth: 1, borderColor: b.tone && b.tone !== 'accent' ? c[b.tone] : c.line, backgroundColor: c.surface }, children: [b.title ? _jsx(Text, { accessibilityRole: "header", style: { color: c.text, fontSize: type.h3, fontWeight: '600' }, children: b.title }) : null, drawAll(b.blocks)] }, i);
            case 'bullets': return _jsx(View, { style: { gap: space.xs }, children: b.items.map((x, j) => _jsxs(View, { style: { flexDirection: 'row', gap: space.s }, children: [_jsx(Text, { accessible: false, style: { color: c.ink, fontSize: type.body, width: 18 }, children: b.style === 'checks' ? '✓' : '•' }), _jsx(Text, { style: { flex: 1, color: c.text, fontSize: type.body, lineHeight: 22 }, children: x })] }, j)) }, i);
            case 'custom': {
                const f = custom?.[b.key];
                return f ? _jsx(View, { children: f(b.props ?? {}, { go, run, busy }) }, i) : _jsx(Note, { kind: "warn", children: "This part is not in this version of the app. Update the app." }, i);
            }
            case 'qr': return _jsx(QrBlock, { rows: b.rows, alt: b.alt }, i);
        }
    };
    const keys = blockKeys(buttonRows(blocks, oneUp).map((row) => row[0]));
    return _jsx(View, { style: { gap: space.m }, children: drawAll(blocks).map((x, j) => _jsx(Fragment, { children: x }, keys[j])) });
}
export const confirmAct = (a) => (a.confirm ? new Promise((res) => Alert.alert(a.label, a.confirm, [{ text: 'Cancel', style: 'cancel', onPress: () => res(false) }, { text: a.label, style: a.kind === 'danger' ? 'destructive' : 'default', onPress: () => res(true) }])) : Promise.resolve(true));
