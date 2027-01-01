// What a screen's bar knows of the page under it: how far it is scrolled, its title, its search and its buttons. The page
// tells it, the bar only draws it (bar.tsx). Without a <BarProvider> there is no head and every hook here does nothing.
import { createContext, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { Animated } from 'react-native';
import type { BarAt, BarKey, BarMap } from '../bar-map';
import { SYSTEM_BAR } from './system-bar';
import type { TabIconName } from './TabIcon';

export interface BarItem { label: string; /** the drawn bar's icon */ icon?: TabIconName; /** the SF Symbol on an iPhone */ sf?: string; onPress?: () => void; items?: BarItem[]; badge?: number; on?: boolean; danger?: boolean; disabled?: boolean }
export interface BarSearch { placeholder: string; value: string; onChange: (v: string) => void; onSubmit?: () => void }
export interface BarAct { key: BarKey; item: BarItem }
export interface BarConfig {
  /** the brand keeps its pages clear of the window's sides itself (pages side by side, a camera strip): the drawn bar adds no room there */ clear?: boolean;
  /** which buttons each tab and page has (../bar-map.ts): one map for the brand's app */ map: BarMap;
  /** what the buttons of every screen do, by their name in the map; null or left out: not there now (nobody signed in) */ buttons?: (at: BarAt) => Record<string, BarItem | null | undefined>;
  /** the brand's phone line. Left out, no screen has a Call button */ phone?: string | null;
  /** the way back of an opened page, and whether there is one */ back?: () => void; canGoBack?: () => boolean;
  /** where a page opened from a link with nothing behind it goes instead */ home?: () => void;
}
export const BarCtx = createContext<BarConfig | null>(null);

export interface Head {
  y: Animated.Value; at: number; /** the large title has scrolled away */ past: boolean;
  /** a tab: the page starts with its large title */ tab: boolean; /** the page draws its title itself, so the bar's waits */ big: boolean; /** the name the page gives itself */ title: string | null; /** the screen's own name, until then */ label: string;
  field: BarSearch | null; /** a line of the brand's own stands between the bar and the page (useUnderBar) */ line: boolean; acts: Map<string, BarAct[]>; /** the page runs on under the system's bar */ under: boolean; /** how far down that bar reaches now */ bar: number;
  v: number; subs: Set<() => void>;
}
/** How far the large title moves before the small one stands in the bar. */
export const BIG_EDGE = 34;
export const makeHead = (tab: boolean, label: string): Head => ({ y: new Animated.Value(0), at: 0, past: false, tab, big: false, title: null, label, field: null, line: false, acts: new Map(), under: false, bar: 0, v: 0, subs: new Set() });
/** The head of the screen this is in; null where the brand has no bar, or no frame round the screen. */
export const HeadCtx = createContext<Head | null>(null);
/** Inside a page's own list or scroll view, and in a sheet: a list there scrolls by itself, not for the bar. */
export const ScrollOff = createContext(false);
/** How far down the system's bar reaches over the page: a page under it starts there. 0 where the bar stands above the page. */
export const BarTop = createContext(0);
/** For a line of the brand's own above the page (no connection): how much of it the system's bar covers now, as a page's list runs on under that bar. `on`: the line shows. */
export function useUnderBar(on: boolean): number {
  const h = useContext(HeadCtx), top = useContext(BarTop);
  useSyncExternalStore((f) => { h?.subs.add(f); return () => { h?.subs.delete(f); }; }, () => h?.v ?? 0, () => h?.v ?? 0);
  useLayoutEffect(() => { if (!h || !on) return; h.line = true; return () => { h.line = false; }; }, [h, on]);
  return on && h?.under ? top : 0;
}
/** For a page that scrolls in a view of the brand's own, not the kit's list: tells the bar how far it is. */
export function useBarMoved(): ((y: number) => void) | undefined {
  const h = useContext(HeadCtx);
  return useMemo(() => (h ? (y: number) => scrollHead(h, y) : undefined), [h]);
}

const bump = (h: Head) => { h.v += 1; h.subs.forEach((f) => f()); };
const isPast = (h: Head) => h.at > (h.big ? BIG_EDGE : 4);
export function setHead(h: Head, p: Partial<Pick<Head, 'big' | 'title' | 'field' | 'under'>>): void {
  if ((Object.keys(p) as (keyof typeof p)[]).every((k) => h[k] === p[k])) return;
  Object.assign(h, p); h.past = isPast(h); bump(h);
}
export function scrollHead(h: Head, y: number): void {
  h.at = y; h.y.setValue(y);
  const past = isPast(h);
  if (past !== h.past) { h.past = past; bump(h); }
}
/** Draws again when what the bar shows changes, never for a scroll alone. Gives the count, for a memo. */
export const useHead = (h: Head): number => useSyncExternalStore((f) => { h.subs.add(f); return () => { h.subs.delete(f); }; }, () => h.v, () => h.v);

/** what a bar shows of a button: a new function alone draws nothing again */
const face = (i: BarItem): string => [i.label, i.icon, i.sf, i.badge, i.on, i.danger, i.disabled, !!i.onPress, ...(i.items ?? []).map(face)].join('\u0001');
/** An item whose functions are always the newest ones, so a new function alone need not reach the bar. */
export const live = (at: () => BarItem | undefined): BarItem => { const i = at()!; return { ...i, onPress: i.onPress ? () => at()?.onPress?.() : undefined, items: i.items?.map((_, n) => live(() => at()?.items?.[n])) }; };
/** A page's own buttons in its bar, for as long as the part that calls this is on screen. Which of them stand in sight is the brand's map. */
export function useBarActs(acts: BarAct[]): void {
  const h = useContext(HeadCtx), id = useId();
  const now = useRef(acts); now.current = acts;
  const look = acts.map((a) => `${a.key}\u0002${face(a.item)}`).join('\u0003');
  useLayoutEffect(() => {
    if (!h || !now.current.length) return;
    h.acts.set(id, now.current.map((a, n) => ({ key: a.key, item: live(() => now.current[n]?.item) }))); bump(h);
    return () => { h.acts.delete(id); bump(h); };
  }, [h, id, look]);
}
/** The page's name for the bar. `said`: the page draws it itself too, so the bar's own shows once that has scrolled away. */
export function useBarTitle(title: string | null, said = false): void {
  const h = useContext(HeadCtx);
  useLayoutEffect(() => { if (!h || title === null) return; setHead(h, h.tab ? { title } : { title, big: said }); }, [h, title, said]);
}
/** The search of the page's list: under the large title, the system's own field on an iPhone. Typing does not draw the bar again. */
export function useBarSearch(search: BarSearch | null): void {
  const h = useContext(HeadCtx);
  const now = useRef(search); now.current = search;
  const placeholder = search?.placeholder;
  useLayoutEffect(() => {
    if (!h || placeholder === undefined) return;
    const field: BarSearch = { placeholder, get value() { return now.current?.value ?? ''; }, onChange: (v) => now.current?.onChange(v), onSubmit: () => now.current?.onSubmit?.() };
    setHead(h, { field });
    return () => { if (h.field === field) setHead(h, { field: null }); };
  }, [h, placeholder]);
}

/** For the one list or scroll view of a page: tells the bar where it is, and says when it is at its top. On an iPhone the page
 *  runs on under the system's bar, so its first place is that bar's height above 0 and not 0 (`under`). */
export function useBarScroll(on = true): { head: Head | null; under: boolean; onY: (raw: number) => number } {
  const mine = useContext(HeadCtx), off = useContext(ScrollOff), top = useContext(BarTop);
  const head = off || !on ? null : mine;
  const under = SYSTEM_BAR && !!head;
  const rest = useRef<number | null>(null);
  useEffect(() => { if (!head || !under) return; setHead(head, { under: true }); return () => setHead(head, { under: false }); }, [head, under]);
  const onY = (raw: number) => {
    if (!head) return raw;
    if (head.line) rest.current = null;   // the page starts under that line, clear of the bar: its top is 0
    else if (under) {
      rest.current ??= -top;
      // at the bar's lower edge the page is at its top, also when the bar was higher a moment ago (its title went into it)
      if (raw < rest.current || (head.bar > 0 && raw <= 2 - head.bar)) rest.current = raw;
    }
    const y = raw - (rest.current ?? 0);
    scrollHead(head, y);
    return y;
  };
  return { head, under, onY };
}
