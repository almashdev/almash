import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
import { resolveOpen } from './portal-open.ts';

// The shell drawn with stand-in view parts: the pictures of a real iPhone showed its portal names under the clock and the Dynamic Island (REQ-120).
type Node = { type: unknown; props: { children?: unknown; edges?: string[]; accessibilityRole?: string } & Record<string, unknown> };
function draw(width: number, height: number, roles: string[]): Node {
  const js = ts.transpileModule(readFileSync(new URL('./rn/PortalShell.tsx', import.meta.url), 'utf8'), { compilerOptions: { jsx: ts.JsxEmit.React, jsxFactory: 'h', module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const h = (type: unknown, props: object | null, ...children: unknown[]): Node => ({ type, props: { ...props, children } });
  const mods: Record<string, unknown> = {
    react: { useState: (v: unknown) => [v, () => undefined], useEffect: () => undefined }, 'react-native': { View: 'View', Text: 'Text', ScrollView: 'ScrollView' },
    'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView' }, './theme': { HIT: 44, space: { s: 8, m: 12 }, type: { small: 13 }, useTheme: () => ({ c: {} }) },
    './ui': { Pressy: 'Pressy' }, './problem': { ScreenGuard: 'ScreenGuard' }, './layout': { useLayout: () => ({ width, height, cls: width >= 768 ? 'medium' : 'compact' }) }, '../portal-open': { resolveOpen }
  };
  const exports = {} as { PortalShell(p: object): Node };
  new Function('exports', 'require', 'h', js)(exports, (n: string) => { if (!(n in mods)) throw new Error(`no stand-in for ${n}`); return mods[n]; }, h);
  const tabs = [{ id: 'a', label: 'A', render: () => null }];
  return exports.PortalShell({ roles, portals: [{ id: 'public', label: 'Brand', role: 'public', tabs }, { id: 'crew', label: 'Crew', role: 'crew', tabs }] });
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
