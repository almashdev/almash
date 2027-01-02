import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
// The filters of one list in a brand app (REQ-125): a row of categories, the filters in use, and a sheet with the rest. The
// same filters, words and address as the site (../../browse/logic.ts); the screen reads the server again when the state changes.
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { change, choose, chosen, cleared, count, inUse, isOn, live, OPEN, toggle, untoldLine } from '../../browse/logic';
import { HIT, radius, space, type, useTheme } from './theme';
import { Button, Field, Sheet } from './ui';
const withCount = (o) => (o.n === undefined ? o.label : `${o.label} (${o.n.toLocaleString('en-CA')})`);
function Choices({ name, options, on, onPick }) {
    const { c } = useTheme();
    return (_jsx(ScrollView, { horizontal: true, keyboardShouldPersistTaps: "handled", showsHorizontalScrollIndicator: false, accessibilityLabel: name, contentContainerStyle: { gap: space.s, paddingRight: space.l }, children: options.map((o) => {
            const sel = on.includes(o.value);
            return (_jsx(Pressable, { accessibilityRole: "button", accessibilityState: { selected: sel }, onPress: () => onPick(o.value), style: { minHeight: HIT, justifyContent: 'center', paddingHorizontal: space.l, borderRadius: radius.outer, borderWidth: 1, borderColor: sel ? c.ink : c.line, backgroundColor: sel ? c.ink : c.card }, children: _jsx(Text, { style: { color: sel ? c.onInk : c.text, fontSize: 15, fontWeight: sel ? '700' : '500' }, children: withCount(o) }) }, o.value));
        }) }));
}
function Tickable({ label, on, onPress }) {
    const { c } = useTheme();
    return (_jsxs(Pressable, { accessibilityRole: "checkbox", accessibilityState: { checked: on }, onPress: onPress, style: { flexDirection: 'row', gap: space.m, alignItems: 'center', minHeight: HIT }, children: [_jsx(View, { style: { width: 24, height: 24, borderWidth: 2, borderColor: on ? c.ink : c.text2, backgroundColor: on ? c.ink : 'transparent', alignItems: 'center', justifyContent: 'center' }, children: on ? _jsx(Text, { style: { color: c.onInk, fontWeight: '700' }, children: "\u2713" }) : null }), _jsx(Text, { style: { flex: 1, color: c.text, fontSize: 15 }, children: label })] }));
}
/** A field that applies when typing is done. */
function Typed({ label, value, onDone, digits }) {
    const [v, setV] = useState(value);
    useEffect(() => setV(value), [value]);
    const done = () => { const t = v.trim(); if (t !== value)
        onDone(t); };
    return _jsx(View, { style: { flex: 1 }, children: _jsx(Field, { label: label, value: v, onChangeText: (t) => setV(digits ? t.replace(/\D/g, '').slice(0, 6) : t), onBlur: done, onSubmitEditing: done, returnKeyType: "done", ...(digits ? { keyboardType: 'number-pad', inputMode: 'numeric' } : {}) }) });
}
export function BrowseFilters({ filters, state, onState, sorts, total, busy = false, noun, note, date }) {
    const { c } = useTheme();
    const [open, setOpen] = useState(false), [all, setAll] = useState([]);
    const lead = filters.find((f) => f.kind === 'one' && !!f.lead), rest = filters.filter((f) => f !== lead), used = inUse(rest, state);
    const set = (patch) => onState(change(state, patch));
    const head = (t) => _jsx(Text, { accessibilityRole: "header", style: { color: c.text, fontSize: type.body, fontWeight: '700' }, children: t });
    const untold = (f) => (!('untold' in f) || !f.untold ? null : isOn(f, state)
        ? _jsx(Tickable, { label: untoldLine(f.untold, true), on: chosen(state, OPEN).includes(f.key), onPress: () => onState(toggle(state, OPEN, f.key)) })
        : _jsx(Text, { style: { color: c.text2, fontSize: type.small }, children: untoldLine(f.untold, false) }));
    const field = (f) => {
        if (f.kind === 'text')
            return _jsx(View, { style: { flexDirection: 'row' }, children: _jsx(Typed, { label: f.label, value: state[f.key] ?? '', onDone: (v) => set({ [f.key]: v }) }) }, f.key);
        if (f.kind === 'flag')
            return _jsx(Tickable, { label: f.n === undefined ? f.label : `${f.label} (${f.n.toLocaleString('en-CA')})`, on: state[f.key] === '1', onPress: () => set({ [f.key]: state[f.key] === '1' ? '' : '1' }) }, f.key);
        if (f.kind === 'one') {
            const on = state[f.key] ?? '', o = live(f.options, chosen(state, f.key));
            return _jsxs(View, { style: { gap: space.s }, children: [head(f.label), _jsx(Choices, { name: f.label, options: [{ value: '', label: f.any }, ...o], on: [on], onPick: (v) => onState(choose(f, state, v)) }), untold(f)] }, f.key);
        }
        if (f.kind === 'many') {
            const on = chosen(state, f.key), o = live(f.options, on), whole = all.includes(f.key);
            if (!o.length)
                return null;
            return (_jsxs(View, { style: { gap: space.xs }, children: [head(f.label), o.filter((x, i) => whole || i < 7 || on.includes(x.value)).map((x) => _jsx(Tickable, { label: withCount(x), on: on.includes(x.value), onPress: () => onState(toggle(state, f.key, x.value)) }, x.value)), o.length > 7 ? _jsx(Button, { kind: "quiet", title: whole ? 'Show fewer' : `Show all ${o.length}`, onPress: () => setAll(whole ? all.filter((k) => k !== f.key) : [...all, f.key]) }) : null, untold(f)] }, f.key));
        }
        const [a, b] = f.keys;
        return (_jsxs(View, { style: { gap: space.s }, children: [head(f.label), _jsx(View, { style: { flexDirection: 'row', gap: space.m }, children: f.kind === 'dates' ? _jsxs(_Fragment, { children: [date({ label: f.labels[0], value: state[a] ?? '', min: f.min, onChange: (v) => set((state[b] ?? '') <= v ? { [a]: v, [b]: '' } : { [a]: v }) }), date({ label: f.labels[1], value: state[b] ?? '', min: state[a] || f.min, onChange: (v) => set({ [b]: v }) })] })
                        : _jsxs(_Fragment, { children: [_jsx(Typed, { digits: true, label: f.labels[0], value: state[a] ?? '', onDone: (v) => set({ [a]: v }) }), _jsx(Typed, { digits: true, label: f.labels[1], value: state[b] ?? '', onDone: (v) => set({ [b]: v }) })] }) }), f.hint ? _jsx(Text, { style: { color: c.text2, fontSize: type.small }, children: f.hint }) : null, untold(f)] }, f.key));
    };
    const clear = () => onState(lead && state[lead.key] ? change(cleared(state), { [lead.key]: state[lead.key] }) : cleared(state));
    return (_jsxs(View, { style: { gap: space.m }, children: [lead ? _jsx(Choices, { name: lead.label, options: [{ value: '', label: lead.any }, ...live(lead.options, chosen(state, lead.key))], on: [state[lead.key] ?? ''], onPick: (v) => onState(choose(lead, state, v)) }) : null, _jsx(Button, { kind: "quiet", title: used.length ? `Filters and order (${used.length})` : 'Filters and order', onPress: () => setOpen(true) }), used.length ? _jsx(View, { style: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s }, children: used.map((u) => (_jsx(Pressable, { accessibilityRole: "button", accessibilityLabel: `Remove ${u.label}`, onPress: () => onState(u.next), style: { minHeight: HIT, justifyContent: 'center', paddingHorizontal: space.m, borderRadius: radius.outer, backgroundColor: c.surface, maxWidth: '100%' }, children: _jsx(Text, { style: { color: c.text, fontSize: 14 }, children: `${u.label}  ×` }) }, u.id))) }) : null, _jsxs(Text, { accessibilityLiveRegion: "polite", style: { color: c.text, fontSize: type.body, fontWeight: '600' }, children: [busy ? 'Looking' : count(total, noun), note && !busy ? _jsx(Text, { style: { color: c.text2, fontWeight: '400' }, children: ` ${note}` }) : null] }), _jsxs(Sheet, { open: open, onClose: () => setOpen(false), title: "Filters and order", children: [_jsxs(View, { style: { gap: space.s }, children: [head('Order'), _jsx(Choices, { name: "Order", options: sorts, on: [state.sort ?? ''], onPick: (v) => set({ sort: v }) })] }), rest.map(field), used.length ? _jsx(Button, { kind: "quiet", title: "Clear filters", onPress: clear }) : null, _jsx(Button, { title: busy ? 'Looking' : `Show ${count(total, noun)}`, onPress: () => setOpen(false) })] })] }));
}
