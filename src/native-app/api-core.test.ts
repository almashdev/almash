import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient, query } from './api-core.ts';

test('query drops empty values', () => {
  assert.equal(query({ q: 'a b', n: 0, e: '', x: null, y: undefined, t: true, f: false }), '?q=a%20b&n=0&t=1');
  assert.equal(query({}), '');
});
test('sends token and build, returns the server answer', async () => {
  let seen: { url: string; h: Record<string, string> } | null = null;
  const c = createClient('https://x.test/api/m/v1', 7, 'x-b-build', async () => 'tok', async (url, init) => { seen = { url, h: init.headers }; return { status: 200, json: async () => ({ ok: true, data: { a: 1 } }) }; });
  const r = await c.get<{ a: number }>('/me');
  assert.deepEqual(r, { ok: true, data: { a: 1 } });
  assert.equal(seen!.h.authorization, 'Bearer tok');
  assert.equal(seen!.h['x-b-build'], '7');
});
test('network failure is an offline answer, junk is refused', async () => {
  const off = createClient('https://x.test', 1, 'h', async () => null, async () => { throw new Error('x'); });
  assert.equal((await off.get('/a') as { code: string }).code, 'offline');
  const junk = createClient('https://x.test', 1, 'h', async () => null, async () => ({ status: 500, json: async () => 'nope' }));
  assert.equal((await junk.post('/a') as { code: string }).code, 'refused');
});
