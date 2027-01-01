import { useRef, useState, type RefObject } from 'react';
import { Image, Text, View } from 'react-native';
import { askAbout, CARD, tasteOf, type ChatCard, type ChatUi, type Tastes } from '../../chat/cards';
import { Pressy } from './ui';
import { HIT, space, type, useTheme } from './theme';

/** Items as cards under an answer of the live chat, as on the website (chat/Widget.tsx): View, Ask about this, I like it, Not for me.
 *  `site` is the website's address, for pictures and for items on it; `onOpen` opens an item's path in the app. No tastes: this
 *  business keeps no likes. The state comes from chat/useChatUi. */
export function ChatCards({ cards, tastes, onTaste, onSay, onOpen, site, busy }: { cards: readonly ChatCard[]; tastes: Tastes | null; onTaste: (id: string, liked: boolean | null) => Promise<void>; onSay: (words: string) => void; onOpen: (path: string) => void; site: string; busy: boolean }) {
  const { c, look } = useTheme();
  const [saving, setSaving] = useState<string[]>([]);   // one save at a time for a card
  const set = async (id: string, liked: boolean | null) => {
    if (saving.includes(id)) return;
    setSaving((s) => [...s, id]);
    await onTaste(id, liked).finally(() => setSaving((s) => s.filter((x) => x !== id)));
  };
  const box = { borderWidth: 1, borderColor: c.line, borderRadius: look.corner, backgroundColor: c.card, padding: space.m } as const;
  return (
    <View style={{ gap: space.s, alignSelf: 'stretch' }}>
      {cards.map((x) => {
        const kept = tasteOf(tastes, x.id);
        if (kept === false) return (
          <View key={x.id} style={[box, { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: 0 }]}>
            <Text style={[look.words, { flex: 1, color: c.text2, fontSize: type.small }]}>{`${x.name} ${CARD.passed}`}</Text>
            <Pressy label={`${CARD.undo}: ${x.name}`} onPress={() => set(x.id, null)}><Text style={[look.strong, { color: c.ink, fontSize: type.small }]}>{CARD.undo}</Text></Pressy>
          </View>);
        return (
          <View key={x.id} style={[box, { gap: space.s }]}>
            <View style={{ flexDirection: 'row', gap: space.m }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[look.strong, { color: c.text, fontSize: type.body }]}>{x.name}</Text>
                {x.meta ? <Text style={[look.words, { color: c.text2, fontSize: type.small }]}>{x.meta}</Text> : null}
                {x.price ? <Text style={[look.strong, { color: c.text, fontSize: type.small }]}>{x.price}</Text> : null}
              </View>
              {x.photo ? <Image source={{ uri: new URL(x.photo, site).toString() }} accessible={false} style={{ width: 84, height: 84, borderRadius: look.inner, backgroundColor: c.surface }} resizeMode="cover" /> : null}
            </View>
            {tastes ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
              <ChatChip title={kept ? CARD.liked : CARD.like} label={`${kept ? CARD.liked : CARD.like}: ${x.name}`} on={kept === true} onPress={() => set(x.id, kept ? null : true)} />
              <ChatChip title={CARD.pass} label={`${CARD.pass}: ${x.name}`} onPress={() => set(x.id, false)} />
            </View> : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
              {x.href ? <ChatChip title={CARD.view} label={`${CARD.view}: ${x.name}`} role="link" onPress={() => onOpen(x.href!)} /> : null}
              <ChatChip title={CARD.ask} label={`${CARD.ask}: ${x.name}`} disabled={busy} onPress={() => onSay(askAbout(x))} />
            </View>
          </View>);
      })}
    </View>
  );
}

/** The buttons under an answer: a tap says those words. */
export function ChatChoices({ choices, onSay, busy }: { choices: readonly string[]; onSay: (words: string) => void; busy: boolean }) {
  return choices.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{choices.map((x) => <ChatChip key={x} title={x} disabled={busy} onPress={() => onSay(x)} />)}</View> : null;
}

type Scroller = { scrollTo: (to: { y: number; animated?: boolean }) => void; scrollToEnd: (o?: { animated?: boolean }) => void };
/** Keeps the newest words in view: an answer with cards opens at its first line. It moves the page for something new only (a message,
 *  the typing dots, the chat opened again: `also` says those), so a tap on an older card never does. Each message is a direct child of
 *  the list with `onLayout={place(m.id)}`; the list has `onContentSizeChange={follow}`. */
export function useChatScroll(list: RefObject<Scroller | null>, msgs: ReadonlyArray<{ id: number; ui?: ChatUi | null }>, also: string, animated: boolean) {
  const at = useRef(new Map<number, number>()), newest = msgs.at(-1), now = `${newest?.id}:${also}`;
  const seen = useRef({ now: '', since: 0, done: false });
  if (seen.current.now !== now) seen.current = { now, since: Date.now(), done: false };
  const follow = () => {
    // words settle in more than one step (a contact box, the buttons): followed for a second
    if (!newest?.ui?.cards?.length) { if (Date.now() - seen.current.since < 1000) list.current?.scrollToEnd({ animated }); return; }
    const y = at.current.get(newest.id);
    if (y === undefined || seen.current.done) return;
    seen.current.done = true; list.current?.scrollTo({ y: Math.max(0, y - space.m), animated });
  };
  const place = (id: number) => (e: { nativeEvent: { layout: { y: number } } }) => { at.current.set(id, e.nativeEvent.layout.y); if (id === newest?.id && newest.ui?.cards?.length) follow(); };
  return { place, follow };
}

function ChatChip({ title, label, on, disabled, role, onPress }: { title: string; label?: string; on?: boolean; disabled?: boolean; role?: 'link'; onPress: () => void | Promise<void> }) {
  const { c, look } = useTheme();
  return (
    <Pressy onPress={onPress} disabled={disabled} label={label ?? title} selected={on} role={role}>
      <View style={{ minHeight: HIT - 8, justifyContent: 'center', paddingHorizontal: space.m, paddingVertical: space.xs, borderRadius: HIT / 2, borderWidth: 1, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.ink : c.card, opacity: disabled ? 0.5 : 1 }}>
        <Text style={[look.strong, { color: on ? c.onInk : c.ink, fontSize: type.small }]}>{title}</Text>
      </View>
    </Pressy>
  );
}
