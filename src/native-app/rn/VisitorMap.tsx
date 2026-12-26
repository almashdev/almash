import { useEffect, useRef, useState } from 'react';
import { Animated, Text, View } from 'react-native';
import type { Block, MapDot } from '../view';
import { Card, H2, P } from './ui';
import { radius, space, type, useTheme } from './theme';

// The visitor map, drawn natively with react-native-svg from the dots the server made with the website's own geometry: the
// same sheet, grid, equator, dot sizes and colours. Counts only, never a person. Tap a dot for its country's numbers; the
// page reloads itself with its `live` setting. react-native-svg is an optional peer (a require in try/catch is optional to
// Metro): a brand without it shows the countries as a plain list instead.
const svg = (() => { try { return require('react-native-svg') as typeof import('react-native-svg'); } catch { return null; } })();
const AnimatedCircle = svg ? Animated.createAnimatedComponent(svg.Circle) : null;

/** A soft pulse on the dots with someone on the site now (off with reduced motion). */
function LivePulse({ d }: { d: MapDot }) {
  const { reduce } = useTheme();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) return;
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: 1600, useNativeDriver: false }));
    loop.start();
    return () => loop.stop();
  }, [reduce, v]);
  if (reduce || !AnimatedCircle) return null;
  return <AnimatedCircle cx={d.x} cy={d.y} r={v.interpolate({ inputRange: [0, 1], outputRange: [d.r, d.r + 10] })} fill="none" stroke="#f87171" strokeOpacity={v.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }) as unknown as number} strokeWidth={2} />;
}

export function VisitorMap({ b }: { b: Extract<Block, { t: 'map' }> }) {
  const { c } = useTheme();
  const [sel, setSel] = useState<string | null>(null);
  const d = sel ? b.dots.find((x) => x.code === sel) ?? null : null;
  if (!svg) return <View style={{ gap: space.s }}>{b.dots.map((x) => <P key={x.code}>{x.name}: {x.live} now, {x.day} in 24 hours</P>)}{b.caption ? <P quiet>{b.caption}</P> : null}</View>;
  const { default: Svg, Circle, G, Line, Text: SvgText } = svg;
  return (
    <View style={{ gap: space.m }}>
      <View accessible accessibilityRole="image" accessibilityLabel={b.alt} style={{ aspectRatio: b.w / b.h, borderRadius: radius.inner, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', backgroundColor: '#050b16' }}>
        <Svg width="100%" height="100%" viewBox={`0 0 ${b.w} ${b.h}`}>
          {Array.from({ length: 11 }, (_, i) => <Line key={`v${i}`} x1={(i + 1) * 60} y1={0} x2={(i + 1) * 60} y2={b.h} stroke="rgba(255,255,255,0.06)" />)}
          {Array.from({ length: 5 }, (_, i) => <Line key={`h${i}`} x1={0} y1={(i + 1) * 60} x2={b.w} y2={(i + 1) * 60} stroke="rgba(255,255,255,0.06)" />)}
          <Line x1={0} y1={b.h / 2} x2={b.w} y2={b.h / 2} stroke="rgba(255,255,255,0.14)" />
          {b.dots.map((x) => (
            <G key={x.code} onPress={() => setSel(sel === x.code ? null : x.code)}>
              {x.live ? <LivePulse d={x} /> : null}
              <Circle cx={x.x} cy={x.y} r={x.r} fill={x.live ? 'rgba(220,38,38,0.55)' : 'rgba(255,255,255,0.22)'} stroke={sel === x.code ? c.accentInk : x.live ? '#f87171' : 'rgba(255,255,255,0.5)'} strokeWidth={sel === x.code ? 3 : x.hot ? 2 : 1} />
              {x.r >= 9 ? <SvgText x={x.x} y={x.y + 4} textAnchor="middle" fontSize={10} fontFamily="Courier" fill="#fff">{x.code}</SvgText> : null}
              {/* a finger-sized target around small dots */}
              <Circle cx={x.x} cy={x.y} r={Math.max(x.r, 16)} fill="#000" fillOpacity={0.01} />
            </G>))}
        </Svg>
      </View>
      {d ? (
        <Card>
          <H2>{d.name}</H2>
          <Text style={{ color: d.live ? c.ok : c.text2, fontSize: type.body }}>{d.live} on the site now</Text>
          <P>{d.day} in the last 24 hours</P>
          <P quiet>{d.hot ? `${d.hot} with strong interest` : 'No strong interest yet'}</P>
        </Card>
      ) : null}
      {b.caption ? <P quiet>{b.caption}</P> : null}
    </View>
  );
}
