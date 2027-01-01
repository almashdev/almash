import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { createClient } from './api-core.ts';
import { createSaved, personOf, savedLine, type SavedDisk } from './saved.ts';

const BASE = 'https://brand.example.test/api';
const hash = async (s: string) => createHash('sha256').update(s).digest('hex');
const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const reply = (body: unknown, status = 200) => ({ status, ok: status < 400, json: async () => body });
function phone(o: { slowMs?: number; againMs?: number } = {}) {
  const files = new Map<string, { text: string; at: number }>();
  const clock = { now: Date.parse('2026-12-26T15:00:00Z') };
  const disk: SavedDisk = {
    get: async (n) => files.get(n)?.text ?? null, set: async (n, text) => { files.set(n, { text, at: clock.now }); }, del: async (n) => { files.delete(n); },
    list: async () => [...files].map(([name, f]) => ({ name, at: f.at })), wipe: async () => { files.clear(); }
  };
  const net: { say: () => Promise<unknown>; n: number } = { say: async () => reply({ ok: true, data: { jobs: 2 } }), n: 0 };
  const make = (version = '1') => createSaved({ base: BASE, keep: [/^\/(home|stay)(\?|\/|$)/, /^\/v\/(rent)?(\?|$)/], disk, version, hash, now: () => clock.now, slowMs: 20, againMs: 60_000, pauseMs: 1, ...o });
  const app = (s: ReturnType<typeof make>, token: string | null) => createClient(BASE, 1, 'x-b', async () => token, s.wrap(async () => { net.n++; return (await net.say()) as { status: number; json: () => Promise<unknown> }; }), 1);
  return { files, clock, net, make, app };
}
const offline = async () => { throw new TypeError('Network request failed'); };

test('a page opened before opens with no signal, after the app was closed, with its time', async () => {
  const p = phone();
  await p.app(p.make(), 'anna').get('/home');
  p.net.say = offline; p.clock.now += 3_600_000;
  const s = p.make();
  assert.deepEqual(await p.app(s, 'anna').get('/home'), { ok: true, data: { jobs: 2 }, savedAt: Date.parse('2026-12-26T15:00:00Z') });
  assert.equal(s.get(), Date.parse('2026-12-26T15:00:00Z'));
  assert.equal((await p.app(s, 'anna').get('/home?day=2')).ok, false, 'a page not opened before stays a plain error');
});

test('the home page is kept when the list names it "/v/" and the app asks for "/v"', async () => {
  const p = phone(), a = p.app(p.make(), 'anna');
  await a.get('/v/'); await a.get('/v/money');
  assert.equal(p.files.size, 1);
  p.net.say = offline;
  assert.equal((await a.get('/v/')).ok, true);
});

test('one person never sees the pages of another, and signing out removes only their own', async () => {
  const p = phone(), s = p.make();
  await p.app(s, 'anna').get('/home'); await p.app(s, 'ben').get('/home');
  assert.equal(p.files.size, 2);
  await s.forget('anna');
  p.net.say = offline;
  assert.equal((await p.app(s, 'anna').get('/home')).ok, false);
  assert.equal((await p.app(s, 'carl').get('/home')).ok, false);
  assert.equal((await p.app(s, null).get('/home')).ok, false);
  assert.equal((await p.app(s, 'ben').get('/home')).ok, true);
  await s.forget();
  assert.equal(p.files.size, 0);
});

test('an answer that arrives after signing out is not kept', async () => {
  const p = phone({ slowMs: 1000 }), s = p.make();
  p.net.say = async () => { await wait(15); return reply({ ok: true, data: 1 }); };
  const going = p.app(s, 'anna').get('/home');
  await wait(3); await s.forget('anna'); await going;
  assert.equal(p.files.size, 0);
});

test('a refusal is shown, never a copy; an ended sign-in takes its copies with it', async () => {
  const p = phone(), s = p.make(), a = p.app(s, 'anna');
  await a.get('/home');
  p.net.say = async () => reply({ ok: false, code: 'refused', error: 'Closed.' }, 403);
  assert.deepEqual(await a.get('/home'), { ok: false, code: 'refused', error: 'Closed.' });
  p.net.say = async () => reply({ ok: false, code: 'auth', error: 'Sign in.' }, 401);
  await a.get('/home');
  assert.equal(p.files.size, 0);
});

test('a page that was refused or taken away does not come back without a signal, nor behind a bare 403', async () => {
  const p = phone(), s = p.make(), a = p.app(s, 'anna');
  await a.get('/home');
  p.net.say = async () => reply(null, 403);
  assert.equal((await a.get('/home')).ok, false);
  p.net.say = async () => reply({ ok: false, code: 'not_found', error: 'Gone.' }, 404);
  await a.get('/home'); p.net.say = offline;
  assert.equal((await a.get('/home')).ok, false);
});

test('signing out does not make a screen read again', async () => {
  const p = phone(), s = p.make(), a = p.app(s, 'anna');
  await a.get('/home'); p.net.say = offline; await a.get('/home');
  let backs = 0; s.onBack(() => { backs++; });
  await s.forget('anna');
  assert.deepEqual([backs, s.get()], [0, null]);
});

test('right after a save a slow signal waits for the new page', async () => {
  const p = phone(), s = p.make(), a = p.app(s, 'anna');
  await a.get('/home'); await a.post('/act');
  p.net.say = async () => { await wait(40); return reply({ ok: true, data: 'paid' }); };
  assert.deepEqual(await a.get('/home'), { ok: true, data: 'paid' });
});

test('a code or a number named in words on a page is not kept', async () => {
  const p = phone(), s = p.make(), a = p.app(s, 'anna');
  p.net.say = async () => reply({ ok: true, data: { title: 'Stay', blocks: [{ t: 'kv', rows: [['Door code', '4821'], ['Address', '1 Example St']] }, { t: 'stats', items: [{ label: 'Account number', value: '99887' }] }, { t: 'image', src: 'https://x.test/id.jpg', alt: 'Front of your licence' }, { t: 'p', text: 'The gate code is 7731, the wifi is upstairs.' }] } });
  await a.get('/stay');
  const kept = [...p.files.values()].map((f) => f.text).join();
  assert.doesNotMatch(kept, /4821|99887|id\.jpg|7731/);
  assert.match(kept, /1 Example St.*wifi is upstairs/);
});

test('a token that names its person keeps its copies when it is renewed', async () => {
  const jwt = (iat: number) => `h.${Buffer.from(JSON.stringify({ sub: 'u1', iat })).toString('base64url')}.s`;
  assert.equal(personOf(`Bearer ${jwt(1)}`), personOf(`Bearer ${jwt(2)}`));
  const p = phone(), s = p.make();
  await p.app(s, jwt(1)).get('/home');
  p.net.say = async () => reply({ ok: false, code: 'auth', error: 'Expired.' }, 401);
  await p.app(s, jwt(1)).get('/home');
  p.net.say = offline;
  assert.equal((await p.app(s, jwt(2)).get('/home')).ok, true);
});

test('only pages on the list are kept, only reads, and never a code, a password or an ID photo', async () => {
  const p = phone(), s = p.make(), a = p.app(s, 'anna');
  await a.get('/bank'); await a.post('/home', {});
  assert.equal(p.files.size, 0);
  p.net.say = async () => reply({ ok: true, data: { stay: [{ address: '1 Example St', access_code: '4821', id_photo: 'x', account_number: '9' }] } });
  assert.match(JSON.stringify(await a.get('/stay')), /4821/, 'with a signal the page is whole');
  const kept = [...p.files.values()].map((f) => f.text).join();
  assert.match(kept, /1 Example St/);
  assert.doesNotMatch(kept, /4821|"id_photo":"x"|"9"/);
  assert.doesNotMatch([...p.files.entries()].map(([n, f]) => n + f.text).join(), /anna/, 'the sign-in token is not in the copy or its name');
});

test('a site that starts again is asked once more before the copy is shown', async () => {
  const p = phone(), s = p.make(), a = p.app(s, 'anna');
  await a.get('/home');
  p.net.n = 0; const says = [reply(null, 502), reply({ ok: true, data: 'new' })];
  p.net.say = async () => says.shift();
  assert.deepEqual(await a.get('/home'), { ok: true, data: 'new' });
  p.net.say = async () => reply(null, 503); p.net.n = 0;
  assert.equal((await a.get('/home') as { savedAt?: number }).savedAt, p.clock.now);
  assert.equal(p.net.n, 2);
});

test('a slow signal shows the copy, then the answer when it comes', async () => {
  const p = phone(), s = p.make(), a = p.app(s, 'anna');
  await a.get('/home');
  let backs = 0; s.onBack(() => { backs++; });
  p.net.say = async () => { await wait(60); return reply({ ok: true, data: 'new' }); };
  assert.ok((await a.get('/home') as { savedAt?: number }).savedAt);
  await wait(80);
  assert.equal(backs, 1);
  p.net.n = 0;
  assert.deepEqual(await a.get('/home'), { ok: true, data: 'new' });
  assert.equal(p.net.n, 0, 'the answer that came is used, not asked for again');
});

test('the site is asked again by itself until it answers', async () => {
  const p = phone({ againMs: 10 }), s = p.make(), a = p.app(s, 'anna');
  await a.get('/home');
  let backs = 0; s.onBack(() => { backs++; });
  p.net.say = offline;
  await a.get('/home'); await wait(35);
  assert.equal(backs, 0); assert.ok(s.get());
  p.net.say = async () => reply({ ok: true, data: 'new' });
  await wait(40);
  assert.equal(backs, 1); assert.equal(s.get(), null);
});

test('a copy ends after seven days or with a new version of the app', async () => {
  const p = phone(); await p.app(p.make(), 'anna').get('/home');
  p.net.say = offline;
  assert.equal((await p.app(p.make('2'), 'anna').get('/home')).ok, false);
  p.clock.now += 7 * 86_400_000;
  const s = p.make();
  assert.equal((await p.app(s, 'anna').get('/home')).ok, false);
  await s.sweep(); assert.equal(p.files.size, 0);
});

test('a page with no copy is read again when the site answers', async () => {
  for (const path of ['/home', '/bank']) {
    const p = phone({ againMs: 10 }), s = p.make(), a = p.app(s, 'anna');
    let backs = 0; s.onBack(() => { backs++; });
    p.net.say = offline;
    assert.equal((await a.get(path)).ok, false);
    p.net.say = async () => reply({ ok: true, data: 1 });
    await wait(40);
    assert.equal(backs, 1, path);
  }
});

test('the line says when the page was loaded', () => {
  const now = Date.parse('2026-12-26T20:30:00Z');
  assert.equal(savedLine(Date.parse('2026-12-26T20:10:00Z'), now, 'America/Toronto'), 'Weak or no signal. This page is from 3:10\u00a0p.m.');
  assert.equal(savedLine(Date.parse('2026-12-24T20:10:00Z'), now, 'America/Toronto'), 'Weak or no signal. This page is from Thursday, Dec 24, 3:10\u00a0p.m.');
  assert.equal(savedLine(Date.parse('2026-12-26T20:10:00Z'), now, 'America/Toronto', true), 'Weak or no signal. You see what was loaded at 3:10\u00a0p.m.');
});
