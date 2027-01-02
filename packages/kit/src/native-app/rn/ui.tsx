// The shared native component set: every screen in every brand app uses these and nothing else (no one-off styles).
// Motion matches the site (120, 200, 240 ms ease-in-out, press squash, 40 ms stagger); hit areas are at least 44 pt.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Easing, Image, KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View, type TextInputProps } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { ScrollOff, useBarScroll } from './bar-head';
import { BarTitle } from './bar-title';
import { hasIcons, TabIcon, type TabIconName } from './TabIcon';
import { PageScroll } from './system-bar';
import { usePullHold } from './hold';
import { voice } from './voice-slot';
import { amountShown, amountText, labelKeys, typingFor } from '../typing';
import { askError, askSaving } from '../ask-open';
import { HIT, motion, radius, space, type, useTheme } from './theme';

const ease = Easing.bezier(0.4, 0, 0.2, 1);
const tick = () => Haptics.selectionAsync().catch(() => {});
export const success = () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});

/** Fades and lifts children in, staggered by index. Skipped under reduced motion. */
export function Reveal({ i = 0, children }: { i?: number; children: ReactNode }) {
  const { reduce } = useTheme();
  const v = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) return;
    Animated.timing(v, { toValue: 1, duration: motion.t3, delay: Math.min(i, 8) * motion.stagger, easing: ease, useNativeDriver: true }).start();
  }, [i, reduce, v]);
  return <Animated.View style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }}>{children}</Animated.View>;
}

/** Press squash shared by every tappable thing. */
export function Pressy({ onPress, children, label, disabled, style, role = 'button', selected }: { onPress?: () => void | Promise<unknown>; children: ReactNode; label?: string; disabled?: boolean; style?: object; role?: 'button' | 'link' | 'tab'; selected?: boolean }) {
  const { reduce } = useTheme();
  const scale = useRef(new Animated.Value(1)).current;
  const to = (x: number) => (reduce ? scale.setValue(1) : Animated.timing(scale, { toValue: x, duration: motion.t1, easing: ease, useNativeDriver: true }).start());
  return (
    <Animated.View style={[{ transform: [{ scale }] }, style]}>
      <Pressable accessibilityRole={role} accessibilityLabel={label} accessibilityState={selected === undefined ? undefined : { selected }} disabled={disabled} hitSlop={8} onPressIn={() => to(0.97)} onPressOut={() => to(1)} onPress={async () => { tick(); await onPress?.(); }} style={{ minHeight: HIT, justifyContent: 'center' }}>
        {children}
      </Pressable>
    </Animated.View>
  );
}

export function Button({ title, label, onPress, kind = 'primary', busy = false, disabled = false }: { title: string; /** read aloud instead of the title, for the same button many times */ label?: string; onPress: () => void | Promise<unknown>; kind?: 'primary' | 'accent' | 'quiet'; busy?: boolean; disabled?: boolean }) {
  const { c, look } = useTheme();
  const bg = kind === 'primary' ? c.ink : kind === 'accent' ? c.accent : 'transparent';
  const fg = kind === 'primary' ? c.onInk : kind === 'accent' ? c.ink : c.ink;
  useEffect(() => (busy ? askSaving() : undefined), [busy]);   // a question of an agent waits for a save
  return (
    <Pressy onPress={onPress} disabled={disabled || busy} label={label ?? title}>
      <View style={[s.btn, { borderRadius: look.corner, backgroundColor: bg, borderColor: kind === 'quiet' ? c.line : bg, opacity: disabled ? 0.5 : 1 }]}>
        {busy ? <ActivityIndicator color={fg} /> : <Text numberOfLines={2} style={[s.btnText, look.button, { color: fg }, kind === 'quiet' ? look.quiet : null]}>{title}</Text>}
      </View>
    </Pressy>
  );
}

/** Spread after a field's own props: an amount (decimal-pad) shows what was typed, and the page gets the number (typing.ts). */
export function useAmount(p: Pick<TextInputProps, 'keyboardType' | 'value' | 'onChangeText'>): Pick<TextInputProps, 'value' | 'onChangeText'> {
  const [keys, setKeys] = useState(p.value ?? ''), tell = p.onChangeText;
  if (p.keyboardType !== 'decimal-pad' || !tell) return {};
  return { ...(p.value === undefined ? {} : { value: amountShown(keys, p.value) }), onChangeText: (t) => { setKeys(t); tell(amountText(t)); } };
}

/** `speak={false}` leaves the Speak button off a long box (an app that started voice, Speak.tsx). */
export function Field({ speak = true, ...p }: TextInputProps & { label: string; error?: string; speak?: boolean }) {
  const { c, look } = useTheme(), amount = useAmount(p);
  const Speak = speak && p.multiline && p.value !== undefined && p.onChangeText && p.editable !== false && !p.secureTextEntry ? voice.parts?.Speak : null;
  return (
    <View style={{ gap: space.xs }}>
      <Text style={[s.label, look.strong, { color: c.text2 }]}>{p.label}</Text>
      <TextInput placeholderTextColor={c.text2} accessibilityLabel={p.label} {...(p.multiline || p.secureTextEntry || p.keyboardType ? {} : typingFor(p.label))} {...p} {...amount} {...labelKeys(p)} style={[s.input, look.words, { borderRadius: look.inner, color: c.text, borderColor: p.error ? c.bad : c.line, backgroundColor: c.card }]} />
      {p.error ? <Text accessibilityLiveRegion="polite" style={[look.words, { color: c.bad, fontSize: type.small }]}>{p.error}</Text> : null}
      {Speak ? <Speak value={p.value!} onText={p.onChangeText!} max={p.maxLength} /> : null}
    </View>
  );
}

export function Screen({ children, scroll = true, pad = true }: { children: ReactNode; scroll?: boolean; pad?: boolean }) {
  const { c, look } = useTheme();
  const { head, under, onY } = useBarScroll(scroll);
  const inner = { padding: pad ? space.l : 0, gap: space.m };
  if (!scroll) return <View style={[{ flex: 1, backgroundColor: c.bg }, inner]}>{children}</View>;
  // iOS adds only the part the home bar covers, so the page runs under it and its last line still scrolls clear
  // on an iPhone the field somebody types in moves above the keyboard, and the last line still scrolls clear of it
  // with the bar on (bar.tsx) the page starts with its large title and the bar follows it
  if (head) return <PageScroll><ScrollView contentInsetAdjustmentBehavior="automatic" automaticallyAdjustKeyboardInsets bounces={!under} scrollEventThrottle={16} onScroll={(e) => { onY(e.nativeEvent.contentOffset.y); }} style={{ flex: 1, backgroundColor: c.bg }} keyboardShouldPersistTaps="handled"><ScrollOff.Provider value={true}><BarTitle /><View style={inner}>{children}</View></ScrollOff.Provider></ScrollView></PageScroll>;
  return <ScrollView contentInsetAdjustmentBehavior="automatic" automaticallyAdjustKeyboardInsets style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={inner} keyboardShouldPersistTaps="handled">{children}</ScrollView>;
}
export function Card({ children, onPress, label }: { children: ReactNode; onPress?: () => void; /** read aloud for a card that opens something */ label?: string }) {
  const { c, look } = useTheme();
  const body = <View style={[s.card, { borderRadius: look.corner, backgroundColor: c.card, borderColor: c.line }]}>{children}</View>;
  return onPress ? <Pressy onPress={onPress} label={label}>{body}</Pressy> : body;
}
export function H1({ children }: { children: ReactNode }) { const { c } = useTheme(); return <Text accessibilityRole="header" style={{ fontSize: type.h1, fontWeight: '700', color: c.text }}>{children}</Text>; }
export function H2({ children }: { children: ReactNode }) { const { c, look } = useTheme(); return <Text accessibilityRole="header" style={[look.strong, { fontSize: type.h2, color: c.text }]}>{children}</Text>; }
export function P({ children, quiet, centre }: { children: ReactNode; quiet?: boolean; centre?: boolean }) { const { c, look } = useTheme(); return <Text style={[look.words, { fontSize: type.body, lineHeight: 22, color: quiet ? c.text2 : c.text, ...(centre ? { textAlign: 'center' } : {}) }]}>{children}</Text>; }
export function Note({ kind, children }: { kind: 'ok' | 'warn' | 'bad'; children: ReactNode }) { const { c, look } = useTheme(); useEffect(() => { if (kind === 'bad') askError(); }, [kind, typeof children === 'string' ? children : '']); return <Text accessibilityLiveRegion="polite" style={[look.words, { fontSize: type.body, color: c[kind] }]}>{children}</Text>; }
export function Badge({ children, kind = 'accent' }: { children: ReactNode; kind?: 'plain' | 'accent' | 'ok' | 'warn' | 'bad' }) {
  const { c, look } = useTheme();
  const fg = kind === 'plain' ? c.text2 : kind === 'accent' ? c.accentInk : c[kind];
  return <View style={[s.badge, { borderColor: kind === 'plain' ? c.line : fg }]}><Text style={[look.strong, { color: fg, fontSize: type.small }]}>{children}</Text></View>;
}

/** An on and off switch in the brand's colours: green when on, the same on every phone. */
export function Toggle({ value, onChange, label, disabled }: { value: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  const { c } = useTheme();
  return <Switch style={{ alignSelf: 'center' }} value={value} onValueChange={onChange} disabled={disabled} accessibilityLabel={label} trackColor={{ true: c.ok, false: c.line }} thumbColor="#FFFFFF" ios_backgroundColor={c.line} />;
}

/** A row in a list: title, optional detail and trailing text; the whole row is one tap target. */
export function Row({ title, detail, trailing, tone, onPress, image }: { /** a small picture at the left; '' keeps its place empty */ image?: string; title: string; detail?: string; trailing?: string; /** colours the trailing words: late, paid */ tone?: 'ok' | 'warn' | 'bad'; onPress?: () => void }) {
  const { c, look } = useTheme();
  const lines = onPress ? 2 : undefined;   // a row that opens nothing is the only place its text can be read
  const body = (
    <View style={[s.row, { borderColor: c.line }]}>
      {image === undefined ? null : <Thumb key={image} uri={image} />}
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={lines} style={[look.strong, { color: c.text, fontSize: type.body }]}>{title}</Text>
        {detail ? <Text numberOfLines={lines} style={[look.words, { color: c.text2, fontSize: type.small }]}>{detail}</Text> : null}
      </View>
      {trailing ? <Text style={[look.words, { color: tone ? c[tone] : c.text2, fontSize: type.small }]}>{trailing}</Text> : null}
    </View>
  );
  return onPress ? <Pressy onPress={onPress} role="link">{body}</Pressy> : body;
}

/** A list row's picture. The row's words say what it is, so a screen reader passes it by. */
function Thumb({ uri }: { uri: string }) {
  const { c, reduce, look } = useTheme();
  const [on, setOn] = useState(reduce);
  const [gone, setGone] = useState(false);
  if (gone) return null;   // a picture that does not load leaves no empty box
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[s.thumb, { borderRadius: look.inner, backgroundColor: c.surface }]}>
      {uri ? <Image source={{ uri }} onLoad={() => setOn(true)} onError={() => setGone(true)} style={[s.thumb, { opacity: on ? 1 : 0 }]} resizeMode="cover" /> : null}
    </View>
  );
}

/** A remote photo with a surface-coloured placeholder and a fade in. `alt` is required. */
export function Photo({ uri, alt, ratio = 4 / 3 }: { uri: string | null; alt: string; ratio?: number }) {
  const { c, reduce } = useTheme();
  const [on, setOn] = useState(reduce);
  return (
    <View style={{ aspectRatio: ratio, backgroundColor: c.surface, borderRadius: radius.inner, overflow: 'hidden' }}>
      {uri ? <Image source={{ uri }} accessibilityLabel={alt} onLoad={() => setOn(true)} style={{ flex: 1, opacity: on ? 1 : 0 }} resizeMode="cover" /> : null}
    </View>
  );
}

export function Skeleton({ lines, rows, height = 16 }: { lines?: number; rows?: number; height?: number }) {
  const { c, reduce } = useTheme();
  const n = rows ?? lines ?? 3;
  const v = useRef(new Animated.Value(0.6)).current;
  useEffect(() => {
    if (reduce) return;
    const a = Animated.loop(Animated.sequence([Animated.timing(v, { toValue: 1, duration: 700, easing: ease, useNativeDriver: true }), Animated.timing(v, { toValue: 0.6, duration: 700, easing: ease, useNativeDriver: true })]));
    a.start();
    return () => a.stop();
  }, [reduce, v]);
  const tall = height > 24;
  return <Animated.View accessibilityLabel="Loading" style={{ opacity: v, gap: tall ? space.m : space.s }}>{Array.from({ length: n }, (_, i) => <View key={i} style={{ height, width: !tall && i === n - 1 && n > 1 ? '60%' : '100%', borderRadius: tall ? radius.outer : 6, backgroundColor: c.surface }} />)}</Animated.View>;
}

/** Staggered entrance for list rows by index (alias of Reveal). */
export function Enter({ index, children }: { index: number; children: ReactNode }) {
  return <Reveal i={index}>{children}</Reveal>;
}

/** Nothing to show: an icon, one line and, where there is one, the next thing to do. */
export function Empty({ title, body, icon = 'folder', action }: { title: string; body?: string; icon?: TabIconName; action?: { label: string; onPress: () => void } }) {
  const { c } = useTheme();
  return (
    <View style={{ paddingVertical: space.xxl, gap: space.m, alignItems: 'center' }}>
      {hasIcons ? <View style={[s.mark, { backgroundColor: c.surface }]}><TabIcon name={icon} color={c.ink} size={28} /></View> : null}
      <H2>{title}</H2>
      {body ? <P quiet centre>{body}</P> : null}
      {action ? <Button title={action.label} onPress={action.onPress} /> : null}
    </View>);
}

/** A bottom sheet for pickers, filters and confirmations. It scrolls when it is taller than the window (a half open iPhone Duo,
 *  large text), keeps clear of the keyboard and the phone's edges, and stays a readable width on a wide screen. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const { c, reduce, look } = useTheme();
  const { top } = useSafeAreaInsets();
  usePullHold(open);
  return (
    <Modal visible={open} transparent animationType={reduce ? 'none' : 'slide'} onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' }}>
        <Pressable accessibilityLabel="Close" style={{ flex: 1, minHeight: Math.max(HIT, top + space.s) }} onPress={onClose} />{/* a tall sheet over the keyboard stays under the clock */}
        <View style={{ flexShrink: 1, width: '100%', maxWidth: 640, alignSelf: 'center', backgroundColor: c.card, borderTopLeftRadius: look.corner, borderTopRightRadius: look.corner }}>
          <SafeAreaView edges={['bottom', 'left', 'right']} style={{ flexShrink: 1 }}>
            <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ padding: space.l, gap: space.m }} keyboardShouldPersistTaps="handled">
              <H2>{title}</H2>
              <ScrollOff.Provider value={true}>{children}</ScrollOff.Provider>
              <Button title="Close" kind="quiet" onPress={onClose} />
            </ScrollView>
          </SafeAreaView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  btn: { minHeight: HIT, paddingHorizontal: space.l, paddingVertical: space.m, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: type.body, textAlign: 'center' },
  label: { fontSize: type.small },
  input: { minHeight: HIT, fontSize: type.input, paddingHorizontal: space.m, paddingVertical: space.s, borderWidth: 1 },
  card: { borderWidth: 1, padding: space.l, gap: space.s },
  badge: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: 999, paddingHorizontal: space.s, paddingVertical: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.m, borderBottomWidth: StyleSheet.hairlineWidth },
  thumb: { width: 52, height: 52, overflow: 'hidden' },
  mark: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' }
});
