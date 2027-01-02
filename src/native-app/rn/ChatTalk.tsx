import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { ActivityIndicator, Keyboard, LayoutAnimation, Platform, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CHAT_WORDS as W, shownMessages } from '../../chat/visitor-state';
import type { VisitorChat } from '../../chat/useVisitorChat';
import { useAiAsk } from './AiAsk';
import { useBarMoved } from './bar-head';
import { ChatCards, ChatChoices, useChatScroll } from './ChatCards';
import { HIT, space, type, useTheme } from './theme';
import { Button, Note, P, Pressy } from './ui';
import { voice } from './voice-slot';

/** The live chat of a phone app, the visitor's side: the talk with its cards, and the box to write in, always above the keyboard. The app
 *  gives it a page or a sheet of its own; it fills what it is given. `chat` comes from chat/use-visitor-chat, `site` is the website's
 *  address, `onOpen` opens an item's path in the app, `head` stands above the first message and scrolls with the talk. */
export function ChatTalk({ chat: s, site, onOpen, head, maxWidth = 640, emailOnly = false }: { chat: VisitorChat; site: string; onOpen: (path: string) => void; head?: ReactNode; maxWidth?: number; emailOnly?: boolean }) {
  const { c, look, reduce } = useTheme();
  const { bottom } = useSafeAreaInsets(); const { width, height } = useWindowDimensions();
  const box = useRef<ComponentRef<typeof View>>(null), list = useRef<ComponentRef<typeof ScrollView>>(null);
  const [lift, setLift] = useState(0);   // how much of this view the keyboard covers; 0 where Android already made the window smaller
  const [leaving, setLeaving] = useState(false);
  const low = lift > 0 && height < 720 && !leaving;   // a folding phone on its side, a small phone: with the keyboard up the room goes to the talk
  const tight = low && height < 500;   // a closed folding phone on its side: only the box to write in stays, so the last answer stands above it
  const { place, follow } = useChatScroll(list, s.msgs, s.msgs.at(-1)?.ui?.cards?.length ? '' /* somebody reads the cards: nothing moves them */ : `${s.typing}:${lift > 0}`, !reduce);
  useEffect(() => {
    const to = (n: number) => { if (!reduce) LayoutAnimation.configureNext(LayoutAnimation.create(200, 'easeInEaseOut', 'opacity')); setLift(n); };
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => box.current?.measureInWindow((_x, y, _w, h) => to(e.endCoordinates.width < width * 0.9 ? 0 /* the small keyboard that floats on an iPad */ : Math.max(0, y + h - e.endCoordinates.screenY))));
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => to(0));
    return () => { show.remove(); hide.remove(); };
  }, [reduce, width]);
  const moved = useBarMoved();
  const ai = useAiAsk(); // the first words of a talk wait for the person's yes (App Store rule 5.1.2(i))
  const say = (words: string) => ai.first(() => { void s.say(words); });
  const Speak = voice.parts?.Speak;
  const field = [look.words, { minHeight: HIT + 4, maxHeight: 120, borderWidth: 1, borderColor: c.line, borderRadius: look.inner, backgroundColor: c.card, color: c.text, fontSize: type.input, paddingHorizontal: space.m, paddingVertical: space.m }] as const;
  const inner = { width: '100%', maxWidth, alignSelf: 'center', paddingHorizontal: space.l } as const;
  const bubble = (mine: boolean) => ({ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '85%', backgroundColor: mine ? c.ink : c.surface, borderRadius: look.inner, paddingHorizontal: space.m, paddingVertical: space.s }) as const;
  const them = (words: string) => <View style={bubble(false)}><Text style={[look.words, { color: c.text, fontSize: type.body, lineHeight: 22 }]}>{words}</Text></View>;
  const shown = shownMessages(s.msgs), hello = !s.token && !shown.length ? s.hello?.greeting : null;
  return (
    <View ref={box} collapsable={false} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView ref={list} contentInsetAdjustmentBehavior="automatic" onScroll={moved ? (e) => { moved(e.nativeEvent.contentOffset.y); } : undefined} scrollEventThrottle={32} onContentSizeChange={follow} onLayout={follow} style={{ flex: 1 }} contentContainerStyle={{ ...inner, paddingVertical: space.l, gap: space.m }} accessibilityLiveRegion="polite" keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
        {head}
        {hello ? them(hello) : null}
        {shown.map((m, i) => (
          <View key={m.id} onLayout={place(m.id)} style={{ gap: space.s }}>
            {m.staff && m.staff !== shown[i - 1]?.staff ? <Text style={[look.strong, { color: c.text2, fontSize: type.small }]}>{m.staff}</Text> : null}
            {m.sender === 'visitor' ? <View style={bubble(true)}><Text style={[look.words, { color: c.onInk, fontSize: type.body, lineHeight: 22 }]}>{m.body}</Text></View> : them(m.body)}
            {m.ui?.cards?.length ? <ChatCards cards={m.ui.cards} tastes={s.tastes} onTaste={s.taste} onSay={say} onOpen={onOpen} site={site} busy={s.busy} /> : null}
          </View>
        ))}
        <ChatChoices choices={s.choices} onSay={say} busy={s.busy} />
        {s.typing ? <View accessibilityLabel="Typing" style={bubble(false)}><ActivityIndicator color={c.ink} size="small" /></View> : null}
        {s.status === 'waiting' ? <P quiet>{W.waiting}</P> : null}
        {s.status === 'closed' ? <P quiet>{W.closed}</P> : null}
      </ScrollView>
      <View style={{ borderTopWidth: 1, borderColor: c.line, backgroundColor: c.bg, paddingTop: tight ? space.s : space.m, paddingBottom: lift ? lift + (tight ? space.s : space.m) : Math.max(Platform.OS === 'ios' ? bottom : 0, space.m) }}>
        <View style={{ ...inner, gap: space.s }}>
          {s.asks && !low ? (
            <View style={{ gap: space.xs }}>
              <Text style={[look.words, { color: c.text2, fontSize: type.small }]}>{emailOnly ? W.contactEmail : W.contact}</Text>
              <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'center' }}>
                <TextInput accessibilityLabel={emailOnly ? W.contactEmail : W.contact} value={s.contact} onChangeText={s.setContact} onSubmitEditing={s.leave} onFocus={() => setLeaving(true)} onBlur={() => setLeaving(false)} autoComplete="email" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" returnKeyType="done" style={[field, { flex: 1 }]} />
                <Button kind="quiet" title={W.save} onPress={s.leave} disabled={!s.contact.trim()} />
              </View>
            </View>
          ) : null}
          {s.error ? <Note kind="bad">{s.error}</Note> : null}
          {ai.note ? <P quiet>{ai.note}</P> : null}
          {ai.card}
          {ai.card ? null : <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'flex-end' }}>
            <TextInput accessibilityLabel={W.yours} placeholder={W.yours} placeholderTextColor={c.text2} value={s.text} onChangeText={s.type} multiline maxLength={2000} style={[field, { flex: 1, textAlignVertical: 'top' }]} />
            <Button title={W.send} onPress={() => ai.first(() => { void s.send(); })} busy={s.busy} disabled={!s.text.trim()} />
          </View>}
          {!tight && !ai.card && (Speak || s.status === 'ai') ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.l, alignItems: 'center' }}>
              {Speak ? <Speak value={s.text} onText={s.type} max={2000} /> : null}
              {s.status === 'ai' ? <Pressy label={W.person} onPress={s.person}><Text style={[look.strong, { color: c.ink, fontSize: type.small, textDecorationLine: 'underline' }]}>{W.person}</Text></Pressy> : null}
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}
