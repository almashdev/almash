import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// App Store rule 5.1.2(i): before the first words of a chat leave the phone, the app says that AI services read them and which, and
// asks. Allow is kept on this phone. Not now sends nothing: the words stay in the box, and it asks again the next time.
import { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { space, type, useTheme } from './theme';
import { Button } from './ui';
export const AI_ASK = {
    title: 'AI helps us answer here',
    body: 'What you write is read by AI services that Cloudflare and Anthropic run for us, so an answer comes at once. Our team reads the chat too.',
    yes: 'Allow and send', no: 'Not now', stopped: 'Nothing was sent. You can also reach us by email.'
};
const file = () => { const fs = require('expo-file-system'); return new fs.File(fs.Paths.document, 'chat-ai-allowed'); };
let yes = false;
const allowed = () => { try {
    yes ||= file().exists;
}
catch { /* asked again next time */ } return yes; };
/** `first(go)` runs go at once when the person has allowed it, or asks first. `card` stands where the box to write in stands. */
export function useAiAsk() {
    const { c, look } = useTheme();
    const go = useRef(null), [asking, setAsking] = useState(false), [stopped, setStopped] = useState(false);
    const done = (ok) => {
        const then = go.current;
        go.current = null;
        setAsking(false);
        setStopped(!ok);
        if (!ok)
            return;
        yes = true;
        try {
            file().write('1');
        }
        catch { /* asked again after a restart */ }
        then?.();
    };
    return {
        first: (then) => { setStopped(false); if (allowed())
            then();
        else {
            go.current = then;
            setAsking(true);
        } },
        note: stopped ? AI_ASK.stopped : null,
        card: asking ? (_jsxs(View, { accessibilityLiveRegion: "polite", style: { gap: space.s }, children: [_jsx(Text, { accessibilityRole: "header", style: [look.strong, { color: c.text, fontSize: type.body }], children: AI_ASK.title }), _jsx(Text, { style: [look.words, { color: c.text2, fontSize: type.small, lineHeight: 20 }], children: AI_ASK.body }), _jsxs(View, { style: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s }, children: [_jsx(Button, { title: AI_ASK.yes, onPress: () => done(true) }), _jsx(Button, { kind: "quiet", title: AI_ASK.no, onPress: () => done(false) })] })] })) : null
    };
}
