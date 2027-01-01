// On an iPhone and an iPad the bar is the system's own navigation bar (UINavigationBar through react-native-screens), as in
// Settings and Mail. The kit draws nothing of it: a tab has the system's large title, which goes into the bar by itself as the
// page scrolls (app plugin `native-app/bar-plugin`); the buttons are bar button items with SF Symbols, the rest is in the
// system's "..." menu, search is the system's field, and the material and sizes are the system's.
// An app without react-native-screens has the drawn bar (bar.tsx).
import { Component, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SearchBarCommands, SearchBarProps } from 'react-native-screens';
import { keepsPlace } from '../bar-map';
import { BarTop, HeadCtx, useHead, type BarItem, type BarSearch } from './bar-head';
import type { FrameProps, Laid } from './system-bar';
import { useTheme } from './theme';

const screens = (() => { try { return require('react-native-screens') as typeof import('react-native-screens'); } catch { return null; } })();
const marker = (() => { try { return (require('react-native-screens/experimental') as typeof import('react-native-screens/experimental')).ScrollViewMarker; } catch { return null; } })();
export const SYSTEM_BAR: boolean = !!screens;

// Liquid Glass (iOS 26) lights the bar itself; before it a clear bar needs its material named
const GLASS = parseInt(String(Platform.Version), 10) >= 26;
const EDGES = { top: 'automatic', bottom: 'automatic', left: 'automatic', right: 'automatic' } as const;

type Sf = { type: 'sfSymbol'; name: string };
const sf = (i: BarItem): Sf | undefined => (i.sf ? { type: 'sfSymbol', name: i.sf } : undefined);
interface Action { type: 'action'; title: string; icon?: Sf; onPress: () => void; destructive?: boolean; disabled?: boolean; state?: 'on' }
interface Group { type: 'submenu'; title: string; icon?: Sf; displayInline?: boolean; items: Row[] }
type Row = Action | Group;
const count = (i: BarItem) => (i.badge ? `${i.label} (${i.badge})` : i.label);
const row = (i: BarItem): Row => (i.items ? { type: 'submenu', title: i.label, icon: sf(i), items: i.items.map(row) }
  : { type: 'action', title: count(i), icon: sf(i), onPress: () => i.onPress?.(), destructive: i.danger, disabled: i.disabled, state: i.on ? 'on' : undefined });
const item = (i: BarItem) => {
  const same = { title: i.label, icon: sf(i), accessibilityLabel: count(i), disabled: i.disabled };
  return i.items ? { type: 'menu' as const, ...same, menu: { items: i.items.map(row) } }
    : { type: 'button' as const, ...same, onPress: () => i.onPress?.(), ...(i.badge ? { badge: { value: String(i.badge) } } : {}) };
};
const rights = (b: Laid) => {
  const groups = b.more.map((g): Row => ({ type: 'submenu', title: '', displayInline: true, items: g.map(row) }));
  return [...b.main.map(item), ...(groups.length ? [{ type: 'menu' as const, title: 'More', icon: { type: 'sfSymbol', name: 'ellipsis' } as Sf, accessibilityLabel: 'More options', menu: { items: groups.length === 1 ? b.more[0]!.map(row) : groups } }] : [])];
};

/** The system's search field for a page's list; the words typed stay when the list loads again. */
function useField(f: BarSearch | null): SearchBarProps | null {
  const ref = useRef<SearchBarCommands>(null);
  const live = useRef(f); live.current = f;
  const placeholder = f?.placeholder;
  useEffect(() => { const v = live.current?.value; if (placeholder && v) { const t = setTimeout(() => ref.current?.setText(v), 300); return () => clearTimeout(t); } }, [placeholder]);
  return useMemo<SearchBarProps | null>(() => (placeholder === undefined ? null : {
    ref, placeholder, hideWhenScrolling: false, obscureBackground: false, autoCapitalize: 'none', placement: 'stacked',
    onChangeText: (e) => live.current?.onChange(e.nativeEvent.text),
    onSearchButtonPress: () => live.current?.onSubmit?.(),
    onCancelButtonPress: () => { live.current?.onChange(''); live.current?.onSubmit?.(); }
  }), [placeholder]);
}

/** react-native-screens leaves that part out of an app built without its switch (the app plugin sets it), and drawing it then fails.
 *  A page must not fail with it: it is drawn once more without the part, and the rest of the app does not try it again. */
let known = !!marker;
class Told extends Component<{ children: ReactNode; plain: ReactNode }, { bad?: { error: unknown } }> {
  state: { bad?: { error: unknown } } = {};
  begun = false;
  static getDerivedStateFromError(error: unknown) { return { bad: { error } }; }
  componentDidMount() { if (this.state.bad) known = false; else this.begun = true; }   // the page is on screen without it: the part was the fault
  render() {
    const { bad } = this.state;
    if (bad && this.begun) throw bad.error;   // it had been drawn, so this fault is the page's own: its own guard answers
    return bad ? this.props.plain : this.props.children;
  }
}
/** The page's own scroll view: the bar is told which one it is, as it does not find it by itself under a tab, and a large title
 *  that does not know its list stays standing over it. */
export function PageScroll({ children }: { children: ReactNode }): ReactNode {
  const head = useContext(HeadCtx), Marker = marker;
  const [tell] = useState(known);   // a page on screen keeps what it began with: another wrapper would start it again
  return head && Marker && tell ? <Told plain={children}><Marker style={{ flex: 1 }} scrollEdgeEffects={EDGES}><>{children}</></Marker></Told> : <>{children}</>;
}

export function SystemFrame({ head: h, bar, title, tab, back, children }: FrameProps): ReactNode {
  const { c, dark } = useTheme();
  useHead(h);
  const field = useField(h.field);
  const { width } = useWindowDimensions();
  const guess = useSafeAreaInsets().top + (tab ? 106 : 54);
  const [at, setAt] = useState({ width, h: guess });
  // the bar gets lower as the large title goes into it: the page's place is under the whole one
  const keeps = useRef(false); keeps.current = keepsPlace({ under: h.under, tab, search: !!h.field });
  const onHeight = useCallback((e: { nativeEvent: { headerHeight: number } }) => {
    const n = e.nativeEvent.headerHeight;
    if (n <= 0) return;
    h.bar = n;
    setAt((o) => (o.width === width && (o.h === n || (keeps.current && n < o.h)) ? o : { width, h: n }));
  }, [width, h]);
  // an app without the plugin: the system does not shrink its large title over a scrolled list, so the bar takes the small one itself
  const [small, setSmall] = useState(false);
  const tall = useRef({ width, h: 0 }); if (tall.current.width !== width) tall.current = { width, h: 0 };
  useEffect(() => {
    if (!tab) return;
    const id = h.y.addListener(({ value }) => {
      tall.current.h = Math.max(tall.current.h, h.bar);
      if (!small && value > 100 && h.bar > tall.current.h - 6) setSmall(true); else if (small && value <= 54) setSmall(false);
    });
    return () => h.y.removeListener(id);
  }, [h, small, tab]);
  const right = useMemo(() => rights(bar).reverse().map((i, index) => ({ ...i, index })), [bar]);
  const left = useMemo(() => (back ? [back] : bar.lead).map(item).map((i, index) => ({ ...i, index })), [bar, back]);
  if (!screens) return <>{children}</>;
  const { ScreenStack, ScreenStackHeaderSearchBarView, ScreenStackItem, SearchBar } = screens;
  const top = at.width === width ? at.h : guess;
  return (
    <ScreenStack style={{ flex: 1 }}>
      <ScreenStackItem screenId="page" style={StyleSheet.absoluteFill} activityState={2} contentStyle={{ backgroundColor: c.bg }} onHeaderHeightChange={onHeight} scrollEdgeEffects={EDGES}
        headerConfig={{
          // an opened page says its name itself, in large: the bar's comes once that has scrolled away
          title: !tab && h.big && !h.past ? '' : title, largeTitle: tab && !small, translucent: true, backgroundColor: 'transparent', largeTitleBackgroundColor: 'transparent', blurEffect: GLASS ? undefined : 'systemChromeMaterial',
          color: c.ink, titleColor: c.text, largeTitleColor: c.text, experimental_userInterfaceStyle: dark ? 'dark' : 'light', headerRightBarButtonItems: right as never, headerLeftBarButtonItems: left as never,
          children: field ? <ScreenStackHeaderSearchBarView><SearchBar {...field} /></ScreenStackHeaderSearchBarView> : null
        }}>
        <BarTop.Provider value={top}><View style={{ flex: 1, backgroundColor: c.bg, paddingTop: h.under ? 0 : top }}>{children}</View></BarTop.Provider>
      </ScreenStackItem>
    </ScreenStack>
  );
}
