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
test('the site is starting again: a read asks once more, a write never, an answer of ours is final', async () => {
  let asked = 0;
  const make = (...answers: [number, unknown][]) => { asked = 0; return createClient('https://x.test', 1, 'h', async () => null, async () => { const [status, body] = answers[Math.min(asked++, answers.length - 1)]!; return { status, json: async () => { if (body === undefined) throw new Error('html'); return body; } }; }, 1); };
  assert.deepEqual([await make([502, undefined], [200, { ok: true, data: 1 }]).get('/a'), asked], [{ ok: true, data: 1 }, 2]);
  assert.equal((await make([503, undefined]).get('/a') as { code: string }).code, 'refused'); assert.equal(asked, 2);
  assert.equal((await make([502, undefined], [200, { ok: true, data: 1 }]).post('/a') as { code: string }).code, 'refused'); assert.equal(asked, 1);
  assert.equal((await make([503, { ok: false, code: 'refused', error: 'Closed today.' }]).get('/a') as { error: string }).error, 'Closed today.'); assert.equal(asked, 1);
  await make([500, undefined]).get('/a'); assert.equal(asked, 1);
});
test('the home page is asked for without a slash at the end: an iPhone drops the sign-in when the site redirects', async () => {
  const seen: string[] = [], c = createClient('https://x.test/api/m/v1', 1, 'h', async () => 'tok', async (url) => { seen.push(url.slice(23)); return { status: 200, json: async () => ({ ok: true, data: 1 }) }; });
  await c.get('/v/'); await c.get('/v/?near=a/'); await c.post('/v/?act=go'); await c.get('/v/rent/tools'); await c.get('/v/search?q=a/');
  assert.deepEqual(seen, ['/v', '/v?near=a/', '/v?act=go', '/v/rent/tools', '/v/search?q=a/']);
});
