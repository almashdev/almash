import assert from 'node:assert/strict';
import { mkdtemp, readdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { photoCache } from './photo-cache.ts';

test('a picture is read once, kept under the cap, and only pictures are kept', async () => {
  let asked = 0;
  const s = createServer((q, r) => { asked++; r.writeHead(q.url === '/gone' ? 404 : 200, { 'content-type': q.url === '/page' ? 'text/html' : 'image/png' }); r.end('x'.repeat(100)); });
  await new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok));
  const at = `http://127.0.0.1:${(s.address() as AddressInfo).port}`, dir = await mkdtemp(join(tmpdir(), 'photo-cache-'));
  const get = photoCache({ dir, userAgent: 'test', allowPrivate: true, maxTotalBytes: 250, resize: async (b) => b });
  try {
    assert.equal((await get(`${at}/a`, 480))?.length, 100);
    await get(`${at}/a`, 480);
    assert.equal(asked, 1, 'the second time comes from disk');
    assert.equal(await get(`${at}/page`, 480), null);
    assert.equal(await get(`${at}/gone`, 480), null);
    await get(`${at}/gone`, 480);
    assert.equal(asked, 3, 'a failure is not asked again at once');
    for (const p of ['/b', '/c', '/d']) await get(`${at}${p}`, 480);
    assert.ok((await readdir(dir)).length <= 2, 'the oldest go when the cap is reached');
    assert.equal(await photoCache({ dir, userAgent: 'test', resize: async (b) => b })(`${at}/private`, 480), null, 'a private address is never read');
  } finally { s.close(); }
});
