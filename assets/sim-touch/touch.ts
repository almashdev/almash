// A person's hands inside an app that is filmed on the Simulator (first built for BuyBack's walk): React tells it of every page it draws, so a film
// can press a button by its name, type in a field and read a page at a pace people follow. It goes round the finger only: a press runs the app's own
// code and the keyboard is the phone's. For proof that a real finger reaches a button use sim-hand. A brand's film entry imports this file first
// (AdRunners: apps/adrunners-native/scripts/film); no store build holds it. `onTouch` tells where a press lands, so the film can show a dot.
import type { HostInstance } from 'react-native';
// @ts-expect-error the renderer's own list has no types
import { createPublicInstance } from 'react-native/react-private-interface';
type Fiber = { child: Fiber | null; sibling: Fiber | null; return: Fiber | null; type: unknown; /** the words themselves for a piece of text */ memoizedProps: Record<string, unknown> | string | null; stateNode: unknown };
const roots = new Set<{ current: Fiber }>(), none = () => {};
(globalThis as Record<string, unknown>).__REACT_DEVTOOLS_GLOBAL_HOOK__ = { isDisabled: false, supportsFiber: true, renderers: new Map(), inject: () => 1, checkDCE: none, on: none, emit: none,
  onCommitFiberRoot: (_: number, r: { current: Fiber }) => { roots.add(r); }, onPostCommitFiberRoot: none, onCommitFiberUnmount: none, setStrictMode: none };

/** Every drawn part in the order of the page; the page on top is the last one. */
function all(from?: Fiber): Fiber[] {
  const out: Fiber[] = [], go: Array<Fiber | null> = from ? [from.child] : [...roots].map((r) => r.current).reverse();
  while (go.length) { const f = go.pop(); if (!f) continue; out.push(f); go.push(f.sibling, f.child); }
  return out;
}
/** What a finger can reach: the open sheet when there is one, else every page. */
const reach = (): Fiber[] => { const a = all(), sheet = a.filter((f) => f.type === 'RCTModalHostView' || f.type === 'ModalHostView').pop(); return sheet ? all(sheet) : a; };
const up = (f: Fiber, is: (x: Fiber) => boolean): Fiber | null => { for (let x = f.return; x; x = x.return) if (is(x)) return x; return null; };
const props = (f: Fiber): Record<string, unknown> => (f.memoizedProps && typeof f.memoizedProps === 'object' ? f.memoizedProps : {});
const wait = (ms: number) => new Promise((r) => { setTimeout(r, ms); });
/** How many times a text that means a fault stands on the pages that are open. */
export const says = (words: string) => all().filter((f) => typeof f.memoizedProps === 'string' && (f.memoizedProps as string).includes(words)).length;
/** The words drawn inside a part, for a card that has no name of its own. */
const inner = (f: Fiber) => all(f).map((x) => x.memoizedProps).filter((x): x is string => typeof x === 'string').join(' ');
const named = (f: Fiber, name: string) => { const p = props(f), own = [p.accessibilityLabel, p.label, p.title].filter(Boolean); return (own.length ? own : [inner(f)]).some((x) => typeof x === 'string' && (x === name || x.startsWith(`${name}: `) || (name.startsWith('~') && x.includes(name.slice(1))))); };
let touched: (x: number, y: number) => void = none;
export const onTouch = (f: typeof touched) => { touched = f; };
/** Presses a button or turns a switch by its name; `~words` finds one that holds the words. With `high` (a film) it is first brought into sight, as a person would. */
export async function press(name: string, high = 0): Promise<string> {
  const act = (f: Fiber) => { const p = props(f); return typeof p.onPress === 'function' ? p.onPress : typeof p.onValueChange === 'function' && typeof p.value === 'boolean' ? () => (p.onValueChange as (on: boolean) => unknown)(!p.value) : null; };
  const find = () => reach().filter((f) => act(f) && !props(f).disabled && !props(f).busy && named(f, name)).pop();
  for (let n = 0; n < 40; n++) {
    if (find()) {
      if (high) { await show(find()!, high); await wait(700); const at = find(), own = at && drawn(at); if (own) { const b = await box(host(own)); touched(b.x + b.width / 2, b.y + b.height / 2); await wait(350); } }
      const hit = find(); if (!hit) continue; void (act(hit)! as (e: object) => unknown)({ nativeEvent: {}, stopPropagation: none, preventDefault: none }); return '';
    }
    await wait(250);
  }
  return `no button "${name}" to press`;
}
type Box = { x: number; y: number; width: number; height: number };
const box = (h: HostInstance) => new Promise<Box>((r) => { h.measureInWindow((x, y, width, height) => r({ x, y, width, height })); });
/** A part of the page as the phone knows it. React makes this handle only when somebody asks for it, so a part nobody has touched has none yet: it is made here the same way (getPublicInstance in the renderer). */
type Canonical = { publicInstance: HostInstance | null; nativeTag: number; viewConfig: unknown; internalInstanceHandle: unknown; publicRootInstance?: unknown };
const host = (f: Fiber) => { const c = (f.stateNode as { canonical: Canonical }).canonical; return c.publicInstance ??= (createPublicInstance as (...a: unknown[]) => HostInstance)(c.nativeTag, c.viewConfig, c.internalInstanceHandle, c.publicRootInstance ?? null); };
const isField = (f: Fiber) => typeof f.type === 'string' && /^RCT(Singleline|Multiline)TextInputView$/.test(f.type) && props(f).editable !== false;
/** The part itself, or the first thing it draws. */
const drawn = (f: Fiber) => (typeof f.type === 'string' ? f : all(f).find((x) => typeof x.type === 'string' && x.type.startsWith('RCT')));
type List = { scrollTo: (p: { y: number; animated: boolean }) => void };
const listOf = (f: Fiber) => up(f, (x) => typeof (x.stateNode as { scrollTo?: unknown } | null)?.scrollTo === 'function');
const inside = (list: Fiber) => { const a = all(); return a.slice(a.indexOf(list)).find((x) => x.type === 'RCTScrollContentView'); };
/** Glides the page until a part stands in its middle. A part that is in sight stays where it is. */
async function show(f: Fiber, high: number): Promise<void> {
  const own = drawn(f), list = listOf(f), body = list && inside(list);
  if (!own || !list || !body) return;
  const [at, top] = [await box(host(own)), await box(host(body))]; if (at.y > 130 && at.y + at.height < high - 120) return;
  (list.stateNode as List).scrollTo({ y: Math.max(0, at.y - top.y - high * 0.4), animated: true }); await wait(900);
}
/** Reads a page from its top to its end, a screen at a time, for a film. */
export async function stroll(high: number, most = 3): Promise<void> {
  const inner = all().filter((x) => x.type === 'RCTScrollContentView' && listOf(x)).sort((x, y) => all().indexOf(x) - all().indexOf(y)).pop(); const list = inner && listOf(inner); if (!inner || !list) return;
  const { height } = await box(host(inner));
  for (let n = 1; n <= most && n * high * 0.6 < height - high * 0.5; n++) { (list.stateNode as List).scrollTo({ y: n * high * 0.6, animated: true }); await wait(1700); }
}
/** Types in a field by its name, a word at a time, for a film. */
export async function typeIn(name: string, text: string, high: number): Promise<string> {
  const find = () => reach().filter((f) => isField(f) && named(f, name)).pop(); let f = find();
  for (let n = 0; n < 24 && !f; n++) { await wait(250); f = find(); }
  if (!f) return `no field "${name}"`;
  await show(f, high); host(f).focus(); await wait(1000); let so = '';
  for (const word of text.split(/(?<= )/)) { so += word; const now = find(), set = now && up(now, (x) => typeof props(x).onChangeText === 'function'); if (!set) return `the field "${name}" takes no text`; (props(set).onChangeText as (t: string) => void)(so); await wait(260); }
  return '';
}
