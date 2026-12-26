import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
import { resolveOpen } from './portal-open.ts';

// The shell drawn with stand-in view parts: the pictures of a real iPhone showed its portal names under the clock and the Dynamic Island (REQ-120).
type Node = { type: unknown; props: { children?: unknown; edges?: string[]; accessibilityRole?: string } & Record<string, unknown> };
function draw(width: number, height: number, roles: string[], edges?: object, bar: object | null = null): Node {
  const js = ts.transpileModule(readFileSync(new URL('./rn/PortalShell.tsx', import.meta.url), 'utf8'), { compilerOptions: { jsx: ts.JsxEmit.React, jsxFactory: 'h', module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const h = (type: unknown, props: object | null, ...children: unknown[]): Node => ({ type, props: { ...props, children } });
  const mods: Record<string, unknown> = {
    react: { useContext: () => bar, useState: (v: unknown) => [v, () => undefined], useEffect: () => undefined }, 'react-native': { View: 'View', Text: 'Text', ScrollView: 'ScrollView' },
    'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView' }, './theme': { HIT: 44, space: { s: 8, m: 12 }, type: { small: 13 }, useTheme: () => ({ c: {} }) },
    './ui': { Pressy: 'Pressy' }, './TabIcon': { TabIcon: 'TabIcon' }, './problem': { ScreenGuard: 'ScreenGuard' }, './layout': { useLayout: () => ({ width, height, cls: width >= 768 ? 'medium' : 'compact' }) }, './bar': { BarFrame: 'BarFrame' }, './bar-head': { BarCtx: {} }, '../portal-open': { resolveOpen }
  };
  const exports = {} as { PortalShell(p: object): Node };
  new Function('exports', 'require', 'h', js)(exports, (n: string) => { if (!(n in mods)) throw new Error(`no stand-in for ${n}`); return mods[n]; }, h);
  const tabs = [{ id: 'a', label: 'A', render: () => null }];
  return exports.PortalShell({ roles, edges, portals: [{ id: 'public', label: 'Brand', role: 'public', tabs }, { id: 'crew', label: 'Crew', role: 'crew', tabs }] });
}
const all = (n: unknown): Node[] => (Array.isArray(n) ? n.flatMap(all) : n && typeof n === 'object' && 'props' in n ? [n as Node, ...all((n as Node).props.children)] : []);

test('the portal names stay clear of the clock and the Dynamic Island, the tabs of the home bar', () => {
  for (const [w, h] of [[402, 874], [1024, 768]] as const) for (const roles of [[], ['crew']]) {
    const top = draw(w, h, roles);
    assert.equal(top.type, 'SafeAreaView', `${w}x${h}`);
    assert.deepEqual(top.props.edges, ['top', 'left', 'right']);
    const tabs = all(top).find((n) => n.props.accessibilityRole === 'tablist');
    assert.deepEqual([tabs?.type, tabs?.props.edges], ['SafeAreaView', ['bottom']], `${w}x${h}`);
  }
});

test('an app that gives the phone\'s edges gets a bar whose colour reaches them, and nothing is padded twice', () => {
  const top = draw(1024, 768, ['crew'], { left: 84, right: 0, bottom: 20 });
  assert.deepEqual(top.props.edges, ['top']);
  const tabs = all(top).find((n) => n.props.accessibilityRole === 'tablist')!;
  assert.deepEqual(tabs.props.edges, []);
  const style = tabs.props.style as Record<string, number>;
  assert.deepEqual([style.width, style.paddingLeft, style.paddingBottom], [204, 84, 20]);
});

test('with the bar on, the bar has the top of the screen and the portal names are a button in it', () => {
  const at = (n: Node) => all(n).find((x) => x.type === 'BarFrame')!.props as unknown as { at: { tab: string }; title: string; extra: { portals: { items: { label: string; on: boolean }[] } | null } };
  const on = draw(402, 874, ['crew'], { left: 0, right: 0, bottom: 34 }, {});
  assert.deepEqual([on.props.edges, all(on).some((n) => n.type === 'ScrollView')], [[], false]);
  assert.deepEqual([at(on).at, at(on).title, at(on).extra.portals!.items.map((i) => [i.label, i.on])], [{ tab: 'public:a' }, 'A', [['Brand', true], ['Crew', false]]]);
  assert.equal(at(draw(402, 874, [], undefined, {})).extra.portals, null, 'one portal: nothing to switch');
});

test('a page runs under the home bar and its last line scrolls clear of it', () => {
  // pictures of a real iPhone showed pages cut in a hard line above the home bar (REQ-120)
  for (const f of ['ui', 'ViewScreen']) assert.match(readFileSync(new URL(`./rn/${f}.tsx`, import.meta.url), 'utf8'), /contentInsetAdjustmentBehavior="automatic"/, f);
});

test('the keyboard never covers the field somebody types in', () => {
  const src = (f: string) => readFileSync(new URL(`./rn/${f}.tsx`, import.meta.url), 'utf8');
  assert.equal(src('ui').match(/<ScrollView contentInsetAdjustmentBehavior="automatic" automaticallyAdjustKeyboardInsets /g)?.length, 2, 'a page');
  assert.match(src('PullActions'), /<FlatList<T> ref=\{listRef\} automaticallyAdjustKeyboardInsets \{\.\.\.list\}/, 'a list');
});
