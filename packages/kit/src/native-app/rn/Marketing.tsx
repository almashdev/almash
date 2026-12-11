// The marketing blocks of the view document: hero, showcase, marquee, places map, timeline, footer. Brand-neutral; the
// brand colours come from the theme. A live map needs react-native-maps in the brand app; without it the places show as a list.
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, Linking, Text, View } from 'react-native';
import type { Block } from '../view';
import { MARQUEE_MS, mapRegion } from '../marketing';
import { Badge, Button, Card, H2, P, Photo, Reveal, Row } from './ui';
import { radius, space, type, useTheme } from './theme';

function Marquee({ items }: { items: string[] }) {
  const { c, reduce } = useTheme();
  const x = useState(() => new Animated.Value(0))[0];
  const [w, setW] = useState(0);
  useEffect(() => {
    if (reduce || !w) return;
    const l = Animated.loop(Animated.timing(x, { toValue: -w, duration: MARQUEE_MS, easing: Easing.linear, useNativeDriver: true }));
    l.start();
    return () => l.stop();
  }, [reduce, w, x]);
  const row = items.map((t, i) => <Text key={i} style={{ color: c.text2, fontSize: type.small, fontWeight: '600', paddingHorizontal: space.l }}>{t}</Text>);
  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ overflow: 'hidden', borderTopWidth: 1, borderBottomWidth: 1, borderColor: c.line, paddingVertical: space.s }}>
      <Animated.View style={{ flexDirection: 'row', transform: [{ translateX: x }] }}>
        <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ flexDirection: 'row' }}>{row}</View>
        <View style={{ flexDirection: 'row' }}>{row}</View>
      </Animated.View>
    </View>
  );
}

function Places({ b, go }: { b: Extract<Block, { t: 'places' }>; go: (to: string) => void }) {
  const { c, dark } = useTheme();
  let M: { default: React.ComponentType<Record<string, unknown>>; Marker: React.ComponentType<Record<string, unknown>> } | null = null;
  try { M = require('react-native-maps'); } catch { M = null; }
  const MapView = M?.default, Marker = M?.Marker;
  return (
    <View style={{ gap: space.s }}>
      {b.title ? <H2>{b.title}</H2> : null}
      {MapView && Marker ? (
        <View style={{ height: 320, borderRadius: radius.outer, overflow: 'hidden', borderWidth: 1, borderColor: c.line }}>
          <MapView style={{ flex: 1 }} initialRegion={mapRegion(b.center, b.zoomKm)} userInterfaceStyle={dark ? 'dark' : 'light'} accessibilityLabel={b.title ?? 'Map'} toolbarEnabled={false} rotateEnabled={false}>
            {b.markers.map((m) => <Marker key={`${m.lat},${m.lng},${m.title}`} coordinate={{ latitude: m.lat, longitude: m.lng }} title={m.title} description={m.detail} pinColor={m.main ? c.ink : c.accent} onCalloutPress={m.to ? () => go(m.to!) : undefined} />)}
          </MapView>
        </View>
      ) : b.markers.map((m) => <Row key={`${m.lat},${m.lng},${m.title}`} title={m.title} detail={m.detail} onPress={m.to ? () => go(m.to!) : undefined} />)}
      {b.credit ? <Text style={{ color: c.text2, fontSize: type.small }}>{b.credit}</Text> : null}
    </View>
  );
}

type Marketing = Extract<Block, { t: 'hero' | 'showcase' | 'marquee' | 'places' | 'timeline' | 'footer' }>;
export function drawMarketing(b: Marketing, i: number, go: (to: string) => void): ReactNode {
  return <Section key={i} b={b} i={i} go={go} />;
}
function Section({ b, i, go }: { b: Marketing; i: number; go: (to: string) => void }) {
  const { c } = useTheme();
  switch (b.t) {
    case 'hero': return (
      <Reveal i={i}><View style={{ gap: space.m }}>
        {b.eyebrow ? <Text style={{ color: c.accentInk, fontSize: type.small, fontWeight: '700', letterSpacing: 1 }}>{b.eyebrow.toUpperCase()}</Text> : null}
        <Text accessibilityRole="header" style={{ color: c.text, fontSize: type.display, fontWeight: '800', lineHeight: 40 }}>{b.title}</Text>
        {b.lead ? <P quiet>{b.lead}</P> : null}
        {b.image ? <Photo uri={b.image} alt={b.alt ?? ''} ratio={4 / 3} /> : null}
        {b.ctas?.map((x) => <Button key={x.to} kind={x.kind === 'quiet' ? 'quiet' : 'primary'} title={x.label} onPress={() => go(x.to)} />)}
      </View></Reveal>);
    case 'showcase': return (
      <Reveal i={i}><Card>
        {b.badge ? <Badge>{b.badge}</Badge> : null}
        <Text accessibilityRole="header" style={{ color: c.text, fontSize: type.h1, fontWeight: '800' }}>{b.title.before}<Text style={{ color: c.accentInk }}>{b.title.accent}</Text>{b.title.after}</Text>
        <P quiet>{b.lead}</P>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.l }}>{b.stats.map((x, j) => <View key={j}><Text style={{ color: c.ink, fontSize: type.h2, fontWeight: '800' }}>{x.value}</Text><Text style={{ color: c.text2, fontSize: type.small }}>{x.label}</Text></View>)}</View>
        {b.ctas.map((x) => <Button key={x.to} kind={x.kind === 'quiet' ? 'quiet' : 'primary'} title={x.label} onPress={() => go(x.to)} />)}
      </Card></Reveal>);
    case 'marquee': return <Marquee items={b.items} />;
    case 'places': return <Places b={b} go={go} />;
    case 'timeline': return (
      <View style={{ gap: space.m }}>{b.items.map((x, j) => (
        <View key={j} style={{ flexDirection: 'row', gap: space.m }}>
          <View style={{ alignItems: 'center' }}><View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: c.ink }} />{j < b.items.length - 1 ? <View style={{ flex: 1, width: 2, backgroundColor: c.line }} /> : null}</View>
          <View style={{ flex: 1, gap: 2, paddingBottom: space.m }}>
            <Text style={{ color: c.text2, fontSize: type.small, fontWeight: '700' }}>{x.when}</Text>
            <Text style={{ color: c.text, fontSize: type.body, fontWeight: '600' }}>{x.title}</Text>
            {x.sub ? <P quiet>{x.sub}</P> : null}
            {x.to ? <Button kind="quiet" title="Open" onPress={() => go(x.to!)} /> : null}
          </View>
        </View>))}</View>);
    case 'footer': return (
      <View style={{ gap: space.s, paddingTop: space.l, borderTopWidth: 1, borderColor: c.line }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{b.links.map((x) => <Button key={x.to} kind="quiet" title={x.label} onPress={() => go(x.to)} />)}</View>
        {b.phone ? <Button kind="quiet" title={b.phone} onPress={() => Linking.openURL(`tel:${b.phone!.replace(/[^+\d]/g, '')}`).catch(() => {})} /> : null}
        <Text style={{ color: c.text2, fontSize: type.small }}>{b.copy}</Text>
      </View>);
  }
}
