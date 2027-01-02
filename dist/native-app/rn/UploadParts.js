import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { Alert, Image, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useUploads, useUploadUser } from '../../uploads/use';
import { space, type, useTheme } from './theme';
import { Button, P } from './ui';
/** Many photos at once from the library, or one from the camera. The person can carry on while they send. */
export function MultiPhoto({ box, label, hint, camera = true, chooseLabel, ...o }) {
    useUploads(box);
    const { c, look } = useTheme();
    const w = box.words;
    const [note, setNote] = useState(null);
    const [busy, setBusy] = useState(false);
    const jobs = box.group(o.group);
    const full = jobs.length + (o.already ?? 0) >= (o.max ?? 40);
    useEffect(() => box.show(o.group), [box, o.group]);
    const go = async (from) => { setBusy(true); try {
        setNote(await box.pick(from, o));
    }
    finally {
        setBusy(false);
    } };
    const line = [note, box.line(o.group)].filter(Boolean).join(' ');
    return (_jsxs(View, { style: { gap: space.s }, children: [_jsx(Text, { style: [look.strong, { color: c.text, fontSize: type.body }], children: label }), hint ? _jsx(P, { quiet: true, children: hint }) : null, _jsx(Button, { title: chooseLabel ?? w.choose, kind: "quiet", busy: busy, disabled: full, onPress: () => go('library') }), camera ? _jsx(Button, { title: w.camera, kind: "quiet", disabled: busy || full, onPress: () => go('camera') }) : null, line ? _jsx(Text, { accessibilityLiveRegion: "polite", style: [look.words, { color: c.text2, fontSize: type.body }], children: line }) : null, jobs.map((j, i) => {
                const state = j.state === 'refused' ? j.error ?? w.refused : j.state === 'done' ? w.done : j.state === 'sending' ? `${w.sending}${j.progress ? ` ${j.progress}%` : ''}` : j.error ? w.retrying : w.waiting;
                const uri = j.file?.uri;
                return (_jsxs(View, { style: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.m, borderTopWidth: 1, borderColor: c.line, paddingVertical: space.s }, children: [_jsx(View, { style: { width: 64, height: 64, borderRadius: look.inner, overflow: 'hidden', backgroundColor: c.surface }, children: uri && j.type.startsWith('image/') ? _jsx(Image, { source: { uri }, resizeMethod: "resize", accessible: false, style: { flex: 1 } }) : null }), _jsx(Text, { style: [look.words, { flex: 1, minWidth: 96, color: j.state === 'refused' ? c.bad : c.text, fontSize: type.body }], children: state }), _jsxs(View, { style: { flexDirection: 'row', gap: space.s, width: j.state === 'refused' ? '100%' : undefined }, children: [j.state === 'refused' ? _jsx(Button, { title: w.retry, label: `${w.retry} ${w.photo(i + 1)}`, kind: "quiet", onPress: () => box.retry(j.id) }) : null, _jsx(Button, { title: w.remove, label: `${w.remove} ${w.photo(i + 1)}`, kind: "quiet", onPress: () => box.remove(j.id) })] })] }, j.id));
            })] }));
}
/** The one line over every screen: what is still on its way, and what needs the person. Put it once beside the navigator. */
export function UploadTray({ box, user, onSaved, open, bottom = 0 }) {
    useUploads(box);
    useUploadUser(box, user);
    const { c, look } = useTheme();
    const inset = useSafeAreaInsets();
    const saved = useRef(onSaved);
    useEffect(() => { saved.current = onSaved; });
    useEffect(() => box.onSaved((g) => saved.current?.(g)), [box]);
    const w = box.words;
    const { going, refused, waiting, bad } = box.tray();
    if (!going.length && !refused.length && !waiting.length && !bad.length)
        return null;
    const line = [going.length ? `${w.tray(going.length)}${going.every((j) => j.error) ? `: ${w.noConnection}` : ''}.` : '', ...waiting.slice(0, 1).map((f) => `${w.saves(f.label)}.`)].filter(Boolean).join(' ');
    const text = { ...look.words, color: c.text, fontSize: type.small };
    return (_jsx(View, { pointerEvents: "box-none", style: { position: 'absolute', left: space.s, right: space.s, bottom: bottom + inset.bottom + space.s, alignItems: 'center' }, children: _jsxs(View, { style: { width: '100%', maxWidth: 560, gap: space.s, padding: space.m, borderRadius: look.corner, borderWidth: 1, borderColor: c.line, backgroundColor: c.card }, children: [line ? _jsx(Text, { accessibilityLiveRegion: "polite", style: text, children: line }) : null, refused.map((j) => (_jsxs(View, { style: { gap: space.xs }, children: [_jsx(Text, { style: text, children: `${j.name || w.photo(1)}: ${j.error ?? ''}` }), _jsxs(View, { style: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s }, children: [_jsx(Button, { title: w.retry, kind: "quiet", onPress: () => box.retry(j.id) }), _jsx(Button, { title: w.remove, kind: "quiet", onPress: () => box.remove(j.id) })] })] }, j.id))), bad.map((f) => {
                    const lost = box.lost(f);
                    return (_jsxs(View, { style: { gap: space.xs }, children: [_jsx(Text, { style: text, children: `${w.notSaved(f.label)}. ${lost ? w.lost(lost) : f.error ?? ''}` }), _jsxs(View, { style: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s }, children: [_jsx(Button, { title: w.open, kind: "quiet", onPress: () => open(f.href) }), lost ? _jsx(Button, { title: w.without, kind: "quiet", onPress: () => box.saveWithout(f.id) }) : _jsx(Button, { title: w.again, kind: "quiet", onPress: () => box.retry(f.id) }), _jsx(Button, { title: w.discard, kind: "quiet", onPress: () => Alert.alert(w.discardSure(f.label), undefined, [{ text: w.keep, style: 'cancel' }, { text: w.discard, style: 'destructive', onPress: () => box.discard(f.id) }]) })] })] }, f.id));
                })] }) }));
}
