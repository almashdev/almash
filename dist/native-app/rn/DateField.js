import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { MONTHS, dayWords, iso, moveMonth, readDay, weeksOf } from '../month-days';
import { Button, Field, Sheet } from './ui';
import { HIT, space, type, useTheme } from './theme';
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** A date is picked from a calendar, like on the website. A day far away (a birthday) can still be typed. */
export function DateField({ label, value, set, required }) {
    const { c, look } = useTheme();
    const now = new Date(), today = [now.getFullYear(), now.getMonth() + 1, now.getDate()], day = readDay(value);
    const [open, setOpen] = useState(false), [typed, setTyped] = useState('');
    const [[y, m], show] = useState([today[0], today[1]]);
    const start = () => { const [a, b] = day ?? today; show([a, b]); setTyped(''); setOpen(true); };
    const pick = (v) => { set(v); setOpen(false); };
    const arrow = (name, sign, by) => (_jsx(Pressable, { accessibilityRole: "button", accessibilityLabel: name, onPress: () => show(moveMonth(y, m, by)), style: { minWidth: HIT, minHeight: HIT, alignItems: 'center', justifyContent: 'center' }, children: _jsx(Text, { style: { color: c.text, fontSize: 22 }, children: sign }) }));
    return (_jsxs(View, { style: { gap: space.xs }, children: [_jsx(Text, { style: { color: c.text2, fontSize: type.small, fontWeight: '600' }, children: label }), _jsx(Button, { kind: "quiet", title: value ? dayWords(value) : 'Choose a date', label: `${label}: ${value ? dayWords(value) : 'choose a date'}`, onPress: start }), _jsxs(Sheet, { open: open, onClose: () => setOpen(false), title: label, children: [_jsxs(View, { style: { flexDirection: 'row', alignItems: 'center' }, children: [arrow('A year earlier', '«', -12), arrow('Month before', '‹', -1), _jsxs(Text, { accessibilityLiveRegion: "polite", style: { flex: 1, textAlign: 'center', color: c.text, fontSize: type.body, fontWeight: '600' }, children: [MONTHS[m - 1], " ", y] }), arrow('Next month', '›', 1), arrow('A year later', '»', 12)] }), _jsxs(View, { children: [_jsx(View, { style: { flexDirection: 'row' }, children: DAYS.map((d) => _jsx(Text, { style: { flex: 1, textAlign: 'center', color: c.text2, fontSize: type.small }, children: d }, d)) }), weeksOf(y, m).map((w, i) => _jsx(View, { style: { flexDirection: 'row' }, children: w.map((d, j) => {
                                    if (!d)
                                        return _jsx(View, { style: { flex: 1 } }, j);
                                    const v = iso(y, m, d), on = v === value, isToday = v === iso(...today);
                                    return (_jsx(Pressable, { accessibilityRole: "button", accessibilityLabel: dayWords(v), accessibilityState: { selected: on }, onPress: () => pick(v), style: { flex: 1, minHeight: HIT, alignItems: 'center', justifyContent: 'center', borderRadius: look.inner, borderWidth: 1, borderColor: isToday ? c.text2 : 'transparent', backgroundColor: on ? c.ink : 'transparent' }, children: _jsx(Text, { style: { color: on ? c.onInk : c.text, fontSize: type.body, fontWeight: on || isToday ? '700' : '400' }, children: d }) }, j));
                                }) }, i))] }), _jsx(Field, { label: "Or type it (2027-01-31)", value: typed, onChangeText: (t) => { setTyped(t); const d = readDay(t); if (d)
                            show([d[0], d[1]]); }, autoCorrect: false, keyboardType: "numbers-and-punctuation", error: typed.trim().length >= 10 && !readDay(typed) ? 'That is not a date. Write the year, month and day.' : undefined }), readDay(typed) ? _jsx(Button, { title: `Take ${dayWords(typed.trim())}`, onPress: () => pick(typed.trim()) }) : null, value && !required ? _jsx(Button, { kind: "quiet", title: "No date", onPress: () => pick('') }) : null] })] }));
}
