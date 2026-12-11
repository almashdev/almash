// Pull-down actions on a list (spec: pull-down-actions). One shared component; each list passes its actions.
// Short pull with a search field: search shows. Past the first threshold: refresh. Pull further and hold: the tray opens
// and the action under the thumb runs on release. Never when scrolled away from the top or inside a modal.
import { useRef, useState, type ReactNode, type Ref } from 'react';
import { Animated, FlatList, PanResponder, Text, View, type FlatListProps, type LayoutChangeEvent } from 'react-native';
import * as Haptics from 'expo-haptics';
import { defaultPull, onRelease, pullPhase, resist, trayIndex, type PullAction, type PullPhase } from '../pull-actions';
import { HIT, radius, space, type, useTheme } from './theme';

type Props<T> = Omit<FlatListProps<T>, 'refreshControl' | 'onScroll'> & {
  actions?: PullAction[];
  onAction: (id: string) => void;
  onRefresh: () => Promise<unknown> | void;
  hasSearch?: boolean;
  onSearch?: () => void;
  header?: ReactNode;
  /** The list's own ref, for scrolling to a block. */
  listRef?: Ref<FlatList<T>>;
};

export function PullActionsList<T>({ actions = [], onAction, onRefresh, hasSearch = false, onSearch, header, listRef, ...list }: Props<T>) {
  const { c, reduce } = useTheme();
  const top = useRef(true);
  const heldSince = useRef<number | null>(null);
  const width = useRef(360);
  const y = useRef(new Animated.Value(0)).current;
  const [phase, setPhase] = useState<PullPhase>('idle');
  const [slot, setSlot] = useState(-1);
  const cfg = { ...defaultPull, hasSearch, actions };

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => top.current && g.dy > 8 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (e, g) => {
        if (g.dy >= cfg.trayAt && heldSince.current === null) heldSince.current = Date.now();
        if (g.dy < cfg.trayAt) heldSince.current = null;
        const held = heldSince.current === null ? 0 : Date.now() - heldSince.current;
        const next = pullPhase(cfg, g.dy, held, { atTop: top.current, modal: false });
        setPhase((p) => { if (p !== next && next !== 'idle' && next !== 'pulling') Haptics.selectionAsync().catch(() => {}); return next; });
        if (next === 'tray') setSlot(trayIndex(e.nativeEvent.pageX, width.current, actions.length));
        y.setValue(reduce ? 0 : resist(g.dy));
      },
      onPanResponderRelease: (e, g) => {
        const held = heldSince.current === null ? 0 : Date.now() - heldSince.current;
        const now = pullPhase(cfg, g.dy, held, { atTop: top.current, modal: false });
        const r = onRelease(cfg, now, g.dy, e.nativeEvent.pageX, width.current);
        heldSince.current = null;
        setPhase('idle');
        setSlot(-1);
        Animated.timing(y, { toValue: 0, duration: 200, useNativeDriver: true }).start();
        if (r.kind === 'refresh') Promise.resolve(onRefresh()).catch(() => {});
        else if (r.kind === 'search') onSearch?.();
        else if (r.kind === 'action') onAction(r.id);
      }
    })
  ).current;

  return (
    <View style={{ flex: 1 }} onLayout={(e: LayoutChangeEvent) => { width.current = e.nativeEvent.layout.width; }} {...pan.panHandlers}>
      {phase === 'tray' ? (
        <View accessibilityLiveRegion="polite" style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 2, flexDirection: 'row', gap: space.s, padding: space.m }}>
          {actions.map((a, i) => (
            <View key={a.id} style={{ flex: 1, minHeight: HIT, alignItems: 'center', justifyContent: 'center', borderRadius: radius.inner, backgroundColor: i === slot ? c.ink : c.surface }}>
              <Text numberOfLines={1} style={{ color: i === slot ? c.onInk : c.text, fontSize: type.small, fontWeight: '600' }}>{a.label}</Text>
            </View>
          ))}
        </View>
      ) : phase === 'refresh' ? (
        <Text style={{ position: 'absolute', top: space.s, alignSelf: 'center', color: c.text2, fontSize: type.small }}>Release to refresh</Text>
      ) : null}
      <Animated.View style={{ flex: 1, transform: [{ translateY: y }] }}>
        <FlatList<T> ref={listRef} {...list} ListHeaderComponent={header ? <>{header}</> : list.ListHeaderComponent} onScroll={(e) => { top.current = e.nativeEvent.contentOffset.y <= 0; }} scrollEventThrottle={16} />
      </Animated.View>
    </View>
  );
}
