import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
// @ts-expect-error a plain node script
import { checkSource, compareTokens, cssTokens, parseColour, sameColour, themeTokens } from '../../bin/native-style-check.mjs';

const BIN = fileURLToPath(new URL('../../bin/native-style-check.mjs', import.meta.url));
const rules = (body: string, rel = 'apps/ajar-native/src/screens/A.tsx', opts: object = { own: 'ajar' }): string[] =>
  checkSource(ts, body, rel, opts).map((b: { rule: string }) => b.rule);
const jsx = (inner: string) => `export const A = () => (<View>${inner}</View>);`;

test('each rule catches its breach', () => {
  const bad: [string, string][] = [
    ['colour', jsx('<Text style={{ color: "#ff0000" }}>x</Text>')],
    ['colour', jsx('<View style={{ borderColor: on ? "white" : c.line }} />')],
    ['type', jsx('<Text style={{ fontSize: 11 }}>x</Text>')],
    ['type', jsx('<Text style={{ fontWeight: "800" }}>x</Text>')],
    ['type', jsx('<Text style={{ fontFamily: "Inter" }}>x</Text>')],
    ['touch', 'const s = StyleSheet.create({ b: { height: 32 } });' + jsx('<Pressable style={s.b} onPress={go}><Text>Go</Text></Pressable>')],
    ['button', jsx('<Pressable style={{ backgroundColor: c.ink }}><Text>Pay</Text></Pressable>')],
    ['button', 'import { Button } from "react-native";'],
    ['truncate', jsx('<View style={{ flexDirection: "row" }}><Text numberOfLines={1}>{name}</Text></View>')],
    ['width', jsx('<View style={{ width: 360 }} />')],
    ['dash', jsx('<Text>Open 9 \u2013 5</Text>')],
    ['dash', 'export const t = `Paid \u2014 ${n}`;'],
    ['label', jsx('<Pressable onPress={go}><Ionicons name="close" /></Pressable>')],
    ['label', jsx('<Pressable onPress={go}><Text>\u00d7</Text></Pressable>')],
    ['brand', jsx('<Text>Book with CarmaCars</Text>')],
    ['motion', 'Animated.timing(v, { toValue: 1 }).start(); const n = list.reduce((a) => a, 0);'],
    ['motion', jsx('<Modal animationType="slide" />')]
  ];
  for (const [rule, src] of bad) assert.deepEqual(rules(src), [rule], src);
});

test('the right way passes', () => {
  const good = [
    jsx('<View style={{ borderColor: "transparent", shadowColor: "#000", backgroundColor: "rgba(0,0,0,0.4)" }} />'),
    jsx('<Text style={{ fontSize: 16, fontWeight: "600", fontFamily: "monospace" }}>Ajar</Text>'),
    jsx('<Pressable style={{ height: 32 }} hitSlop={8}><Text>Go</Text></Pressable>'),
    jsx('<Pressable accessibilityRole="tab" style={{ backgroundColor: c.ink }}><Text>Tab</Text></Pressable>'),
    jsx('<Pressable accessibilityLabel="Close" onPress={go}><Ionicons name="close" /></Pressable><Pressable>{children}</Pressable>'),
    jsx('<View style={{ flexDirection: "row" }}><Text numberOfLines={1} style={{ flexShrink: 1 }}>{name}</Text></View><View><Text numberOfLines={1}>{name}</Text></View>'),
    jsx('<View style={{ width: 360, maxWidth: "100%" }} /><View style={{ minWidth: wide ? 520 : undefined }} />'),
    'const { reduce } = useTheme(); if (!reduce) Animated.timing(v, {}).start();',
    '// a note \u2014 comments are not copy\nimport x from "./x";'
  ];
  for (const src of good) assert.deepEqual(rules(src), [], src);
});

test('the theme file holds the colours, and style-allow needs a reason', () => {
  assert.deepEqual(rules('export const c = { ink: "#12322B" };', 'apps/ajar-native/src/theme.ts'), []);
  assert.deepEqual(rules('// style-allow: paint swatches a customer picks\nexport const P = ["#000000"];'), []);
  assert.deepEqual(rules('// style-allow\nexport const P = ["#000000"];'), ['allow-reason', 'colour']);
});

test('theme colours are compared with the web tokens', () => {
  assert.ok(sameColour(parseColour('oklch(1 0 0)'), parseColour('#FFFFFF')));
  assert.ok(sameColour(parseColour('204 0 0'), parseColour('rgb(204 0 0)')));
  const web = cssTokens('@layer base { :root { --ink: #111111; --accent: var(--ink); } } .dark { --ink: #EEEEEE; } .x { --ink: red; }');
  const native = themeTokens(ts, 'const light = { ink: "#111111", accent: "#FF0000" }; export const t = { light, dark: { ink: "#EEEEEE" } };');
  const found = compareTokens(native, web, { light: { ink: '--ink', accent: '--accent' }, dark: { ink: '--ink' } });
  assert.deepEqual(found.map((b: { text: string }) => b.text), ["light.accent #FF0000 is not the web's --accent #111111"]);
});

test('the command fails on a new breach, keeps a baseline and reports counts', () => {
  const root = mkdtempSync(join(tmpdir(), 'native-style-'));
  const put = (f: string, body: string) => { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), body); };
  const run = (...args: string[]) => spawnSync(process.execPath, [BIN, ...args], { cwd: root, encoding: 'utf8' });
  assert.equal(run().status, 0); // no phone app, nothing to check
  put('src/app/globals.css', ':root { --primary: #111111; }');
  put('apps/demo-native/native-style.json', '{ "css": "src/app/globals.css", "light": { "ink": "--primary" } }');
  put('apps/demo-native/src/theme.ts', 'export const t = { light: { ink: "#111111" }, dark: { ink: "#EEEEEE" } };');
  put('apps/demo-native/src/A.tsx', 'export const a = { color: "#123456" };');
  const first = run();
  assert.equal(first.status, 1);
  assert.match(first.stdout, /apps\/demo-native\/src\/A\.tsx:1 {2}colour/);
  assert.equal(run('--update', '--init').status, 0);
  assert.equal(run().status, 0);
  put('apps/demo-native/src/B.tsx', 'export const b = { color: "#654321" };');
  assert.equal(run().status, 1);
  assert.match(run('--report').stdout, /colour +2/);
});
