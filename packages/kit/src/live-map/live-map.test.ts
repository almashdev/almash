import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { test } from 'node:test';
import { createVisitRoute, visitSeen } from './beacon.ts';
import { filesAt } from './config.ts';
import { geoFromHeaders } from './geo.ts';
import { onMap, readLiveData, rowWords, type LiveData } from './model.ts';
import { DARK } from './palette.ts';
import { createLiveMapRoute, type Viewer } from './server.ts';
import { mapStyle } from './style.ts';

const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';
const latin1 = (s: string) => Buffer.from(s, 'utf8').toString('latin1');
const cf = (o: Record<string, string>) => geoFromHeaders({ 'cf-ipcountry': 'CA', ...o });

test('a place from Cloudflare: about 1 km, the city spelled right, junk refused', () => {
  assert.deepEqual(cf({ 'cf-region-code': 'QC', 'cf-ipcity': latin1('Montréal'), 'cf-iplatitude': '45.50884', 'cf-iplongitude': '-73.58781' }), { country: 'CA', region: 'QC', city: 'Montréal', lat: 45.51, lng: -73.59 });
  for (const [lat, lng] of [['91', '0.5'], ['1e1', '5'], ['45', ''], ['0', '0'], ['NaN', '3'], ['45', '-181']]) assert.deepEqual([cf({ 'cf-iplatitude': lat!, 'cf-iplongitude': lng! }).lat, cf({ 'cf-iplatitude': lat!, 'cf-iplongitude': lng! }).lng], [null, null], `${lat},${lng}`);
  assert.equal(cf({ 'cf-ipcity': '<script>alert(1)</script>' }).city, null);
  for (const c of ['XX', 'T1', '', 'canada']) assert.equal(geoFromHeaders({ 'cf-ipcountry': c, 'cf-iplatitude': '45', 'cf-iplongitude': '-73' }).lat, null);
});

test('what a visit stores: no bots, no staff, no portals, no query, no private key', async () => {
  const sent: Array<Record<string, unknown>> = [];
  const rpc = async <T,>(_: string, a: Record<string, unknown>) => { sent.push(a.p as Record<string, unknown>); return true as T; };
  const h = (ua: string) => new Headers({ 'user-agent': ua, 'cf-ipcountry': 'CA' }), base = { event: 'page' as const, visitor: 'daily-key-1' };
  assert.equal(await visitSeen(rpc, { ...base, headers: h('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'), path: '/' }), false);
  assert.equal(await visitSeen(rpc, { ...base, headers: h(UA), path: '/', staff: true }), false);
  assert.equal(await visitSeen(rpc, { ...base, headers: h(UA), path: '/admin/leads' }), false);
  assert.equal(await visitSeen(rpc, { ...base, visitor: null, headers: h(UA), path: '/' }), false);
  assert.equal(sent.length, 0);
  for (const [path, kept] of [['/quote?email=a@example.test', '/quote'], ['/pay/ab12', '/pay/private'], ['/sign/x9', '/sign/private'], ['/reset-password/k1', '/reset-password/private'], ['/invite/k1', '/invite/private'], ['/account-link/zz', '/account-link/private'], ['/x/0f0f0f0f-1111-4222-8333-444444444444', '/x/private']]) {
    assert.equal(await visitSeen(rpc, { ...base, headers: h(UA), path, referrer: 'https://www.google.com/search?q=secret' }), true);
    assert.equal(sent.at(-1)!.path, kept);
  }
  assert.doesNotMatch(JSON.stringify(sent), /secret|example\.test|iPhone/);
  assert.equal(sent.at(-1)!.source, 'google');
  // the tab came back after half an hour: its beat starts a new visit, with its place and device
  assert.equal(await visitSeen(rpc, { ...base, event: 'beat', headers: h(UA), path: '/' }), true);
  assert.deepEqual([sent.at(-1)!.country, sent.at(-1)!.device], ['CA', 'phone']);
  assert.equal(await visitSeen(rpc, { ...base, event: 'end', headers: h(UA), path: '/' }), true);
  assert.equal('country' in sent.at(-1)!, false);
  const post = createVisitRoute({ rpc: async () => { throw new Error('the database is away'); }, visitor: async () => 'daily-key-1' });
  assert.equal((await post(new Request('https://site.test/api/visit', { method: 'POST', body: '{"e":"page","p":"/"}', headers: { 'user-agent': UA } }))).status, 204, 'a visitor never sees a failure');
});

test('the staff read: checked every time, one read for 20 seconds, the last answer for 5 minutes, a refusal never hidden', async () => {
  let t = 0, reads = 0, fail: Error | null = null, who: Viewer | null = { id: 'a', aal: 'aal2', role: 'sales' };
  const data: LiveData = { at: '2026-01-05T15:00:00Z', stale: false, live_now: 1, today: 1, days: [], pins: [], unplaced: 0 };
  const r = createLiveMapRoute({ now: () => t, staff: async () => who, roles: ['sales'], rpc: async <T,>() => { reads++; if (fail) throw fail; return data as T; } });
  const get = async () => { const a = await r.GET(new Request('https://site.test/api/staff/live-map')); return { status: a.status, body: (await a.json()) as LiveData & { error?: string } }; };
  await Promise.all([get(), get(), get()]);
  assert.equal(reads, 1);
  who = null; assert.equal((await get()).status, 401, 'signed out while the answer is still kept');
  who = { id: 'b', aal: 'aal2', role: 'crew' }; assert.equal((await get()).status, 403);
  who = { id: 'a', aal: 'aal1', role: 'admin' }; assert.equal((await get()).status, 403);
  who = { id: 'a', aal: 'aal2', role: 'sales' };
  t = 21_000; fail = new Error('timeout');
  assert.deepEqual([(await get()).status, (await get()).body.stale], [200, true]);
  fail = Object.assign(new Error('You do not have access.'), { code: '42501' });
  assert.equal((await get()).status, 403);
  t = 6 * 60_000; fail = new Error('timeout');
  assert.equal((await get()).status, 503);
});

test('an answer is read with care: wrong pins and unsafe links are dropped', () => {
  const pin = { id: 'a', kind: 'visitor', lat: 43.7, lng: -79.4, live: true, path: '/' };
  const d = readLiveData({ at: '2026-01-05T15:00:00Z', live_now: 1, today: 2, days: [], unplaced: 0, pins: [pin, { ...pin, id: 'b', kind: 'lead', href: 'javascript:alert(1)' }, { ...pin, id: 'c', kind: 'person' }, { ...pin, id: 'd', lat: 200 }, null] });
  assert.deepEqual(d!.pins.map((p) => [p.id, p.href, p.lat]), [['a', null, 43.7], ['b', null, 43.7], ['d', null, null]]);
  assert.equal(readLiveData({ error: 'no' }), null);
});

test('the map works without the street tiles and never asks another company', () => {
  const dir = new URL('../../assets/live-map/', import.meta.url), f = filesAt('/live-map');
  for (const p of [f.js, f.worker, f.css, f.pmtiles, f.world, f.worldLite, f.basemap, f.regions, f.highways]) assert.ok(existsSync(new URL(p.replace('/live-map/', ''), dir)), p);
  for (const tiles of [{ ontario: false, world: false }, { ontario: true, world: true }]) {
    const s = mapStyle({ files: f, tiles, palette: DARK, detail: true, tileUrl: (p) => `pmtiles://https://site.test${p}` });
    const used = new Set(s.layers.map((l: { source?: string }) => l.source).filter(Boolean));
    for (const x of used) assert.ok(s.sources[x as string], `${x} is a source`);
    assert.doesNotMatch(JSON.stringify([s.sources, s.glyphs]), /https?:\/\/(?!site\.test)/);
  }
  for (const x of [f.js, f.css, f.worker, f.pmtiles]) assert.doesNotMatch(readFileSync(new URL(x.replace('/live-map/', ''), dir), 'utf8'), /sourceMappingURL/);
});

test('a row says its kind once', () => {
  const w = { lead: 'Lead', order: 'Order' }, row = (kind: 'lead' | 'order' | 'visitor', title: string | null, path: string | null = null) => rowWords({ kind, live: false, level: null, title, path }, w);
  assert.deepEqual(row('order', 'Order 12'), ['Order 12']);
  assert.deepEqual(row('lead', 'Contact form'), ['Lead', 'Contact form']);
  assert.deepEqual(row('visitor', null, '/'), ['Earlier visit', 'Home page']);
  assert.deepEqual(row('lead', null), ['Lead']);
});
test('the app says what a group of pins holds, and leaves out what has no place', () => {
  const pin = (id: string, kind: string, lat: number | null) => ({ id, kind, lat, lng: lat === null ? null : -79 });
  const d = readLiveData({ at: '2026-12-26T10:00:00Z', pins: [pin('1', 'order', 43), pin('2', 'order', 43), pin('3', 'lead', 43), pin('4', 'lead', null)] })!;
  assert.equal(onMap(d.pins, { lead: 'Lead', order: 'Order' }), 'On the map: 1 lead, 2 orders');
  assert.equal(onMap([], { lead: 'Lead', order: 'Order' }), null);
});
