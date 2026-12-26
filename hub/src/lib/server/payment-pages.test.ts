import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkPage, type Due } from './payment-pages.ts';

// 0045: a read that cannot be trusted says so in words and is never compared; nothing outside the business's own address is asked.
const due: Due = { business: 'shop', path: '/pay/x', site: 'https://shop.example.test', hosts: [], last: null };
const HEAD = { 'x-almash-schema': '0001', 'strict-transport-security': 'max-age=1', 'x-content-type-options': 'nosniff', 'content-security-policy': "script-src 'self' 'nonce-YQ=='" };
async function run(o: { page?: () => Response; file?: () => Response; versions?: unknown[]; due?: Partial<Due> } = {}) {
  const asked: string[] = [], versions = [...(o.versions ?? ['v1', 'v1'])], real = globalThis.fetch;
  globalThis.fetch = (async (u: string) => {
    asked.push(u);
    if (u.endsWith('/api/health')) return Response.json({ version: versions.shift() });
    if (u.endsWith('.js')) return (o.file ?? (() => new Response('code', { headers: { 'last-modified': 'Fri, 18 Dec 2026 00:00:00 GMT' } })))();
    return (o.page ?? (() => new Response('<script src="/_next/static/chunks/a.js" nonce="YQ=="></script>', { status: 404, headers: HEAD })))();
  }) as typeof fetch;
  try { const r = await checkPage({ ...due, ...o.due }, '2026-12-20T11:00:00Z'); return { asked, said: 'unread' in r ? r.unread : r.causes.join() || 'as expected' }; } finally { globalThis.fetch = real; }
}

test('a page behind a made-up link is read, with its files', async () => {
  const r = await run();
  assert.equal(r.said, 'as expected');
  assert.deepEqual(r.asked, ['/api/health', '/pay/x', '/_next/static/chunks/a.js', '/api/health'].map((p) => due.site + p));
});
test('what cannot be trusted is not compared', async () => {
  assert.equal((await run({ page: () => new Response(null, { status: 302, headers: { location: 'https://evil.example.test/' } }) })).said, 'the page answered 302');
  assert.equal((await run({ page: () => new Response('Attention required', { status: 200 }) })).said, 'something else answered instead of the site');
  assert.equal((await run({ file: () => new Response('gone', { status: 404 }) })).said, 'the script file /_next/static/chunks/a.js answered 404');
  assert.equal((await run({ file: () => new Response(new Uint8Array(6_000_001)) })).said, 'the script file /_next/static/chunks/a.js is too large to read');
  assert.equal((await run({ versions: ['v1', 'v2'] })).said, 'a release went live during the read');
  assert.equal((await run({ versions: ['dev'] })).said, 'the site does not say which version it runs');
  assert.deepEqual((await run({ due: { site: 'http://10.0.0.1' } })).asked, []);
});
