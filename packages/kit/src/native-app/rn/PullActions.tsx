// Pull-down actions on a list (spec: pull-down-actions). One shared component; each list passes its actions.
// Short pull with a search field: search shows. Past the first threshold: refresh. Pull further and hold: the tray opens
// and the action under the thumb runs on release. Only for a touch that began with the list at its top, never while a sheet is open.
import { useCallback, useContext, useRef, useState, type ReactElement, type ReactNode, type Ref, type RefObject } from 'react';
import { Animated, FlatList, PanResponder, Text, View, type FlatListProps, type LayoutChangeEvent, type ScrollViewProps } from 'react-native';
import * as Haptics from 'expo-haptics';
import { defaultPull, onRelease, pullPhase, resist, trayIndex, type PullAction, type PullPhase } from '../pull-actions';
import { BarTop, ScrollOff, useBarScroll } from './bar-head';
import { BarTitle, GlideScroll } from './bar-title';
import { pullHeld } from './hold';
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
  /** Stands over the rows, under the bar, wherever the list is: an answer the person would not see at the top of the page. */
  over?: ReactNode;
  /** True while the top of the list is out of sight. */
  deep?: RefObject<boolean>;
};

/** Further down than this, a line at the top of the page is out of sight. */
const DEEP = 60;

export function PullActionsList<T>({ actions = [], onAction, onRefresh, hasSearch = false, onSearch, header, listRef, over, deep, ...list }: Props<T>) {
  const { c, reduce } = useTheme();
  const top = useRef(true);
  // with the bar on (bar.tsx): the large title and the search stand above the rows, and the bar follows the list
  const { head, under, onY } = useBarScroll(), barTop = useContext(BarTop);
  const heldSince = useRef<number | null>(null);
  const width = useRef(360), left = useRef(0), box = useRef<{ measureInWindow: (f: (x: number, y: number, w: number) => void) => void } | null>(null);
  const y = useRef(new Animated.Value(0)).current;
  const [phase, setPhase] = useState<PullPhase>('idle');
  const [slot, setSlot] = useState(-1);
  // The responder is made once, so it reads what the list was last given from here.
  const now = useRef({ cfg: { ...defaultPull, hasSearch, actions }, onAction, onRefresh, onSearch, reduce });
  now.current = { cfg: { ...defaultPull, hasSearch, actions }, onAction, onRefresh, onSearch, reduce };
  const began = useRef(false);
  const settle = () => {
    heldSince.current = null;
    setPhase('idle');
    setSlot(-1);
    Animated.timing(y, { toValue: 0, duration: 200, useNativeDriver: true }).start();
  };

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponderCapture: () => { began.current = top.current && !pullHeld(); return false; },
      onMoveShouldSetPanResponder: (_e, g) => began.current && top.current && !pullHeld() && g.dy > 8 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (e, g) => {
        const { cfg, reduce: still } = now.current;
        if (g.dy >= cfg.trayAt && heldSince.current === null) heldSince.current = Date.now();
        if (g.dy < cfg.trayAt) heldSince.current = null;
        const held = heldSince.current === null ? 0 : Date.now() - heldSince.current;
        const next = pullPhase(cfg, g.dy, held, { atTop: top.current, modal: false });
        setPhase((p) => { if (p !== next && next !== 'idle' && next !== 'pulling') Haptics.selectionAsync().catch(() => {}); return next; });
        if (next === 'tray') setSlot(trayIndex(e.nativeEvent.pageX - left.current, width.current, cfg.actions.length));
        y.setValue(still ? 0 : resist(g.dy));
      },
      onPanResponderRelease: (e, g) => {
        const { cfg, ...on } = now.current;
        const held = heldSince.current === null ? 0 : Date.now() - heldSince.current;
        const last = pullPhase(cfg, g.dy, held, { atTop: top.current, modal: false });
        const r = onRelease(cfg, last, g.dy, e.nativeEvent.pageX - left.current, width.current);
        settle();
        if (r.kind === 'refresh') Promise.resolve(on.onRefresh()).catch(() => {});
        else if (r.kind === 'search') on.onSearch?.();
        else if (r.kind === 'action') on.onAction(r.id);
      },
      // the phone took the touch away (a call, a fold, another gesture): the list goes back up and nothing runs
      onPanResponderTerminate: settle
    })
  ).current;

  const draw = list.renderScrollComponent as ((p: ScrollViewProps) => ReactElement) | undefined;
  const glide = useCallback((q: ScrollViewProps) => <GlideScroll {...q} shift={y} draw={draw} />, [y, draw]);
  const L = list.ListHeaderComponent, Own = typeof L === 'function' ? <L /> : L ?? null;
  return (
    <View ref={box as never} style={{ flex: 1 }} onLayout={(e: LayoutChangeEvent) => { width.current = e.nativeEvent.layout.width; box.current?.measureInWindow((x) => { left.current = x || 0; }); }} {...pan.panHandlers}>
      {phase === 'tray' ? (
        <View accessibilityLiveRegion="polite" style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 2, flexDirection: 'row', gap: space.s, padding: space.m, marginTop: under ? barTop : 0 }}>
          {actions.map((a, i) => (
            <View key={a.id} style={{ flex: 1, minHeight: HIT, alignItems: 'center', justifyContent: 'center', borderRadius: radius.inner, backgroundColor: i === slot ? c.ink : c.surface }}>
              <Text numberOfLines={1} style={{ color: i === slot ? c.onInk : c.text, fontSize: type.small, fontWeight: '600' }}>{a.label}</Text>
            </View>
          ))}
        </View>
      ) : phase === 'refresh' ? (
        <Text style={{ position: 'absolute', top: space.s + (under ? barTop : 0), alignSelf: 'center', color: c.text2, fontSize: type.small }}>Release to refresh</Text>
      ) : null}
      {over ? <View pointerEvents="box-none" style={{ position: 'absolute', top: space.s + (under ? barTop : 0), left: space.m, right: space.m, zIndex: 3 }}>{over}</View> : null}
      <Animated.View style={{ flex: 1, transform: under ? undefined : [{ translateY: y }] }}>
        <ScrollOff.Provider value={true}><FlatList<T> ref={listRef} automaticallyAdjustKeyboardInsets {...list} keyboardShouldPersistTaps="handled" ListHeaderComponent={head ? <><BarTitle />{header ?? Own}</> : header ? <>{header}</> : list.ListHeaderComponent} onScroll={(e) => { const at = onY(e.nativeEvent.contentOffset.y); top.current = at <= (head ? 1 : 0); if (deep) deep.current = at > DEEP; }} scrollEventThrottle={16} {...(under ? { bounces: false, contentInsetAdjustmentBehavior: 'automatic' as const, renderScrollComponent: glide } : {})} /></ScrollOff.Provider>
      </Animated.View>
    </View>
  );
}
