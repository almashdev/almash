import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { generateSigningKey, privateKeyFromPkcs8 } from '../sso/jws.ts';
import { issueAssertion, issueCustomerAssertion } from '../sso/issue.ts';
import { HubKeySet, verifyAssertion as hubVerifiesStaff } from '../sso/verify.ts';
import { HubKeys, MemoryJtiStore, verifyAssertion } from '../../../../packages/kit/src/sso/verify.ts';
import { verifyCustomerAssertion } from '../../../../packages/kit/src/customer-login/verify.ts';
import { COOKIE, readSid } from './cookie.ts';
import { SESSION_SECONDS, authorizePath, codeHash, customerCookies, customerNext, deviceName, newCode, readAuthorize, returnUrl } from './customer.ts';

// The customer login (0033): what the server decides before the database is asked. The rules are in db/tests/33_customer_login.sql.
const S = 's'.repeat(22), N = 'n'.repeat(22), C = 'C'.repeat(43);
const q = (o: Record<string, string>) => new URLSearchParams(o);

test('a code has eight digits and its hash depends on the browser and the secret', () => {
  for (let i = 0; i < 200; i++) assert.match(newCode(), /^\d{8}$/);
  const h = codeHash('secret', 'browser-a', '123456');
  assert.match(h, /^[0-9a-f]{64}$/);
  assert.notEqual(h, codeHash('secret', 'browser-b', '123456'));
  assert.notEqual(h, codeHash('other', 'browser-a', '123456'));
});

test('after signing in a customer goes to /id or on to a brand, never to a staff page or another site', () => {
  const good = `/id/authorize?${q({ biz: 'zillions', state: S, nonce: N })}`;
  assert.equal(customerNext(good), good);
  for (const bad of [undefined, null, '/today', '/sso/authorize?biz=zillions', '//evil.example.test', 'https://evil.example.test', '/id/authorize?biz=zillions', '/id/../today', '/id/authorize/../../today?x=1', '/\\evil']) assert.equal(customerNext(bad), '/id', String(bad));
});

test('a brand request is read strictly: an app request needs a PKCE challenge, a web one must not carry one', () => {
  assert.deepEqual(readAuthorize(q({ biz: 'ajar', state: S, nonce: N })), { biz: 'ajar', state: S, nonce: N, challenge: null });
  const app = readAuthorize(q({ biz: 'ajar', state: S, nonce: N, app: '1', code_challenge: C, code_challenge_method: 'S256' }))!;
  assert.equal(app.challenge, C);
  assert.deepEqual(readAuthorize(new URL(authorizePath(app), 'https://hub.example.test').searchParams), app, 'survives the sign-in page');
  for (const o of [{ app: '1' }, { app: '1', code_challenge: 'short' }, { app: '1', code_challenge: C, code_challenge_method: 'plain' }, { code_challenge: C }, { biz: 'AJAR' }, { state: 'x' }, { nonce: 'a b' }] as Array<Record<string, string>>)
    assert.equal(readAuthorize(q({ biz: 'ajar', state: S, nonce: N, ...o })), null, JSON.stringify(o));
  assert.equal(returnUrl('https://ajar.example.test/account/almash/callback', S, { code: 'abc' }), `https://ajar.example.test/account/almash/callback?code=abc&state=${S}`);
});

test('the customer and staff cookies are apart, and a customer token is no staff session', () => {
  const live = customerCookies(false);
  assert.ok(live.session.startsWith('__Host-') && live.browser.startsWith('__Host-'));
  assert.equal(new Set([COOKIE, live.session, live.browser]).size, 3);
  assert.equal(readSid('secret', C), null);
});

test('the cookie is as old as the session in the database: 24 hours', () => {
  const sql = readFileSync(new URL('../../../db/migrations/0060_customer_login_more.sql', import.meta.url), 'utf8');
  assert.equal(SESSION_SECONDS, 24 * 3600);
  assert.match(sql, /now\(\) \+ interval '24 hours'/);
});

test('the customer pages use no staff session, and no staff page uses the customer session', () => {
  const src = new URL('../..', import.meta.url).pathname;
  const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(f) && !f.endsWith('.test.ts') ? [p] : []; });
  for (const f of walk(src)) {
    const s = readFileSync(f, 'utf8'), p = f.slice(src.length), mine = p.startsWith('app/id/') || p === 'lib/server/customer.ts';
    if (mine) assert.doesNotMatch(s, /getSession|requireStaff|requireOwner|setSessionCookie|'session_get'|env\.cookieName/, p);
    else assert.doesNotMatch(s, /lib\/server\/customer['".]|\.\/customer\.ts'/, p);
  }
});

test('the hub signs a customer assertion the kit accepts; neither verifier takes the other kind', async () => {
  const k = generateSigningKey(), signer = { kid: 'hub-t', key: privateKeyFromPkcs8(k.privatePkcs8) };
  const keys = new HubKeys('http://hub.example.test', (async () => new Response(JSON.stringify({ keys: [{ ...k.publicJwk, kid: 'hub-t' }] }))) as typeof fetch);
  const o = { slug: 'zillions', nonce: N, keys, jti: new MemoryJtiStore() };
  const customer = issueCustomerAssertion({ aud: 'zillions', sub: 'c-1', email: 'ann@example.test', nonce: N }, signer);
  const staff = issueAssertion({ aud: 'zillions', sub: 's-1', sid: 'x', email: 'ann@example.test', name: 'Ann', role: 'admin', functions: [], owner: true, aal: 'aal2', sfa: Math.floor(Date.now() / 1000), mv: 1, nonce: N }, signer);
  const v = await verifyCustomerAssertion(customer, o);
  assert.ok(v.ok && v.claims.email === 'ann@example.test' && v.claims.sub === 'c-1');
  assert.deepEqual(await verifyCustomerAssertion(staff, o), { ok: false, reason: 'bad_typ' });
  assert.deepEqual(await verifyAssertion(customer, { ...o, roles: ['admin'] }), { ok: false, reason: 'bad_typ' });
  // the hub's own staff verifier refuses it too, by its type
  const own = await hubVerifiesStaff(customer, { keys: new HubKeySet(async () => ({ keys: [{ ...k.publicJwk, kid: 'hub-t' }] })), biz: 'zillions', nonce: N, roles: ['admin'], markJti: async () => true });
  assert.deepEqual(own, { ok: false, reason: 'bad_typ' });
});

test('a person recognises their devices', () => {
  assert.equal(deviceName('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605 Version/18.0 Mobile Safari/604.1'), 'Safari on iPhone');
  assert.equal(deviceName('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/140 Safari/537.36 Edg/140'), 'Edge on Windows');
  assert.equal(deviceName(null), 'A browser');
});
