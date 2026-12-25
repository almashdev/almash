#!/usr/bin/env node
// REQ-094: every website page has a native screen. Run from a brand repo root:
//   node node_modules/@almash/kit/bin/native-parity-check.mjs <brand>
// Reads src/app/**/page.tsx and apps/<brand>-native/parity.json ({ "/route": "ScreenFile" | "none: reason" }).
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const brand = process.argv[2];
if (!brand) { console.error('usage: native-parity-check.mjs <brand>'); process.exit(2); }
const app = `apps/${brand}-native`;
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? (n === 'node_modules' ? [] : walk(p)) : [p]; });

const routeOf = (file) => {
  const parts = file.replace(/\\/g, '/').split('/');
  if (parts.pop() !== 'page.tsx') return null;
  const segs = parts.filter((s) => s && !/^\(.*\)$/.test(s) && !s.startsWith('@'));
  if (['api', 'internal', 'sso'].includes(segs[0])) return null;
  return '/' + segs.join('/');
};
const routes = [...new Set(walk('src/app').map((f) => routeOf(relative('src/app', f))).filter(Boolean))].sort();
if (!existsSync(`${app}/parity.json`)) { console.error(`parity check: ${app}/parity.json is missing (${routes.length} site routes unmapped)`); process.exit(1); }
const map = JSON.parse(readFileSync(`${app}/parity.json`, 'utf8'));
const screens = existsSync(`${app}/src/screens`) ? walk(`${app}/src/screens`) : [];
const exists = (n) => screens.some((f) => f.replace(/\\/g, '/').endsWith(`/${n}.tsx`));
const shell = [/react-native-webview/, /<WebView\b/, /expo-web-browser/];
const shells = walk(`${app}/src`).filter((f) => /\.(tsx?)$/.test(f) && !f.endsWith('.test.ts') && shell.some((p) => p.test(readFileSync(f, 'utf8'))));
const unmapped = routes.filter((r) => !(r in map));
const stale = Object.keys(map).filter((r) => !routes.includes(r));
const missing = Object.entries(map).filter(([, v]) => (v.startsWith('none:') ? v.slice(5).trim().length < 8 : !exists(v))).map(([r, v]) => `${r} -> ${v}`);
const gaps = unmapped.length + stale.length + missing.length + shells.length;
const done = Object.values(map).filter((v) => !v.startsWith('none:')).length;
console.log(`parity: ${routes.length} site routes, ${done} native screens, ${routes.length - unmapped.length - done} marked none`);
for (const [t, l] of [['unmapped route', unmapped], ['stale mapping', stale], ['missing screen or weak reason', missing], ['WebView shell', shells]]) for (const x of l.slice(0, 40)) console.log(`  ${t}: ${x}`);
if (gaps) { console.error(`parity check: ${gaps} gaps`); process.exit(1); }
console.log('parity check: ok');
