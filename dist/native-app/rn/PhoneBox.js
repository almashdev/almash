import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { formatPhone, phoneOf } from '../../leads/model';
import { Button, Field, Sheet } from './ui';
import { space, type, useTheme } from './theme';
/** The phone box in the app (REQ-123): the same rules and words as the website's (leads/gate.tsx). `onPhone` sends the number
 *  and answers a message when it was refused. No `onSkip`: the brand does not offer a skip. */
export function PhoneBox({ open, kind, words: w, onPhone, onSkip, onSignIn, onClose }) {
    const { c } = useTheme();
    const [phone, setPhone] = useState(''), [offers, setOffers] = useState(false), [bad, setBad] = useState(undefined), [busy, setBusy] = useState(false);
    const send = async () => {
        if (!phoneOf(phone)) {
            setBad(w.bad);
            return;
        }
        setBusy(true);
        setBad(undefined);
        const no = await onPhone(phone, offers).catch(() => w.failed);
        setBusy(false);
        if (no)
            setBad(no);
    };
    return (_jsxs(Sheet, { open: open, onClose: onClose, title: w.title, children: [_jsx(Text, { style: { color: c.text, fontSize: type.body }, children: w.why[kind] }), _jsx(Field, { label: w.label, value: phone, onChangeText: (x) => { setPhone(formatPhone(x)); setBad(undefined); }, keyboardType: "phone-pad", autoComplete: "tel", textContentType: "telephoneNumber", error: bad }), _jsxs(View, { style: { flexDirection: 'row', alignItems: 'center', gap: space.m }, children: [_jsx(Text, { style: { flex: 1, color: c.text, fontSize: type.small }, children: w.offers }), _jsx(Switch, { style: { alignSelf: 'center' }, value: offers, onValueChange: setOffers, accessibilityLabel: w.offers, trackColor: { true: c.ink, false: c.surface } })] }), _jsx(Button, { title: w.send, onPress: send, busy: busy }), _jsx(Button, { title: w.signIn, kind: "quiet", onPress: onSignIn }), onSkip ? _jsx(Button, { title: w.skip, kind: "quiet", onPress: onSkip }) : null, _jsx(Text, { style: { color: c.text2, fontSize: type.small }, children: w.use })] }));
}
