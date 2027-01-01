import assert from 'node:assert/strict';
import { mkdtemp, readdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { photoCache } from './photo-cache.ts';

test('a picture is read once, kept under the cap, and only pictures are kept', async () => {
  let asked = 0; const told: string[] = [];
  const s = createServer((q, r) => { asked++; r.writeHead(q.url === '/gone' ? 404 : 200, { 'content-type': q.url === '/page' ? 'text/html' : 'image/png' }); r.end('x'.repeat(100)); });
  await new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok));
  const at = `http://127.0.0.1:${(s.address() as AddressInfo).port}`, dir = await mkdtemp(join(tmpdir(), 'photo-cache-'));
  const get = photoCache({ dir, userAgent: 'test', allowPrivate: true, maxTotalBytes: 250, resize: async (b) => b, onAnswer: (_u, a) => { told.push(a); } });
  try {
    assert.equal((await get(`${at}/a`, 480))?.length, 100);
    await get(`${at}/a`, 480);
    assert.equal(asked, 1, 'the second time comes from disk');
    assert.equal(await get(`${at}/page`, 480), null);
    assert.equal(await get(`${at}/gone`, 480), null);
    await get(`${at}/gone`, 480);
    assert.equal(asked, 3, 'a failure is not asked again at once');
    assert.deepEqual(told, ['ok', 'refused', 'gone'], 'a page in place of a picture is not called gone');
    for (const p of ['/b', '/c', '/d']) await get(`${at}${p}`, 480);
    assert.ok((await readdir(dir)).length <= 2, 'the oldest go when the cap is reached');
    assert.equal(await photoCache({ dir, userAgent: 'test', resize: async (b) => b })(`${at}/private`, 480), null, 'a private address is never read');
  } finally { s.close(); }
});

test('a website is asked for one picture at a time, and asked again when it was busy', async () => {
  let now = 0, most = 0, busy = 0; const told = new Map<string, string>(); const asked = new Map<string, number>();
  const s = createServer((q, r) => {
    const u = q.url ?? '', n = (asked.get(u) ?? 0) + 1; asked.set(u, n); now++; most = Math.max(most, now);
    setTimeout(() => { now--; const no = u.startsWith('/never') || (u !== '/gone' && n === 1); if (no) busy++; r.writeHead(u === '/gone' ? 404 : no ? 429 : 200, { 'content-type': 'image/png' }); r.end('x'.repeat(10)); }, 5);
  });
  await new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok));
  const at = `http://127.0.0.1:${(s.address() as AddressInfo).port}`, dir = await mkdtemp(join(tmpdir(), 'photo-cache-'));
  const get = photoCache({ dir, userAgent: 'test', allowPrivate: true, waitsMs: [1, 1], resize: async (b) => b, onAnswer: (u, a) => { told.set(new URL(u).pathname, a); } });
  try {
    const all = await Promise.all(['/1', '/2', '/3', '/4', '/5'].map((p) => get(`${at}${p}`, 480)));
    assert.deepEqual(all.map((b) => b?.length), [10, 10, 10, 10, 10], 'a busy answer costs no picture');
    assert.equal(most, 1); assert.equal(busy, 5);
    assert.equal(await get(`${at}/gone`, 480), null); assert.equal(asked.get('/gone'), 1, 'a picture that is gone is asked for once');
    assert.equal(await get(`${at}/never`, 480), null); assert.equal(asked.get('/never'), 3, 'three tries, then no picture');
    assert.equal(await get(`${at}/7`, 480).then((b) => b?.length), 10, 'one bad picture does not stop the next');
    await get(`${at}/never2`, 480); await get(`${at}/never3`, 480);
    assert.equal(await get(`${at}/6`, 480), null); assert.equal(asked.get('/6'), undefined, 'a website that turns every try away is left alone for a while');
    assert.deepEqual(['/1', '/gone', '/never', '/6'].map((p) => told.get(p)), ['ok', 'gone', 'refused', undefined], 'the brand hears each real answer, and nothing when nobody was asked');
  } finally { s.close(); }
});
