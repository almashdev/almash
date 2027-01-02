import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FakeHub } from '../sso/fake-hub.ts';
import { HubKeys, MemoryJtiStore, verifyAssertion } from '../sso/verify.ts';
import { readReturn, startUrl } from '../native-app/signin.ts';
import { beginCustomerSignIn, challengeOf, customerFlowCookieName, customerLoginRoutes, customerSignInNotice, exchangeCustomerCode, readCustomerFlowCookie, verifyCustomerAssertion, type CustomerLoginOptions } from './index.ts';

const PUB = 'https://hub.example.test', BRAND = 'https://brand.example.test', SLUG = 'cleanguys';
const customer = { id: '0193b0a0-0000-7000-8000-0000000000c1', email: 'sam@example.test' };
const FAKE_OWNER = { id: '0193b0a0-0000-7000-8000-0000000000a1', email: 'owner@example.test', name: 'Test Owner', role: 'admin', owner: true };
const keysOf = (hub: FakeHub) => new HubKeys('http://hub.example.test', (async () => new Response(JSON.stringify(hub.jwks))) as typeof fetch);
const valueOf = (setCookie: string) => setCookie.split(';')[0]!.split('=').slice(1).join('=');

test('customer assertion: accepted once, and every wrong one is refused', async () => {
  const hub = await FakeHub.create(), jti = new MemoryJtiStore();
  const check = async (token: string, over: Record<string, unknown> = {}) => {
    const r = await verifyCustomerAssertion(token, { slug: SLUG, nonce: 'n1', jti, keys: keysOf(hub), ...over });
    return r.ok ? 'ok' : r.reason;
  };
  const make = (over: Record<string, unknown> = {}, header: Record<string, unknown> = {}) => hub.customerAssertion({ aud: SLUG, nonce: 'n1', customer, overrides: over, header });
  const good = await make();
  assert.equal(await check(good), 'ok');
  assert.equal(await check(good), 'replayed');
  assert.equal(await check(await make({ aud: 'zillions' })), 'bad_audience');
  assert.equal(await check(await make({ aud: [SLUG] })), 'bad_audience');
  assert.equal(await check(await make({ iss: 'https://evil.example.test' })), 'bad_issuer');
  assert.equal(await check(await make({ nonce: 'other' })), 'bad_nonce');
  assert.equal(await check(await make({ email_verified: false })), 'bad_claims');
  assert.equal(await check(await make({ email_verified: 'true' })), 'bad_claims');
  assert.equal(await check(await make({ email: 'not an address' })), 'bad_claims');
  assert.equal(await check(await make({ exp: Math.floor(Date.now() / 1000) - 120 })), 'expired');
  assert.equal(await check(await make({}, { alg: 'none' })), 'bad_alg');
  assert.equal(await check(await make({}, { kid: 'other' })), 'unknown_kid');
  assert.equal(await check((await make()).replace(/.{6}$/, 'AAAAAA')), 'bad_signature');
  assert.equal(await check(await make(), { keys: keysOf(await FakeHub.create()) }), 'bad_signature');
});

test('a staff token never opens a customer account, and a customer token never opens the staff tool', async () => {
  const hub = await FakeHub.create(), o = { slug: SLUG, nonce: 'n1', jti: new MemoryJtiStore(), keys: keysOf(hub), roles: ['admin'] };
  const staff = await hub.assertion({ aud: SLUG, nonce: 'n1', staff: FAKE_OWNER }), cust = await hub.customerAssertion({ aud: SLUG, nonce: 'n1', customer });
  assert.deepEqual(await verifyCustomerAssertion(staff, o), { ok: false, reason: 'bad_typ' });
  assert.deepEqual(await verifyAssertion(cust, o), { ok: false, reason: 'bad_typ' });
  // even with every staff claim in it
  const dressed = await hub.customerAssertion({ aud: SLUG, nonce: 'n1', customer, overrides: { role: 'owner', perms: ['*'], sid: 'x', sfa: Math.floor(Date.now() / 1000), mv: 1 } });
  assert.deepEqual(await verifyAssertion(dressed, o), { ok: false, reason: 'bad_typ' });
});

test('the flow cookie: its own name, state checked, next kept on this site', () => {
  assert.notEqual(customerFlowCookieName('zillions'), '__Host-zillions_sso');
  for (const [next, want] of [['/account/orders', '/account/orders'], ['https://evil.example.test', '/account'], ['//evil.example.test', '/account'], ['/\\evil.example.test', '/account'], [null, '/account']] as const) {
    const f = beginCustomerSignIn({ slug: SLUG, hubPublicUrl: PUB, next });
    assert.match(f.cookie, /; HttpOnly; Secure; SameSite=Lax$/);
    assert.equal(readCustomerFlowCookie(valueOf(f.cookie), f.state)?.next, want);
    assert.equal(readCustomerFlowCookie(valueOf(f.cookie), 'x'.repeat(43)), null);
    assert.equal(readCustomerFlowCookie(undefined, f.state), null);
    assert.equal(readCustomerFlowCookie('junk', f.state), null);
  }
  assert.throws(() => beginCustomerSignIn({ slug: SLUG, hubPublicUrl: PUB, app: { challenge: 'short' } }));
});

test('exchange: with or without the envelope, and nothing for a bad answer', async () => {
  const code = 'c'.repeat(43);
  assert.equal(await exchangeCustomerCode(async () => ({ data: { assertion: 'a.b.c' } }), code), 'a.b.c');
  assert.equal(await exchangeCustomerCode(async () => ({ assertion: 'a.b.c' }), code), 'a.b.c');
  assert.equal(await exchangeCustomerCode(async () => ({ data: {} }), code), null);
  assert.equal(await exchangeCustomerCode(async () => { throw new Error('down'); }, code), null);
  assert.equal(await exchangeCustomerCode(async () => ({ assertion: 'a.b.c' }), '../x'), null);
});

async function brand(over: Partial<CustomerLoginOptions> = {}, hubOver: Record<string, unknown> = {}) {
  const hub = await FakeHub.create(), opened: { sub: string; email: string }[] = [];
  const { close, url } = await hub.listen({ staff: FAKE_OWNER, customer, redirects: {}, customerRedirects: { [SLUG]: `${BRAND}/account/almash/callback` }, ...hubOver });
  const r = customerLoginRoutes({ slug: SLUG, env: { hubPublicUrl: url, hubInternalUrl: url, hubIssuer: hub.issuer, keyId: 'key-a', keySecret: 's'.repeat(43) }, jti: new MemoryJtiStore(), hosts: ['brand.example.test'], signInPath: '/account/login',
    openCustomerSession: async (c) => { opened.push(c); return { ok: true, setCookies: ['__Host-brand=1; Path=/; Secure; HttpOnly'] }; }, ...over });
  const get = (h: (q: Request) => Promise<Response>, path: string, headers: Record<string, string> = {}) => h(new Request(BRAND + path, { headers: { host: 'brand.example.test', ...headers } }));
  /** start, then the hub; answers the callback's path and the flow cookie */
  const toCallback = async (startPath: string) => {
    const s = await get(r.start, startPath);
    assert.equal(s.status, 303);
    const h = await fetch(s.headers.get('location')!, { redirect: 'manual' });
    const u = new URL(h.headers.get('location')!);
    return { path: u.pathname + u.search, cookie: s.headers.getSetCookie()[0]!.split(';')[0]! };
  };
  return { r, get, toCallback, opened, url, close };
}

test('web sign-in: start, hub, callback, session, and the code works once', async (t) => {
  const b = await brand(); t.after(b.close);
  const c = await b.toCallback('/account/almash/start?next=/account/orders');
  const done = await b.get(b.r.callback, c.path, { cookie: c.cookie });
  assert.equal(done.headers.get('location'), '/account/orders');
  assert.deepEqual(b.opened, [{ sub: customer.id, email: customer.email }]);
  const cookies = done.headers.getSetCookie();
  assert.match(cookies[0]!, /_almash=; Path=\/; Max-Age=0/);
  assert.match(cookies[1]!, /^__Host-brand=1/);
  assert.equal(done.headers.get('cache-control'), 'no-store');
  const again = await b.get(b.r.callback, c.path, { cookie: c.cookie });
  assert.equal(again.headers.get('location'), '/account/login?almash=expired');
  assert.equal(b.opened.length, 1);
});

test('login CSRF: another person\'s callback link does nothing in this browser', async (t) => {
  const b = await brand(); t.after(b.close);
  const theirs = await b.toCallback('/account/almash/start'), mine = await b.toCallback('/account/almash/start');
  for (const headers of [{}, { cookie: mine.cookie }] as Record<string, string>[]) assert.equal((await b.get(b.r.callback, theirs.path, headers)).headers.get('location'), '/account/login?almash=expired');
  assert.equal(b.opened.length, 0);
});

test('refusals from the brand and from the hub reach the sign-in page in words', async (t) => {
  for (const reason of ['no_account', 'closed', 'switched_off'] as const) {
    const b = await brand({ openCustomerSession: async () => ({ ok: false, reason }) }); t.after(b.close);
    const c = await b.toCallback('/account/almash/start');
    const r = await b.get(b.r.callback, c.path, { cookie: c.cookie });
    assert.equal(r.headers.get('location'), `/account/login?almash=${reason}`);
    assert.equal(r.headers.getSetCookie().length, 1);
    assert.ok(customerSignInNotice(reason));
  }
  const b = await brand({}, { customerRefusal: 'cancelled' }); t.after(b.close);
  const c = await b.toCallback('/account/almash/start');
  assert.equal((await b.get(b.r.callback, c.path, { cookie: c.cookie })).headers.get('location'), '/account/login?almash=cancelled');
  assert.equal(customerSignInNotice('toString'), null);
  assert.equal(customerSignInNotice(['closed']), null);
});

test('only the main host, and a brand without its key says so', async (t) => {
  const b = await brand(); t.after(b.close);
  for (const h of [b.r.start, b.r.callback]) {
    assert.equal((await b.get(h, '/account/almash/start', { host: 'store.example.test' })).status, 404);
    assert.equal((await b.get(h, '/account/almash/start', { 'x-forwarded-host': 'store.example.test' })).status, 404);
  }
  const off = await brand({ env: { hubPublicUrl: PUB } }); t.after(off.close);
  assert.equal((await off.get(off.r.start, '/account/almash/start')).headers.get('location'), '/account/login?almash=unavailable');
});

test('native app: the code goes to the app link and opens only with the verifier', async (t) => {
  const b = await brand(); t.after(b.close);
  const verifier = 'v'.repeat(43), challenge = await challengeOf(verifier);
  const path = startUrl(BRAND, challenge, '/account/almash/start').slice(BRAND.length);
  const run = async () => {
    const c = await b.toCallback(path);
    const r = await b.get(b.r.callback, c.path, { cookie: c.cookie });
    const back = readReturn(BRAND + r.headers.get('location'), BRAND, '/app/account-callback');
    assert.ok(back && 'code' in back);
    return back.code;
  };
  assert.deepEqual(await b.r.finishApp({ code: await run(), verifier }), { sub: customer.id, email: customer.email });
  assert.equal(await b.r.finishApp({ code: await run(), verifier: 'w'.repeat(43) }), null);
  const code = await run();
  assert.ok(await b.r.finishApp({ code, verifier }));
  assert.equal(await b.r.finishApp({ code, verifier }), null);
  assert.equal(await b.r.finishApp({ code: 1, verifier }), null);
  assert.equal(b.opened.length, 0);   // the web session is never opened for an app
  assert.equal((await b.get(b.r.start, '/account/almash/start?app=1&challenge=short')).status, 400);
});
