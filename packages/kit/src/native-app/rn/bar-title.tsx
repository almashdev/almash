// The first thing on a tab's page where the kit draws the bar: the large title, and the list's search field under it. They
// scroll away with the page, and the small title comes into the bar (bar.tsx). On an iPhone the system has both itself; on an iPad
// the title is drawn here, so that it stands over the page's column, and the search is the system's.
import { useContext, useLayoutEffect, useRef, useState, type ComponentRef, type ReactElement } from 'react';
import { Animated, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions, type ScrollViewProps, ScrollView } from 'react-native';
import { pageTitle } from '../layout';
import { HeadCtx, setHead, useHead, type Head } from './bar-head';
import { PageScroll, SYSTEM_BAR } from './system-bar';
import { TabIcon } from './TabIcon';
import { HIT, radius, space, type, useTheme } from './theme';

export function BarTitle() {
  const h = useContext(HeadCtx), own = pageTitle(useWindowDimensions());
  return h && (own || !SYSTEM_BAR) ? <Title h={h} /> : null;
}
function Title({ h }: { h: Head }) {
  const { c } = useTheme();
  useHead(h);
  const field = SYSTEM_BAR ? null : h.field, title = h.tab ? h.title ?? h.label : '', large = !!title;
  useLayoutEffect(() => { if (!large) return; setHead(h, { big: true }); return () => setHead(h, { big: false }); }, [h, large]);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [text, setText] = useState(() => field?.value ?? '');
  if (!field && !large) return null;
  return (
    <View style={{ paddingHorizontal: space.l, paddingTop: 2, paddingBottom: space.s, gap: space.m }}>
      {large ? <Text accessibilityRole="header" maxFontSizeMultiplier={1.4} style={{ fontSize: type.display, lineHeight: 41, letterSpacing: -0.6, fontWeight: '800', color: c.text }}>{title}</Text> : null}
      {field ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: HIT, borderRadius: radius.inner, backgroundColor: c.surface, paddingLeft: space.m }}>
          <TabIcon name="search" color={c.text2} size={18} />
          <TextInput ref={input} value={text} onChangeText={(v) => { setText(v); field.onChange(v); }} onSubmitEditing={() => field.onSubmit?.()} placeholder={field.placeholder} placeholderTextColor={c.text2} accessibilityLabel={field.placeholder}
            returnKeyType="search" autoCapitalize="none" autoCorrect={false} style={{ flex: 1, minHeight: HIT, paddingHorizontal: space.s, fontSize: type.input, color: c.text }} />
          {text ? <Pressable accessibilityRole="button" accessibilityLabel="Clear the search" onPress={() => { setText(''); field.onChange(''); field.onSubmit?.(); input.current?.blur(); }} style={{ width: HIT, height: HIT, alignItems: 'center', justifyContent: 'center' }}><TabIcon name="close" color={c.text2} size={18} /></Pressable> : null}
        </View>
      ) : null}
    </View>
  );
}
/** The scroll view of a list under the iPhone's bar. Moved as a whole by a pull it would lose its place there, so its content
 *  moves inside it. A FlatList puts its rows and its ref on the one element it is given: that must be the scroll view itself.
 *  `draw`: the list's own scroll view (renderScrollComponent), when it has one. */
export function GlideScroll({ shift, draw, children, ...q }: ScrollViewProps & { shift: Animated.Value; draw?: (p: ScrollViewProps) => ReactElement }) {
  const { gap, rowGap } = StyleSheet.flatten(q.contentContainerStyle) ?? {};   // the space between the rows: they are this view's children, no longer the content's
  const rows = <Animated.View style={{ gap, rowGap, transform: [{ translateY: shift }] }}>{children}</Animated.View>;
  return <PageScroll>{draw ? draw({ ...q, children: rows }) : <ScrollView {...q}>{rows}</ScrollView>}</PageScroll>;
}
