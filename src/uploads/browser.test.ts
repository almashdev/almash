import test from 'node:test';
import assert from 'node:assert/strict';
import { formSender } from './browser.ts';
import type { Job, Source } from './core.ts';

// One upload as the browser sends it, with a stand-in for XMLHttpRequest.
async function sent(o: Parameters<typeof formSender>[1]) {
  const got: { url?: string; heads: Record<string, string>; body?: unknown } = { heads: {} };
  class Xhr {
    status = 200; responseText = '{"ok":true,"key":"k1"}'; upload = {}; onload = () => {};
    open(_m: string, url: string) { got.url = url; }
    setRequestHeader(k: string, v: string) { got.heads[k.toLowerCase()] = v; }
    abort() {}
    send(b: unknown) { got.body = b; queueMicrotask(() => this.onload()); }
  }
  const g = globalThis as { XMLHttpRequest?: unknown; window?: unknown }; g.XMLHttpRequest = Xhr; g.window = { location: { href: 'https://shop.example.test/a' } };
  try {
    const file = new Blob(['photo'], { type: 'image/jpeg' });
    const job = { id: 'a-key', name: 'a.jpg', type: 'image/jpeg', args: { visit: 'v1' }, file } as unknown as Job & { file: Source };
    const out = await formSender((a) => `/api/upload?visit=${a.visit}`, o)(job, { key: job.id, progress: () => {}, signal: new AbortController().signal });
    return { ...got, out, file };
  } finally { delete g.XMLHttpRequest; delete g.window; }
}

test('a form carries the file, its args and the key; raw sends the bytes alone with the key', async () => {
  const f = await sent({});
  assert.ok(f.body instanceof FormData); assert.equal((f.body as FormData).get('visit'), 'v1'); assert.ok((f.body as FormData).get('file'));
  assert.equal(f.heads['idempotency-key'], 'a-key'); assert.equal(f.out.key, 'k1');
  const r = await sent({ raw: true });
  assert.equal(r.body, r.file); assert.equal(String(r.url), 'https://shop.example.test/api/upload?visit=v1');
  assert.equal(r.heads['content-type'], 'application/octet-stream'); assert.equal(r.heads['idempotency-key'], 'a-key');
});
