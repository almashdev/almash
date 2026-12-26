// The tick of a finished job (REQ-112, the site's Tick in src/motion): it pops in beside the words, with the phone's success
// tap. Under reduced motion it is simply there.
import { useEffect, useRef } from 'react';
import { Animated, Text, View } from 'react-native';
import { space, type, useTheme } from './theme';
import { success } from './ui';

export function Done({ children, tap = true }: { children: string; /** the phone's success tap; off for a second line about the same job */ tap?: boolean }) {
  const { c, look, reduce } = useTheme();
  const v = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => { if (!reduce) Animated.spring(v, { toValue: 1, friction: 5, tension: 160, useNativeDriver: true }).start(); }, [reduce, v]);
  useEffect(() => { if (tap) void success(); }, [tap]);
  return (
    <View testID="done" accessible accessibilityLiveRegion="polite" accessibilityLabel={children} style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
      <Animated.View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: c.ok, alignItems: 'center', justifyContent: 'center', transform: [{ scale: v }] }}>
        <Text allowFontScaling={false} style={{ color: c.card, fontSize: 14, lineHeight: 18, fontWeight: '700' }}>✓</Text>
      </Animated.View>
      <Text style={[look.words, { flex: 1, color: c.ok, fontSize: type.body }]}>{children}</Text>
    </View>
  );
}
