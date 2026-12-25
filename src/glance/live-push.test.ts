import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fcmLiveMessage } from '../push/fcm.ts';
import { planLive, runLive, type LiveConfig, type LivePhone, type LiveResult } from './live-push.ts';
import { lookOf, type GlanceView, type Live } from './model.ts';

const c = { ink: '#2BB5AC', card: '#142120', surface: '#1B2D2B', text: '#ECF4F3', text2: '#A6B9B6', ok: '#6FCF9F', warn: '#F0A060', bad: '#F08A80' };
const CFG: LiveConfig = { look: lookOf({ name: 'Brand', light: c, dark: c }, 'brand', 'house.fill'), minApp: '1.1.0' };
const NOW = Date.parse('2027-01-15T15:00:00Z');
const at = (min: number) => new Date(NOW + min * 60_000).toISOString();
const live = (x: Partial<Live> = {}): Live => ({ kind: 'visit', id: 'a1', icon: 'route', title: 'Your crew is on the way', step: 'Job CG-10842', short: 'On the way', startsAt: null, endsAt: at(30), staleAt: null, path: '/account/jobs/a1', ...x });
const view = (...l: Live[]): GlanceView => ({ at: at(0), board: null, live: l });
const phone = (x: Partial<LivePhone> = {}): LivePhone => ({ token: 'fcm-1', who: 'client:1', app: '1.1.0', start: 'aa11', activity: null, activity_at: null, key: null, hash: null, seen: [], ...x });
const running = (x: Partial<LivePhone> = {}) => phone({ activity: 'bb22', activity_at: at(-10), key: 'visit:a1', seen: ['visit:a1'], ...x });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const aps = (p: { payload: Record<string, unknown> } | null): any => p!.payload.aps;

test('start: on the push-to-start token, with its words, its page and the time it goes stale', () => {
  const p = planLive(phone(), view(live()), NOW, CFG)!;
  assert.equal(p.event, 'start'); assert.equal(p.live, 'aa11'); assert.equal(p.key, 'visit:a1');
  const a = aps(p);
  assert.equal(a.event, 'start'); assert.equal(a['attributes-type'], 'LiveActivityAttributes'); assert.deepEqual(a.attributes, {});
  assert.equal(a['stale-date'], Math.floor(Date.parse(at(30)) / 1000)); assert.equal(a.timestamp, NOW / 1000);
  assert.equal(a['content-state'].name, 'Live');
  const props = JSON.parse(a['content-state'].props);
  assert.equal(props.url, 'brand://account/jobs/a1'); assert.equal(props.endsAt, at(30)); assert.equal(props.startsAt, '');
  assert.deepEqual(a.alert, { title: 'Your crew is on the way', body: 'Job CG-10842' });
  const m = fcmLiveMessage({ token: 'fcm-1', live: p.live, payload: p.payload }) as { message: { token: string; apns: { live_activity_token: string } } };
  assert.equal(m.message.token, 'fcm-1'); assert.equal(m.message.apns.live_activity_token, 'aa11');
  assert.ok(JSON.stringify(p.payload).length < 4096);
});

test('no card on an app that sent no version or cannot draw one, nor on a phone with no start token', () => {
  for (const app of [null, '', '1.0.9', 'web']) assert.equal(planLive(phone({ app }), view(live()), NOW, CFG), null, String(app));
  assert.equal(planLive(phone({ start: null }), view(live()), NOW, CFG), null);
});

test('a card the phone was given and no longer shows was swiped away: its new words do not bring it back', () => {
  assert.equal(planLive(phone({ seen: ['visit:a1'] }), view(live({ step: '' })), NOW, CFG), null);
  assert.equal(planLive(phone({ seen: ['visit:a1'] }), view(live(), live({ id: 'b2' })), NOW, CFG)!.key, 'visit:b2');
});

test('a card the phone has not answered about yet: no second one beside it, until it is over', () => {
  const sent = phone({ key: 'visit:a1', activity_at: at(-2), seen: ['visit:a1'] });
  assert.equal(planLive(sent, view(live(), live({ id: 'b2' })), NOW, CFG), null);
  assert.equal(planLive({ ...sent, activity_at: at(-8 * 60) }, view(live({ id: 'b2' })), NOW, CFG)!.key, 'visit:b2');
});

test('update only when it says something else; end when there is nothing to show', () => {
  const first = planLive(running(), view(live()), NOW, CFG)!;
  assert.equal(first.event, 'update'); assert.equal(first.live, 'bb22');
  assert.equal(planLive(running({ hash: first.hash }), view(live()), NOW, CFG), null);
  const end = planLive(running({ hash: first.hash }), view(), NOW, CFG)!;
  assert.equal(end.event, 'end'); assert.equal(aps(end)['dismissal-date'], NOW / 1000);
  // the same card shows the next thing in progress
  assert.equal(planLive(running(), view(live({ kind: 'job', id: 'z' })), NOW, CFG)!.key, 'job:z');
});

test('8 hours: a card that old is no longer updated, and none goes stale later than that', () => {
  assert.equal(planLive(running({ activity_at: at(-8 * 60) }), view(live()), NOW, CFG), null);
  const p = planLive(running({ activity_at: at(-7 * 60) }), view(live({ endsAt: at(120) })), NOW, CFG);
  assert.equal(aps(p)['stale-date'], Math.floor(Date.parse(at(60)) / 1000));
});

test('4 KB: a card that is too big is not sent', () => {
  assert.equal(planLive(phone(), view(live({ step: 'x'.repeat(4000) })), NOW, CFG), null);
});

test('runLive: one read per person, a person who cannot be read is left alone, every send is recorded', async () => {
  const reads: string[] = []; const sent: string[] = []; let kept: LiveResult[] = [];
  const r = await runLive({
    due: async () => [phone(), phone({ token: 'fcm-2' }), running({ token: 'fcm-3', who: 'client:2' }), running({ token: 'fcm-4', who: 'broken' }), phone({ token: 'fcm-5', who: 'old', app: '1.0.0' })],
    view: async (who) => { reads.push(who); if (who === 'broken') throw new Error('no answer'); return who === 'client:2' ? view() : view(live()); },
    send: async (d) => { sent.push(`${d.token} ${d.live}`); return d.token === 'fcm-2' ? { outcome: 'refused', error: '400' } : { outcome: 'sent' }; },
    done: async (x) => { kept = x; }
  }, CFG, NOW);
  assert.deepEqual(reads, ['client:1', 'client:2', 'broken']);
  assert.deepEqual(sent, ['fcm-1 aa11', 'fcm-2 aa11', 'fcm-3 bb22']);
  assert.deepEqual(kept.map((x) => [x.event, x.outcome, x.key]), [['start', 'sent', 'visit:a1'], ['start', 'refused', 'visit:a1'], ['end', 'sent', 'visit:a1']]);
  assert.deepEqual(r, { due: 5, started: 1, updated: 0, ended: 1, failed: 1 });
});

test('runLive: ten sends at a time, and a push service that hangs does not hold the tick', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  let open = 0, most = 0, n = 0; let kept: LiveResult[] = [];
  const r = await runLive({
    due: async () => Array.from({ length: 100 }, (_, i) => phone({ token: `fcm-${i}` })), view: async () => view(live()),
    send: async () => { open++; n++; most = Math.max(most, open); await Promise.resolve(); open--; t.mock.timers.tick(1_000); return { outcome: 'retry' as const }; },
    done: async (x) => { kept = x; }
  }, CFG, NOW);
  assert.equal(most, 10); assert.equal(n, 20); assert.equal(kept.length, 20); assert.equal(r.due, 100);
});
