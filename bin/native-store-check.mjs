#!/usr/bin/env node
// Store pack check (REQ-073, same list for every Almash brand). Run in a brand repo root: node node_modules/@almash/kit/bin/native-store-check.mjs
// Reads files only. The pack lives in apps/<brand>-native/store (fastlane layout): ios/<locale>/*.txt, android/<locale>/*.txt,
// android/play-icon-512.png, android/feature-graphic.png, ios/app-icon-1024.png, review_notes.txt, screenshots.json,
// screenshots/<device>/01.png ... (made by native-store-frame.mjs).
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = process.cwd();
const fails = [];
const bad = (m) => fails.push(m);
const nativeDir = existsSync(join(root, 'apps')) ? readdirSync(join(root, 'apps')).find((n) => n.endsWith('-native')) : undefined;
if (!nativeDir) { console.error('store check: apps/<brand>-native is missing'); process.exit(1); }
const base = join(root, 'apps', nativeDir, 'store');
const rel = (p) => p.replace(root + '/', '');
if (!existsSync(base)) { console.error(`store check: ${rel(base)} is missing`); process.exit(1); }
let app = {};
try { app = JSON.parse(readFileSync(join(root, 'apps', nativeDir, 'app.json'), 'utf8')).expo ?? {}; } catch { bad('app.json does not parse'); }
const host = (app.ios?.associatedDomains?.[0] ?? '').replace(/^applinks:/, '');

const LIMITS = {
  ios: { 'name.txt': 30, 'subtitle.txt': 30, 'keywords.txt': 100, 'promotional_text.txt': 170, 'description.txt': 4000, 'release_notes.txt': 4000, 'privacy_url.txt': 255, 'support_url.txt': 255, 'marketing_url.txt': 255 },
  android: { 'title.txt': 30, 'short_description.txt': 80, 'full_description.txt': 4000, 'changelogs/1.txt': 500 }
};
const text = {};
for (const [store, files] of Object.entries(LIMITS)) {
  const dir = join(base, store);
  const locs = existsSync(dir) ? readdirSync(dir).filter((x) => /^[a-z]{2}-[A-Z]{2}$/.test(x)) : [];
  if (!locs.length) bad(`${rel(dir)}/<locale> is missing`);
  for (const loc of locs) for (const [f, max] of Object.entries(files)) {
    const p = join(dir, loc, f);
    if (!existsSync(p)) { bad(`${rel(p)} is missing`); continue; }
    const t = readFileSync(p, 'utf8').trim(); text[`${store}/${f}`] = t;
    const n = [...t].length;
    if (!n) bad(`${rel(p)} is empty`);
    if (n > max) bad(`${rel(p)} has ${n} characters; the store allows ${max}`);
    if (/\u2014| \u2013 /.test(t)) bad(`${rel(p)} has a long dash`);
    if (f.endsWith('_url.txt') && !new RegExp(`^https://${host.replace(/\./g, '\\.')}(/[\\w/-]*)?$`).test(t)) bad(`${rel(p)} must be an https address on ${host}`);
    if (f === 'keywords.txt' && /,\s/.test(t)) bad(`${rel(p)}: no space after a comma`);
  }
}
// PNG size from the header
const png = (p) => { if (!existsSync(p)) return null; const b = readFileSync(p); return b.readUInt32BE(0) === 0x89504e47 ? [b.readUInt32BE(16), b.readUInt32BE(20)] : null; };
for (const [f, w, h] of [['ios/app-icon-1024.png', 1024, 1024], ['android/play-icon-512.png', 512, 512], ['android/feature-graphic.png', 1024, 500]]) {
  const s = png(join(base, f));
  if (!s) bad(`${rel(join(base, f))} is missing or not a PNG`); else if (s[0] !== w || s[1] !== h) bad(`${rel(join(base, f))} is ${s[0]}x${s[1]}, must be ${w}x${h}`);
}
const notes = existsSync(join(base, 'review_notes.txt')) ? readFileSync(join(base, 'review_notes.txt'), 'utf8') : '';
if (notes.length < 200) bad('store/review_notes.txt is missing or too short (what the app is, how to try the native features, the demo account step)');
if (/password\s*[:=]\s*\S/i.test(notes)) bad('store/review_notes.txt must not hold a password');
let shots = null;
try { shots = JSON.parse(readFileSync(join(base, 'screenshots.json'), 'utf8')); } catch { bad('store/screenshots.json is missing or does not parse'); }
if (shots) {
  if (!Array.isArray(shots.shots) || shots.shots.length < 3 || shots.shots.length > 8) bad('store/screenshots.json: list 3 to 8 shots');
  for (const s of shots.shots ?? []) { if (!s.screen || !s.caption || [...s.caption].length > 60) bad(`store/screenshots.json: each shot needs a screen and a caption of at most 60 characters (${s.screen})`); }
  // one picture per shot in every set, at a size the store takes (Apple, screenshot specifications, Jan 2027; the open iPhone Duo may be wide)
  const SETS = { 'iphone-6.9': [1320, 2868], 'ipad-13': [2064, 2752], 'iphone-duo-outer': [1398, 2034], 'iphone-duo-inner': [2853, 2007], 'android-phone': [1080, 1920], 'android-tablet': [1600, 2560] };
  for (const [dev, [w, h]] of Object.entries(SETS)) {
    const dir = join(base, 'screenshots', dev), n = existsSync(dir) ? readdirSync(dir).filter((x) => x.endsWith('.png')) : [];
    if (n.length !== (shots.shots ?? []).length) bad(`${rel(dir)} has ${n.length} pictures, screenshots.json lists ${(shots.shots ?? []).length}`);
    for (const x of n) { const s = png(join(dir, x)); if (!s || !((s[0] === w && s[1] === h) || (s[0] === h && s[1] === w))) bad(`${rel(join(dir, x))} is ${s?.join('x') ?? 'not a PNG'}, must be ${w}x${h}`); }
  }
}
// the same address pages the stores will open
const all = Object.values(text).join('\n');
if (/capacitor|carmacars/i.test(all)) bad('store text names another brand or the old shell');

// a rule such as "ios/" in .gitignore hides the whole pack: it stays on one computer and no check in CI sees it
for (const d of ['ios/en-CA/name.txt', 'android/en-CA/title.txt', 'screenshots/iphone-6.9/01.png']) if (spawnSync('git', ['check-ignore', '-q', '--no-index', rel(join(base, d))], { cwd: root }).status === 0) bad(`${rel(join(base, d))} is hidden by .gitignore`);

const sub = existsSync(join(root, 'apps', nativeDir, 'eas.json')) ? JSON.parse(readFileSync(join(root, 'apps', nativeDir, 'eas.json'), 'utf8')) : {};
const p = sub.submit?.production ?? {};
for (const b of ['preview', 'production']) if (!/xcode-(2[7-9]|[3-9]\d)/.test(sub.build?.[b]?.ios?.image ?? '')) bad(`eas.json: build.${b}.ios.image must name an image with Xcode 27 or newer, or the open iPhone Duo shows black sides`);
if (!p.ios || !p.android) bad('eas.json: submit.production needs ios and android');
if (p.android && !/^\.\/play-service-account\.json$/.test(p.android.serviceAccountKeyPath ?? '')) bad('eas.json: android.serviceAccountKeyPath must be ./play-service-account.json (written from a secret in the workflow, never committed)');
if (p.ios && !p.ios.ascApiKeyPath) bad('eas.json: ios needs ascApiKeyPath (written from a secret in the workflow, never committed)');
if (/\.(p8|json)$/i.test(readdirSync(join(root, 'apps', nativeDir)).join(' ')) && readdirSync(join(root, 'apps', nativeDir)).some((n) => /^(play-service-account\.json|AuthKey_.*\.p8)$/.test(n))) bad('a store key file is in the repo');

if (fails.length) { console.error(`store check: ${fails.length} gap(s)\n- ${fails.join('\n- ')}`); process.exit(1); }
console.log('store check: ok');
