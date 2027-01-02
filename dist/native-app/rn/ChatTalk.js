import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, LayoutAnimation, Platform, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CHAT_WORDS as W, shownMessages } from '../../chat/visitor-state';
import { useAiAsk } from './AiAsk';
import { useBarMoved } from './bar-head';
import { ChatCards, ChatChoices, useChatScroll } from './ChatCards';
import { HIT, space, type, useTheme } from './theme';
import { Button, Note, P, Pressy } from './ui';
import { voice } from './voice-slot';
/** The live chat of a phone app, the visitor's side: the talk with its cards, and the box to write in, always above the keyboard. The app
 *  gives it a page or a sheet of its own; it fills what it is given. `chat` comes from chat/use-visitor-chat, `site` is the website's
 *  address, `onOpen` opens an item's path in the app, `head` stands above the first message and scrolls with the talk. */
export function ChatTalk({ chat: s, site, onOpen, head, maxWidth = 640, emailOnly = false }) {
    const { c, look, reduce } = useTheme();
    const { bottom } = useSafeAreaInsets();
    const { width, height } = useWindowDimensions();
    const box = useRef(null), list = useRef(null);
    const [lift, setLift] = useState(0); // how much of this view the keyboard covers; 0 where Android already made the window smaller
    const [leaving, setLeaving] = useState(false);
    const low = lift > 0 && height < 720 && !leaving; // a folding phone on its side, a small phone: with the keyboard up the room goes to the talk
    const tight = low && height < 500; // a closed folding phone on its side: only the box to write in stays, so the last answer stands above it
    const { place, follow } = useChatScroll(list, s.msgs, s.msgs.at(-1)?.ui?.cards?.length ? '' /* somebody reads the cards: nothing moves them */ : `${s.typing}:${lift > 0}`, !reduce);
    useEffect(() => {
        const to = (n) => { if (!reduce)
            LayoutAnimation.configureNext(LayoutAnimation.create(200, 'easeInEaseOut', 'opacity')); setLift(n); };
        const ios = Platform.OS === 'ios';
        const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => box.current?.measureInWindow((_x, y, _w, h) => to(e.endCoordinates.width < width * 0.9 ? 0 /* the small keyboard that floats on an iPad */ : Math.max(0, y + h - e.endCoordinates.screenY))));
        const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => to(0));
        return () => { show.remove(); hide.remove(); };
    }, [reduce, width]);
    const moved = useBarMoved();
    const ai = useAiAsk(); // the first words of a talk wait for the person's yes (App Store rule 5.1.2(i))
    const say = (words) => ai.first(() => { void s.say(words); });
    const Speak = voice.parts?.Speak;
    const field = [look.words, { minHeight: HIT + 4, maxHeight: 120, borderWidth: 1, borderColor: c.line, borderRadius: look.inner, backgroundColor: c.card, color: c.text, fontSize: type.input, paddingHorizontal: space.m, paddingVertical: space.m }];
    const inner = { width: '100%', maxWidth, alignSelf: 'center', paddingHorizontal: space.l };
    const bubble = (mine) => ({ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '85%', backgroundColor: mine ? c.ink : c.surface, borderRadius: look.inner, paddingHorizontal: space.m, paddingVertical: space.s });
    const them = (words) => _jsx(View, { style: bubble(false), children: _jsx(Text, { style: [look.words, { color: c.text, fontSize: type.body, lineHeight: 22 }], children: words }) });
    const shown = shownMessages(s.msgs), hello = !s.token && !shown.length ? s.hello?.greeting : null;
    return (_jsxs(View, { ref: box, collapsable: false, style: { flex: 1, backgroundColor: c.bg }, children: [_jsxs(ScrollView, { ref: list, contentInsetAdjustmentBehavior: "automatic", onScroll: moved ? (e) => { moved(e.nativeEvent.contentOffset.y); } : undefined, scrollEventThrottle: 32, onContentSizeChange: follow, onLayout: follow, style: { flex: 1 }, contentContainerStyle: { ...inner, paddingVertical: space.l, gap: space.m }, accessibilityLiveRegion: "polite", keyboardShouldPersistTaps: "handled", keyboardDismissMode: "interactive", children: [head, hello ? them(hello) : null, shown.map((m, i) => (_jsxs(View, { onLayout: place(m.id), style: { gap: space.s }, children: [m.staff && m.staff !== shown[i - 1]?.staff ? _jsx(Text, { style: [look.strong, { color: c.text2, fontSize: type.small }], children: m.staff }) : null, m.sender === 'visitor' ? _jsx(View, { style: bubble(true), children: _jsx(Text, { style: [look.words, { color: c.onInk, fontSize: type.body, lineHeight: 22 }], children: m.body }) }) : them(m.body), m.ui?.cards?.length ? _jsx(ChatCards, { cards: m.ui.cards, tastes: s.tastes, onTaste: s.taste, onSay: say, onOpen: onOpen, site: site, busy: s.busy }) : null] }, m.id))), _jsx(ChatChoices, { choices: s.choices, onSay: say, busy: s.busy }), s.typing ? _jsx(View, { accessibilityLabel: "Typing", style: bubble(false), children: _jsx(ActivityIndicator, { color: c.ink, size: "small" }) }) : null, s.status === 'waiting' ? _jsx(P, { quiet: true, children: W.waiting }) : null, s.status === 'closed' ? _jsx(P, { quiet: true, children: W.closed }) : null] }), _jsx(View, { style: { borderTopWidth: 1, borderColor: c.line, backgroundColor: c.bg, paddingTop: tight ? space.s : space.m, paddingBottom: lift ? lift + (tight ? space.s : space.m) : Math.max(Platform.OS === 'ios' ? bottom : 0, space.m) }, children: _jsxs(View, { style: { ...inner, gap: space.s }, children: [s.asks && !low ? (_jsxs(View, { style: { gap: space.xs }, children: [_jsx(Text, { style: [look.words, { color: c.text2, fontSize: type.small }], children: emailOnly ? W.contactEmail : W.contact }), _jsxs(View, { style: { flexDirection: 'row', gap: space.s, alignItems: 'center' }, children: [_jsx(TextInput, { accessibilityLabel: emailOnly ? W.contactEmail : W.contact, value: s.contact, onChangeText: s.setContact, onSubmitEditing: s.leave, onFocus: () => setLeaving(true), onBlur: () => setLeaving(false), autoComplete: "email", autoCapitalize: "none", autoCorrect: false, keyboardType: "email-address", returnKeyType: "done", style: [field, { flex: 1 }] }), _jsx(Button, { kind: "quiet", title: W.save, onPress: s.leave, disabled: !s.contact.trim() })] })] })) : null, s.error ? _jsx(Note, { kind: "bad", children: s.error }) : null, ai.note ? _jsx(P, { quiet: true, children: ai.note }) : null, ai.card, ai.card ? null : _jsxs(View, { style: { flexDirection: 'row', gap: space.s, alignItems: 'flex-end' }, children: [_jsx(TextInput, { accessibilityLabel: W.yours, placeholder: W.yours, placeholderTextColor: c.text2, value: s.text, onChangeText: s.type, multiline: true, maxLength: 2000, style: [field, { flex: 1, textAlignVertical: 'top' }] }), _jsx(Button, { title: W.send, onPress: () => ai.first(() => { void s.send(); }), busy: s.busy, disabled: !s.text.trim() })] }), !tight && !ai.card && (Speak || s.status === 'ai') ? (_jsxs(View, { style: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.l, alignItems: 'center' }, children: [Speak ? _jsx(Speak, { value: s.text, onText: s.type, max: 2000 }) : null, s.status === 'ai' ? _jsx(Pressy, { label: W.person, onPress: s.person, children: _jsx(Text, { style: [look.strong, { color: c.ink, fontSize: type.small, textDecorationLine: 'underline' }], children: W.person }) }) : null] })) : null] }) })] }));
}
