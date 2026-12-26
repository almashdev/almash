import assert from 'node:assert/strict';
import { test } from 'node:test';
import sharp from 'sharp';
import { idPhotoProblem, type SharpLike } from './id-photo.ts';

const S = sharp as unknown as SharpLike;
const lines = Array.from({ length: 9 }, (_, i) => `<text x="620" y="${620 + i * 70}" font-size="46" font-family="sans-serif" fill="#223">SAMPLE NAME ${i} 1990-01-0${i}</text>`).join('');
/** A card on a plain table, as a phone takes it: 2400 by 1800. */
const card = (o: { table?: string; blur?: number; dim?: number; width?: number } = {}) => {
  let p = sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="2400" height="1800"><rect width="2400" height="1800" fill="${o.table ?? '#8a7a66'}"/><rect x="560" y="480" width="1280" height="820" rx="40" fill="#dfe8ee"/><rect x="1500" y="560" width="280" height="360" fill="#667"/>${lines}</svg>`)).removeAlpha();
  if (o.blur) p = p.blur(o.blur);
  if (o.dim) p = p.linear(o.dim, 0);
  if (o.width) p = p.resize(o.width);
  return p.jpeg({ quality: 85 }).toBuffer();
};

test('a clear photo goes through, also on a white or a dark table', async () => {
  for (const [i, table] of ['#8a7a66', '#ffffff', '#1c1c1c'].entries()) assert.equal(await idPhotoProblem(S, await card({ table }), `clear${i}`, 'front'), null);
  assert.equal(await idPhotoProblem(S, await card({ blur: 1.5 }), 'soft', 'front'), null);
});
test('a photo nobody can read is asked for again with the reason', async () => {
  assert.match((await idPhotoProblem(S, await card({ blur: 14 }), 'a', 'front'))!, /blurred/);
  assert.match((await idPhotoProblem(S, await card({ dim: 0.12 }), 'b', 'front'))!, /too dark/);
  assert.match((await idPhotoProblem(S, await card({ width: 300 }), 'c', 'front'))!, /too small/);
  assert.match((await idPhotoProblem(S, new Uint8Array([0xff, 0xd8, 0xff, 1, 2]), 'd', 'front'))!, /could not be opened/);
});
test('the second photo of a side goes to a person, and a day later it is looked at again', async () => {
  const bad = await card({ blur: 14 });
  assert.match((await idPhotoProblem(S, bad, 'e', 'front'))!, /blurred/);
  assert.equal(await idPhotoProblem(S, bad, 'e', 'front'), null);
  assert.equal(await idPhotoProblem(S, bad, 'e', 'front'), null);
  assert.match((await idPhotoProblem(S, bad, 'e', 'front', Date.now() + 90_000_000))!, /blurred/);
});
test('one photo for two sides is asked for again, and a PDF is not looked at', async () => {
  const good = await card();
  assert.equal(await idPhotoProblem(S, good, 'f', 'front'), null);
  assert.equal(await idPhotoProblem(S, good, 'f', 'front'), null);
  assert.match((await idPhotoProblem(S, good, 'f', 'back'))!, /same photo/);
  assert.equal(await idPhotoProblem(S, new TextEncoder().encode('%PDF-1.7'), 'g', 'front'), null);
});
