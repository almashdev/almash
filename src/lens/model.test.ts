import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COPY_CSP, cleanLens, createRage, depthBands, lensChannel, lensSampled, lensSkip, maskText, sanitizeCopy, stateAt } from './model.ts';
import { createLensIngest, createLensStaff, openCopy, readCapped } from './server.ts';
import { gzipSync } from 'node:zlib';

const SID = '11111111-1111-4111-8111-111111111111', PV = '22222222-2222-4222-8222-222222222222';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15';

test('Lens never records portals, account, booking, pay, form pages or the brand\'s own private pages', () => {
  for (const p of ['/admin', '/staff/leads', '/account', '/fr/account/x', '/sign-in', '/checkout', '/book/abc', '/booking/1', '/pay/x', '/quote', '/request/1', '/contact', '/api/lens', '/sso/start', 'nope'])
    assert.equal(lensSkip(p), true, p);
  for (const p of ['/forgot-password', '/reset-password/x', '/confirm', '/confirmation', '/thank-you', '/success', '/invoice/1', '/receipt/2', '/profile', '/settings', '/dashboard', '/messages', '/agreement/3',
    '/upload', '/log-in', '/login', '/signup', '/sign-up', '/onboarding', '/enquiry', '/enquiries/4', '/my-request/5', '/my-stays', '/fr/thank-you'])
    assert.equal(lensSkip(p), true, p);
  for (const p of ['/', '/pricing', '/fr', '/blog/post', '/mystery', '/successful-launches']) assert.equal(lensSkip(p), false, p);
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
  assert.equal(openCopy(gzipSync('<p>a@example.test</p><script>1</script>').toString('base64')), `<!doctype html><head><meta http-equiv="Content-Security-Policy" content="${COPY_CSP}"><p>••••@••••</p>`);
  assert.equal(openCopy('bm90IGd6aXA='), null);
});

test('Lens copy loads nothing from another site and carries a blocking policy', () => {
  const html = '<html><head><title>T</title><link rel="stylesheet" href="/s.css?v=1"></head><body data-user="Ann Example">'
    + '<img src="https://tracker.example.test/p.gif" alt="Ann Example" title="Ann"><img src="/logo.png"><img src="https://site.example.test/a.png">'
    + '<img srcset="/a.png 1x, https://cdn.example.test/b.png 2x"><img srcset="/a.png 1x, /b.png 2x"><video poster="//evil.example.test/p.jpg"></video>'
    + '<img src="data:image/png;base64,AAAA"><input placeholder="Your name">'
    + '<div style="background:url(https://evil.example.test/x.png)">a</div><div style="background:url(\'/bg.png\')">b</div>'
    + '<style>@import "https://evil.example.test/x.css"; .x{background:url(//evil.example.test/y.png)}</style>'
    + '<a href="/pricing?email=a%40example.test&t=abc#top">Pricing</a></body></html>';
  const out = sanitizeCopy(html, 'https://site.example.test');
  assert.ok(!/evil\.example|tracker\.example|cdn\.example/.test(out), out);
  assert.ok(out.includes('src="/logo.png"') && out.includes('src="https://site.example.test/a.png"') && out.includes('srcset="/a.png 1x, /b.png 2x"'));
  assert.ok(out.includes('src="data:image/png;base64,AAAA"'));
  assert.ok(out.includes("url('/bg.png')"));
  assert.ok(!/data-user|alt=|title=|placeholder=|Ann/.test(out), out);
  assert.ok(!out.includes('/pricing') && out.includes('<a href="#">') && out.includes('href="/s.css"'));
  assert.ok(/<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data:;/.test(out));
  assert.ok(!sanitizeCopy('<img src="https://site.example.test/a.png">').includes('site.example.test'), 'without the origin every absolute address goes');
});

test('Lens keeps no private link: not in a copy, and no page opened by one is recorded', () => {
  const key = 'ab12'.repeat(16);
  assert.ok(!sanitizeCopy(`<a class="b" href="https://site.example.test/pay/${key}">Pay</a><a href='/x/${key}'>x</a><area href=/q/${key}><svg><a xlink:href="/sign/${key}">s</a></svg>`).includes(key));
  assert.equal(lensSkip(`/brand-new-page/${key}`), true, 'a page nobody listed, opened by a key');
  assert.equal(lensSkip('/brand-new-page/toronto'), false);
});

test('the ingest route reads a body as a stream and stops at the cap', async () => {
  const big = new ReadableStream<Uint8Array>({ pull(c) { c.enqueue(new Uint8Array(64_000)); } });
  const req = new Request('https://example.test/api/lens', { method: 'POST', body: big, duplex: 'half' } as RequestInit);
  assert.equal(await readCapped(req, 320_000), null);
  assert.equal(await readCapped(new Request('https://example.test/', { method: 'POST', body: '{"a":1}' }), 320_000), '{"a":1}');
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

test('the ingest route keeps a copy only when it asked for one or a rage or dead click came with it', async () => {
  const sent: Array<Record<string, unknown>> = [];
  const rpc = async <T,>(fn: string, a: Record<string, unknown>): Promise<T> => {
    if (fn === 'lens_ingest') sent.push(a.p as Record<string, unknown>);
    return (fn === 'lens_state' ? { on: true, sample: 0, live: true, watching: [] } : { on: true, watch: false }) as T;
  };
  const { POST } = createLensIngest({ rpc, visitor: async () => 'vkey-aaaa-0001', signedIn: () => false });
  const z = gzipSync('<p>x</p>').toString('base64');
  const post = (b: Record<string, unknown>) => POST(new Request('https://example.test/api/lens', { method: 'POST', headers: { 'user-agent': UA }, body: JSON.stringify({ sid: SID, ...b }) }));
  const last = () => sent[sent.length - 1]!;
  // not sampled (0 %), never asked: the copy is dropped
  await post({ pv: PV, path: '/pricing', z });
  assert.equal(last().z, undefined);
  // a rage click in the batch justifies it
  await new Promise((r) => setTimeout(r, 1600));
  await post({ pv: PV, path: '/pricing', z, clicks: [{ k: 'r', x: 1, y: 1, sel: 'button' }] });
  assert.equal(last().z, z);
  // the start of a new page the server wants a copy of: the copy that follows is kept
  const PV2 = '33333333-3333-4333-8333-333333333333';
  const r = await post({ pv: PV2, path: '/about', start: true });
  assert.equal(((await r.json()) as { want: boolean }).want, true);
  await new Promise((r) => setTimeout(r, 1600));
  await post({ pv: PV2, path: '/about', z });
  assert.equal(last().z, z);
});

test('the staff route sends the second step to the database and opens copies for its own origin only', async () => {
  const calls: Array<[string, Record<string, unknown>]> = [];
  const html = '<html><head></head><body><img src="https://site.example.test/a.png"><img src="https://evil.example.test/b.png"></body></html>';
  const rpc = async <T,>(fn: string, a: Record<string, unknown>): Promise<T> => { calls.push([fn, a]); return { found: true, z: gzipSync(html).toString('base64') } as T; };
  const { GET, POST } = createLensStaff({ rpc, staff: async () => ({ id: 'staff-1', aal: 'aal2' }) });
  const out = (await (await GET(new Request('https://site.example.test/api/staff/lens?what=lens_snapshot&path=/'))).json()) as { html: string };
  assert.equal(calls[0]![1].p_aal, 'aal2');
  assert.ok(out.html.includes('https://site.example.test/a.png') && !out.html.includes('evil.example.test'));
  await POST(new Request('https://site.example.test/api/staff/lens', { method: 'POST', body: JSON.stringify({ action: 'lens_unwatch', session: SID }) }));
  assert.equal(calls[1]![1].p_aal, 'aal2');
});

test('the page itself stays: a copy as the recorder makes it, with a base first, keeps its text and its stylesheet (REQ-103, REQ-112)', () => {
  const css = '.a > .b{width:33.3333333333%;opacity:.0000000001}';
  const path = 'd="M10 20 30 40 50 60 70 80 90 416 555 0100"';
  const out = sanitizeCopy(`<!doctype html><html><head><base href="https://site.example.test/"><meta charset="utf-8"><style>${css}</style><embed src="/x"><link rel="preload" href="/f.woff2"></head>`
    + `<body><h1>Pricing</h1><svg><path ${path}></path></svg><p style="width:33.3333333333%">Call 416-555-0100</p><p aria-label="a@example.test">x</p></body></html>`, 'https://site.example.test');
  assert.ok(out.includes('<h1>Pricing</h1>') && out.includes('</body></html>'), out);
  assert.ok(out.includes(css) && out.includes(path) && out.includes('style="width:33.3333333333%"'), out);
  assert.ok(!/<base|<embed|preload|charset|416-555|a@example/.test(out), out);
});

test('the copy cleaner removes everything that could run, load or send, however it is written', () => {
  const bad = [
    '<script>alert(1)</script>', '<SCRIPT src=//e>', '<scr<script>x</script>ipt>alert(1)</script>', '<scr<base>ipt>alert(1)</script>', '<ba<meta>se href="//e">',
    '<img src=x onerror=alert(1)>', '<img/onerror=alert(1) src=x>', '<img src="x"onerror=alert(1)>', "<img src='x'onerror='alert(1)'>", '<svg/onload=alert(1)>', '<img a"b/onerror=alert(1) c">', '<body\nonload = "alert(1)">',
    '<a href="javascript:alert(1)">x</a>', '<a/href="javascript:alert(1)">x</a>', '<a href=" JaVaScRiPt:alert(1)">x</a>', '<svg><a xlink:href="javascript:alert(1)">x</a></svg>',
    '<form action="javascript:alert(1)">x</form>', '<button formaction="&#106;avascript:alert(1)">x</button>',
    '<meta http-equiv="refresh" content="0;url=//evil.test">', '<meta http-equiv=refresh content="0;url=//evil.test"', '<base href="//evil.test/">', '<iframe src="//evil.test"></iframe>', '<iframe srcdoc="<b>x</b>">',
    '<frameset><frame src="//evil.test"></frameset>', '<frame src="//evil.test">', '<embed src="//evil.test">', '<object data="//evil.test"></object>', '<template><b>evil.test</b></template>'
  ];
  for (const b of bad) {
    const out = sanitizeCopy(`<html><head></head><body><p>before</p>${b}`).replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '');
    assert.ok(out.includes('<p>before</p>'), b);
    assert.ok(!/<script|<iframe|<frame|<embed|<object|<base|<meta|<template|[\s/"']on[a-z]+\s*=|javascript:|avascript|evil\.test|srcdoc/i.test(out), `${b} -> ${out}`);
  }
});

test('the ingest route keeps a short batch with clicks or a copy and drops an empty one', async () => {
  const sent: Array<Record<string, unknown>> = [];
  const rpc = async <T,>(fn: string, a: Record<string, unknown>): Promise<T> => {
    if (fn === 'lens_ingest') sent.push(a.p as Record<string, unknown>);
    return (fn === 'lens_state' ? { on: true, sample: 100, live: true, watching: [] } : { on: true, watch: false }) as T;
  };
  const { POST } = createLensIngest({ rpc, visitor: async () => 'vkey-aaaa-0001', signedIn: () => false });
  const post = (b: Record<string, unknown>) => POST(new Request('https://example.test/api/lens', { method: 'POST', headers: { 'user-agent': UA }, body: JSON.stringify({ sid: SID.replace(/^1/, '0'), pv: PV, path: '/pricing', ...b }) }));
  await post({ depth: 10 });
  await post({ depth: 11 });
  assert.equal(sent.length, 1, 'nothing in it: the pace holds');
  await post({ clicks: [{ k: 'c', x: 1, y: 1, sel: 'a' }] });
  await post({ z: gzipSync('<p>page</p>').toString('base64') });
  assert.equal(sent.length, 3);
  assert.ok(sent[2]!.z);
});

test('a forged copy cannot move the policy, rebuild a tag or a handler, or hold up the server', () => {
  for (const h of ['<!-- <head> --><p>x', '<head-x><p>x', '<body><p>x<head>', '<!doctype html><html><head><title>t</title></head><body><p>x']) {
    assert.ok(sanitizeCopy(h).startsWith('<!doctype html><head><meta http-equiv="Content-Security-Policy"'), h);
  }
  const joined = sanitizeCopy('<scr title=""ipt>alert(1)</script><img src=x o title=""nerror=alert(1)><if data-a=""rame src="/x"><me alt=""ta http-equiv=refresh content="0;url=/x">').slice(60);
  assert.ok(!/<script|\sonerror|<iframe|<meta http-equiv=refresh/i.test(joined), joined);
  for (const bit of ['url(', ' ', '<style', '<link ', '<a "', '<!doctype', '<ba<base>se>', ' src= ', "' "]) {
    for (const pre of ['', 'url(', ' src=', ' style="']) {
      const t = performance.now();
      sanitizeCopy(pre + bit.repeat(Math.ceil(300_000 / bit.length)), 'https://site.example.test');
      assert.ok(performance.now() - t < 1500, `${pre}${bit} repeated took too long`);
    }
  }
});
