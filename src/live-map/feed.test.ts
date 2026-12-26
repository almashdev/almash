import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pollDue } from '../live/poll.ts';
import { NOW_IDLE_MS, NOW_MS } from './config.ts';
import { createLiveFeed, type LiveMapState } from './feed.ts';
import { mergeNow, readLiveData, readNowData } from './model.ts';
import { createLiveMapRoute } from './server.ts';

const at = (s: number) => new Date(Date.UTC(2026, 0, 5, 15, 0, s)).toISOString();
const pin = (id: string, more: object = {}) => ({ id, kind: id.split(':')[0] === 'lead' ? 'lead' : 'visitor', lat: 43.7, lng: -79.4, live: true, path: '/', seconds: 5, ...more });
const whole = (s: number, pins: object[], more: object = {}) => ({ at: at(s), stale: false, live_now: pins.length, today: pins.length, days: [], unplaced: 0, pins, ...more });
const small = (s: number, now: object[], mark = 'a') => ({ at: at(s), mark, live_now: now.length, now });

test('the small answer moves people, adds who came, and lets go of who left', () => {
  const view = readLiveData(whole(0, [pin('visit:1'), pin('visit:2'), pin('lead:9', { title: 'A question', lat: null, lng: null }), pin('visit:7', { live: false, at: at(-50) })]))!;
  const got = mergeNow(view, readNowData(small(5, [pin('visit:1', { path: '/prices', seconds: 10 }), pin('visit:3', { lat: null }), pin('lead:9', { path: '/quote' }), pin('lead:10')]))!);
  const by = new Map(got.pins.map((p) => [p.id, p]));
  assert.deepEqual([by.get('visit:1')!.path, by.get('visit:1')!.seconds], ['/prices', 10]);
  assert.equal(by.get('visit:2')!.live, false, 'left: an earlier visit now');
  assert.equal(by.get('visit:3')!.live, true);
  assert.deepEqual([by.get('lead:9')!.path, by.get('lead:9')!.title, by.get('lead:9')!.lat], ['/quote', 'A question', 43.7]);
  assert.equal(by.has('lead:10'), false, 'a lead without its words waits for the whole map');
  assert.equal(by.get('visit:7')!.at, at(-50));
  assert.deepEqual([got.live_now, got.unplaced], [4, 1]);
  assert.equal(mergeNow(got, readNowData(small(1, []))!), got, 'an answer older than the map changes nothing');
});

/** A server that answers from a script; every question is written down. */
function site(answer: (q: string) => { status: number; body: unknown }) {
  const asked: string[] = [];
  let state: LiveMapState | null = null, due = { full: false, now: true };
  const feed = createLiveFeed({ ask: async (q) => { asked.push(q); return answer(q); }, set: (s) => { state = s; }, initial: whole(0, [pin('visit:1')]), dueFull: () => due.full, dueNow: () => due.now });
  const tick = async (d = { full: false, now: true }) => { due = d; feed.tick(); await new Promise((ok) => setTimeout(ok, 0)); };
  return { asked, tick, feed, get: () => state! };
}
test('a lead that comes in brings the whole map at once, and the whole map never turns the clock back', async () => {
  let n = small(5, [pin('visit:1')], 'a');
  const s = site((q) => ({ status: 200, body: q === '?now=1' ? n : whole(3, [pin('visit:1'), pin('lead:1')]) }));
  await s.tick();
  assert.deepEqual(s.asked, ['?now=1']);
  n = small(10, [], 'b');
  await s.tick();
  assert.deepEqual(s.asked.slice(1), ['?now=1', `?since=${encodeURIComponent(at(10))}`]);
  // the whole answer was seven seconds older than the small one: who left stays gone
  assert.deepEqual(s.get().data!.pins.map((p) => [p.id, p.live]), [['visit:1', false], ['lead:1', false]]);
});
test('a site whose route or database does not know the small question keeps to whole reads', async () => {
  for (const old of [{ light: false }, whole(5, [pin('visit:1')])]) {
    const s = site((q) => ({ status: 200, body: q ? old : whole(30, [pin('visit:2')]) }));
    await s.tick(); await s.tick(); await s.tick({ full: true, now: true });
    assert.deepEqual(s.asked, ['?now=1', '']);
    assert.deepEqual([s.get().data!.pins[0]!.id, s.get().failed], ['visit:2', false]);
  }
});
test('the pins stay when the connection or the sign-in fails, and go when access ended', async () => {
  let r = { status: 0, body: null as unknown };
  const s = site(() => r);
  await s.tick();
  assert.deepEqual([s.get().failed, s.get().data!.pins.length], [true, 1]);
  r = { status: 401, body: { error: 'Sign in again to see the map.' } };
  await s.tick();
  assert.deepEqual([s.get().refused, s.get().data!.pins.length], ['Sign in again to see the map.', 1]);
  await s.tick();
  assert.equal(s.asked.length, 2, 'no small questions while signed out');
  r = { status: 403, body: { error: 'You do not have access.' } };
  await s.tick({ full: true, now: false });
  assert.deepEqual([s.get().refused, s.get().data], ['You do not have access.', null]);
});
test('every 5 seconds in use, every 15 on a page nobody touches', () => {
  const now = 1_000_000;
  assert.deepEqual([pollDue(now, now - 5000, now, NOW_MS, NOW_IDLE_MS), pollDue(now, now - 5000, now - 200_000, NOW_MS, NOW_IDLE_MS), pollDue(now, now - 15_000, now - 200_000, NOW_MS, NOW_IDLE_MS), pollDue(now, now - 30_000, now - 200_000, 30_000)], [true, false, true, false]);
});
test('the route: one small read for everyone for 3 seconds, each person still checked, and `since` passes by an older answer', async () => {
  let t = Date.parse(at(0)), who = 'sales', hasNow = true;
  const reads: string[] = [];
  const make = () => createLiveMapRoute({ now: () => t, roles: ['sales'], staff: async () => ({ id: 'a', aal: 'aal2', role: who }), rpc: async <T,>(_: string, a: Record<string, unknown>) => {
    const part = (a.p as { part?: string }).part; reads.push(part ?? 'all');
    return (part && hasNow ? { ...small(0, []), at: new Date(t).toISOString() } : { ...whole(0, []), at: new Date(t).toISOString() }) as T;
  } });
  let r = make();
  const get = async (q = '') => { const a = await r.GET(new Request(`https://site.test/api/staff/live-map${q}`)); return { status: a.status, body: (await a.json()) as Record<string, unknown> }; };
  await Promise.all([get('?now=1'), get('?now=1')]);
  t += 2000; assert.ok(Array.isArray((await get('?now=1')).body.now));
  assert.deepEqual(reads, ['now']);
  who = 'crew'; assert.equal((await get('?now=1')).status, 403);
  who = 'sales'; t += 1500; await get('?now=1');
  assert.deepEqual(reads, ['now', 'now']);
  await get(); t += 5000; await get();
  assert.deepEqual(reads.slice(2), ['all']);
  await get(`?since=${encodeURIComponent(new Date(t).toISOString())}`); await get('?since=2099-01-01T00:00:00Z'); await get('?since=x');
  assert.deepEqual(reads.slice(2), ['all', 'all'], 'only a real moment after the kept answer reads again');
  hasNow = false; r = make();
  assert.deepEqual((await get('?now=1')).body, { light: false });
  await get('?now=1');
  assert.equal(reads.length, 5, 'and it is not asked again');
});
