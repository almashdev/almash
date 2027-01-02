#!/usr/bin/env node
// The store pictures (REQ-120): plain captures of the app in, captioned pictures at the stores' exact sizes out.
//   node node_modules/@almash/kit/bin/native-store-frame.mjs <captures>     (from the repo root; <captures>/<device>/01.png, 02.png ...)
// The captions, the order, the sizes and the colours come from apps/<brand>-native/store/screenshots.json:
//   { "devices": { "iphone-6.9": [1320, 2868], ... }, "frame": { "background": "#0F1B2D", "text": "#FFFFFF" }, "shots": [{ "screen", "caption" }] }
// sharp is the brand repo's own.
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const root = process.cwd(), from = process.argv[2], native = readdirSync(join(root, 'apps')).find((n) => n.endsWith('-native'));
if (!from) { console.error('Give the folder of the captures.'); process.exit(1); }
const sharp = createRequire(join(root, 'package.json'))('sharp');
const store = join(root, 'apps', native, 'store'), { devices, shots, frame } = JSON.parse(readFileSync(join(store, 'screenshots.json'), 'utf8'));
if (!devices || !frame?.background || !frame?.text) { console.error('screenshots.json needs "devices" and "frame": { "background", "text" }.'); process.exit(1); }
const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
/** Words over at most two lines that fit the width. */
function lines(text, max) { if (text.length <= max) return [text]; const w = text.split(' '); let a = ''; while (w.length && `${a} ${w[0]}`.trim().length <= max) a = `${a} ${w.shift()}`.trim(); return [a, w.join(' ')]; }

let missing = 0;
for (const [device, [W, H]] of Object.entries(devices)) for (const [i, shot] of shots.entries()) {
  const name = `${String(i + 1).padStart(2, '0')}.png`, src = join(from, device, name);
  if (!existsSync(src)) { console.error(`missing: ${src} (${shot.screen})`); missing++; continue; }
  const wide = /ipad|tablet|inner/.test(device), said = lines(shot.caption, wide ? 40 : 22), longest = Math.max(...said.map((t) => t.length));
  const size = Math.round(Math.min(Math.min(W, H) * (wide ? 0.052 : 0.075), (W * 0.92) / (longest * 0.56))); // a long line gets smaller letters, never cut ones
  const top = Math.round(size * 1.3 + said.length * size * 1.18), foot = Math.round(size * 0.5);
  // the whole capture is kept: as wide as the frame allows, or less where its height would not fit
  const of = await sharp(src).metadata(), w = Math.min(Math.round(W * 0.9), Math.floor((H - top - foot) * of.width / of.height)), h = Math.round(of.height * w / of.width), r = Math.round(w * 0.05);
  const mask = Buffer.from(`<svg width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="${r}" fill="#fff"/></svg>`);
  const screen = await sharp(src).resize({ width: w, height: h }).ensureAlpha().composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
  const words = said.map((t, n) => `<text x="${W / 2}" y="${Math.round(size * 1.35 + n * size * 1.18)}" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-weight="700" font-size="${size}" fill="${frame.text}">${esc(t)}</text>`).join('');
  mkdirSync(join(store, 'screenshots', device), { recursive: true });
  await sharp({ create: { width: W, height: H, channels: 3, background: frame.background } })
    .composite([{ input: Buffer.from(`<svg width="${W}" height="${top}">${words}</svg>`), left: 0, top: 0 }, { input: screen, left: Math.round((W - w) / 2), top: top + Math.max(0, Math.floor((H - top - foot - h) / 2)) }])
    .removeAlpha().png({ compressionLevel: 9 }).toFile(join(store, 'screenshots', device, name));
  console.log(`${device}/${name}: ${shot.caption}`);
}
process.exit(missing ? 1 : 0);
