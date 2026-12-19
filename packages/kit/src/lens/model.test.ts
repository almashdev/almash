import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanLens, createRage, depthBands, lensChannel, lensSampled, lensSkip, maskText, sanitizeCopy, stateAt } from './model.ts';
import { createLensIngest, openCopy } from './server.ts';
import { gzipSync } from 'node:zlib';

const SID = '11111111-1111-4111-8111-111111111111', PV = '22222222-2222-4222-8222-222222222222';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15';

test('Lens never records portals, account, booking, pay, form pages or the brand\'s own private pages', () => {
  for (const p of ['/admin', '/staff/leads', '/account', '/fr/account/x', '/sign-in', '/checkout', '/book/abc', '/booking/1', '/pay/x', '/quote', '/request/1', '/contact', '/api/lens', '/sso/start', 'nope'])
    assert.equal(lensSkip(p), true, p);
  for (const p of ['/', '/pricing', '/fr', '/blog/post']) assert.equal(lensSkip(p), false, p);
  assert.equal(lensSkip('/listings/new', /^\/listings\/new(\/|$)/), true);
});

test('Lens masks emails, phone numbers and long numbers', () => {
  const m = maskText('Write a@example.test or call 416-555-0199, card 4111 1111 1111 1111');
  assert.ok(!/a@example|555|4111/.test(m));
});

test('Lens rage click is three fast clicks close together', () => {
  const r = createRage();
  assert.equal(r.hit(10, 10, 0), false);
  assert.equal(r.hit(12, 11, 300), false);
  assert.equal(r.hit(11, 12, 600), true);
  assert.equal(r.hit(300, 300, 700), false);
});

test('Lens copy is a picture: no script, no event attribute, no script address', () => {
  const out = sanitizeCopy('<p onclick="x()">Hi</p><script>alert(1)</script><a href="javascript:alert(1)">go</a><iframe src="//e"></iframe>');
  assert.ok(!/<script|onclick|javascript:|<iframe/i.test(out));
  assert.equal(openCopy(gzipSync('<p>a@example.test</p><script>1</script>').toString('base64')), '<p>••••@••••</p>');
  assert.equal(openCopy('bm90IGd6aXA='), null);
});

test('Lens refuses a bad batch and cleans a good one', () => {
  assert.equal(cleanLens(null), null);
  assert.equal(cleanLens({ sid: 'nope' }), null);
  assert.equal(cleanLens({ sid: SID, pv: PV, path: '/checkout' }), null);
  const b = cleanLens({ sid: SID, pv: PV, path: '/pricing?email=a@example.test', vw: 99999, depth: 300, clicks: [{ k: 'r', x: 5000, y: -3, sel: 'button' }, { k: 'zz' }], start: true, ref: 'chatgpt.com', utm: { source: 'x' } });
  assert.ok(b);
  assert.equal(b.path, '/pricing');
  assert.equal(b.vw, 4000);
  assert.equal(b.depth, 100);
  assert.equal(b.dev, 'desktop');
  assert.deepEqual(b.clicks, [{ k: 'r', x: 1000, y: 0, sel: 'button', t: 0 }]);
  assert.equal(b.ref, 'chatgpt.com');
  assert.equal(cleanLens({ sid: SID, pv: PV, path: '/', z: 'not base64 at all!!!!!!' })?.z, undefined);
});

test('Lens names AI answer engines and the other channels', () => {
  assert.deepEqual(lensChannel('chatgpt.com'), { channel: 'chatgpt', group: 'ai' });
  assert.deepEqual(lensChannel('www.perplexity.ai'), { channel: 'perplexity', group: 'ai' });
  assert.deepEqual(lensChannel(null, { source: 'chatgpt.com' }), { channel: 'chatgpt', group: 'ai' });
  assert.deepEqual(lensChannel('www.google.ca'), { channel: 'google', group: 'search' });
  assert.deepEqual(lensChannel('www.google.ca', { medium: 'cpc' }), { channel: 'ads', group: 'ads' });
  assert.deepEqual(lensChannel('l.facebook.com'), { channel: 'facebook', group: 'social' });
  assert.deepEqual(lensChannel('example.test'), { channel: 'referral', group: 'referral' });
  assert.deepEqual(lensChannel(''), { channel: 'direct', group: 'direct' });
});

test('Lens sampling, depth bands and the replay state', () => {
  assert.equal(lensSampled('00000000-0000-4000-8000-000000000000', 20), true);
  assert.equal(lensSampled('ffffffff-0000-4000-8000-000000000000', 0), false);
  assert.deepEqual(depthBands([100, 50]), [100, 100, 100, 100, 100, 50, 50, 50, 50, 50]);
  assert.deepEqual(stateAt([[0, 0, 1, 2], [100, 1, 300, 0], [200, 2, 5, 6]], 150), { cx: 1, cy: 2, sy: 300 });
});

test('the ingest route: size cap, bots, a signed-in person sends no copy, a poll costs no write', async () => {
  const calls: Array<[string, Record<string, unknown>]> = [];
  const rpc = async <T,>(fn: string, a: Record<string, unknown>): Promise<T> => {
    calls.push([fn, a]);
    return (fn === 'lens_state' ? { on: true, sample: 100, live: true, watching: [] } : { on: true, watch: false }) as T;
  };
  const { POST } = createLensIngest({ rpc, visitor: async () => 'vkey-aaaa-0001', signedIn: (r) => (r.headers.get('cookie') ?? '').includes('session=') });
  const req = (body: unknown, h: Record<string, string> = {}) => new Request('https://example.test/api/lens', { method: 'POST', headers: { 'user-agent': UA, ...h }, body: typeof body === 'string' ? body : JSON.stringify(body) });
  assert.equal((await POST(req('x'.repeat(330_000)))).status, 413);
  assert.equal((await POST(req({ sid: SID, pv: PV, path: '/' }, { 'user-agent': 'curl/8.0' }))).status, 204);
  assert.equal((await POST(req({ sid: SID, pv: PV, path: '/admin' }))).status, 400);
  const z = gzipSync('<p>x</p>').toString('base64');
  const r = await POST(req({ sid: SID, pv: PV, path: '/', start: true, z }, { cookie: 'session=abc' }));
  assert.equal(r.status, 200);
  const sent = calls.find((c) => c[0] === 'lens_ingest')![1].p as Record<string, unknown>;
  assert.equal(sent.z, undefined);
  assert.equal(sent.signed_in, true);
  assert.equal(((await r.json()) as { rec: boolean }).rec, false);
  const before = calls.length;
  await POST(req({ sid: SID, path: '/', poll: true }));
  await POST(req({ sid: SID, path: '/', poll: true }));
  assert.equal(calls.filter((c, i) => i >= before && c[0] === 'lens_ingest').length, 1, 'two polls touch the session once');
});
